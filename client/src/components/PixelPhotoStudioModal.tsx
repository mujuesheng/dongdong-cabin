import type { PoseBackdrop } from '../lib/photoCapture';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  loadOrCreatePet,
  type CharacterConfig,
  type CharacterSpecies,
  type PetConfig,
} from '../lib/character';
import {
  drawNb3ActionPose,
  drawNb3Sprite,
  preloadNb3Sprites,
  type Nb3ActionPose,
} from '../lib/nb3SpriteEngine';
import { resolvePlayerNb3ActionId, resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import { drawWorldCharacter } from '../lib/pixelRenderer';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';
import {
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { WORLD_ZONES } from '../lib/world';

// ============================================================================
// Types & Constants
// ============================================================================

export type PhotoFrameId = 'polaroid' | 'sakura' | 'cyber' | 'retro';
export type PhotoStampId = 'none' | 'paw' | 'sakura' | 'star' | 'honey' | 'fox' | 'heart';
export type PhotoStudioPoseId =
  | 'none'
  | 'cheer_joy'
  | 'dance_b'
  | 'hold_item'
  | 'sit_a'
  | 'crouch_interact'
  | 'reach_high'
  | 'idle';

interface PhotoPoseOption {
  id: PhotoStudioPoseId;
  icon?: PixelUiIconName;
  label: string;
}

const PHOTO_POSE_OPTIONS: readonly PhotoPoseOption[] = [
  { id: 'none', label: '纯实景' },
  { id: 'cheer_joy', icon: 'firework', label: '欢呼' },
  { id: 'dance_b', icon: 'music', label: '跳舞' },
  { id: 'hold_item', icon: 'honey', label: '喝茶' },
  { id: 'sit_a', icon: 'decor', label: '坐姿' },
  { id: 'crouch_interact', icon: 'paw', label: '蹲摸' },
  { id: 'reach_high', icon: 'emote', label: '招呼' },
  { id: 'idle', icon: 'pet', label: '站立' },
];

interface PhotoCoStarOption {
  species: CharacterSpecies;
  townSpriteId: string;
  name: string;
  icon: PixelUiIconName;
}

const PHOTO_COSTAR_OPTIONS: readonly PhotoCoStarOption[] = [
  { species: 'dongdong', townSpriteId: 'town_dongdong', name: '东东', icon: 'paw' },
  { species: 'cuicuisha', townSpriteId: 'town_cuicuisha', name: '脆脆鲨', icon: 'rain' },
  { species: 'mingsu', townSpriteId: 'town_mingsu', name: '溟溯', icon: 'paw' },
  { species: 'xiaoyu', townSpriteId: 'town_xiaoyu', name: '萧羽', icon: 'sparkle' },
  { species: 'ramian', townSpriteId: 'town_ramian_bluepanda', name: '拉面', icon: 'pet' },
  { species: 'rf_cui', townSpriteId: 'town_rf_cuimingzhe', name: 'RF', icon: 'fortune' },
  { species: 'lingxun', townSpriteId: 'town_lingxun', name: '凌巽', icon: 'crown' },
];

export interface SavedPhotoItem {
  id: string;
  imageDataUrl: string;
  zoneLabel: string;
  caption: string;
  frame: PhotoFrameId;
  stamp: PhotoStampId;
  season?: TownSeason;
  dateLabel: string;
  createdAt: number;
  characterName: string;
  petName: string;
}

export interface PixelPhotoStudioModalProps {
  open: boolean;
  snapshotDataUrl: string | null;
  backdrop?: PoseBackdrop;
  zoneLabel: string;
  character: CharacterConfig;
  pet: PetConfig;
  onClose: () => void;
}

const ALBUM_STORAGE_KEY = 'dongdong_photo_album_v1';
const MAX_ALBUM_PHOTOS = 12;
const MAX_CAPTION_LEN = 28;
const CANVAS_W = 760;
const CANVAS_H = 520;
const PHOTO_W = 672; // Exact 16:9 (42 * 16)
const PHOTO_H = 378; // Exact 16:9 (42 * 9)

interface FrameOption {
  id: PhotoFrameId;
  label: string;
  shortName: string;
  icon: PixelUiIconName;
  desc: string;
  swatch: [string, string, string];
}

const FRAME_OPTIONS: readonly FrameOption[] = [
  {
    id: 'polaroid',
    label: '绒尾手账拍立得',
    shortName: '绒尾手账',
    icon: 'book',
    desc: '暖奶油手账卡纸、纸胶带与爪印水印',
    swatch: ['#faf3e3', '#c89454', '#593318'],
  },
  {
    id: 'sakura',
    label: '樱花限定相框',
    shortName: '樱花限定',
    icon: 'spring',
    desc: '柔粉樱色卡边与四角像素樱花落瓣',
    swatch: ['#fff1f6', '#f472b6', '#be185d'],
  },
  {
    id: 'cyber',
    label: '赛博全息相框',
    shortName: '赛博全息',
    icon: 'sparkle',
    desc: '深靛蓝机身、青粉角标与像素 HUD 时间戳',
    swatch: ['#0b1026', '#00f5ff', '#ff2a85'],
  },
  {
    id: 'retro',
    label: '复古胶片相纸',
    shortName: '复古胶片',
    icon: 'camera',
    desc: '35mm 上下胶片齿孔与鎏金复古日期章',
    swatch: ['#1a1715', '#f59e0b', '#fef3c7'],
  },
];

interface StampOption {
  id: Exclude<PhotoStampId, 'heart'>;
  label: string;
  icon?: PixelUiIconName;
  accent: string;
}

const STAMP_OPTIONS: readonly StampOption[] = [
  { id: 'none', label: '无', accent: '#78716c' },
  { id: 'paw', label: '肉垫', icon: 'paw', accent: '#d97706' },
  { id: 'sakura', label: '樱花', icon: 'spring', accent: '#ec4899' },
  { id: 'star', label: '星穹', icon: 'star', accent: '#eab308' },
  { id: 'honey', label: '蜜罐', icon: 'honey', accent: '#f59e0b' },
  { id: 'fox', label: '小狐狸', icon: 'pet', accent: '#ea580c' },
];

const STAMP_LABEL_MAP: Record<PhotoStampId, string> = {
  none: '无',
  paw: '肉垫',
  sakura: '樱花',
  star: '星穹',
  honey: '蜜罐',
  fox: '小狐狸',
  heart: '爱心',
};

const STAMP_ICON_MAP: Record<PhotoStampId, PixelUiIconName | null> = {
  none: null,
  paw: 'paw',
  sakura: 'spring',
  star: 'star',
  honey: 'honey',
  fox: 'pet',
  heart: 'heart',
};

const SEASON_BADGE_STYLES: Record<
  TownSeason,
  {
    light: { bg: string; border: string; text: string };
    dark: { bg: string; border: string; text: string };
    chipClass: string;
  }
> = {
  spring: {
    light: { bg: '#ffe4ef', border: '#db2777', text: '#9d174d' },
    dark: { bg: '#3b1228', border: '#f472b6', text: '#fbcfe8' },
    chipClass: 'bg-[#fce7f3] text-[#9d174d] border-[#f472b6]',
  },
  summer: {
    light: { bg: '#fef3c7', border: '#d97706', text: '#92400e' },
    dark: { bg: '#332109', border: '#fbbf24', text: '#fde68a' },
    chipClass: 'bg-[#fef3c7] text-[#92400e] border-[#f59e0b]',
  },
  autumn: {
    light: { bg: '#ffedd5', border: '#c2410c', text: '#9a3412' },
    dark: { bg: '#36170b', border: '#fb923c', text: '#fed7aa' },
    chipClass: 'bg-[#ffedd5] text-[#9a3412] border-[#fb923c]',
  },
  winter: {
    light: { bg: '#e0f2fe', border: '#0284c7', text: '#075985' },
    dark: { bg: '#0c243b', border: '#38bdf8', text: '#bae6fd' },
    chipClass: 'bg-[#e0f2fe] text-[#075985] border-[#38bdf8]',
  },
};

const FRAME_NAME_MAP: Record<PhotoFrameId, string> = {
  polaroid: '绒尾手账',
  sakura: '樱花限定',
  cyber: '赛博全息',
  retro: '复古胶片',
};

const FRAME_ICON_MAP: Record<PhotoFrameId, PixelUiIconName> = {
  polaroid: 'book',
  sakura: 'spring',
  cyber: 'sparkle',
  retro: 'camera',
};

// ============================================================================
// Crisp Pixel Art Sprite Matrices (zero blur, integer rect rendering)
// ============================================================================

const SPRITE_PAW = [
  '..XX...XX..',
  '.XOOX.XOOX.',
  '.XOOX.XOOX.',
  'XX..XXX..XX',
  'XOX.XXX.XOX',
  'XOX.XOX.XOX',
  '.XX.XOX.XX.',
  '..XOOOOOX..',
  '.XOOOOOOOX.',
  '..XXXXXXX..',
];

const SPRITE_STAR = [
  '.....X.....',
  '....XOX....',
  '....XOX....',
  '...XOOOX...',
  'XXXOOOOOXXX',
  '.XOOOOOOOX.',
  '...XOOOX...',
  '....XOX..Y.',
  '....XOX.YYY',
  '.....X...Y.',
];

const SPRITE_HEART = [
  '.XXX...XXX.',
  'XOOOX.XOOOX',
  'XOWOOXOOOOX',
  'XOOOOOOOOOX',
  'XOOOOOOOOOX',
  '.XOOOOOOOX.',
  '..XOOOOOX..',
  '...XOOOX...',
  '....XOX....',
  '.....X.....',
];

const SPRITE_SAKURA = [
  '...XX.XX...',
  '..XOOXOOX..',
  'XXOOOOOOOXX',
  'XOOOXOXOOOX',
  'XOOXYYYXOOX',
  '.XXOYXYOXX.',
  '..XOOOOOX..',
  '.XOOX.XOOX.',
  '.XOOX.XOOX.',
  '..XX...XX..',
];

const SPRITE_MINI_SAKURA = [
  '.X.X.',
  'XOOOX',
  'XOYOX',
  '.XOX.',
  '.X.X.',
];

const SPRITE_HONEY = [
  '..XXXXXXX..',
  '.XWWWWWWWX.',
  '..XYYYYYX..',
  '.XYYYYYYYX.',
  'XOOYOYOYYOX',
  'XOOWOYYOOOX',
  'XOOWOOOOOOX',
  'XOOOOOOOOOX',
  '.XOOOOOOOX.',
  '..XXXXXXX..',
];

const SPRITE_FOX = [
  '.X.......X.',
  'XOX.....XOX',
  'XWOX...XOWX',
  'XOOXXXXXOOX',
  'XOOOOOOOOOX',
  'XOOEOOOEOOX',
  'XWWOOOOOWWX',
  '.XWWWNWWWX.',
  '..XWWWWWX..',
  '...XXXXX...',
];

function drawPixelMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: readonly string[],
  palette: Record<string, string>,
  x: number,
  y: number,
  pixelSize: number
) {
  const ox = Math.round(x);
  const oy = Math.round(y);
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + c * pixelSize, oy + r * pixelSize, pixelSize, pixelSize);
    }
  }
}

// ============================================================================
// Helpers: Date, Text Clamping, Storage with Quota Fallback
// ============================================================================

function clampCaption(text: string): string {
  return Array.from(text).slice(0, MAX_CAPTION_LEN).join('');
}

function formatPhotoDates(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return {
    display: `${y}.${m}.${d}`,
    hud: `${y}.${m}.${d} ${hh}:${mm}`,
    retro: `'${String(y).slice(-2)} ${m} ${d}`,
    fileStamp: `${y}${m}${d}-${hh}${mm}${ss}`,
  };
}

