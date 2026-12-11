export type TownSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export const TOWN_SEASONS: readonly {
  id: TownSeason;
  emoji: string;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    id: 'spring',
    emoji: '🌸',
    label: '樱花春日',
    shortLabel: '春',
    desc: '粉樱漫舞 · 和煦微风',
  },
  {
    id: 'summer',
    emoji: '☀️',
    label: '仲夏萤火',
    shortLabel: '夏',
    desc: '蝉鸣暖阳 · 流萤点点',
  },
  {
    id: 'autumn',
    emoji: '🍁',
    label: '枫叶金秋',
    shortLabel: '秋',
    desc: '红枫飒飒 · 暖金落晖',
  },
  {
    id: 'winter',
    emoji: '❄️',
    label: '初雪星夜',
    shortLabel: '冬',
    desc: '碎雪轻扬 · 冰晶微光',
  },
];

const SEASON_STORAGE_KEY = 'dongdong_town_season_v1';
const SEASON_ORDER: readonly TownSeason[] = ['spring', 'summer', 'autumn', 'winter'];

function isTownSeason(value: unknown): value is TownSeason {
  return value === 'spring' || value === 'summer' || value === 'autumn' || value === 'winter';
}

export function loadTownSeason(): TownSeason {
  if (typeof window === 'undefined') return 'spring';
  try {
    const raw = window.localStorage.getItem(SEASON_STORAGE_KEY);
    if (isTownSeason(raw)) return raw;
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'spring';
}

export function saveTownSeason(season: TownSeason): TownSeason {
  const next: TownSeason = isTownSeason(season) ? season : 'spring';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SEASON_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors in restricted environments
    }
    try {
      window.dispatchEvent(new CustomEvent<TownSeason>('dongdong:season-changed', { detail: next }));
    } catch {
      // Ignore event dispatch errors
    }
  }
  return next;
}

export function cycleTownSeason(): TownSeason {
  const current = loadTownSeason();
  const idx = SEASON_ORDER.indexOf(current);
  const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
  return saveTownSeason(next);
}

export function getTownSeasonMeta(season: TownSeason) {
  for (let i = 0; i < TOWN_SEASONS.length; i++) {
    if (TOWN_SEASONS[i].id === season) return TOWN_SEASONS[i];
  }
  return TOWN_SEASONS[0];
}
