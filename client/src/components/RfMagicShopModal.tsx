import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { resolvePublicAudioUrl } from '../lib/studioAudioPlayer';
import { worldBgmEngine } from '../lib/worldBgm';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { StorySpeakerPortrait } from './PixelPortrait';

const MAGIC_THEME_VARS = {
  '--px-ink': '#080714',
  '--px-frame': '#3e3875',
  '--px-frame-hi': '#8a82d6',
  '--px-frame-lo': '#1d193d',
  '--px-bg': '#141229',
  '--px-bg-2': '#0d0b1c',
  '--px-head-bg': '#221d47',
  '--px-head-fg': '#fef0c7',
  '--px-fg': '#ebe9ff',
  '--px-muted': '#a2a0cc',
  '--px-accent': '#f5b642',
  '--px-accent-fg': '#261404',
  '--px-rivet': '#60a5fa',
  '--px-btn-bg': '#322c61',
  '--px-btn-bg2': '#1f1b40',
  '--px-btn-hi': '#6d64b8',
  '--px-btn-lo': '#131029',
  '--px-btn-fg': '#fef3c7',
  '--px-card-bg': '#1c1938',
  '--px-card-border': '#554e94',
  '--px-badge-bg': '#0c0a1a',
  '--px-badge-fg': '#fde68a',
} as React.CSSProperties;

export interface RfMagicTrinket {
  id: string;
  icon: PixelUiIconName;
  name: string;
  price: number;
  tag: string;
  desc: string;
  castText: string;
  color: string;
}

export const RF_MAGIC_TRINKETS: readonly RfMagicTrinket[] = [
  {
    id: 'blueberry_star_potion',
    icon: 'heart',
    name: '蓝莓星露恢复药水',
    price: 15,
    tag: '治愈系',
    desc: 'RF崔铭哲亲手调配的微光蓝莓星露，喝一口立刻驱散旅途疲惫！',
    castText: '喝下蓝莓星露！冰甜星光化作暖流，精力与心情瞬间回满！',
    color: '#38bdf8',
  },
  {
    id: 'starstring_score',
    icon: 'music',
    name: '星弦治愈乐谱',
    price: 18,
    tag: '吟游系',
    desc: '写满金色音符的附魔五线谱，随手翻开就会奏响温柔竖琴和弦。',
    castText: '乐谱自行浮空翻页，金色星弦旋律在店里轻柔回荡～',
    color: '#fbbf24',
  },
  {
    id: 'breeze_firefly_jar',
    icon: 'sparkle',
    name: '微风星尘精灵瓶',
    price: 22,
    tag: '光影系',
    desc: '装满会随歌声起舞的蓝色星尘小精灵，夜晚当小夜灯超治愈。',
    castText: '瓶塞啵地打开，星尘萤火绕着你跳起了圆舞曲！',
    color: '#60a5fa',
  },
  {
    id: 'moonlight_orb',
    icon: 'fortune',
    name: '月光占卜水晶球',
    price: 25,
    tag: '占卜系',
    desc: '轻抚水晶球即可窥见今日魔法好运签，偶尔还会映出星星尾巴。',
    castText: '水晶球亮起湛蓝星晕：「今日吉兆——所行皆顺，好运随歌而来！」',
    color: '#a78bfa',
  },
  {
    id: 'wolf_star_scroll',
    icon: 'shield',
    name: '狼族星图护身卷轴',
    price: 28,
    tag: '庇佑系',
    desc: '绘有蓝白狼族星座结界的古老卷轴，随身携带安心感拉满。',
    castText: '蓝金星图在脚下展开一圈温柔护盾，烦恼退散！',
    color: '#34d399',
  },
  {
    id: 'bard_starlight_wand',
    icon: 'wand',
    name: '吟游星光魔杖',
    price: 30,
    tag: '魔导系',
    desc: '既是魔法小玩意也是指挥棒，挥一挥就能洒出一把蓝金星雨。',
    castText: '轻轻一挥！无数蓝金魔法星花在半空噼啪绽放！',
    color: '#facc15',
  },
  {
    id: 'wolf_bard_songbook',
    icon: 'book',
    name: '蓝白狼吟游手绘歌集',
    price: 36,
    tag: '珍藏系',
    desc: '收录 RF崔铭哲写给朋友们的治愈民谣，解锁隐藏吟游安可曲目！',
    castText: '翻开手绘歌集，RF崔铭哲笑着冲你眨眼：「这首专门写给好朋友听～」',
    color: '#fb7185',
  },
  {
    id: 'mini_mage_hat_pin',
    icon: 'crown',
    name: '迷你星辰法师帽徽章',
    price: 40,
    tag: '镇店宝',
    desc: '星弦魔法杂货铺限定徽章，戴上它你就是魔法铺的终身荣誉常客！',
    castText: '星辰法师帽徽章闪烁微光，全店魔法风铃一起叮咚欢呼！',
    color: '#818cf8',
  },
];

export const BARD_HEAL_SONGS = [
  {
    id: 'starstring',
    title: '《星弦晚风治愈曲》',
    sourceCredit: '鲁特琴独奏 · Suonatore di Liuto (CC-BY)',
    audioSrc: './audio/bard/bard_starstring.mp3',
    lyric: '星光落满旅人肩，疲惫随风化作烟～ 闭上眼听我弹一曲，明天又是晴朗天！',
    notes: [523.25, 659.25, 783.99, 987.77, 1046.5, 783.99, 659.25, 523.25],
  },
  {
    id: 'lullaby',
    title: '《蓝莓星露摇篮谣》',
    sourceCredit: '吟游竖琴与长笛 · Teller of the Tales (CC-BY)',
    audioSrc: './audio/bard/bard_lullaby.mp3',
    lyric: '竖琴轻拨翡翠光，烦恼通通进梦乡～ 魔法商店亮着灯，随时欢迎你来逛！',
    notes: [440.0, 523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25],
  },
  {
    id: 'waltz',
    title: '《白狼与星尘圆舞曲》',
    sourceCredit: '吟游公会弦乐 · Minstrel Guild (CC-BY)',
    audioSrc: './audio/bard/bard_waltz.mp3',
    lyric: '镜片映出满屋星，一曲清歌抚心灵～ 愿你眼里总有光，一路冒险皆顺心！',
    notes: [587.33, 739.99, 880.0, 1174.66, 987.77, 880.0, 739.99, 587.33],
  },
  {
    id: 'encore',
    title: '《致挚友的星辰安可》',
    sourceCredit: '酒馆合奏曲 · Village Consort (CC-BY)',
    audioSrc: './audio/bard/bard_encore.mp3',
    lyric: '魔法小玩意藏心意，吟游歌声送给你～ 不管走多远，小镇的星弦永远为你响起！',
    notes: [523.25, 587.33, 659.25, 783.99, 1046.5, 987.77, 783.99, 1046.5],
  },
] as const;