function stripEmojiChars(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function resolveZoneDisplay(zoneLabel: string): { cleanName: string; badgeText: string } {
  const defaultTownName = EDITION.isPureGame ? '福瑞小镇' : '东东小镇';
  const trimmed = stripEmojiChars(zoneLabel || defaultTownName) || defaultTownName;
  const matched = WORLD_ZONES.find(
    (z) => trimmed === z.name || trimmed.includes(z.name)
  );
  if (matched) {
    return {
      cleanName: matched.name,
      badgeText: matched.name,
    };
  }
  return {
    cleanName: trimmed,
    badgeText: trimmed,
  };
}

function loadPhotoAlbum(): SavedPhotoItem[] {
  try {
    const raw = localStorage.getItem(ALBUM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validFrames: PhotoFrameId[] = ['polaroid', 'sakura', 'cyber', 'retro'];
    const validStamps: PhotoStampId[] = ['none', 'paw', 'sakura', 'star', 'honey', 'fox', 'heart'];
    const validSeasons: TownSeason[] = ['spring', 'summer', 'autumn', 'winter'];
    return parsed
      .filter(
        (item): item is SavedPhotoItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.imageDataUrl === 'string' &&
          item.imageDataUrl.startsWith('data:image/')
      )
      .slice(0, MAX_ALBUM_PHOTOS)
      .map((item) => ({
        id: item.id,
        imageDataUrl: item.imageDataUrl,
        zoneLabel:
          typeof item.zoneLabel === 'string'
            ? item.zoneLabel
            : EDITION.isPureGame
              ? '福瑞小镇'
              : '东东小镇',
        caption: typeof item.caption === 'string' ? item.caption : '',
        frame: validFrames.includes(item.frame) ? item.frame : 'polaroid',
        stamp: validStamps.includes(item.stamp) ? item.stamp : 'paw',
        season:
          item.season && validSeasons.includes(item.season) ? item.season : undefined,
        dateLabel: typeof item.dateLabel === 'string' ? item.dateLabel : '',
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        characterName:
          typeof item.characterName === 'string' ? item.characterName : '小镇旅人',
        petName: typeof item.petName === 'string' ? item.petName : '小伙伴',
      }));
  } catch {
    return [];
  }
}

function encodeCompressedThumbnail(
  sourceCanvas: HTMLCanvasElement,
  scale = 1,
  quality = 0.8
): string {
  if (sourceCanvas.width <= 0 || sourceCanvas.height <= 0) return '';
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  out.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  try {
    const oCtx = out.getContext('2d');
    if (!oCtx) {
      try {
        const res = sourceCanvas.toDataURL('image/jpeg', quality);
        return res.startsWith('data:image/') ? res : '';
      } catch {
        return '';
      }
    }
    oCtx.imageSmoothingEnabled = false;
    oCtx.drawImage(sourceCanvas, 0, 0, out.width, out.height);

    try {
      const webp = out.toDataURL('image/webp', quality);
      if (webp.startsWith('data:image/webp')) {
        return webp;
      }
    } catch {
      // fallback to jpeg below
    }
    try {
      const res = out.toDataURL('image/jpeg', quality);
      return res.startsWith('data:image/') ? res : '';
    } catch {
      return '';
    }
  } catch {
    return '';
  } finally {
    out.width = 0;
    out.height = 0;
  }
}

function persistPhotoAlbum(
  nextList: SavedPhotoItem[],
  sourceCanvas?: HTMLCanvasElement | null
): { savedList: SavedPhotoItem[]; trimmedOld: number; ok: boolean } {
  const capped = nextList.slice(0, MAX_ALBUM_PHOTOS);

  try {
    localStorage.setItem(ALBUM_STORAGE_KEY, JSON.stringify(capped));
    return { savedList: capped, trimmedOld: 0, ok: true };
  } catch {
    // Graceful QuotaExceeded fallback #1: compress newest item further
    let working = [...capped];
    if (sourceCanvas && working.length > 0) {
      const compactUrl = encodeCompressedThumbnail(sourceCanvas, 0.75, 0.68);
      if (compactUrl) {
        working[0] = { ...working[0], imageDataUrl: compactUrl };
        try {
          localStorage.setItem(ALBUM_STORAGE_KEY, JSON.stringify(working));
          return { savedList: working, trimmedOld: 0, ok: true };
        } catch {
          // continue to fallback #2
        }
      }
    }

    // Graceful QuotaExceeded fallback #2: drop oldest items until storage fits
    let trimmedOld = 0;
    while (working.length > 1) {
      working = working.slice(0, working.length - 1);
      trimmedOld++;
      try {
        localStorage.setItem(ALBUM_STORAGE_KEY, JSON.stringify(working));
        return { savedList: working, trimmedOld, ok: true };
      } catch {
        // try dropping another old photo
      }
    }

    // Final ultra-compact fallback for single photo
    if (sourceCanvas && working.length === 1) {
      const tinyUrl = encodeCompressedThumbnail(sourceCanvas, 0.6, 0.58);
      if (tinyUrl) {
        working = [{ ...working[0], imageDataUrl: tinyUrl }];
        try {
          localStorage.setItem(ALBUM_STORAGE_KEY, JSON.stringify(working));
          return { savedList: working, trimmedOld, ok: true };
        } catch {
          // storage completely blocked
        }
      }
    }

    return { savedList: loadPhotoAlbum(), trimmedOld: 0, ok: false };
  }
}

function triggerPngDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function downloadDataUrlAsPng(dataUrl: string, filename: string) {
  if (dataUrl.startsWith('data:image/png')) {
    triggerPngDownload(dataUrl, filename);
    return;
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image load failed'));
    el.src = dataUrl;
  });
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error('PNG export failed');
  }
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('PNG export failed');
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
    const pngUrl = canvas.toDataURL('image/png');
    if (!pngUrl.startsWith('data:image/png')) {
      throw new Error('PNG export failed');
    }
    triggerPngDownload(pngUrl, filename);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// ============================================================================
// Polaroid / Frame Canvas Renderer (760 x 520, crisp pixel art, zero blur)
// ============================================================================

interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  image: HTMLImageElement | HTMLCanvasElement | null;
  frame: PhotoFrameId;
  stamp: PhotoStampId;
  season: TownSeason;
  caption: string;
  zoneBadge: string;
  characterName: string;
  petName: string;
  dates: ReturnType<typeof formatPhotoDates>;
  character?: CharacterConfig;
  studioPose?: PhotoStudioPoseId;
  coStars?: CharacterSpecies[];
  animTimeMs?: number;
  showPostmark?: boolean;
}

function drawSeasonBadgePill(
  ctx: CanvasRenderingContext2D,
  season: TownSeason,
  frame: PhotoFrameId,
  x: number,
  y: number,
  height = 20
): number {
  const meta = getTownSeasonMeta(season);
  const label = meta.label;
  const isDark = frame === 'cyber' || frame === 'retro';
  const palette = isDark
    ? SEASON_BADGE_STYLES[season].dark
    : SEASON_BADGE_STYLES[season].light;

  ctx.save();
  try {
    ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    const textW = Math.ceil(ctx.measureText(label).width);
    const padX = 8;
    const w = textW + padX * 2;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const h = Math.round(height);

    // Crisp pixel-notched badge fill (zero blur)
    ctx.fillStyle = palette.bg;
    ctx.fillRect(rx + 2, ry + 1, w - 4, h - 2);
    ctx.fillRect(rx + 1, ry + 2, w - 2, h - 4);

    // 2px crisp pixel border with 1px chamfered corners
    ctx.fillStyle = palette.border;
    ctx.fillRect(rx + 2, ry, w - 4, 2);
    ctx.fillRect(rx + 2, ry + h - 2, w - 4, 2);
    ctx.fillRect(rx, ry + 2, 2, h - 4);
    ctx.fillRect(rx + w - 2, ry + 2, 2, h - 4);
    ctx.fillRect(rx + 1, ry + 1, 1, 1);
    ctx.fillRect(rx + w - 2, ry + 1, 1, 1);
    ctx.fillRect(rx + 1, ry + h - 2, 1, 1);
    ctx.fillRect(rx + w - 2, ry + h - 2, 1, 1);

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rx + padX, ry + Math.round(h / 2) + 0.5);

    return w;
  } finally {
    ctx.restore();
  }
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontWeight: string,
  fontFamily: string
) {
  let size = startSize;
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  }
  ctx.fillText(text, Math.round(x), Math.round(y), maxWidth);
}

function drawCoverPixelImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | HTMLCanvasElement | null,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoneBadge: string
) {
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    const isValidImage =
      image instanceof HTMLImageElement
        ? image.complete && image.naturalWidth > 0 && image.naturalHeight > 0
        : Boolean(image && image.width > 0 && image.height > 0);
    const srcW = image instanceof HTMLImageElement ? image.naturalWidth : image?.width ?? 0;
    const srcH = image instanceof HTMLImageElement ? image.naturalHeight : image?.height ?? 0;
    if (image && isValidImage && srcW > 0 && srcH > 0) {
      const srcAspect = srcW / srcH;
      const dstAspect = dw / dh;

      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;

      if (srcAspect > dstAspect) {
        sw = Math.max(1, Math.min(srcW, Math.round(srcH * dstAspect)));
        sx = Math.max(0, Math.round((srcW - sw) / 2));
      } else if (srcAspect < dstAspect) {
        sh = Math.max(1, Math.min(srcH, Math.round(srcW / dstAspect)));
        sy = Math.max(0, Math.round((srcH - sh) / 2));
      }

      ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
    } else {
      // Cozy pixel scenic fallback if snapshotDataUrl is null
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(dx, dy, dw, dh);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(dx, dy, dw, Math.round(dh * 0.56));
      ctx.fillStyle = '#4338ca';
      ctx.fillRect(dx, dy + Math.round(dh * 0.36), dw, Math.round(dh * 0.2));
      // Pixel stars
      ctx.fillStyle = '#fef08a';
      const stars = [
        [42, 34], [116, 62], [210, 28], [320, 48],
        [440, 32], [536, 58], [612, 30], [164, 92], [492, 86],
      ];
      for (const [sx, sy] of stars) {
        ctx.fillRect(dx + sx, dy + sy, 4, 4);
      }
      // Pixel moon
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(dx + 556, dy + 36, 28, 28);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(dx + 572, dy + 40, 14, 16);
      // Rolling pixel hills
      ctx.fillStyle = '#15803d';
      ctx.fillRect(dx, dy + Math.round(dh * 0.56), dw, Math.round(dh * 0.44));
      ctx.fillStyle = '#166534';
      ctx.fillRect(dx, dy + Math.round(dh * 0.72), dw, Math.round(dh * 0.28));

      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 20px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(`${zoneBadge} · 等待快门留念`, dx + dw / 2, dy + dh / 2);
    }
  } finally {
    ctx.restore();
  }
}

function drawStampSeal(
  ctx: CanvasRenderingContext2D,
  stamp: PhotoStampId,
  frame: PhotoFrameId,
  cx: number,
  cy: number,
  compact = false
) {
  if (stamp === 'none') return;

  const isDark = frame === 'cyber' || frame === 'retro';
  const r = compact ? 24 : 30;
  const x0 = Math.round(cx - r);
  const y0 = Math.round(cy - r);
  const size = r * 2;

  // Crisp octagonal pixel stamp border (no blur)
  let sealBg = '#fff8eb';
  let sealBorder = '#c2410c';
  let sealInner = '#fed7aa';

  if (frame === 'sakura') {
    sealBg = '#fff0f7';
    sealBorder = '#db2777';
    sealInner = '#fbcfe8';
  } else if (frame === 'cyber') {
    sealBg = '#0f172a';
    sealBorder = '#00f5ff';
    sealInner = '#ff2a85';
  } else if (frame === 'retro') {
    sealBg = '#292018';
    sealBorder = '#f59e0b';
    sealInner = '#78350f';
  }

  // Octagonal fill
  ctx.fillStyle = sealBg;
  ctx.fillRect(x0 + 6, y0 + 2, size - 12, size - 4);
  ctx.fillRect(x0 + 2, y0 + 6, size - 4, size - 12);

  // Outer pixel frame edges
  ctx.fillStyle = sealBorder;
  ctx.fillRect(x0 + 6, y0, size - 12, 3);
  ctx.fillRect(x0 + 6, y0 + size - 3, size - 12, 3);
  ctx.fillRect(x0, y0 + 6, 3, size - 12);
  ctx.fillRect(x0 + size - 3, y0 + 6, 3, size - 12);
  // Corner notches
  ctx.fillRect(x0 + 3, y0 + 3, 3, 3);
  ctx.fillRect(x0 + size - 6, y0 + 3, 3, 3);
  ctx.fillRect(x0 + 3, y0 + size - 6, 3, 3);
  ctx.fillRect(x0 + size - 6, y0 + size - 6, 3, 3);

  // Inner dashed corner accents
  ctx.fillStyle = sealInner;
  ctx.fillRect(x0 + 8, y0 + 5, size - 16, 2);
  ctx.fillRect(x0 + 8, y0 + size - 7, size - 16, 2);

  const pxSize = compact ? 3 : 4;
  const spriteW = 11 * pxSize;
  const spriteH = 10 * pxSize;
  const sx = Math.round(cx - spriteW / 2);
  const sy = Math.round(cy - spriteH / 2);

  if (stamp === 'paw') {
    drawPixelMatrix(
      ctx,
      SPRITE_PAW,
      {
        X: isDark ? '#fbbf24' : '#7c2d12',
        O: isDark ? '#fb7185' : '#f97316',
      },
      sx,
      sy,
      pxSize
    );
  } else if (stamp === 'star') {
    drawPixelMatrix(
      ctx,
      SPRITE_STAR,
      {
        X: isDark ? '#f59e0b' : '#b45309',
        O: '#fef08a',
        Y: isDark ? '#38bdf8' : '#fbbf24',
      },
      sx,
      sy,
      pxSize
    );
  } else if (stamp === 'heart') {
    drawPixelMatrix(
      ctx,
      SPRITE_HEART,
      {
        X: isDark ? '#fb7185' : '#9f1239',
        O: '#f43f5e',
        W: '#ffe4e6',
      },
      sx,
      sy,
      pxSize
    );
  } else if (stamp === 'sakura') {
    drawPixelMatrix(
      ctx,
      SPRITE_SAKURA,
      {
        X: isDark ? '#f472b6' : '#be185d',
        O: '#fbcfe8',
        Y: '#fde047',
      },
      sx,
      sy,
      pxSize
    );
  } else if (stamp === 'honey') {
    drawPixelMatrix(
      ctx,
      SPRITE_HONEY,
      {
        X: isDark ? '#fbbf24' : '#78350f',
        W: '#fef3c7',
        Y: '#facc15',
        O: isDark ? '#f59e0b' : '#d97706',
      },
      sx,
      sy,
      pxSize
    );
  } else if (stamp === 'fox') {
    drawPixelMatrix(
      ctx,
      SPRITE_FOX,
      {
        X: isDark ? '#fdba74' : '#7c2d12',
        O: '#f97316',
        W: '#fff7ed',
        E: '#1c1917',
        N: '#292524',
      },
      sx,
      sy,
      pxSize
    );
  }
}

