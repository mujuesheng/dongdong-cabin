/**
 * Persistent 16×16 Pixel Art Mural store & starter templates for 《东东的小屋》.
 *
 * Uses a module-level in-memory cache synchronized on load/save/clear so the
 * 60 FPS Living Room canvas renderer (`terrariaScenes.ts`) can read the active
 * mural every frame with ZERO `localStorage` access inside the animation loop.
 */

export const MURAL_SIZE = 16;
export const MURAL_CELL_COUNT = MURAL_SIZE * MURAL_SIZE; // 256
export const MURAL_STORAGE_KEY = 'dongdong_custom_mural_v1';
export const MURAL_REWARD_STORAGE_KEY = 'dongdong_mural_rewarded_v1';

/**
 * 24 crisp Stardew Valley cozy earth/pastel + Neon accent colors.
 */
export const MURAL_PALETTE: readonly string[] = [
  // Row 1: Warm Wood, Ink & Neutrals
  '#18181b',
  '#4a2b16',
  '#8b522c',
  '#cf9359',
  '#fef3c7',
  '#ffffff',
  '#94a3b8',
  '#334155',
  // Row 2: Berry, Fox, Honey & Sakura
  '#991b1b',
  '#ef4444',
  '#f97316',
  '#facc15',
  '#fde047',
  '#ec4899',
  '#f472b6',
  '#fbcfe8',
  // Row 3: Meadow, Ocean & Cyber Neon
  '#15803d',
  '#22c55e',
  '#4ade80',
  '#00f5ff',
  '#38bdf8',
  '#2563eb',
  '#7c3aed',
  '#c084fc',
] as const;

export const MURAL_PALETTE_LABELS: Readonly<Record<string, string>> = {
  '#18181b': '墨炭黑',
  '#4a2b16': '橡木棕',
  '#8b522c': '焦糖木',
  '#cf9359': '蜂蜜橡',
  '#fef3c7': '奶油白',
  '#ffffff': '纯雪白',
  '#94a3b8': '雾石灰',
  '#334155': '岩板蓝灰',
  '#991b1b': '红酒暗红',
  '#ef4444': '番茄正红',
  '#f97316': '小赤狐橘',
  '#facc15': '蜜罐金黄',
  '#fde047': '暖禾浅黄',
  '#ec4899': '霓虹玫红',
  '#f472b6': '樱花甜粉',
  '#fbcfe8': '棉花糖粉',
  '#15803d': '松林深绿',
  '#22c55e': '草地翠绿',
  '#4ade80': '荧光薄荷',
  '#00f5ff': '赛博霓虹青',
  '#38bdf8': '晴空天蓝',
  '#2563eb': '宝石海蓝',
  '#7c3aed': '星穹紫罗兰',
  '#c084fc': '魔幻浅紫',
};

export interface MuralTemplate {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly grid: readonly string[];
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function createEmptyMuralGrid(): string[] {
  return new Array<string>(MURAL_CELL_COUNT).fill('');
}

function buildTemplateGrid(rows: readonly string[], colorMap: Readonly<Record<string, string>>): string[] {
  const grid = createEmptyMuralGrid();
  for (let y = 0; y < MURAL_SIZE; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < MURAL_SIZE; x++) {
      const ch = row[x] ?? '.';
      const hex = colorMap[ch];
      grid[y * MURAL_SIZE + x] = hex ?? '';
    }
  }
  return grid;
}

/**
 * 4 Adorable Built-in 16×16 Starter Templates.
 */
export const MURAL_TEMPLATES: readonly MuralTemplate[] = [
  {
    id: 'little_fox',
    name: '小赤狐',
    emoji: '✦',
    grid: buildTemplateGrid(
      [
        '..K..........K..',
        '.KBK........KBK.',
        '.KBOK......KOBK.',
        '.KOCOKKKKKKOCOK.',
        '.KOCOOOOOOOOCOK.',
        '.KOOOOOGGOOOOOK.',
        '.KOOOOOOOOOOOOK.',
        'KOOOWKOOOOWKOOOK',
        'KOOPKKOOOOKKPOOK',
        'KWWPWWOOOOWWPWWK',
        '.KWWWWWKKWWWWWK.',
        '..KWWWWWWWWWWK..',
        '...KKRRRRRRKK...',
        '..KRRRRYYRRRRK..',
        '..KOOOKYYKOOOK..',
        '...KKK.KK.KKK...',
      ],
      {
        K: '#18181b',
        B: '#4a2b16',
        O: '#f97316',
        G: '#cf9359',
        C: '#fef3c7',
        W: '#ffffff',
        P: '#f472b6',
        R: '#ef4444',
        Y: '#facc15',
      }
    ),
  },
  {
    id: 'pixel_heart',
    name: '像素甜心',
    emoji: '♡',
    grid: buildTemplateGrid(
      [
        '.Y..............',
        '...KKKK..KKKK...',
        '..KRRRRKKRRRRK..',
        '.KRWWPRRRRRRRDK.',
        'KRRWWRRRRRRRRRDK',
        'KRRPRRRRRRRRRRDK',
        'KRRRRRRRRRRRRDDK',
        'KRRRRRRRRRRRRDDK',
        '.KRRRRRRRRRRDDK.',
        '..KRRRRRRRRDDK..',
        '...KRRRRRRDDK...',
        '....KRRRRDDK....',
        '.....KRRDDK.....',
        '......KDDK...Y..',
        '.......KK...YWY.',
        '.............Y..',
      ],
      {
        K: '#18181b',
        R: '#ef4444',
        D: '#991b1b',
        P: '#f472b6',
        W: '#ffffff',
        Y: '#fde047',
      }
    ),
  },
  {
    id: 'sakura_petal',
    name: '樱花瓣',
    emoji: '✿',
    grid: buildTemplateGrid(
      [
        '.....MM..MM.....',
        '....MPPMMPPM....',
        '....MPLPPLPM....',
        '.MM..MLLLLM..MM.',
        'MPPM.MWWWWM.MPPM',
        'MPLPMMWYYWMMPLPM',
        'MLLPPLWYYWLPPLLM',
        '.MMLLPYOOYPLLMM.',
        '...MMWYOOYWMM...',
        '..MPLWWYYWWLPM..',
        '..MPPLPMMPLPPM..',
        '.MPPLLM..MLLPPM.',
        '.MPPMM....MMPPM.',
        '..MM......MMGG..',
        '............GDD.',
        '.............DD.',
      ],
      {
        M: '#ec4899',
        P: '#f472b6',
        L: '#fbcfe8',
        W: '#ffffff',
        Y: '#facc15',
        O: '#f97316',
        G: '#22c55e',
        D: '#15803d',
      }
    ),
  },
  {
    id: 'starlight_sword',
    name: '星穹宝剑',
    emoji: '★',
    grid: buildTemplateGrid(
      [
        '............KKK.',
        '...........KWWCK',
        '..G.......KWWBCK',
        '.GWG.....KWWBVCK',
        '..G.....KWWBVVK.',
        '.......KWWBVVK..',
        '......KWWBVVK...',
        '..KK.KWWBVVK....',
        '..KYKWWBVVK.....',
        '...KGYBVVK...G..',
        '....KGYVK...GLG.',
        '...KHGGYK....G..',
        '..KHHKYYK.......',
        '.KRHK..KK.......',
        '.KRRK...........',
        '..KK............',
      ],
      {
        K: '#18181b',
        W: '#ffffff',
        C: '#00f5ff',
        B: '#38bdf8',
        V: '#7c3aed',
        L: '#c084fc',
        Y: '#facc15',
        G: '#fde047',
        H: '#4a2b16',
        R: '#ef4444',
      }
    ),
  },
];