const BARD_SONG_PREF_KEY = 'dongdong_rf_bard_song_v1';
const STORAGE_KEY = 'dongdong_rf_magic_shop_v1';
export const BARD_BGM_EVENT = 'dongdong:rf-bard-bgm-changed';

interface RfMagicShopSave {
  ownedIds: string[];
  healsCount: number;
}

const VALID_TRINKET_ID_SET: ReadonlySet<string> = new Set(
  RF_MAGIC_TRINKETS.map((t) => t.id)
);

function loadMagicShopSave(): RfMagicShopSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ownedIds: [], healsCount: 0 };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ownedIds: [], healsCount: 0 };
    }
    const record = parsed as Record<string, unknown>;
    const rawOwnedIds = Object.prototype.hasOwnProperty.call(record, 'ownedIds')
      ? record.ownedIds
      : undefined;
    const seen = new Set<string>();
    const ownedIds: string[] = [];
    if (Array.isArray(rawOwnedIds)) {
      for (const id of rawOwnedIds) {
        if (typeof id === 'string' && VALID_TRINKET_ID_SET.has(id) && !seen.has(id)) {
          seen.add(id);
          ownedIds.push(id);
        }
      }
    }
    const rawHeals = Object.prototype.hasOwnProperty.call(record, 'healsCount')
      ? record.healsCount
      : undefined;
    const healsCount =
      typeof rawHeals === 'number' && Number.isFinite(rawHeals)
        ? Math.max(0, Math.floor(rawHeals))
        : 0;
    return { ownedIds, healsCount };
  } catch {
    return { ownedIds: [], healsCount: 0 };
  }
}

function saveMagicShopSave(next: RfMagicShopSave): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    // ignore storage quota errors
    return false;
  }
}

let activeBardAudio: HTMLAudioElement | null = null;
let activeBardSongIdx = 0;
let activeBardMuted = false;
let bardWorldBgmUnsub: (() => void) | null = null;
let bardAutoplayRetryCleanup: (() => void) | null = null;
let bardVisibilityCleanup: (() => void) | null = null;
let bardAppBackgroundCleanup: (() => void) | null = null;
let bardPausedByVisibility = false;
let bardAppBackgrounded = false;
let bardPausedByAppBackground = false;
let lastObservedWorldMuted = false;

function isNotAllowedPlayError(err: unknown): boolean {
  return (err as { name?: unknown } | null)?.name === 'NotAllowedError';
}

function resolveAppBackgroundedEvent(event: Event): boolean | null {
  const detail = (event as CustomEvent<unknown>).detail;
  if (typeof detail === 'boolean') return detail;
  if (detail && typeof detail === 'object') {
    const d = detail as {
      suspended?: unknown;
      backgrounded?: unknown;
      background?: unknown;
      paused?: unknown;
      hidden?: unknown;
      isActive?: unknown;
      active?: unknown;
    };
    if (typeof d.suspended === 'boolean') return d.suspended;
    if (typeof d.backgrounded === 'boolean') return d.backgrounded;
    if (typeof d.background === 'boolean') return d.background;
    if (typeof d.paused === 'boolean') return d.paused;
    if (typeof d.hidden === 'boolean') return d.hidden;
    if (typeof d.isActive === 'boolean') return !d.isActive;
    if (typeof d.active === 'boolean') return !d.active;
  }
  return null;
}

function clearBardAutoplayRetry(): void {
  if (bardAutoplayRetryCleanup) {
    bardAutoplayRetryCleanup();
    bardAutoplayRetryCleanup = null;
  }
}

function clearBardVisibilityListener(): void {
  if (bardVisibilityCleanup) {
    bardVisibilityCleanup();
    bardVisibilityCleanup = null;
  }
  bardPausedByVisibility = false;
}

function clearBardAppBackgroundListener(): void {
  if (bardAppBackgroundCleanup) {
    bardAppBackgroundCleanup();
    bardAppBackgroundCleanup = null;
  }
  bardAppBackgrounded = false;
  bardPausedByAppBackground = false;
}