function drawPostcardPostmark(
  ctx: CanvasRenderingContext2D,
  frame: PhotoFrameId,
  zoneBadge: string,
  dates: ReturnType<typeof formatPhotoDates>,
  photoX: number,
  photoY: number,
  photoW: number,
  photoH: number
) {
  const townName = EDITION.isPureGame ? '福瑞小镇' : '东东小镇';
  const topLine = `POSTMARK · ${dates.display}`;
  const normalizedZone = zoneBadge.trim();
  const bottomLine =
    !normalizedZone || normalizedZone === townName
      ? townName
      : normalizedZone.startsWith(`${townName} ·`) || normalizedZone.startsWith(`${townName}·`)
        ? normalizedZone
        : `${townName} · ${normalizedZone}`;

  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;

    ctx.font = 'bold 11px "JetBrains Mono", Consolas, monospace';
    const topW = Math.ceil(ctx.measureText(topLine).width);
    ctx.font = 'bold 12px "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace';
    const bottomW = Math.ceil(ctx.measureText(bottomLine).width);

    const boxW = Math.min(252, Math.max(152, Math.max(topW, bottomW) + 22));
    const boxH = 40;
    const x = Math.round(photoX + 12);
    const y = Math.round(photoY + photoH - boxH - 12);

    // Frame-coordinated crisp pixel ink palette (zero shadowBlur!)
    let bgFill = 'rgba(255, 248, 235, 0.92)';
    let outerBorder = '#7c2d12';
    let innerDash = '#d97706';
    let topTextColor = '#9a3412';
    let bottomTextColor = '#3b210e';
    let waveColor = '#b45309';

    if (frame === 'sakura') {
      bgFill = 'rgba(255, 241, 246, 0.92)';
      outerBorder = '#be185d';
      innerDash = '#f472b6';
      topTextColor = '#db2777';
      bottomTextColor = '#831843';
      waveColor = '#db2777';
    } else if (frame === 'cyber') {
      bgFill = 'rgba(9, 13, 31, 0.9)';
      outerBorder = '#00f5ff';
      innerDash = '#ff2a85';
      topTextColor = '#00f5ff';
      bottomTextColor = '#f8fafc';
      waveColor = '#ff2a85';
    } else if (frame === 'retro') {
      bgFill = 'rgba(26, 20, 16, 0.9)';
      outerBorder = '#f59e0b';
      innerDash = '#b45309';
      topTextColor = '#fbbf24';
      bottomTextColor = '#fef3c7';
      waveColor = '#f59e0b';
    }

    // Crisp 2px pixel offset backing (no blur)
    ctx.fillStyle = 'rgba(15, 10, 8, 0.35)';
    ctx.fillRect(x + 2, y + 2, boxW, boxH);

    // Postmark paper backing
    ctx.fillStyle = bgFill;
    ctx.fillRect(x, y, boxW, boxH);

    // 2px outer pixel border with chamfered pixel corners
    ctx.fillStyle = outerBorder;
    ctx.fillRect(x + 2, y, boxW - 4, 2);
    ctx.fillRect(x + 2, y + boxH - 2, boxW - 4, 2);
    ctx.fillRect(x, y + 2, 2, boxH - 4);
    ctx.fillRect(x + boxW - 2, y + 2, 2, boxH - 4);
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillRect(x + boxW - 2, y + 1, 1, 1);
    ctx.fillRect(x + 1, y + boxH - 2, 1, 1);
    ctx.fillRect(x + boxW - 2, y + boxH - 2, 1, 1);

    // Inner dashed pixel border
    ctx.fillStyle = innerDash;
    for (let dx = x + 5; dx < x + boxW - 5; dx += 6) {
      ctx.fillRect(dx, y + 4, 3, 1);
      ctx.fillRect(dx, y + boxH - 5, 3, 1);
    }
    // Divider hairline
    ctx.fillRect(x + 8, y + 19, boxW - 16, 1);

    // Crisp 2-line pixel typography
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = topTextColor;
    ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(topLine, x + 9, y + 7, boxW - 18);

    ctx.fillStyle = bottomTextColor;
    ctx.font = 'bold 12px "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace';
    ctx.fillText(bottomLine, x + 9, y + 22, boxW - 18);

    // Crisp stepped pixel cancellation waves to the right of the postmark
    const waveStartX = x + boxW + 4;
    for (let row = 0; row < 3; row++) {
      const wy = y + 9 + row * 10;
      for (let step = 0; step < 5; step++) {
        const wx = waveStartX + step * 6;
        const offsetY = step % 2 === 0 ? 0 : 2;
        ctx.fillStyle = 'rgba(15, 10, 8, 0.35)';
        ctx.fillRect(wx + 1, wy + offsetY + 1, 4, 2);
        ctx.fillStyle = waveColor;
        ctx.fillRect(wx, wy + offsetY, 4, 2);
      }
    }
  } finally {
    ctx.restore();
  }
}