// ---------------------------------------------------------------------------
// Sanitization & In-Memory Cache (Zero localStorage reads in 60 FPS loop!)
// ---------------------------------------------------------------------------

let cacheInitialized = false;
let cachedMural: string[] | null = null;

function sanitizeGrid(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length !== MURAL_CELL_COUNT) {
    return null;
  }
  const clean = new Array<string>(MURAL_CELL_COUNT);
  let hasPixel = false;
  for (let i = 0; i < MURAL_CELL_COUNT; i++) {
    const val = raw[i];
    if (typeof val === 'string' && HEX_COLOR_RE.test(val)) {
      clean[i] = val.toLowerCase();
      hasPixel = true;
    } else {
      clean[i] = '';
    }
  }
  return hasPixel ? clean : null;
}

/**
 * Reads the persisted 16×16 custom mural from `localStorage` and refreshes
 * the in-memory cache. Returns a fresh copy of the 256-cell grid, or `null`
 * if no mural is saved.
 */
export function loadCustomMural(): string[] | null {
  cacheInitialized = true;
  if (typeof window === 'undefined') {
    cachedMural = null;
    return null;
  }
  try {
    const raw = window.localStorage.getItem(MURAL_STORAGE_KEY);
    if (!raw) {
      cachedMural = null;
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeGrid(parsed);
    cachedMural = sanitized;
    return sanitized ? [...sanitized] : null;
  } catch {
    cachedMural = null;
    return null;
  }
}

/**
 * Returns the cached 16×16 mural directly from memory for 60 FPS rendering.
 * Reads `localStorage` at most once on first invocation; subsequent calls
 * perform zero storage I/O.
 */
export function getCachedCustomMural(): string[] | null {
  if (!cacheInitialized) {
    loadCustomMural();
  }
  return cachedMural;
}

/**
 * Persists a 16×16 mural grid to `localStorage` and immediately updates the
 * in-memory cache so the Living Room wall updates on the very next frame.
 * Returns `true` when persisted successfully, or `false` on storage failure
 * (e.g. `QuotaExceededError` or restricted private storage).
 */
export function saveCustomMural(grid: string[]): boolean {
  const sanitized = sanitizeGrid(grid);

  if (typeof window === 'undefined') {
    cacheInitialized = true;
    cachedMural = sanitized;
    return true;
  }
  try {
    if (sanitized) {
      window.localStorage.setItem(MURAL_STORAGE_KEY, JSON.stringify(sanitized));
    } else {
      window.localStorage.removeItem(MURAL_STORAGE_KEY);
    }
    cacheInitialized = true;
    cachedMural = sanitized;
    try {
      window.dispatchEvent(new CustomEvent('dongdong:mural-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Invalidates the in-memory mural cache so the next read/render reloads from
 * `localStorage` (e.g. after save-slot switches, JSON backup restore, or cloud sync).
 */
export function invalidateCustomMuralCache(): void {
  cacheInitialized = false;
  cachedMural = null;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e: StorageEvent) => {
    if (!e.key || e.key === MURAL_STORAGE_KEY) {
      invalidateCustomMuralCache();
    }
  });
  window.addEventListener('furrytown:save-slot-changed', invalidateCustomMuralCache);
}

/**
 * Removes the saved mural from `localStorage` and clears the in-memory cache.
 */
export function clearCustomMural(): void {
  if (typeof window === 'undefined') {
    cacheInitialized = true;
    cachedMural = null;
    return;
  }
  try {
    window.localStorage.removeItem(MURAL_STORAGE_KEY);
    cacheInitialized = true;
    cachedMural = null;
    try {
      window.dispatchEvent(new CustomEvent('dongdong:mural-changed'));
    } catch {
      // Ignore post-clear event dispatch errors
    }
  } catch {
    // Ignore restricted storage
  }
}