function attachBardAutoplayRetry(
  audio: HTMLAudioElement,
  fallbackNotes?: readonly number[]
): void {
  if (typeof window === 'undefined' || activeBardAudio !== audio) return;
  clearBardAutoplayRetry();
  const cleanup = () => {
    window.removeEventListener('pointerdown', retryOnGesture, { capture: true });
    window.removeEventListener('keydown', retryOnGesture, { capture: true });
    window.removeEventListener('touchstart', retryOnGesture, { capture: true });
    bardAutoplayRetryCleanup = null;
  };
  const retryOnGesture = (event?: Event) => {
    if (
      typeof Element !== 'undefined' &&
      event?.target instanceof Element &&
      event.target.closest('[data-bgm-mute-toggle]')
    ) {
      return;
    }
    cleanup();
    if (activeBardAudio !== audio) return;
    if (bardAppBackgrounded) {
      if (
        !activeBardMuted &&
        !worldBgmEngine.hasExternalMuteOtherThan('rf_bard') &&
        audio.volume > 0.001
      ) {
        bardPausedByAppBackground = true;
      }
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      if (
        !activeBardMuted &&
        !worldBgmEngine.hasExternalMuteOtherThan('rf_bard') &&
        audio.volume > 0.001
      ) {
        bardPausedByVisibility = true;
      }
      return;
    }
    if (
      !activeBardMuted &&
      !worldBgmEngine.hasExternalMuteOtherThan('rf_bard') &&
      audio.volume > 0.001
    ) {
      safePlayBardAudio(audio, (retryErr) => {
        if (activeBardAudio !== audio) return;
        if (bardAppBackgrounded) {
          bardPausedByAppBackground = true;
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          bardPausedByVisibility = true;
          return;
        }
        if (isNotAllowedPlayError(retryErr)) {
          attachBardAutoplayRetry(audio, fallbackNotes);
          return;
        }
        if (fallbackNotes && (retryErr as { name?: unknown } | null)?.name !== 'AbortError') {
          playBardHealingMelody(fallbackNotes);
          broadcastBardStatus();
        }
      });
      broadcastBardStatus();
    }
  };
  bardAutoplayRetryCleanup = cleanup;
  window.addEventListener('pointerdown', retryOnGesture, { capture: true, passive: true });
  window.addEventListener('keydown', retryOnGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', retryOnGesture, { capture: true, passive: true });
}

function computeBardAudioVolume(worldBgmVolume: number, ducked = false): number {
  if (!Number.isFinite(worldBgmVolume) || worldBgmVolume <= 0.001) return 0;
  const duckScale = ducked ? 0.45 : 1;
  return Math.max(0, Math.min(1, worldBgmVolume * 0.75 * duckScale));
}

export function getUnlockedMagicShopSongCount(): number {
  return loadMagicShopSave().ownedIds.includes('wolf_bard_songbook')
    ? BARD_HEAL_SONGS.length
    : 3;
}

export function getSavedMagicShopSongIdx(): number {
  const unlockedCount = getUnlockedMagicShopSongCount();
  try {
    const raw = localStorage.getItem(BARD_SONG_PREF_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    if (Number.isFinite(n) && n >= 0 && n < unlockedCount) return n;
  } catch {
    // ignore
  }
  return 0;
}

export function getMagicShopBardStatus(): { songIdx: number; title: string; playing: boolean; muted: boolean } {
  const song = BARD_HEAL_SONGS[activeBardSongIdx % BARD_HEAL_SONGS.length] ?? BARD_HEAL_SONGS[0];
  return {
    songIdx: activeBardSongIdx,
    title: song.title,
    playing: Boolean(
      activeBardAudio &&
        !activeBardAudio.paused &&
        !activeBardMuted &&
        !bardAppBackgrounded &&
        !worldBgmEngine.hasExternalMuteOtherThan('rf_bard')
    ),
    muted: activeBardMuted,
  };
}

function broadcastBardStatus(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BARD_BGM_EVENT, { detail: getMagicShopBardStatus() }));
  }
}

export function stopMagicShopBardBgm(): void {
  clearBardAutoplayRetry();
  clearBardVisibilityListener();
  clearBardAppBackgroundListener();
  if (bardWorldBgmUnsub) {
    bardWorldBgmUnsub();
    bardWorldBgmUnsub = null;
  }
  if (activeBardAudio) {
    const prevAudio = activeBardAudio;
    activeBardAudio = null;
    try {
      prevAudio.pause();
      prevAudio.currentTime = 0;
      prevAudio.removeAttribute('src');
      prevAudio.load();
    } catch {
      // ignore
    }
  }
  disposeBardMelodyAudio();
  worldBgmEngine.setExternalMute(false, 'rf_bard');
  broadcastBardStatus();
}

function safePlayBardAudio(audio: HTMLAudioElement, onRejected?: (err?: unknown) => void): void {
  const playPromise = audio.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise
      .then(() => {
        if (activeBardAudio !== audio) {
          try {
            audio.pause();
            audio.currentTime = 0;
          } catch {
            // ignore
          }
          return;
        }
        if (
          activeBardMuted ||
          worldBgmEngine.hasExternalMuteOtherThan('rf_bard') ||
          audio.volume <= 0.001
        ) {
          try {
            audio.pause();
          } catch {
            // ignore
          }
          broadcastBardStatus();
          return;
        }
        if (bardAppBackgrounded) {
          try {
            audio.pause();
          } catch {
            // ignore
          }
          bardPausedByAppBackground = true;
          broadcastBardStatus();
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          try {
            audio.pause();
          } catch {
            // ignore
          }
          bardPausedByVisibility = true;
          broadcastBardStatus();
          return;
        }
        clearBardAutoplayRetry();
        broadcastBardStatus();
      })
      .catch((err: unknown) => {
        if (onRejected) onRejected(err);
      });
  }
}

export function setMagicShopBardMuted(muted: boolean): void {
  activeBardMuted = muted;
  if (activeBardAudio) {
    const audio = activeBardAudio;
    const bgmStat = worldBgmEngine.getStatus();
    const vol = computeBardAudioVolume(bgmStat.volume, Boolean(bgmStat.ducked));
    const duckedByOther = worldBgmEngine.hasExternalMuteOtherThan('rf_bard');
    const shouldSilence = muted || duckedByOther || vol <= 0.001;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    audio.volume = vol;
    audio.muted = shouldSilence || bardAppBackgrounded;
    if (shouldSilence) {
      clearBardAutoplayRetry();
      bardPausedByVisibility = false;
      bardPausedByAppBackground = false;
      if (!audio.paused) {
        audio.pause();
      }
    } else if (audio.paused) {
      if (bardAppBackgrounded) {
        bardPausedByAppBackground = true;
      } else if (isHidden) {
        bardPausedByVisibility = true;
      } else {
        bardPausedByVisibility = false;
        bardPausedByAppBackground = false;
        safePlayBardAudio(audio, (err) => {
          if (isNotAllowedPlayError(err)) {
            attachBardAutoplayRetry(audio);
          }
        });
      }
    }
  } else if (muted) {
    clearBardAutoplayRetry();
    bardPausedByVisibility = false;
    bardPausedByAppBackground = false;
  }
  broadcastBardStatus();
}

/**
 * Starts (or switches) RF Cui Mingzhe's looping medieval bard track as the Magic Shop's live room BGM!
 * Persists the player's chosen bard song so it keeps playing even after closing the modal.
 */