function renderFramedPolaroid({
  ctx,
  image,
  frame,
  stamp,
  season,
  caption,
  zoneBadge,
  characterName,
  petName,
  dates,
  character,
  studioPose = 'none',
  coStars = [],
  animTimeMs = 0,
  showPostmark = true,
}: RenderFrameParams) {
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const photoX = Math.round((CANVAS_W - PHOTO_W) / 2); // 44
  const photoY = frame === 'retro' ? 36 : 30;
  const trimmedCaption = clampCaption(caption).trim();
  const displayCaption = trimmedCaption || `在${zoneBadge}的像素瞬间`;

  if (frame === 'polaroid') {
    // 1. Warm cream hand-journal cardstock
    ctx.fillStyle = '#faf3e3';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle pixel paper grain dots
    ctx.fillStyle = '#efe2c6';
    for (let y = 10; y < CANVAS_H - 10; y += 18) {
      for (let x = 10; x < CANVAS_W - 10; x += 22) {
        if ((x + y) % 4 === 0) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Double pixel outer border (Stardew wood & warm gold trim)
    ctx.fillStyle = '#593318';
    ctx.fillRect(0, 0, CANVAS_W, 5);
    ctx.fillRect(0, CANVAS_H - 5, CANVAS_W, 5);
    ctx.fillRect(0, 0, 5, CANVAS_H);
    ctx.fillRect(CANVAS_W - 5, 0, 5, CANVAS_H);

    ctx.fillStyle = '#d9b47a';
    ctx.fillRect(9, 9, CANVAS_W - 18, 2);
    ctx.fillRect(9, CANVAS_H - 11, CANVAS_W - 18, 2);
    ctx.fillRect(9, 9, 2, CANVAS_H - 18);
    ctx.fillRect(CANVAS_W - 11, 9, 2, CANVAS_H - 18);

    // Subtle paw-print watermark in bottom-right chin
    drawPixelMatrix(
      ctx,
      SPRITE_PAW,
      { X: '#eadbc0', O: '#f1e4cb' },
      CANVAS_W - 164,
      432,
      6
    );

    // Photo matte & recess frame
    ctx.fillStyle = '#593318';
    ctx.fillRect(photoX - 4, photoY - 4, PHOTO_W + 8, PHOTO_H + 8);
    ctx.fillStyle = '#e7d5b5';
    ctx.fillRect(photoX - 2, photoY - 2, PHOTO_W + 4, PHOTO_H + 4);

    drawCoverPixelImage(ctx, image, photoX, photoY, PHOTO_W, PHOTO_H, zoneBadge);

    // Pixel washi-tape corners on top-left & top-right of photo
    const drawTape = (tx: number, ty: number) => {
      ctx.fillStyle = '#e8c468';
      ctx.fillRect(tx, ty, 52, 12);
      ctx.fillStyle = '#f8e1a0';
      ctx.fillRect(tx + 2, ty + 2, 48, 4);
      ctx.fillStyle = '#b9893d';
      ctx.fillRect(tx, ty + 12, 52, 2);
      // Jagged tape ends
      ctx.fillStyle = '#faf3e3';
      ctx.fillRect(tx, ty + 4, 2, 4);
      ctx.fillRect(tx + 50, ty + 4, 2, 4);
    };
    drawTape(photoX - 10, photoY - 8);
    drawTape(photoX + PHOTO_W - 42, photoY - 8);

    // Bottom journal caption & metadata
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#3d2210';
    drawFittedText(
      ctx,
      displayCaption,
      photoX + 2,
      424,
      540,
      22,
      15,
      '700',
      '"KaiTi", "STKaiti", "PingFang SC", "Microsoft YaHei", serif'
    );

    // Dotted pixel journal line
    ctx.fillStyle = '#d4b483';
    for (let x = photoX + 2; x < photoX + 545; x += 8) {
      ctx.fillRect(x, 456, 4, 2);
    }

    // Zone & live season stamp tag
    const polaroidZoneText = `◆ ${zoneBadge}`;
    ctx.fillStyle = '#7c4a21';
    ctx.font = 'bold 14px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(polaroidZoneText, photoX + 2, 464, 300);
    const polaroidZoneW = Math.min(300, Math.ceil(ctx.measureText(polaroidZoneText).width));
    drawSeasonBadgePill(ctx, season, frame, photoX + 2 + polaroidZoneW + 12, 462, 20);

    ctx.fillStyle = '#9a6b3e';
    ctx.font = '600 13px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(
      `${dates.display}  ·  ${characterName} & ${petName}  ·  ${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}手账`,
      photoX + 2,
      488,
      588
    );

    // Cute pixel stamp on lower-right
    drawStampSeal(ctx, stamp, frame, CANVAS_W - 76, 462);
  } else if (frame === 'sakura') {
    // 2. Soft Sakura Limited Edition Frame
    ctx.fillStyle = '#fff0f6';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Pastel pink inner band
    ctx.fillStyle = '#ffd6e8';
    ctx.fillRect(8, 8, CANVAS_W - 16, CANVAS_H - 16);
    ctx.fillStyle = '#fff7fa';
    ctx.fillRect(16, 16, CANVAS_W - 32, CANVAS_H - 32);

    // Outer deep rose pixel border
    ctx.fillStyle = '#be185d';
    ctx.fillRect(0, 0, CANVAS_W, 4);
    ctx.fillRect(0, CANVAS_H - 4, CANVAS_W, 4);
    ctx.fillRect(0, 0, 4, CANVAS_H);
    ctx.fillRect(CANVAS_W - 4, 0, 4, CANVAS_H);

    // Photo frame
    ctx.fillStyle = '#db2777';
    ctx.fillRect(photoX - 4, photoY - 4, PHOTO_W + 8, PHOTO_H + 8);
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(photoX - 2, photoY - 2, PHOTO_W + 4, PHOTO_H + 4);

    drawCoverPixelImage(ctx, image, photoX, photoY, PHOTO_W, PHOTO_H, zoneBadge);

    // Crisp pixel sakura blossoms at corners
    const sakuraPalette = { X: '#db2777', O: '#f9a8d4', Y: '#fde047' };
    drawPixelMatrix(ctx, SPRITE_SAKURA, sakuraPalette, 14, 14, 3);
    drawPixelMatrix(ctx, SPRITE_SAKURA, sakuraPalette, CANVAS_W - 48, 14, 3);
    drawPixelMatrix(ctx, SPRITE_MINI_SAKURA, sakuraPalette, 16, CANVAS_H - 34, 3);
    drawPixelMatrix(ctx, SPRITE_MINI_SAKURA, sakuraPalette, CANVAS_W - 34, 396, 3);

    // Floating pixel petals along borders
    const petals = [
      [18, 140], [22, 260], [16, 360],
      [CANVAS_W - 24, 120], [CANVAS_W - 20, 230], [CANVAS_W - 26, 330],
      [210, 12], [530, 10],
    ];
    for (const [px, py] of petals) {
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(px, py, 6, 4);
      ctx.fillStyle = '#fbcfe8';
      ctx.fillRect(px + 2, py + 2, 4, 4);
    }

    // Caption & metadata
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#831843';
    drawFittedText(
      ctx,
      displayCaption,
      photoX + 4,
      424,
      540,
      22,
      15,
      '700',
      '"PingFang SC", "Microsoft YaHei", sans-serif'
    );

    // Cute pink heart/dot ribbon divider
    for (let x = photoX + 4; x < photoX + 540; x += 12) {
      ctx.fillStyle = x % 24 === 0 ? '#f472b6' : '#fbcfe8';
      ctx.fillRect(x, 456, 6, 3);
    }

    const sakuraZoneText = `◆ ${zoneBadge}`;
    ctx.fillStyle = '#be185d';
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(sakuraZoneText, photoX + 4, 464, 300);
    const sakuraZoneW = Math.min(300, Math.ceil(ctx.measureText(sakuraZoneText).width));
    drawSeasonBadgePill(ctx, season, frame, photoX + 4 + sakuraZoneW + 12, 462, 20);

    ctx.fillStyle = '#db2777';
    ctx.font = '600 13px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(
      `${dates.display}  ·  ${characterName} & ${petName}  ·  樱花限定纪念`,
      photoX + 4,
      488,
      585
    );

    drawStampSeal(ctx, stamp, frame, CANVAS_W - 76, 462);
  } else if (frame === 'cyber') {
    // 3. Deep Indigo Cyber Hologram Frame
    ctx.fillStyle = '#090d1f';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle pixel horizontal scanlines on frame background
    ctx.fillStyle = '#111938';
    for (let y = 0; y < CANVAS_H; y += 6) {
      ctx.fillRect(0, y, CANVAS_W, 2);
    }

    // Crisp neon outer border (cyan top/left, magenta bottom/right)
    ctx.fillStyle = '#00f5ff';
    ctx.fillRect(0, 0, CANVAS_W, 4);
    ctx.fillRect(0, 0, 4, CANVAS_H);
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(0, CANVAS_H - 4, CANVAS_W, 4);
    ctx.fillRect(CANVAS_W - 4, 0, 4, CANVAS_H);

    // Inner tech frame ticks
    ctx.fillStyle = '#1e2952';
    ctx.fillRect(10, 10, CANVAS_W - 20, CANVAS_H - 20);
    ctx.fillStyle = '#0d142c';
    ctx.fillRect(12, 12, CANVAS_W - 24, CANVAS_H - 24);

    // Top HUD header strip
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(photoX, 15, 8, 8);
    ctx.fillStyle = '#00f5ff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(
      EDITION.isPureGame ? 'REC // FURRYTOWN_CAM-01' : 'REC // DONGDONG_CAM-01',
      photoX + 14,
      13
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`HUD ${dates.hud} // 16-BIT`, photoX + PHOTO_W, 13);

    // Photo border + image
    ctx.fillStyle = '#00f5ff';
    ctx.fillRect(photoX - 2, photoY - 2, PHOTO_W + 4, PHOTO_H + 4);
    drawCoverPixelImage(ctx, image, photoX, photoY, PHOTO_W, PHOTO_H, zoneBadge);

    // Crisp Cyan / Magenta L-brackets around photo corners (layered pixels, zero blur)
    const bLen = 22;
    const bThk = 4;
    // Top-left cyan
    ctx.fillStyle = '#00f5ff';
    ctx.fillRect(photoX - 6, photoY - 6, bLen, bThk);
    ctx.fillRect(photoX - 6, photoY - 6, bThk, bLen);
    // Top-right magenta
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(photoX + PHOTO_W + 6 - bLen, photoY - 6, bLen, bThk);
    ctx.fillRect(photoX + PHOTO_W + 6 - bThk, photoY - 6, bThk, bLen);
    // Bottom-left magenta
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(photoX - 6, photoY + PHOTO_H + 6 - bThk, bLen, bThk);
    ctx.fillRect(photoX - 6, photoY + PHOTO_H + 6 - bLen, bThk, bLen);
    // Bottom-right cyan
    ctx.fillStyle = '#00f5ff';
    ctx.fillRect(photoX + PHOTO_W + 6 - bLen, photoY + PHOTO_H + 6 - bThk, bLen, bThk);
    ctx.fillRect(photoX + PHOTO_W + 6 - bThk, photoY + PHOTO_H + 6 - bLen, bThk, bLen);

    // Bottom HUD telemetry & caption
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e0f2fe';
    drawFittedText(
      ctx,
      displayCaption,
      photoX + 2,
      424,
      540,
      21,
      15,
      '700',
      '"JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace'
    );

    // Dual-tone cyber bar
    ctx.fillStyle = '#00f5ff';
    ctx.fillRect(photoX + 2, 456, 140, 3);
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(photoX + 146, 456, 68, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(photoX + 218, 456, 320, 3);

    // Zone tag pill + live season stamp pill
    const cyberLocText = `LOC::${zoneBadge}`;
    ctx.font = 'bold 12px "JetBrains Mono", "Microsoft YaHei", monospace';
    const cyberLocPillW = Math.min(
      250,
      Math.max(150, Math.ceil(ctx.measureText(cyberLocText).width) + 22)
    );
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(photoX + 2, 465, cyberLocPillW, 20);
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(photoX + 2, 465, 4, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(cyberLocText, photoX + 12, 469, cyberLocPillW - 16);

    drawSeasonBadgePill(ctx, season, frame, photoX + 2 + cyberLocPillW + 10, 465, 20);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 12px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(
      `UNIT: ${characterName} + ${petName}  //  TS: ${dates.hud}`,
      photoX + 2,
      492,
      588
    );

    drawStampSeal(ctx, stamp, frame, CANVAS_W - 76, 462);
  } else {
    // 4. Retro 35mm Film Strip Paper
    ctx.fillStyle = '#171412';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Warm dark film rail inner tint
    ctx.fillStyle = '#231e1a';
    ctx.fillRect(6, 30, CANVAS_W - 12, CANVAS_H - 60);

    // Outer subtle brass hairline
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, 0, CANVAS_W, 3);
    ctx.fillRect(0, CANVAS_H - 3, CANVAS_W, 3);
    ctx.fillRect(0, 0, 3, CANVAS_H);
    ctx.fillRect(CANVAS_W - 3, 0, 3, CANVAS_H);

    // Authentic 35mm sprocket holes along top and bottom
    const holeW = 28;
    const holeH = 16;
    const holeStep = 50;
    const startX = 22;
    for (let x = startX; x < CANVAS_W - 22; x += holeStep) {
      // Top sprocket
      ctx.fillStyle = '#0a0807';
      ctx.fillRect(x - 1, 7, holeW + 2, holeH + 2);
      ctx.fillStyle = '#e7dfd3';
      ctx.fillRect(x + 2, 8, holeW - 4, holeH);
      ctx.fillRect(x, 10, holeW, holeH - 4);
      ctx.fillStyle = '#c9bba8';
      ctx.fillRect(x + 2, 8, holeW - 4, 2);

      // Bottom sprocket
      const by = CANVAS_H - 24;
      ctx.fillStyle = '#0a0807';
      ctx.fillRect(x - 1, by - 1, holeW + 2, holeH + 2);
      ctx.fillStyle = '#e7dfd3';
      ctx.fillRect(x + 2, by, holeW - 4, holeH);
      ctx.fillRect(x, by + 2, holeW, holeH - 4);
      ctx.fillStyle = '#c9bba8';
      ctx.fillRect(x + 2, by, holeW - 4, 2);
    }

    // Film photo recess + golden trim
    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(photoX - 4, photoY - 4, PHOTO_W + 8, PHOTO_H + 8);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(photoX - 2, photoY - 2, PHOTO_W + 4, PHOTO_H + 4);

    drawCoverPixelImage(ctx, image, photoX, photoY, PHOTO_W, PHOTO_H, zoneBadge);

    // Classic 90s quartz golden date stamp in bottom-right corner of the photo
    const retroStampText = dates.retro;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 18px "JetBrains Mono", Consolas, monospace';
    // Crisp 1px pixel backing (zero blur)
    ctx.fillStyle = '#431407';
    ctx.fillText(retroStampText, photoX + PHOTO_W - 13, photoY + PHOTO_H - 9);
    ctx.fillStyle = '#fb923c';
    ctx.fillText(retroStampText, photoX + PHOTO_W - 14, photoY + PHOTO_H - 10);

    // Side golden film edge code
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#d97706';
    ctx.font = 'bold 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('12A', 12, 42);
    ctx.fillText('400', 12, 396);
    ctx.fillText(EDITION.isPureGame ? 'FT' : 'DD', CANVAS_W - 30, 42);
    ctx.fillText('35M', CANVAS_W - 34, 396);

    // Bottom film caption strip (y: 420..490, safely above bottom sprockets at y=495)
    ctx.fillStyle = '#fef3c7';
    drawFittedText(
      ctx,
      displayCaption,
      photoX + 2,
      421,
      580,
      19,
      14,
      '700',
      '"PingFang SC", "Microsoft YaHei", serif'
    );

    ctx.fillStyle = '#78350f';
    ctx.fillRect(photoX + 2, 446, 580, 2);

    const retroSeasonW = drawSeasonBadgePill(ctx, season, frame, photoX + 2, 451, 19);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 13px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(
      `${zoneBadge}  ·  ${dates.display}`,
      photoX + 2 + retroSeasonW + 10,
      454,
      Math.max(180, 580 - retroSeasonW - 10)
    );

    ctx.fillStyle = '#f59e0b';
    ctx.font = '600 11px "JetBrains Mono", "Microsoft YaHei", monospace';
    ctx.fillText(
      `${EDITION.isPureGame ? 'FURRYTOWN FILM 400' : 'DONGDONG FILM 400'}  ·  ${characterName} & ${petName}`,
      photoX + 2,
      476,
      580
    );

    drawStampSeal(ctx, stamp, frame, CANVAS_W - 74, 456, true);
  }

  // Optional HD True 8-Frame Pose Foreground & Friend Co-Star Group Photo Overlay (clipped cleanly inside photo viewport!)
  if (character && (studioPose !== 'none' || coStars.length > 0)) {
    const activePose: Exclude<PhotoStudioPoseId, 'none'> =
      studioPose === 'none' ? 'cheer_joy' : studioPose;
    const isSeated = activePose === 'sit_a' || activePose === 'hold_item';
    const castCount = 1 + coStars.length;
    const scale = castCount >= 3 ? 2.15 : 2.35;
    const footY = photoY + PHOTO_H - 12;
    const centerX = photoX + PHOTO_W - (castCount === 1 ? 102 : castCount === 2 ? 148 : 196);
    const spacing = castCount >= 3 ? 92 : 102;

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(photoX, photoY, PHOTO_W, PHOTO_H);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;

      // Subtle wooden pixel park bench behind seated / tea-drinking cast so nobody floats!
      if (isSeated) {
        const benchW = castCount * spacing + 22;
        const benchX = Math.round(centerX - benchW / 2);
        const benchY = footY - 30;
        ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
        ctx.fillRect(benchX - 4, footY - 5, benchW + 8, 6);
        ctx.fillStyle = '#3b1e0a';
        ctx.fillRect(benchX, benchY, benchW, 10);
        ctx.fillStyle = '#9a6338';
        ctx.fillRect(benchX + 2, benchY + 2, benchW - 4, 6);
        ctx.fillStyle = '#5c341d';
        ctx.fillRect(benchX + 8, benchY + 10, 7, 20);
        ctx.fillRect(benchX + benchW - 15, benchY + 10, 7, 20);
      }

      const drawStudioActor = (
        x: number,
        facing: 'left' | 'right',
        spriteId: string,
        actionId: string,
        cfg?: CharacterConfig,
        phaseShiftMs = 0
      ) => {
        const t = animTimeMs + phaseShiftMs;
        let drew = false;
        if (activePose !== 'idle') {
          drew = drawNb3ActionPose(ctx, actionId, activePose as Nb3ActionPose, x, footY, {
            facing,
            scale,
            drawShadow: !isSeated,
            timeMs: t,
            breathe: activePose !== 'dance_b',
            characterConfig: cfg,
          });
        }
        if (!drew) {
          drew = drawNb3Sprite(ctx, spriteId, x, footY, {
            facing,
            moving: false,
            timeMs: t,
            scale,
            drawShadow: !isSeated,
            entityKey: `photo_${spriteId}`,
            characterConfig: cfg,
          });
        }
        if (!drew && cfg) {
          ctx.save();
          try {
            ctx.translate(Math.round(x), Math.round(footY));
            ctx.scale(scale, scale);
            ctx.imageSmoothingEnabled = false;
            drawWorldCharacter(ctx, 0, 0, cfg, facing, false, t);
          } finally {
            ctx.restore();
          }
        }
      };

      // Position cast cleanly side-by-side facing gently inward toward center
      const slots: number[] =
        castCount === 1
          ? [centerX]
          : castCount === 2
            ? [centerX - spacing * 0.5, centerX + spacing * 0.5]
            : [centerX - spacing, centerX, centerX + spacing];

      // Draw player in center/left slot
      const playerSlotIdx = castCount === 3 ? 1 : 0;
      const playerSpriteId = resolvePlayerNb3SpriteId(character);
      const playerActionId = resolvePlayerNb3ActionId(character);
      drawStudioActor(
        slots[playerSlotIdx]!,
        castCount === 1 ? 'right' : 'right',
        playerSpriteId,
        playerActionId,
        character,
        0
      );

      // Draw invited friend co-stars in remaining slots!
      let coSlotPtr = 0;
      for (let i = 0; i < coStars.length; i++) {
        if (coSlotPtr === playerSlotIdx) coSlotPtr++;
        const friendSp = coStars[i]!;
        const meta = PHOTO_COSTAR_OPTIONS.find((c) => c.species === friendSp);
        if (!meta) continue;
        const sx = slots[coSlotPtr] ?? centerX;
        const facing: 'left' | 'right' = sx > slots[playerSlotIdx]! ? 'left' : 'right';
        drawStudioActor(sx, facing, meta.townSpriteId, meta.townSpriteId, undefined, (i + 1) * 180);
        coSlotPtr++;
      }
    } finally {
      ctx.restore();
    }
  }

  // Optional crisp pixel postcard date + location postmark inside photo viewport (zero shadowBlur)
  if (showPostmark) {
    drawPostcardPostmark(ctx, frame, zoneBadge, dates, photoX, photoY, PHOTO_W, PHOTO_H);
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Main Component
// ============================================================================

export function PixelPhotoStudioModal({
  open,
  snapshotDataUrl,
  backdrop,
  zoneLabel,
  character,
  pet,
  onClose,
}: PixelPhotoStudioModalProps) {
  const { cleanName: cleanZoneName, badgeText: zoneBadge } = useMemo(
    () => resolveZoneDisplay(zoneLabel),
    [zoneLabel]
  );

  const charName = character.nickname?.trim() || '小镇旅人';
  const petName = pet.name?.trim() || '小伙伴';

  const defaultCaption = useMemo(
    () => clampCaption(`在${cleanZoneName}和${petName}散步中`),
    [cleanZoneName, petName]
  );
  const defaultCaptionRef = useRef<string>(defaultCaption);
  defaultCaptionRef.current = defaultCaption;

  const quickCaptions = useMemo<readonly { text: string; icon: PixelUiIconName }[]>(
    () => [
      { text: clampCaption(`在${cleanZoneName}和${petName}散步中`), icon: 'paw' },
      { text: clampCaption(`今天的${cleanZoneName}超治愈`), icon: 'sparkle' },
      { text: clampCaption(`${charName}与${petName}到此一游`), icon: 'map' },
      {
        text: clampCaption(`${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}慢时光留念`),
        icon: 'spring',
      },
    ],
    [cleanZoneName, charName, petName]
  );

  const [activeTab, setActiveTab] = useState<'studio' | 'album'>('studio');
  const [frame, setFrame] = useState<PhotoFrameId>('polaroid');
  const [stamp, setStamp] = useState<PhotoStampId>('paw');
  const [showPostmark, setShowPostmark] = useState<boolean>(true);
  const [studioPose, setStudioPose] = useState<PhotoStudioPoseId>('none');
  const [coStars, setCoStars] = useState<CharacterSpecies[]>([]);
  const [poseFrozen, setPoseFrozen] = useState(false);
  const animTimeMsRef = useRef<number>(0);
  const [townSeason, setTownSeason] = useState<TownSeason>(() => loadTownSeason());
  const [caption, setCaption] = useState<string>(defaultCaption);
  const [album, setAlbum] = useState<SavedPhotoItem[]>(() => loadPhotoAlbum());
  const [savedNotice, setSavedNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [isSavedCurrent, setIsSavedCurrent] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<SavedPhotoItem | null>(null);
  const [captureDate, setCaptureDate] = useState<Date>(() => new Date());

  const seasonMeta = useMemo(() => getTownSeasonMeta(townSeason), [townSeason]);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const lightboxBackdropDownRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const lightboxModalRef = useRef<HTMLDivElement | null>(null);
  const studioTabRef = useRef<HTMLButtonElement | null>(null);
  const albumTabRef = useRef<HTMLButtonElement | null>(null);
  const firstCoStarBtnRef = useRef<HTMLButtonElement | null>(null);
  const albumEmptyCtaRef = useRef<HTMLButtonElement | null>(null);
  const albumCardThumbRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lightboxTriggerRef = useRef<HTMLElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const [previewBox, setPreviewBox] = useState<{ width: number; height: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);
  const isOpenRef = useRef<boolean>(open);
  isOpenRef.current = open;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lightboxPhotoRef = useRef<SavedPhotoItem | null>(lightboxPhoto);
  lightboxPhotoRef.current = lightboxPhoto;

  const closeLightbox = useCallback(() => {
    setLightboxPhoto(null);
    const trigger = lightboxTriggerRef.current;
    lightboxTriggerRef.current = null;
    window.requestAnimationFrame(() => {
      if (!mountedRef.current || !isOpenRef.current) return;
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
      const target = trigger && trigger.isConnected ? trigger : (albumTabRef.current ?? modalEl);
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  }, []);
  const closeLightboxRef = useRef(closeLightbox);
  closeLightboxRef.current = closeLightbox;

  const showNotice = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    if (!mountedRef.current || !isOpenRef.current) return;
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setSavedNotice({ text, tone });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      if (!mountedRef.current) return;
      setSavedNotice(null);
    }, 3000);
  }, []);

  // Reset studio state when modal opens
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setSavedNotice(null);
      setShutterFlash(false);
      return;
    }
    backdropDownRef.current = false;
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setSavedNotice(null);
    const latestAlbum = loadPhotoAlbum();
    setAlbum(latestAlbum);
    setTownSeason(loadTownSeason());
    setLightboxPhoto(null);
    setCaptureDate(new Date());
    setCaption(defaultCaptionRef.current);
    setStudioPose('none');
    setCoStars([]);
    setPoseFrozen(false);
    animTimeMsRef.current = 0;
    setIsSavedCurrent(false);
    // Only the outfits visible in this studio can be invited into the shot.
    preloadNb3Sprites([resolvePlayerNb3SpriteId(character), ...PHOTO_COSTAR_OPTIONS.map((c) => c.townSpriteId)]);

    // Trigger post-preload redraws so async sprite sheets paint promptly onto the preview canvas
    const rafId = window.requestAnimationFrame(() => setImageVersion((v) => v + 1));
    const t1 = window.setTimeout(() => setImageVersion((v) => v + 1), 220);
    const t2 = window.setTimeout(() => setImageVersion((v) => v + 1), 650);

    if (snapshotDataUrl) {
      setActiveTab('studio');
      setShutterFlash(true);
      soundEngine.playPhotoShutter();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setShutterFlash(false);
        flashTimerRef.current = null;
      }, 260);
    } else if (latestAlbum.length > 0) {
      setShutterFlash(false);
      setActiveTab('album');
    } else {
      setShutterFlash(false);
      setActiveTab('studio');
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [open, snapshotDataUrl]);

  // Measure preview stage cleanly with ResizeObserver (avoids container-query 0px collapse!)
  useEffect(() => {
    if (!open || activeTab !== 'studio') return;
    const el = previewStageRef.current;
    if (!el) return;
    const aspect = CANVAS_W / CANVAS_H;

    const updateSize = () => {
      const sw = el.clientWidth;
      const sh = el.clientHeight;
      if (sw < 40 || sh < 40) return;
      let w = sw;
      let h = w / aspect;
      if (h > sh) {
        h = sh;
        w = h * aspect;
      }
      const nextW = Math.max(120, Math.floor(w));
      const nextH = Math.max(82, Math.floor(h));
      setPreviewBox((prev) =>
        prev && prev.width === nextW && prev.height === nextH
          ? prev
          : { width: nextW, height: nextH }
      );
    };

    updateSize();
    const rafId = window.requestAnimationFrame(updateSize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [open, activeTab]);

  // Keep live season stamp & album synced if season or save slot changes elsewhere
  useEffect(() => {
    if (!open) return;
    const syncSeason = () => {
      setTownSeason(loadTownSeason());
    };
    const onSaveSlotChanged = () => {
      backdropDownRef.current = false;
      lightboxBackdropDownRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      setAlbum(loadPhotoAlbum());
      setTownSeason(loadTownSeason());
      setLightboxPhoto(null);
      setIsSavedCurrent(false);
      setSavedNotice(null);
      const nextPetName = loadOrCreatePet().name?.trim() || '小伙伴';
      setCaption(clampCaption(`在${cleanZoneName}和${nextPetName}散步中`));
      setStudioPose('none');
      setCoStars([]);
      setPoseFrozen(false);
      animTimeMsRef.current = 0;
      if (snapshotDataUrl) {
        onClose();
      }
    };
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener('storage', syncSeason);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener('storage', syncSeason);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [open, cleanZoneName, snapshotDataUrl, onClose]);

  // Reset lightbox backdrop pointer guard whenever the lightbox or studio closes
  useEffect(() => {
    if (!open || !lightboxPhoto) {
      lightboxBackdropDownRef.current = false;
    }
  }, [open, lightboxPhoto]);

  // Decode snapshotDataUrl into an HTMLImageElement whenever it changes
  useEffect(() => {
    if (!open) {
      loadedImageRef.current = null;
      return;
    }
    if (!snapshotDataUrl) {
      loadedImageRef.current = null;
      setImageVersion((v) => v + 1);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current =
        img.complete && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null;
      setImageVersion((v) => v + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      loadedImageRef.current = null;
      setImageVersion((v) => v + 1);
    };
    img.src = snapshotDataUrl;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      img.src = '';
    };
  }, [open, snapshotDataUrl]);

  const staged = open && (studioPose !== 'none' || coStars.length > 0);
  const [poseImage, setPoseImage] = useState<HTMLCanvasElement | undefined>(undefined);

  // Allocate & release dedicated offscreen pose backdrop canvas VRAM safely under React 18 StrictMode
  useEffect(() => {
    const next = open && staged && backdrop ? backdrop([character.species, ...coStars]) : undefined;
    setPoseImage(next);
    return () => {
      if (next) {
        next.width = 0;
        next.height = 0;
      }
    };
  }, [open, staged, backdrop, character.species, coStars]);
  // Re-composite the 760x520 Polaroid canvas whenever options or snapshot change
  const formattedDates = useMemo(() => formatPhotoDates(captureDate), [captureDate]);

  const redrawPolaroidCanvas = useCallback(() => {
    if (!open || activeTab !== 'studio') return;
    const canvas = canvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderFramedPolaroid({
      ctx,
      image:
        (poseImage && poseImage.width > 0 && poseImage.height > 0 ? poseImage : null) ??
        loadedImageRef.current,
      frame,
      stamp,
      season: townSeason,
      caption,
      zoneBadge,
      characterName: charName,
      petName,
      dates: formattedDates,
      character,
      studioPose,
      coStars,
      animTimeMs: animTimeMsRef.current,
      showPostmark,
    });
  }, [
    open,
    activeTab,
    frame,
    stamp,
    showPostmark,
    townSeason,
    caption,
    zoneBadge,
    charName,
    petName,
    formattedDates,
    poseImage,
    character,
    studioPose,
    coStars,
  ]);

  const redrawPolaroidCanvasRef = useRef(redrawPolaroidCanvas);
  redrawPolaroidCanvasRef.current = redrawPolaroidCanvas;

  // Immediate redraw whenever pose / scene / co-star / frame / stamp / caption / loaded image changes
  useEffect(() => {
    redrawPolaroidCanvas();
  }, [redrawPolaroidCanvas, imageVersion]);

  // Smoothly animate live 8-frame studio poses at ~12Hz directly onto canvas without React re-renders,
  // paused cleanly when document.hidden, lightboxPhoto is open, occluded by an external dialog, poseFrozen, or reduced motion is enabled
  useEffect(() => {
    if (
      !open ||
      activeTab !== 'studio' ||
      lightboxPhoto !== null ||
      (studioPose === 'none' && coStars.length === 0) ||
      poseFrozen
    ) {
      return;
    }

    let raf = 0;
    let disposed = false;
    let lastDrawMs = -Infinity;
    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current ?? dialogRootRef.current);
    let occluded = isOccluded();

    const tick = (t: number) => {
      if (
        disposed ||
        occluded ||
        (typeof document !== 'undefined' && document.hidden) ||
        isPixelcoreReducedMotion()
      ) {
        raf = 0;
        return;
      }
      animTimeMsRef.current = t;
      if (t - lastDrawMs >= 80) {
        lastDrawMs = t;
        redrawPolaroidCanvasRef.current();
      }
      raf = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || occluded || raf !== 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (isPixelcoreReducedMotion()) return;
      lastDrawMs = -Infinity;
      raf = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (raf !== 0) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onReducedMotionChange = (ev?: MediaQueryListEvent) => {
      if (disposed) return;
      if (ev?.matches || isPixelcoreReducedMotion()) {
        stopLoop();
        animTimeMsRef.current = 0;
        redrawPolaroidCanvasRef.current();
      } else {
        startLoop();
      }
    };

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onReducedMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onReducedMotionChange);
      }
    }

    const unsubDialogs = subscribeVisibleDialogs(() => {
      if (disposed) return;
      const nextOccluded = isOccluded();
      if (nextOccluded === occluded) return;
      occluded = nextOccluded;
      if (occluded) {
        stopLoop();
      } else {
        startLoop();
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (isPixelcoreReducedMotion()) {
      animTimeMsRef.current = 0;
      redrawPolaroidCanvasRef.current();
    } else {
      startLoop();
    }

    return () => {
      disposed = true;
      unsubDialogs();
      stopLoop();
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onReducedMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onReducedMotionChange);
        }
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [open, activeTab, lightboxPhoto, studioPose, coStars.length, poseFrozen]);

  // Topmost-dialog guarded, native-fullscreen-first, input-first ESC dismissal: yield to native fullscreen, blur focused input first, then close lightbox, then exit modal fullscreen, then modal
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const activeDialog = lightboxPhotoRef.current
        ? (lightboxModalRef.current ?? modalRef.current)
        : (modalRef.current ?? dialogRootRef.current);
      if (!isElementTopmostDialog(activeDialog)) return;
      if (e.key !== 'Escape' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable)
      ) {
        e.preventDefault();
        e.stopPropagation();
        activeEl.blur();
        return;
      }
      if (lightboxPhotoRef.current) {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        closeLightboxRef.current();
        return;
      }
      const modalEl = modalRef.current;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalEl.removeAttribute('data-px-fullscreen');
        const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Cleanup timers on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, []);

  const handleSaveToAlbum = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const compressedDataUrl = encodeCompressedThumbnail(canvas, 1, 0.82);
    if (!compressedDataUrl) {
      soundEngine.playHurt();
      showNotice('当前照片画面无法编码保存，请稍后重试', 'err');
      return;
    }
    const newItem: SavedPhotoItem = {
      id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      imageDataUrl: compressedDataUrl,
      zoneLabel: cleanZoneName,
      caption: clampCaption(caption).trim() || `在${cleanZoneName}的像素瞬间`,
      frame,
      stamp,
      season: townSeason,
      dateLabel: formattedDates.display,
      createdAt: Date.now(),
      characterName: charName,
      petName,
    };

    const currentAlbum = loadPhotoAlbum();
    const { savedList, trimmedOld, ok } = persistPhotoAlbum(
      [newItem, ...currentAlbum],
      canvas
    );

    if (ok) {
      soundEngine.playSecretUnlock();
      setAlbum(savedList);
      setIsSavedCurrent(true);
      window.dispatchEvent(new Event('dongdong:photo-album-changed'));
      window.dispatchEvent(new Event('dongdong:achievement-check'));
      if (trimmedOld > 0) {
        showNotice(`已保存至相册！（存储空间紧凑，已自动清理 ${trimmedOld} 张最早照片）`);
      } else {
        showNotice(`已保存至小镇相册（${savedList.length}/${MAX_ALBUM_PHOTOS}）`);
      }
    } else {
      soundEngine.playHurt();
      showNotice('浏览器本地存储空间不足，请先清理几张旧照片或直接下载 PNG', 'err');
    }
  }, [
    caption,
    charName,
    cleanZoneName,
    formattedDates.display,
    frame,
    petName,
    showNotice,
    stamp,
    townSeason,
    zoneBadge,
  ]);

  const handleDownloadCurrentPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
      soundEngine.playHurt();
      showNotice('高清 PNG 导出失败，请稍后重试', 'err');
      return;
    }
    try {
      const pngUrl = canvas.toDataURL('image/png');
      if (!pngUrl.startsWith('data:image/png')) {
        soundEngine.playHurt();
        showNotice('高清 PNG 导出失败，请稍后重试', 'err');
        return;
      }
      soundEngine.playHeal();
      triggerPngDownload(
        pngUrl,
        `${EDITION.isPureGame ? 'furry-town' : 'dongdong-town'}-${frame}-${formattedDates.fileStamp}.png`
      );
      showNotice('高清 760×520 PNG 已开始下载');
    } catch {
      soundEngine.playHurt();
      showNotice('高清 PNG 导出失败，请稍后重试', 'err');
    }
  }, [formattedDates.fileStamp, frame, showNotice]);

  const handleDeletePhoto = useCallback(
    (id: string) => {
      soundEngine.playClick();
      const currentAlbum = loadPhotoAlbum();
      const prevIdx = currentAlbum.findIndex((p) => p.id === id);
      const next = currentAlbum.filter((p) => p.id !== id);
      const { savedList, ok } = persistPhotoAlbum(next);
      setAlbum(savedList);
      if (!ok) {
        soundEngine.playHurt();
        showNotice('删除失败：本地存储写入受限，请稍后重试', 'err');
        return;
      }
      window.dispatchEvent(new Event('dongdong:photo-album-changed'));
      if (lightboxPhotoRef.current?.id === id) {
        lightboxTriggerRef.current = null;
        setLightboxPhoto(null);
      }
      showNotice('已从相册移除该照片');
      const nextTarget =
        prevIdx >= 0 ? (savedList[prevIdx] ?? savedList[prevIdx - 1] ?? null) : (savedList[0] ?? null);
      window.requestAnimationFrame(() => {
        if (!mountedRef.current || !isOpenRef.current) return;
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
        const targetBtn = nextTarget ? albumCardThumbRefs.current[nextTarget.id] : null;
        const target =
          targetBtn && targetBtn.isConnected
            ? targetBtn
            : albumEmptyCtaRef.current?.isConnected
              ? albumEmptyCtaRef.current
              : (albumTabRef.current ?? modalEl);
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    },
    [showNotice]
  );

  const handleDownloadSavedPhoto = useCallback(
    async (item: SavedPhotoItem) => {
      const safeDate = (item.dateLabel || 'photo').replace(/[^0-9]/g, '');
      try {
        await downloadDataUrlAsPng(
          item.imageDataUrl,
          `${EDITION.isPureGame ? 'furry-town' : 'dongdong-town'}-${item.frame}-${safeDate || item.id.slice(-6)}.png`
        );
        if (!mountedRef.current || !isOpenRef.current) return;
        soundEngine.playHeal();
        showNotice('相册照片 PNG 已导出');
      } catch {
        if (!mountedRef.current || !isOpenRef.current) return;
        soundEngine.playHurt();
        showNotice('相册照片 PNG 导出失败，请稍后重试', 'err');
      }
    },
    [showNotice]
  );

  if (!open) return null;

  const captionLength = Array.from(caption).length;

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇像素拍立得相册与留念相机' : '东东小镇像素拍立得相册与留念相机'}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal h-[min(95dvh,760px)] max-h-full w-full max-w-5xl outline-none [@media(max-height:480px)]:h-full"
      >
        {/* ==================== Cozy Camera Studio Header (strictly single-line) ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3.5 py-2 sm:px-4 [@media(max-height:480px)]:py-0.5">
          {/* Title */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#462410]">
              <PixelUiIcon name="camera" size={16} />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-base font-black tracking-wide text-[#fff3d1] sm:text-lg">
                像素拍立得
              </h2>
              <span
                className="px-plate hidden shrink-0 !py-0.5 text-xs sm:inline-flex"
                title={`当前地点：${cleanZoneName} · 季节邮戳：${seasonMeta.desc}`}
              >
                <PixelUiIcon name={townSeason} size={12} />
                <span>{seasonMeta.label}</span>
              </span>
            </div>
          </div>

          {/* Close (fullscreen button is auto-injected beside .px-close) */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭拍立得相册"
            >
              <X className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Dedicated Tab Strip directly under header (prevents 375px portrait header clipping) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:py-0.5">
          <div
            role="tablist"
            aria-label="像素拍立得分页切换"
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const order: readonly ('studio' | 'album')[] = ['studio', 'album'];
              const tabs = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              );
              const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
              const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(activeTab);
              let nextIdx: number | null = null;
              if (e.key === 'ArrowRight') {
                nextIdx = (curIdx + 1) % order.length;
              } else if (e.key === 'ArrowLeft') {
                nextIdx = (curIdx - 1 + order.length) % order.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = order.length - 1;
              }
              if (nextIdx === null) return;
              e.preventDefault();
              e.stopPropagation();
              soundEngine.playClick();
              setActiveTab(order[nextIdx]);
              tabs[nextIdx]?.focus({ preventScroll: true });
            }}
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              ref={studioTabRef}
              type="button"
              role="tab"
              id="photo-studio-tab-studio"
              aria-selected={activeTab === 'studio'}
              aria-controls={activeTab === 'studio' ? 'photo-studio-panel-studio' : undefined}
              tabIndex={activeTab === 'studio' ? 0 : -1}
              data-active={activeTab === 'studio'}
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('studio');
              }}
              className="px-tab [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-0.5"
            >
              <PixelUiIcon name="camera" size={14} />
              <span>刚拍的留念</span>
            </button>
            <button
              ref={albumTabRef}
              type="button"
              role="tab"
              id="photo-studio-tab-album"
              aria-selected={activeTab === 'album'}
              aria-controls={activeTab === 'album' ? 'photo-studio-panel-album' : undefined}
              tabIndex={activeTab === 'album' ? 0 : -1}
              data-active={activeTab === 'album'}
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('album');
              }}
              className="px-tab [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-0.5"
            >
              <PixelUiIcon name="decor" size={14} />
              <span className="tabular-nums">
                小镇相册 ({album.length}/{MAX_ALBUM_PHOTOS})
              </span>
            </button>
          </div>
          {activeTab === 'album' && snapshotDataUrl && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveTab('studio');
              }}
              className="px-btn hidden [@media(max-height:480px)]:inline-flex !min-h-[26px] !px-2 !py-0.5 !text-[11px]"
            >
              <PixelUiIcon name="camera" size={13} />
              <span>返回编辑刚拍的照片</span>
            </button>
          )}
        </div>

        {/* Floating Toast Notice */}
        {savedNotice && (
          <div
            role={savedNotice.tone === 'err' ? 'alert' : 'status'}
            aria-live={savedNotice.tone === 'err' ? 'assertive' : 'polite'}
            className={`shrink-0 px-4 py-1.5 border-b-2 text-xs font-black flex items-center justify-between gap-2 ${
              savedNotice.tone === 'err'
                ? 'bg-[#fee2e2] border-[#991b1b] text-[#7f1d1d]'
                : 'bg-[#fef3c7] border-[#2a170b] text-[#3b210e]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <PixelUiIcon name={savedNotice.tone === 'err' ? 'warning' : 'sparkle'} size={14} />
              <span>{savedNotice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setSavedNotice(null);
                window.requestAnimationFrame(() => {
                  const modalEl = modalRef.current;
                  const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                  if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) {
                    return;
                  }
                  const active = document.activeElement;
                  const dropped =
                    !active ||
                    active === document.body ||
                    active === document.documentElement ||
                    !active.isConnected ||
                    (active instanceof HTMLButtonElement && active.disabled);
                  if (!dropped) return;
                  const target =
                    (activeTab === 'album' ? albumTabRef.current : studioTabRef.current) ?? modalEl;
                  if (target && target.isConnected) target.focus({ preventScroll: true });
                });
              }}
              className="px-btn !min-h-0 !px-1.5 !py-0.5 cursor-pointer"
              aria-label="关闭提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ==================== Main Content Area ==================== */}
        <div
          className={
            activeTab === 'studio'
              ? 'flex-1 min-h-0 overflow-y-auto p-2 sm:p-2.5 min-[520px]:overflow-clip md:overflow-clip [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-4'
              : 'flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-5'
          }
        >
          {activeTab === 'studio' ? (
            <div
              id="photo-studio-panel-studio"
              role="tabpanel"
              aria-labelledby="photo-studio-tab-studio"
              className="grid grid-cols-1 min-[520px]:grid-cols-[1.15fr_1fr] md:grid-cols-[1.28fr_1fr] [[data-px-fullscreen=true]_&]:md:grid-cols-[1.52fr_1fr] gap-2.5 [@media(max-height:480px)]:gap-1.5 [[data-px-fullscreen=true]_&]:lg:gap-4 items-start min-[520px]:h-full min-[520px]:min-h-0 min-[520px]:grid-rows-[minmax(0,1fr)] min-[520px]:items-stretch"
            >
              {/* Left Column: Live 760x520 Crisp Pixel Polaroid Canvas Preview */}
              <div className="flex flex-col gap-2 [@media(max-height:480px)]:gap-1 min-[520px]:h-full min-[520px]:min-h-0">
                <div className="relative flex flex-col p-2 [@media(max-height:480px)]:p-1 bg-[#3b2110] border-2 border-[#2a170b] shadow-[inset_0_0_0_2px_#6b3d1e,3px_3px_0_0_rgba(10,6,4,0.45)] min-[520px]:flex-1 min-[520px]:min-h-0">
                  {/* Crisp 760x520 Output Canvas (ResizeObserver Aspect-Contain, zero 0px collapse) */}
                  <div
                    ref={previewStageRef}
                    className="relative flex min-h-[160px] [@media(max-height:480px)_and_(max-width:519px)]:min-h-[136px] min-[520px]:min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
                  >
                    <div
                      className="px-fs-expand relative overflow-hidden border-2 border-[#2a170b] bg-[#1c130d]"
                      style={
                        previewBox
                          ? {
                              width: `${previewBox.width}px`,
                              height: `${previewBox.height}px`,
                            }
                          : {
                              width: '100%',
                              maxWidth: `${CANVAS_W}px`,
                              aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
                            }
                      }
                    >
                      <canvas
                        ref={canvasRef}
                        width={CANVAS_W}
                        height={CANVAS_H}
                        data-webgl2-ignore="true"
                        className="w-full h-full block pixel-art"
                      />
                      {/* Crisp Shutter Flash Overlay */}
                      {shutterFlash && (
                        <div className="pointer-events-none absolute inset-0 bg-white/85 transition-opacity duration-200" />
                      )}
                    </div>
                  </div>

                  {/* Preview Status Bar */}
                  <div className="mt-1.5 shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-1 text-[11px] font-bold text-[#fde68a] [@media(max-height:480px)]:mt-1 [@media(max-height:480px)_and_(min-width:768px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:hidden [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:text-[10px]">
                    <span className="px-plate min-w-0 max-w-full !py-0.5 !text-[10px] tabular-nums [@media(max-height:480px)]:truncate">
                      <PixelUiIcon name={townSeason} size={12} />
                      <span className="min-w-0 [@media(max-height:480px)]:truncate">
                        {CANVAS_W}×{CANVAS_H} 锐利像素导出 · 季戳 {seasonMeta.label}
                        {showPostmark ? ' · 邮戳已开' : ''}
                      </span>
                    </span>
                    <span className="min-w-0 text-[#fde59c] [@media(max-height:480px)]:truncate">
                      出镜：{[charName, petName, ...coStars.map((sp) =>
                        PHOTO_COSTAR_OPTIONS.find((c) => c.species === sp)?.name
                      )].join(' & ')}
                    </span>
                  </div>
                </div>

                {!snapshotDataUrl && (
                  <div className="px-card shrink-0 px-3 py-1.5 text-xs font-bold text-[#5e3519] flex items-center justify-between gap-2 [@media(max-height:480px)]:hidden">
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="guide" size={14} />
                      <span>当前为预览示意画布。在小镇场景点击相机快门即可即时抓拍实景！</span>
                    </span>
                    {album.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setActiveTab('album');
                        }}
                        className="px-btn shrink-0"
                      >
                        去逛相册
                      </button>
                    )}
                  </div>
                )}

                {/* Primary Export & Save Actions */}
                <div className="shrink-0 grid grid-cols-2 gap-2 [@media(max-height:480px)]:gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveToAlbum}
                    className="px-btn px-btn-accent min-w-0 !py-2.5 !text-sm max-md:!px-2 max-md:!py-1.5 max-md:!text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px]"
                  >
                    {isSavedCurrent ? (
                      <>
                        <PixelUiIcon name="check" size={14} />
                        <span className="truncate">再次保存至小镇相册</span>
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="save" size={14} />
                        <span className="truncate">保存至小镇相册</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCurrentPng}
                    className="px-btn min-w-0 !py-2.5 !text-sm !bg-[#3bb873] !bg-none !text-white max-md:!px-2 max-md:!py-1.5 max-md:!text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px]"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span className="truncate">下载高清 PNG 留念</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Frame Selector, Caption Editor & Sticker Stamp Toggle */}
              <div className="flex flex-col gap-1.5 [[data-px-fullscreen=true]_&]:lg:gap-3 min-[520px]:min-h-0 min-[520px]:overflow-y-auto min-[520px]:pr-0.5">
                {/* 1. Frame Picker */}
                <section className="px-card p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                  <div className="flex items-center justify-between mb-1 [[data-px-fullscreen=true]_&]:lg:mb-1.5">
                    <h3 className="text-xs font-black text-[#3b210e] flex items-center gap-1.5">
                      <PixelUiIcon name="decor" size={14} />
                      <span>选择像素相框主题（4 款）</span>
                    </h3>
                    <span className="px-badge !text-[10px]">
                      实时预览
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 [[data-px-fullscreen=true]_&]:lg:gap-1.5">
                    {FRAME_OPTIONS.map((opt) => {
                      const selected = frame === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            soundEngine.playClick();
                            setFrame(opt.id);
                            setIsSavedCurrent(false);
                          }}
                          className={`text-left px-1.5 sm:px-2 py-1 [[data-px-fullscreen=true]_&]:lg:py-1.5 border-2 transition-transform cursor-pointer ${
                            selected
                              ? 'bg-[#fae094] border-[#2a170b] shadow-[2px_2px_0_0_#2a170b] -translate-y-0.5'
                              : 'bg-[#fdf5e6] border-[#ba8447] hover:border-[#2a170b] hover:bg-[#fef9ec]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-black text-[#3b210e] truncate">
                              <PixelUiIcon name={opt.icon} size={12} className="shrink-0" />
                              <span className="truncate">{opt.shortName}</span>
                            </span>
                            <span className="flex items-center gap-0.5 shrink-0 [@media(min-width:520px)_and_(max-width:767px)]:hidden">
                              {opt.swatch.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-2.5 h-2.5 border border-[#2a170b]"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] leading-snug text-[#754a26] line-clamp-2 [@media(max-height:480px)_and_(max-width:767px)]:hidden">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Editable Short Caption Input */}
                <section className="px-card p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                  <div className="flex items-center justify-between mb-1 [[data-px-fullscreen=true]_&]:lg:mb-1.5">
                    <label
                      htmlFor="polaroid-caption-input"
                      className="text-xs font-black text-[#3b210e] flex items-center gap-1.5"
                    >
                      <PixelUiIcon name="notes" size={14} />
                      <span>留念短句（最多 {MAX_CAPTION_LEN} 字）</span>
                    </label>
                    <span
                      className={`px-badge !text-[10px] tabular-nums ${
                        captionLength >= MAX_CAPTION_LEN
                          ? '!bg-[#be123c] !text-white'
                          : ''
                      }`}
                    >
                      {captionLength}/{MAX_CAPTION_LEN}
                    </span>
                  </div>

                  <input
                    id="polaroid-caption-input"
                    type="text"
                    value={caption}
                    onChange={(e) => {
                      setCaption(clampCaption(e.target.value));
                      setIsSavedCurrent(false);
                    }}
                    placeholder={`在${cleanZoneName}和${petName}散步中`}
                    className="w-full px-2 py-1 [[data-px-fullscreen=true]_&]:lg:px-2.5 [[data-px-fullscreen=true]_&]:lg:py-1.5 bg-[#fffdf7] border-2 border-[#2a170b] text-xs [[data-px-fullscreen=true]_&]:lg:text-sm font-bold text-[#3b210e] placeholder:text-[#a87c4f] focus:outline-none"
                  />

                  {/* Quick Caption Chips */}
                  <div className="mt-1 [[data-px-fullscreen=true]_&]:lg:mt-1.5 flex flex-wrap gap-1">
                    {quickCaptions.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setCaption(preset.text);
                          setIsSavedCurrent(false);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-[#f5e3be] hover:bg-[#fae094] text-[#3b210e] border-2 border-[#ba8447] hover:border-[#2a170b] transition-colors cursor-pointer truncate max-w-full"
                      >
                        <PixelUiIcon name={preset.icon} size={11} />
                        <span className="truncate">{preset.text}</span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* 3. Cute Corner Pixel Sticker Stamp Toggle */}
                <section className="px-card p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                  <div className="flex items-center justify-between mb-1 [[data-px-fullscreen=true]_&]:lg:mb-1.5">
                    <h3 className="text-xs font-black text-[#3b210e] flex items-center gap-1.5">
                      <PixelUiIcon name="paw" size={14} />
                      <span>右下角像素贴纸印章</span>
                    </h3>
                    <span className="px-badge !text-[10px] inline-flex items-center gap-1">
                      <span>当前：</span>
                      {STAMP_ICON_MAP[stamp] && (
                        <PixelUiIcon name={STAMP_ICON_MAP[stamp]!} size={11} />
                      )}
                      <span>{STAMP_LABEL_MAP[stamp]}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 [[data-px-fullscreen=true]_&]:lg:gap-1.5">
                    {STAMP_OPTIONS.map((opt) => {
                      const active = stamp === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            soundEngine.playClick();
                            setStamp(opt.id);
                            setIsSavedCurrent(false);
                          }}
                          className={`px-1.5 py-1 [[data-px-fullscreen=true]_&]:lg:px-2 [[data-px-fullscreen=true]_&]:lg:py-1.5 border-2 text-[11px] [[data-px-fullscreen=true]_&]:lg:text-xs font-black flex items-center justify-center gap-1 transition-transform cursor-pointer ${
                            active
                              ? 'bg-[#fae094] text-[#3b210e] border-[#2a170b] shadow-[2px_2px_0_0_#2a170b]'
                              : 'bg-[#fdf5e6] text-[#754a26] border-[#ba8447] hover:border-[#2a170b] hover:bg-[#fef9ec]'
                          }`}
                        >
                          {opt.icon && <PixelUiIcon name={opt.icon} size={12} />}
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Crisp Toggleable Date & Location Postcard Postmark */}
                  <div className="mt-1 pt-1 [[data-px-fullscreen=true]_&]:lg:mt-1.5 [[data-px-fullscreen=true]_&]:lg:pt-1.5 border-t-2 border-[#d6b37c]">
                    <button
                      type="button"
                      aria-pressed={showPostmark}
                      onClick={() => {
                        soundEngine.playClick();
                        setShowPostmark((prev) => !prev);
                        setIsSavedCurrent(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-0.5 [[data-px-fullscreen=true]_&]:lg:py-1 border-2 text-[11px] [[data-px-fullscreen=true]_&]:lg:text-xs font-black transition-colors cursor-pointer ${
                        showPostmark
                          ? 'bg-[#dcfce7] text-[#14532d] border-[#2a170b] shadow-[2px_2px_0_0_#2a170b]'
                          : 'bg-[#fdf5e6] text-[#754a26] border-[#ba8447] hover:border-[#2a170b] hover:bg-[#fef9ec]'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <PixelUiIcon name="mail" size={12} />
                        <span className="truncate">印上日期与地点邮戳</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black tabular-nums">
                        <span className="hidden opacity-80 sm:inline">
                          {formattedDates.display} · {cleanZoneName}
                        </span>
                        <span
                          className={`border px-1 py-[1px] ${
                            showPostmark
                              ? 'border-[#14532d] bg-[#14532d] text-[#dcfce7]'
                              : 'border-[#ba8447] bg-[#f5e3be] text-[#5e3519]'
                          }`}
                        >
                          {showPostmark ? '开启' : '关闭'}
                        </span>
                      </span>
                    </button>
                  </div>
                </section>

                {/* 4. True 8-Frame Pose Overlay & Friend Group Photo Picker */}
                <section className="px-card p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                  <div className="flex items-center justify-between gap-2 mb-1 [[data-px-fullscreen=true]_&]:lg:mb-1.5">
                    <h3 className="text-xs font-black text-[#3b210e] flex items-center gap-1.5">
                      <PixelUiIcon name="emote" size={14} />
                      <span>真8帧摆拍 &amp; 亲友合影</span>
                    </h3>
                    {(studioPose !== 'none' || coStars.length > 0) && (
                      <button
                        type="button"
                        aria-pressed={poseFrozen}
                        onClick={() => {
                          soundEngine.playClick();
                          setPoseFrozen((v) => !v);
                        }}
                        className="px-btn !min-h-0 !px-2 !py-0.5 !text-[10px]"
                      >
                        <PixelUiIcon name={poseFrozen ? 'play' : 'clock'} size={11} />
                        <span>{poseFrozen ? '继续动' : '定格此帧'}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {PHOTO_POSE_OPTIONS.map((opt) => {
                      const active = studioPose === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            soundEngine.playClick();
                            setStudioPose(opt.id);
                            if (opt.id === 'none') setCoStars([]);
                            setPoseFrozen(false);
                            setIsSavedCurrent(false);
                          }}
                          className={`px-1 py-0.5 [[data-px-fullscreen=true]_&]:lg:px-1.5 [[data-px-fullscreen=true]_&]:lg:py-1 border-2 text-[11px] font-black flex items-center justify-center gap-1 transition-transform cursor-pointer ${
                            active
                              ? 'bg-[#fae094] text-[#3b210e] border-[#2a170b] shadow-[2px_2px_0_0_#2a170b]'
                              : 'bg-[#fdf5e6] text-[#754a26] border-[#ba8447] hover:border-[#2a170b]'
                          }`}
                        >
                          {opt.icon && <PixelUiIcon name={opt.icon} size={11} />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-1.5 pt-1.5 [[data-px-fullscreen=true]_&]:lg:mt-2 [[data-px-fullscreen=true]_&]:lg:pt-2 border-t-2 border-[#d6b37c]">
                    <div className="flex items-center justify-between mb-0.5 [[data-px-fullscreen=true]_&]:lg:mb-1">
                      <span className="text-[10px] font-black text-[#754a26]">
                        拉亲友一起入镜（最多选 2 位）
                      </span>
                      {coStars.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setCoStars([]);
                            setIsSavedCurrent(false);
                            window.requestAnimationFrame(() => {
                              const modalEl = modalRef.current;
                              const ownDialog =
                                modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                              if (
                                !ownDialog ||
                                !ownDialog.isConnected ||
                                !isElementTopmostDialog(ownDialog)
                              ) {
                                return;
                              }
                              const active = document.activeElement;
                              const dropped =
                                !active ||
                                active === document.body ||
                                active === document.documentElement ||
                                !active.isConnected ||
                                (active instanceof HTMLButtonElement && active.disabled);
                              if (!dropped) return;
                              const target = firstCoStarBtnRef.current;
                              if (target && target.isConnected) {
                                target.focus({ preventScroll: true });
                              }
                            });
                          }}
                          className="text-[10px] font-black text-[#9a3412] hover:underline cursor-pointer"
                        >
                          清空
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {PHOTO_COSTAR_OPTIONS.filter((c) => c.species !== character.species).map((friend, idx) => {
                        const picked = coStars.includes(friend.species);
                        return (
                          <button
                            key={friend.species}
                            ref={idx === 0 ? firstCoStarBtnRef : undefined}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => {
                              soundEngine.playClick();
                              setCoStars((prev) => {
                                if (prev.includes(friend.species)) {
                                  return prev.filter((s) => s !== friend.species);
                                }
                                if (prev.length >= 2) return [prev[1]!, friend.species];
                                return [...prev, friend.species];
                              });
                              if (studioPose === 'none') setStudioPose('cheer_joy');
                              setIsSavedCurrent(false);
                            }}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 [[data-px-fullscreen=true]_&]:lg:px-2 border-2 text-[10.5px] [[data-px-fullscreen=true]_&]:lg:text-[11px] font-black transition-colors cursor-pointer ${
                              picked
                                ? 'bg-[#38bdf8] text-[#082f49] border-[#2a170b]'
                                : 'bg-[#fffbeb] text-[#3b210e] border-[#ba8447] hover:bg-[#fae094] hover:border-[#2a170b]'
                            }`}
                          >
                            <PixelUiIcon name={friend.icon} size={11} />
                            <span>{friend.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          ) : (
            /* ==================== Persistent Town Photo Album Tab ==================== */
            <div
              id="photo-studio-panel-album"
              role="tabpanel"
              aria-labelledby="photo-studio-tab-album"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-[#3b210e]">
                    <PixelUiIcon name="decor" size={16} />
                    <span className="tabular-nums">
                      我的小镇拍立得相册（{album.length} / {MAX_ALBUM_PHOTOS}）
                    </span>
                  </h3>
                  <p className="text-xs font-bold text-[#754a26]">
                    照片已安全保存在本地浏览器中，支持随时放大欣赏或一键导出高清 PNG
                  </p>
                </div>

                {snapshotDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveTab('studio');
                    }}
                    className="px-btn [@media(max-height:480px)]:hidden"
                  >
                    <PixelUiIcon name="camera" size={14} />
                    <span>返回编辑刚拍的照片</span>
                  </button>
                )}
              </div>

              {album.length === 0 ? (
                <div className="px-card py-12 px-6 text-center flex flex-col items-center gap-3">
                  <div className="w-14 h-14 bg-[#fae094] border-2 border-[#2a170b] flex items-center justify-center shadow-[2px_2px_0_0_#2a170b]">
                    <PixelUiIcon name="camera" size={28} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-black text-[#3b210e]">
                      小镇相册还是空空的呢
                    </p>
                    <p className="text-xs font-bold text-[#754a26] max-w-md">
                      在{EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的任意角落点击拍照快门，挑选喜欢的像素相框与印章后点击「保存至小镇相册」，就会出现在这里啦！
                    </p>
                  </div>
                  <button
                    ref={albumEmptyCtaRef}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveTab('studio');
                    }}
                    className="px-btn px-btn-accent"
                  >
                    <PixelUiIcon name="camera" size={14} />
                    <span>前往拍立得工坊</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:lg:grid-cols-4 gap-3.5">
                  {album.map((item) => (
                    <article
                      key={item.id}
                      className="px-card group p-2.5 flex flex-col gap-2"
                    >
                      {/* Thumbnail Preview */}
                      <button
                        ref={(el) => {
                          if (el) {
                            albumCardThumbRefs.current[item.id] = el;
                          } else {
                            delete albumCardThumbRefs.current[item.id];
                          }
                        }}
                        type="button"
                        onClick={(e) => {
                          soundEngine.playClick();
                          lightboxTriggerRef.current = e.currentTarget;
                          setLightboxPhoto(item);
                        }}
                        className="relative w-full aspect-[760/520] overflow-hidden bg-[#1c130d] border-2 border-[#2a170b] cursor-pointer block"
                        title="点击放大查看"
                      >
                        <img
                          src={item.imageDataUrl}
                          alt={item.caption || item.zoneLabel}
                          className="w-full h-full object-cover pixel-art"
                        />
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2 px-plate !py-0.5 !text-[10px]">
                          <PixelUiIcon name="fullscreen" size={12} />
                          <span>放大</span>
                        </span>
                      </button>

                      {/* Metadata */}
                      <div className="px-0.5 flex-1 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#f5e3be] text-[#3b210e] border border-[#2a170b] truncate">
                            <PixelUiIcon name="map" size={10} />
                            <span className="truncate">{stripEmojiChars(item.zoneLabel)}</span>
                          </span>
                          <span className="text-[#754a26] tabular-nums shrink-0">
                            {item.dateLabel}
                          </span>
                        </div>
                        <p className="text-xs font-black text-[#3b210e] truncate">
                          {stripEmojiChars(item.caption) ||
                            `${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}像素留念`}
                        </p>
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold text-[#754a26]">
                          <span className="inline-flex items-center gap-1 truncate">
                            <PixelUiIcon name={FRAME_ICON_MAP[item.frame]} size={11} />
                            <span className="truncate">{FRAME_NAME_MAP[item.frame]}</span>
                          </span>
                          {item.season && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#2a170b] bg-[#fef3c7] text-[#3b210e] text-[10px] font-black shrink-0">
                              <PixelUiIcon name={item.season} size={10} />
                              <span>{getTownSeasonMeta(item.season).label}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div className="flex items-center gap-1.5 pt-1.5 border-t-2 border-[#d6b37c]">
                        <button
                          type="button"
                          onClick={() => void handleDownloadSavedPhoto(item)}
                          className="px-btn flex-1 !bg-[#3bb873] !bg-none !text-white"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>下载 PNG</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(item.id)}
                          className="px-btn !bg-[#dc3b3b] !bg-none !text-white"
                          aria-label="删除照片"
                          title="删除照片"
                        >
                          <PixelUiIcon name="trash" size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ==================== Inline Full-Size Photo Lightbox ==================== */}
        {lightboxPhoto && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="拍立得大图预览"
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/80 [@media(max-height:480px)]:p-1.5"
            onMouseDown={(e) => {
              lightboxBackdropDownRef.current =
                e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const startedOnBackdrop = lightboxBackdropDownRef.current;
              lightboxBackdropDownRef.current = false;
              if (startedOnBackdrop && e.target === e.currentTarget) {
                e.stopPropagation();
                soundEngine.playClick();
                closeLightbox();
              }
            }}
          >
            <div
              ref={lightboxModalRef}
              data-no-fullscreen="true"
              className="px-modal max-h-full w-full max-w-2xl lg:h-[min(90dvh,640px)] [@media(max-height:560px)]:h-full"
            >
              <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3.5 py-2 [@media(max-height:480px)]:py-1">
                <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span className="px-plate !py-0.5 !text-[11px] shrink-0">
                      <PixelUiIcon name="map" size={11} />
                      <span>{stripEmojiChars(lightboxPhoto.zoneLabel)}</span>
                    </span>
                    {lightboxPhoto.season && (
                      <span className="px-plate !py-0.5 !text-[11px] shrink-0">
                        <PixelUiIcon name={lightboxPhoto.season} size={12} />
                        <span>{getTownSeasonMeta(lightboxPhoto.season).label}</span>
                      </span>
                    )}
                  </div>
                  <span className="text-xs sm:text-sm font-black leading-snug line-clamp-2 sm:truncate text-[#fff3d1]">
                    {stripEmojiChars(lightboxPhoto.caption)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    closeLightbox();
                  }}
                  className="px-close self-start sm:self-center"
                  aria-label="关闭大图预览"
                >
                  <X className="w-4 h-4 stroke-[3]" />
                </button>
              </div>

              <div className="flex-1 min-h-0 p-3 sm:p-3.5 flex flex-col gap-2.5 overflow-hidden [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-2">
                <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
                  <img
                    src={lightboxPhoto.imageDataUrl}
                    alt={lightboxPhoto.caption}
                    className="block max-h-full w-auto max-w-full object-contain border-2 border-[#2a170b] bg-black pixel-art [@media(min-height:481px)_and_(max-height:560px)]:max-h-[min(100%,calc(95dvh-112px))] [@media(max-height:480px)]:max-h-[min(100%,calc(95dvh-100px))]"
                  />
                </div>

                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs text-[#5e3519] font-bold">
                    <PixelUiIcon name={FRAME_ICON_MAP[lightboxPhoto.frame]} size={12} />
                    <span>
                      {FRAME_NAME_MAP[lightboxPhoto.frame]} · {lightboxPhoto.dateLabel} ·{' '}
                      {lightboxPhoto.characterName} &amp; {lightboxPhoto.petName}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSavedPhoto(lightboxPhoto)}
                      className="px-btn !bg-[#3bb873] !bg-none !text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载 PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(lightboxPhoto.id)}
                      className="px-btn !bg-[#dc3b3b] !bg-none !text-white"
                    >
                      <PixelUiIcon name="trash" size={14} />
                      <span>删除</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