export function startMagicShopBardBgm(songIdx?: number): void {
  const unlockedCount = getUnlockedMagicShopSongCount();
  let targetIdx: number;
  let shouldPersistPref = false;
  if (typeof songIdx === 'number' && Number.isFinite(songIdx)) {
    const normalized =
      ((Math.trunc(songIdx) % BARD_HEAL_SONGS.length) + BARD_HEAL_SONGS.length) %
      BARD_HEAL_SONGS.length;
    if (normalized < unlockedCount) {
      targetIdx = normalized;
      shouldPersistPref = true;
    } else {
      targetIdx = 0;
    }
  } else {
    targetIdx = getSavedMagicShopSongIdx();
  }
  const song = BARD_HEAL_SONGS[targetIdx] ?? BARD_HEAL_SONGS[0];
  activeBardSongIdx = targetIdx;
  if (shouldPersistPref) {
    try {
      localStorage.setItem(BARD_SONG_PREF_KEY, String(targetIdx));
    } catch {
      // ignore
    }
  }

  // Stop previous track cleanly without restoring worldBgm yet
  clearBardAutoplayRetry();
  clearBardVisibilityListener();
  clearBardAppBackgroundListener();
  if (bardWorldBgmUnsub) {
    bardWorldBgmUnsub();
    bardWorldBgmUnsub = null;
  }
  if (activeBardAudio) {
    const prevAudio = activeBardAudio;
    activeBardAudio = null;
    try {
      prevAudio.pause();
      prevAudio.currentTime = 0;
      prevAudio.removeAttribute('src');
      prevAudio.load();
    } catch {
      // ignore
    }
  }

  try {
    worldBgmEngine.setExternalMute(true, 'rf_bard');
    const bgmStat = worldBgmEngine.getStatus();
    lastObservedWorldMuted = bgmStat.muted;
    activeBardMuted = bgmStat.muted;
    const initialVol = computeBardAudioVolume(bgmStat.volume, Boolean(bgmStat.ducked));
    const initialDucked = worldBgmEngine.hasExternalMuteOtherThan('rf_bard');
    const audio = new Audio(resolvePublicAudioUrl(song.audioSrc));
    audio.loop = true;
    audio.volume = initialVol;
    audio.muted = activeBardMuted || initialDucked || initialVol <= 0.001;
    activeBardAudio = audio;

    if (typeof document !== 'undefined') {
      const onVisibilityChange = () => {
        if (activeBardAudio !== audio) return;
        if (document.hidden) {
          if (!audio.paused) {
            bardPausedByVisibility = true;
            try {
              audio.pause();
            } catch {
              // ignore
            }
            broadcastBardStatus();
          }
          return;
        }
        if (!bardPausedByVisibility || bardAppBackgrounded) return;
        bardPausedByVisibility = false;
        const curStat = worldBgmEngine.getStatus();
        const curVol = computeBardAudioVolume(curStat.volume, Boolean(curStat.ducked));
        if (
          !activeBardMuted &&
          !worldBgmEngine.hasExternalMuteOtherThan('rf_bard') &&
          curVol > 0.001 &&
          audio.paused
        ) {
          audio.volume = curVol;
          audio.muted = false;
          safePlayBardAudio(audio, (err) => {
            if (isNotAllowedPlayError(err)) {
              attachBardAutoplayRetry(audio, song.notes);
            }
          });
          broadcastBardStatus();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      bardVisibilityCleanup = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    if (typeof window !== 'undefined') {
      const onAppBackground = (event: Event) => {
        if (activeBardAudio !== audio) return;
        const backgrounded = resolveAppBackgroundedEvent(event);
        if (backgrounded === null) return;
        if (backgrounded) {
          bardAppBackgrounded = true;
          clearBardAutoplayRetry();
          if (!audio.paused || bardPausedByVisibility) {
            bardPausedByAppBackground = true;
            try {
              if (!audio.paused) audio.pause();
            } catch {
              // ignore
            }
            broadcastBardStatus();
          }
          return;
        }
        bardAppBackgrounded = false;
        if (!bardPausedByAppBackground) return;
        bardPausedByAppBackground = false;
        if (typeof document !== 'undefined' && document.hidden) {
          bardPausedByVisibility = true;
          return;
        }
        const curStat = worldBgmEngine.getStatus();
        const curVol = computeBardAudioVolume(curStat.volume, Boolean(curStat.ducked));
        if (
          !activeBardMuted &&
          !worldBgmEngine.hasExternalMuteOtherThan('rf_bard') &&
          curVol > 0.001 &&
          audio.paused
        ) {
          audio.volume = curVol;
          audio.muted = false;
          safePlayBardAudio(audio, (err) => {
            if (isNotAllowedPlayError(err)) {
              attachBardAutoplayRetry(audio, song.notes);
            }
          });
          broadcastBardStatus();
        }
      };
      window.addEventListener('furrytown:app-background', onAppBackground);
      bardAppBackgroundCleanup = () => {
        window.removeEventListener('furrytown:app-background', onAppBackground);
      };
    }

    let subscriptionReady = false;
    bardWorldBgmUnsub = worldBgmEngine.subscribe((nextStat) => {
      if (activeBardAudio !== audio) return;
      const nextVol = computeBardAudioVolume(nextStat.volume, Boolean(nextStat.ducked));
      const duckedByOther = worldBgmEngine.hasExternalMuteOtherThan('rf_bard');
      const isHidden = typeof document !== 'undefined' && document.hidden;
      audio.volume = nextVol;
      if (nextStat.muted !== lastObservedWorldMuted) {
        lastObservedWorldMuted = nextStat.muted;
        activeBardMuted = nextStat.muted;
        const shouldSilence = activeBardMuted || duckedByOther || nextVol <= 0.001;
        audio.muted = shouldSilence || bardAppBackgrounded;
        if (shouldSilence) {
          clearBardAutoplayRetry();
          bardPausedByVisibility = false;
          bardPausedByAppBackground = false;
          if (!audio.paused) audio.pause();
        } else if (subscriptionReady && audio.paused) {
          if (bardAppBackgrounded) {
            bardPausedByAppBackground = true;
          } else if (isHidden) {
            bardPausedByVisibility = true;
          } else {
            bardPausedByVisibility = false;
            bardPausedByAppBackground = false;
            safePlayBardAudio(audio, (err) => {
              if (isNotAllowedPlayError(err)) {
                attachBardAutoplayRetry(audio, song.notes);
              }
            });
          }
        }
        broadcastBardStatus();
      } else {
        const shouldSilence = activeBardMuted || duckedByOther || nextVol <= 0.001;
        audio.muted = shouldSilence || bardAppBackgrounded;
        if (shouldSilence) {
          clearBardAutoplayRetry();
          bardPausedByVisibility = false;
          bardPausedByAppBackground = false;
          if (!audio.paused) {
            audio.pause();
            broadcastBardStatus();
          }
        } else if (subscriptionReady && nextVol > 0.001 && audio.paused) {
          if (bardAppBackgrounded) {
            bardPausedByAppBackground = true;
          } else if (isHidden) {
            bardPausedByVisibility = true;
          } else {
            bardPausedByVisibility = false;
            bardPausedByAppBackground = false;
            safePlayBardAudio(audio, (err) => {
              if (isNotAllowedPlayError(err)) {
                attachBardAutoplayRetry(audio, song.notes);
              }
            });
            broadcastBardStatus();
          }
        }
      }
    });
    subscriptionReady = true;

    if (
      !activeBardMuted &&
      !initialDucked &&
      initialVol > 0.001 &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      bardPausedByVisibility = true;
    } else if (
      !activeBardMuted &&
      !initialDucked &&
      initialVol > 0.001 &&
      !bardAppBackgrounded &&
      !(typeof document !== 'undefined' && document.hidden)
    ) {
      safePlayBardAudio(audio, (err) => {
        if (activeBardAudio !== audio) return;
        if (bardAppBackgrounded) {
          bardPausedByAppBackground = true;
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          bardPausedByVisibility = true;
          return;
        }
        if (isNotAllowedPlayError(err)) {
          attachBardAutoplayRetry(audio, song.notes);
        } else if ((err as { name?: unknown } | null)?.name !== 'AbortError') {
          playBardHealingMelody(song.notes);
          broadcastBardStatus();
        }
      });
    }
  } catch {
    stopMagicShopBardBgm();
    playBardHealingMelody(song.notes);
  }
  broadcastBardStatus();
}

export const stopBardPerformance = stopMagicShopBardBgm;
export const playBardSongTrack = (songIdx: number) => startMagicShopBardBgm(songIdx);

let bardMelodyAudioCtx: AudioContext | null = null;
let bardMelodyMasterGain: GainNode | null = null;
let bardMelodyCompressor: DynamicsCompressorNode | null = null;
let bardMelodySfxCleanup: (() => void) | null = null;
let bardMelodyVisibilityCleanup: (() => void) | null = null;
let bardMelodySuspendedByVis = false;
let lastBardMelodyAt = -Infinity;
let activeBardMelodyVoices = 0;
const MAX_BARD_MELODY_VOICES = 16;
const BARD_MELODY_COOLDOWN_MS = 120;
const bardMelodyVoiceTimers = new Set<number>();

function syncBardMelodyMasterGain(): void {
  if (!bardMelodyAudioCtx || !bardMelodyMasterGain || bardMelodyAudioCtx.state === 'closed') {
    return;
  }
  const vol = soundEngine.getEffectiveSfxVolume();
  const target = vol <= 0.001 ? 0.0001 : Math.min(1, vol);
  try {
    bardMelodyMasterGain.gain.setTargetAtTime(target, bardMelodyAudioCtx.currentTime, 0.015);
  } catch {
    // ignore teardown races
  }
}

function disposeBardMelodyAudio(): void {
  if (typeof window !== 'undefined') {
    for (const timerId of bardMelodyVoiceTimers) {
      window.clearTimeout(timerId);
    }
  }
  bardMelodyVoiceTimers.clear();
  activeBardMelodyVoices = 0;
  lastBardMelodyAt = -Infinity;
  if (bardMelodySfxCleanup) {
    bardMelodySfxCleanup();
    bardMelodySfxCleanup = null;
  }
  if (bardMelodyVisibilityCleanup) {
    bardMelodyVisibilityCleanup();
    bardMelodyVisibilityCleanup = null;
  }
  bardMelodySuspendedByVis = false;
  if (bardMelodyMasterGain) {
    try {
      bardMelodyMasterGain.disconnect();
    } catch {
      // ignore
    }
    bardMelodyMasterGain = null;
  }
  if (bardMelodyCompressor) {
    try {
      bardMelodyCompressor.disconnect();
    } catch {
      // ignore
    }
    bardMelodyCompressor = null;
  }
  if (bardMelodyAudioCtx) {
    const toClose = bardMelodyAudioCtx;
    bardMelodyAudioCtx = null;
    if (toClose.state !== 'closed') {
      void toClose.close().catch(() => {});
    }
  }
}

function getOrCreateBardMelodyAudioContext(): { ctx: AudioContext; master: GainNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!bardMelodyAudioCtx || bardMelodyAudioCtx.state === 'closed' || !bardMelodyMasterGain) {
    if (bardMelodyAudioCtx?.state === 'closed') {
      for (const timerId of bardMelodyVoiceTimers) {
        window.clearTimeout(timerId);
      }
      bardMelodyVoiceTimers.clear();
      activeBardMelodyVoices = 0;
    }
    let ctx: AudioContext | null = null;
    let master: GainNode;
    let compressor: DynamicsCompressorNode | null = null;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      const vol = soundEngine.getEffectiveSfxVolume();
      master.gain.setValueAtTime(vol <= 0.001 ? 0.0001 : Math.min(1, vol), ctx.currentTime);
      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);
        master.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
    } catch {
      ctx?.close().catch(() => {});
      return null;
    }
    bardMelodyAudioCtx = ctx;
    bardMelodyMasterGain = master;
    bardMelodyCompressor = compressor;

    if (!bardMelodySfxCleanup) {
      const onSfxVolumeChanged = () => syncBardMelodyMasterGain();
      window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      bardMelodySfxCleanup = () => {
        window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      };
    }
    if (typeof document !== 'undefined' && !bardMelodyVisibilityCleanup) {
      const onVisibilityChange = () => {
        if (document.hidden) {
          if (bardMelodyAudioCtx && bardMelodyAudioCtx.state === 'running') {
            const ctx = bardMelodyAudioCtx;
            bardMelodySuspendedByVis = true;
            void ctx
              .suspend()
              .then(() => {
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  bardMelodyAudioCtx === ctx &&
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
                ) {
                  bardMelodySuspendedByVis = false;
                  if (soundEngine.getEffectiveSfxVolume() > 0.001) {
                    void ctx.resume().catch(() => {});
                  }
                }
              })
              .catch(() => {});
          }
          return;
        }
        if (bardMelodySuspendedByVis) {
          bardMelodySuspendedByVis = false;
          if (
            bardMelodyAudioCtx &&
            (bardMelodyAudioCtx.state === 'suspended' ||
              (bardMelodyAudioCtx.state as string) === 'interrupted') &&
            soundEngine.getEffectiveSfxVolume() > 0.001
          ) {
            void bardMelodyAudioCtx.resume().catch(() => {});
          }
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      bardMelodyVisibilityCleanup = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }
  }
  if (
    !(typeof document !== 'undefined' && document.hidden) &&
    (bardMelodyAudioCtx.state === 'suspended' ||
      (bardMelodyAudioCtx.state as string) === 'interrupted')
  ) {
    void bardMelodyAudioCtx.resume().catch(() => {});
  }
  return { ctx: bardMelodyAudioCtx, master: bardMelodyMasterGain };
}

/** Synthesizes a warm plucked-harp/lute healing arpeggio via WebAudio (zero external files!) */
export function playBardHealingMelody(notes: readonly number[] = BARD_HEAL_SONGS[0].notes): void {
  const sfxVol = soundEngine.getEffectiveSfxVolume();
  if (sfxVol <= 0.001) return;
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastBardMelodyAt < BARD_MELODY_COOLDOWN_MS) return;
  lastBardMelodyAt = nowMs;
  try {
    const graph = getOrCreateBardMelodyAudioContext();
    if (!graph) return;
    const { ctx, master } = graph;

    const scheduleNotes = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (
        bardMelodyAudioCtx !== ctx ||
        bardMelodyMasterGain !== master ||
        ctx.state !== 'running'
      ) {
        return;
      }
      if (soundEngine.getEffectiveSfxVolume() <= 0.001) return;
      try {
        const now = ctx.currentTime + 0.03;
        for (let idx = 0; idx < notes.length; idx++) {
          const freq = notes[idx];
          if (!Number.isFinite(freq) || freq <= 0) continue;
          if (activeBardMelodyVoices >= MAX_BARD_MELODY_VOICES) break;
          activeBardMelodyVoices += 1;

          const t = now + idx * 0.145;
          let released = false;
          let fallbackTimer: number | null = null;
          let osc: OscillatorNode | null = null;
          let overtone: OscillatorNode | null = null;
          let gain: GainNode | null = null;
          let overGain: GainNode | null = null;

          const release = () => {
            if (released) return;
            released = true;
            if (fallbackTimer !== null && typeof window !== 'undefined') {
              window.clearTimeout(fallbackTimer);
              bardMelodyVoiceTimers.delete(fallbackTimer);
              fallbackTimer = null;
            }
            if (bardMelodyAudioCtx === ctx) {
              activeBardMelodyVoices = Math.max(0, activeBardMelodyVoices - 1);
            }
            try {
              osc?.disconnect();
            } catch {
              // ignore
            }
            try {
              overtone?.disconnect();
            } catch {
              // ignore
            }
            try {
              overGain?.disconnect();
            } catch {
              // ignore
            }
            try {
              gain?.disconnect();
            } catch {
              // ignore
            }
          };

          try {
            osc = ctx.createOscillator();
            overtone = ctx.createOscillator();
            gain = ctx.createGain();
            overGain = ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            overtone.type = 'sine';
            overtone.frequency.setValueAtTime(freq * 2, t);

            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.11, t + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);

            overGain.gain.setValueAtTime(0.035, t);
            overGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.36);

            osc.connect(gain);
            overtone.connect(overGain);
            overGain.connect(gain);
            gain.connect(master);
            osc.onended = release;
            if (typeof window !== 'undefined') {
              fallbackTimer = window.setTimeout(
                release,
                Math.max(200, Math.ceil((idx * 0.145 + 0.85) * 1000))
              );
              bardMelodyVoiceTimers.add(fallbackTimer);
            }
            osc.start(t);
            overtone.start(t);
            osc.stop(t + 0.68);
            overtone.stop(t + 0.42);
          } catch {
            try {
              osc?.stop();
            } catch {
              // ignore
            }
            try {
              overtone?.stop();
            } catch {
              // ignore
            }
            release();
          }
        }
      } catch {
        soundEngine.playHeal();
      }
    };

    if (ctx.state === 'running') {
      scheduleNotes();
    } else if (
      ctx.state === 'suspended' ||
      (ctx.state as string) === 'interrupted'
    ) {
      if (typeof document !== 'undefined' && document.hidden) return;
      void ctx
        .resume()
        .then(() => {
          scheduleNotes();
        })
        .catch(() => {
          // Autoplay still blocked
        });
    }
  } catch {
    soundEngine.playHeal();
  }
}

interface RfMagicShopModalProps {
  initialTab?: 'shop' | 'bard';
  onClose: () => void;
  onCoinsChange: (nextCoins: number) => void;
  onCastVfx: (text: string, color: string, isHealSong?: boolean) => void;
}

export const RfMagicShopModal: React.FC<RfMagicShopModalProps> = ({
  initialTab = 'shop',
  onClose,
  onCoinsChange,
  onCastVfx,
}) => {
  const [tab, setTab] = useState<'shop' | 'bard'>(initialTab);
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [save, setSave] = useState<RfMagicShopSave>(() => loadMagicShopSave());
  const saveRef = useRef<RfMagicShopSave>(save);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [feedback, setFeedback] = useState<string>(
    '欢迎来到星弦魔法杂货铺！挑些好玩的魔法小玩意，或者坐下听我弹一首治愈吟游曲吧～'
  );
  const [feedbackIsErr, setFeedbackIsErr] = useState<boolean>(false);
  const [activeSongIdx, setActiveSongIdx] = useState<number>(() => getSavedMagicShopSongIdx());
  const [playingSongIdx, setPlayingSongIdx] = useState<number | null>(() => {
    const st = getMagicShopBardStatus();
    return st.playing ? st.songIdx : null;
  });

  useEffect(() => {
    const syncBardStatus = () => {
      const st = getMagicShopBardStatus();
      setPlayingSongIdx(st.playing ? st.songIdx : null);
      if (st.playing) {
        setActiveSongIdx(st.songIdx);
      }
    };
    syncBardStatus();
    window.addEventListener(BARD_BGM_EVENT, syncBardStatus);
    return () => {
      window.removeEventListener(BARD_BGM_EVENT, syncBardStatus);
      disposeBardMelodyAudio();
    };
  }, []);

  useEffect(() => {
    const syncCoins = () => {
      setCoins(getTownHoneyCoins());
    };
    const syncSlot = () => {
      backdropPointerDownRef.current = false;
      const freshSave = loadMagicShopSave();
      saveRef.current = freshSave;
      setSave(freshSave);
      setCoins(getTownHoneyCoins());
      const nextUnlockedCount = freshSave.ownedIds.includes('wolf_bard_songbook')
        ? BARD_HEAL_SONGS.length
        : 3;
      if (activeBardAudio && activeBardSongIdx >= nextUnlockedCount) {
        startMagicShopBardBgm(0);
      }
      setActiveSongIdx(getSavedMagicShopSongIdx());
      const st = getMagicShopBardStatus();
      setPlayingSongIdx(st.playing ? st.songIdx : null);
      setFeedback('欢迎来到星弦魔法杂货铺！挑些好玩的魔法小玩意，或者坐下听我弹一首治愈吟游曲吧～');
      setFeedbackIsErr(false);
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('storage', syncCoins);
    window.addEventListener('furrytown:save-slot-changed', syncSlot);
    return () => {
      backdropPointerDownRef.current = false;
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('storage', syncCoins);
      window.removeEventListener('furrytown:save-slot-changed', syncSlot);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (!isElementTopmostDialog(modalRef.current ?? dialogRootRef.current)) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, false);
    // Notice: closing the modal intentionally KEEPS RF's chosen bard BGM playing in the Magic Shop!
    return () => window.removeEventListener('keydown', onKey, false);
  }, []);

  const handleBuyOrUse = (item: RfMagicTrinket) => {
    const latest = loadMagicShopSave();
    const owned = latest.ownedIds.includes(item.id);
    if (owned) {
      saveRef.current = latest;
      setSave(latest);
      soundEngine.playSecretUnlock();
      setFeedback(item.castText);
      setFeedbackIsErr(false);
      onCastVfx(item.castText, item.color, false);
      return;
    }
    const curCoins = getTownHoneyCoins();
    if (curCoins < item.price) {
      saveRef.current = latest;
      setSave(latest);
      setCoins(curCoins);
      soundEngine.playClick();
      setFeedback(`蜜罐币还差 ${item.price - curCoins} 枚喔！可以先去听我唱治愈歌领每日赏金，或逛逛农场/夜市～`);
      setFeedbackIsErr(true);
      return;
    }
    const nextSave: RfMagicShopSave = {
      ...latest,
      ownedIds: Array.from(new Set([...latest.ownedIds, item.id])),
    };
    if (!saveMagicShopSave(nextSave)) {
      soundEngine.playHurt();
      setFeedback('本地存档写入失败（空间已满或无痕受限），未扣除蜜罐币，请清理空间后重试。');
      setFeedbackIsErr(true);
      return;
    }
    const credit = tryAddTownHoneyCoins(-item.price, { skipArcadeMultiplier: true });
    const persistedCoins = getTownHoneyCoins();
    if (
      !credit.ok ||
      !Number.isFinite(credit.coins) ||
      (item.price > 0 && persistedCoins > curCoins - item.price)
    ) {
      saveMagicShopSave(latest);
      saveRef.current = latest;
      setSave(latest);
      soundEngine.playHurt();
      setCoins(persistedCoins);
      setFeedback('蜜罐币扣款同步失败，本次购买已取消且未扣除费用，请重试。');
      setFeedbackIsErr(true);
      return;
    }
    const nextCoins = credit.coins;
    saveRef.current = nextSave;
    setSave(nextSave);
    setCoins(nextCoins);
    onCoinsChange(nextCoins);
    soundEngine.playSecretUnlock();
    setFeedback(`购入【${item.name}】！${item.castText}`);
    setFeedbackIsErr(false);
    onCastVfx(`获得【${item.name}】！`, item.color, false);
  };

  const unlockedSongCount = save.ownedIds.includes('wolf_bard_songbook') ? BARD_HEAL_SONGS.length : 3;

  const handleSingHealSong = (songIdx: number) => {
    if (songIdx < 0 || songIdx >= unlockedSongCount) return;
    const song = BARD_HEAL_SONGS[songIdx % BARD_HEAL_SONGS.length];
    setActiveSongIdx(songIdx);
    startMagicShopBardBgm(songIdx);
    const st = getMagicShopBardStatus();
    setPlayingSongIdx(st.playing ? st.songIdx : null);
    const res = claimDailyActivityReward('rf_bard_heal' as DailyCozyActivityId, 10, 2);
    setCoins(res.coinsTotal);
    onCoinsChange(res.coinsTotal);
    const latest = loadMagicShopSave();
    const nextSave: RfMagicShopSave = { ...latest, healsCount: latest.healsCount + 1 };
    if (saveMagicShopSave(nextSave)) {
      saveRef.current = nextSave;
      setSave(nextSave);
    } else {
      saveRef.current = latest;
      setSave(latest);
    }
    const baseRewardSuffix = res.granted
      ? `（每日吟游治愈礼 +${res.coinsEarned} 蜜罐币 · ${res.usedToday}/${res.dailyLimit}）`
      : st.muted
        ? ''
        : '（已切换为当前星弦魔法铺背景吟唱曲！）';
    const rewardSuffix = st.muted
      ? `${baseRewardSuffix}（当前背景音乐已静音，点右上角音乐图标即可聆听）`
      : baseRewardSuffix;
    const msg = `${song.title}：${song.lyric} ${rewardSuffix}`;
    setFeedback(msg);
    setFeedbackIsErr(false);
    onCastVfx(`已点播 ${song.title} · 治愈祝福生效！`, '#34d399', true);
  };

  return (
    <div
      ref={dialogRootRef}
      role="dialog"
      aria-modal="true"
      aria-label="星弦魔法铺"
      data-px-theme="magic"
      style={MAGIC_THEME_VARS}
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#06050e]/82 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onPointerDown={(e) => {
        backdropPointerDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropPointerDownRef.current && e.target === e.currentTarget;
        backdropPointerDownRef.current = false;
        if (shouldClose && modalRef.current?.getAttribute('data-px-fullscreen') !== 'true') {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal flex max-h-full w-full max-w-[680px] flex-col overflow-hidden [@media(max-height:480px)]:h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-modal-head flex items-center justify-between gap-2 px-3.5 py-2.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 [@media(max-height:460px)]:gap-1.5">
            <StorySpeakerPortrait
              speakerId="rf_cui"
              speakerName="崔铭哲"
              dialogueText={feedback}
              size="sm"
              tone="amber"
              className="[@media(max-height:460px)]:!h-9 [@media(max-height:460px)]:!w-9"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)]">
                RF崔铭哲 · 星弦魔法杂货铺 & 吟游治愈台
              </h2>
              <div className="truncate text-[10px] font-bold text-sky-200/85 [@media(max-height:460px)]:hidden">
                蓝白金瞳魔导狼店主 · 售卖奇趣魔法小物 · 弹唱治愈吟游曲
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="px-plate text-xs font-black text-amber-200">
              <PixelUiIcon name="honey" size={14} />
              <span>{coins}</span>
            </span>
            <button type="button" onClick={onClose} className="px-close h-7 w-7" aria-label="关闭">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-2 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1">
          <div
            role="tablist"
            aria-label="星弦魔法铺分页"
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const order: readonly ('shop' | 'bard')[] = ['shop', 'bard'];
              const tabs = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              );
              const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
              const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(tab);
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
              setTab(order[nextIdx]);
              tabs[nextIdx]?.focus({ preventScroll: true });
            }}
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              role="tab"
              id="rf-magic-tab-shop"
              aria-selected={tab === 'shop'}
              aria-controls={tab === 'shop' ? 'rf-magic-panel-shop' : undefined}
              tabIndex={tab === 'shop' ? 0 : -1}
              onClick={() => {
                soundEngine.playClick();
                setTab('shop');
              }}
              data-active={tab === 'shop' ? 'true' : 'false'}
              className={`px-tab text-xs ${
                tab === 'shop' ? '!bg-[var(--px-accent)] !bg-none !text-[var(--px-accent-fg)]' : ''
              }`}
            >
              <PixelUiIcon name="chest" size={14} />
              魔法小玩意 ({save.ownedIds.length}/{RF_MAGIC_TRINKETS.length})
            </button>
            <button
              type="button"
              role="tab"
              id="rf-magic-tab-bard"
              aria-selected={tab === 'bard'}
              aria-controls={tab === 'bard' ? 'rf-magic-panel-bard' : undefined}
              tabIndex={tab === 'bard' ? 0 : -1}
              onClick={() => {
                soundEngine.playClick();
                setTab('bard');
              }}
              data-active={tab === 'bard' ? 'true' : 'false'}
              className={`px-tab text-xs ${
                tab === 'bard' ? '!bg-[var(--px-accent)] !bg-none !text-[var(--px-accent-fg)]' : ''
              }`}
            >
              <PixelUiIcon name="music" size={14} />
              吟游诗人治愈演出
            </button>
          </div>
          <span className="hidden items-center gap-1 text-[10px] font-bold text-indigo-200/85 sm:inline-flex [@media(max-height:460px)]:hidden">
            <PixelUiIcon name="sparkle" size={12} />
            已接受治愈弹唱 {save.healsCount} 次
          </span>
        </div>

        {/* RF Cui Dialogue Banner */}
        <div
          role={feedbackIsErr ? 'alert' : 'status'}
          aria-live={feedbackIsErr ? 'assertive' : 'polite'}
          className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[#191638] px-3.5 py-2 text-xs leading-relaxed text-sky-100 [@media(max-height:460px)]:truncate [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[11px] [@media(max-height:460px)]:leading-snug"
        >
          <span className="px-badge mr-1.5 inline-flex items-center gap-1 border-sky-400/70 bg-[#0d1430] text-[10px] text-sky-200">
            <PixelUiIcon name="paw" size={11} />
            <span>RF崔铭哲</span>
          </span>
          {feedback}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--px-bg)] p-3.5 [@media(max-height:460px)]:p-2">
          {tab === 'shop' ? (
            <div
              id="rf-magic-panel-shop"
              role="tabpanel"
              aria-labelledby="rf-magic-tab-shop"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              {RF_MAGIC_TRINKETS.map((item) => {
                const owned = save.ownedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`px-card flex flex-col justify-between gap-2 p-2.5 transition-colors ${
                      owned ? '!border-emerald-400 bg-[#15282c]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
                            <PixelUiIcon name={item.icon} size={15} />
                          </span>
                          <span className="text-xs font-black text-[var(--px-head-fg)]">{item.name}</span>
                        </div>
                        <span className="px-badge text-[10px] text-sky-200">
                          {item.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[var(--px-fg)]/85">{item.desc}</p>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      {owned ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-300">
                          <PixelUiIcon name="check" size={12} /> 已收藏
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-black text-amber-300">
                          <PixelUiIcon name="honey" size={13} /> {item.price}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleBuyOrUse(item)}
                        className={`px-btn text-[11px] ${owned ? '' : 'px-btn-accent'}`}
                      >
                        <PixelUiIcon name="sparkle" size={12} />
                        {owned ? '把玩 / 施放' : '购买小物'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              id="rf-magic-panel-bard"
              role="tabpanel"
              aria-labelledby="rf-magic-tab-bard"
              className="flex flex-col gap-3"
            >
              <div className="px-card !border-emerald-400/75 bg-[#17233b] p-3.5">
                <div className="flex items-center gap-2 text-sm font-black text-emerald-200">
                  <PixelUiIcon name="heart" size={15} />
                  吟游魔导狼 · 治愈竖琴弹唱
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--px-fg)]/90">
                  旅途疲惫或刷完地牢副本累了？点选下方曲目，RF崔铭哲会现场拨动星弦鲁特琴为你唱歌治疗，释放治愈星辉并送上每日祝福蜜罐币（每日可领 2 次，每次 +10 蜜罐币）！
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {BARD_HEAL_SONGS.map((song, idx) => {
                  const locked = idx >= unlockedSongCount;
                  const isPlaying = activeSongIdx === idx;
                  return (
                    <div
                      key={song.title}
                      className={`px-card flex flex-col justify-between gap-2 p-3 ${
                        isPlaying ? '!border-amber-300' : ''
                      } ${locked ? 'opacity-65' : ''}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-200">
                            <PixelUiIcon
                              name={locked ? 'lock' : playingSongIdx === idx ? 'volume' : 'music'}
                              size={13}
                            />
                            {song.title}
                          </span>
                          {playingSongIdx === idx && (
                            <span className="px-badge animate-pulse border-emerald-400 bg-[#0e2d24] text-[10px] text-emerald-200">
                              演奏中
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-bold text-sky-300/85">
                          {song.sourceCredit}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[var(--px-fg)]/85">
                          {locked
                            ? '在商店购入【蓝白狼吟游手绘歌集】即可解锁这首限定安可治愈曲！'
                            : song.lyric}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => handleSingHealSong(idx)}
                        className={`px-btn w-full justify-center text-xs disabled:opacity-45 ${
                          playingSongIdx === idx ? '' : 'px-btn-accent'
                        }`}
                      >
                        {playingSongIdx === idx ? (
                          <>
                            <PixelUiIcon name="volume" size={14} /> 当前店铺演奏中（点击重播治愈）
                          </>
                        ) : (
                          <>
                            <PixelUiIcon name={locked ? 'lock' : 'music'} size={14} />
                            {locked ? '待解锁歌集' : '切换为当前店铺吟唱曲'}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
