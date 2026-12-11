import { useEffect, useMemo, useState } from 'react';
import { Compass, MapPin, Sparkles, X } from 'lucide-react';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import { DEFAULT_LYING_FLAT_SAVE, loadLyingFlatSave } from '../lib/lyingFlatTypes';
import { isRailwayUnlocked } from '../lib/anomalyTrainData';
import {
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';

interface WorldMapModalProps {
  open: boolean;
  currentZone: WorldZone;
  onSelectZone: (zone: WorldZone) => void;
  onOpenArcade?: () => void;
  onOpen3DIsland?: () => void;
  onClose: () => void;
}

interface HollowSaveSummary {
  doubleJump: boolean;
  dash: boolean;
  maskShard: boolean;
  bossDefeated: boolean;
  visited: string[];
}

const DEFAULT_HOLLOW_SAVE: HollowSaveSummary = {
  doubleJump: false,
  dash: false,
  maskShard: false,
  bossDefeated: false,
  visited: [],
};

function readHollowSave(): HollowSaveSummary {
  try {
    const raw = localStorage.getItem('dongdong_hollow_save_v1');
    if (!raw) return DEFAULT_HOLLOW_SAVE;
    const parsed = JSON.parse(raw) as Partial<HollowSaveSummary> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_HOLLOW_SAVE;
    return {
      doubleJump: Boolean(parsed.doubleJump),
      dash: Boolean(parsed.dash),
      maskShard: Boolean(parsed.maskShard),
      bossDefeated: Boolean(parsed.bossDefeated),
      visited: Array.isArray(parsed.visited)
        ? parsed.visited.filter((v): v is string => typeof v === 'string')
        : [],
    };
  } catch {
    return DEFAULT_HOLLOW_SAVE;
  }
}

interface PinDef {
  id: WorldZone;
  emoji: string;
  label: string;
  x: number;
  y: number;
  badgeColor: string;
}

// 1:1 aligned directly above/below each bespoke miniature landmark diorama!
const OUTDOOR_PINS: PinDef[] = [
  { id: 'pond', emoji: '🎣', label: '绒溪鱼塘', x: 84, y: 156, badgeColor: '#0284c7' },
  { id: 'farm', emoji: '🌾', label: '像素农场', x: 218, y: 146, badgeColor: '#d97706' },
  { id: 'yard', emoji: '🏡', label: '小屋庭院', x: 356, y: 138, badgeColor: '#16a34a' },
  { id: 'station', emoji: '🚉', label: '森林车站', x: 494, y: 146, badgeColor: '#2563eb' },
  { id: 'hotspring', emoji: '♨️', label: '樱花温泉', x: 632, y: 138, badgeColor: '#db2777' },
  { id: 'market', emoji: '🏮', label: '福瑞夜市', x: 770, y: 154, badgeColor: '#dc2626' },
];

const INDOOR_PINS: PinDef[] = [
  { id: 'living', emoji: '🛋️', label: '一楼客厅', x: 344, y: 235, badgeColor: '#b45309' },
  { id: 'loft', emoji: '🎮', label: '二楼阁楼', x: 472, y: 235, badgeColor: '#7c3aed' },
  { id: 'sunroom', emoji: '🔭', label: '星穹展馆', x: 600, y: 235, badgeColor: '#4f46e5' },
  { id: 'arcade', emoji: '🕹️', label: '像素游艺厅', x: 734, y: 235, badgeColor: '#e11d48' },
];

const DUNGEON_STAGES = [
  {
    id: 'stage1',
    floor: '1-1 ~ 1-5',
    title: '🌿 第一大层',
    sub: '8大生态 · 领主',
    x: 38,
    w: 136,
    accent: '#34d399',
    bg: '#0c2924',
  },
  {
    id: 'stage2',
    floor: '2-1 ~ 2-5',
    title: '🔮 第二大层',
    sub: '8大生态 · 精英',
    x: 192,
    w: 136,
    accent: '#c084fc',
    bg: '#23133b',
  },
  {
    id: 'stage3',
    floor: '3-1 ~ 3-5',
    title: '🌌 第三大层',
    sub: '8大生态 · 终局',
    x: 346,
    w: 136,
    accent: '#fb7185',
    bg: '#341122',
  },
] as const;

interface SeasonMapPalette {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  mtnFar: string;
  mtnNear: string;
  snowCap: string;
  meadowTop: string;
  meadowBot: string;
  meadowPatch: string;
  treeA: string;
  treeB: string;
  treeHi: string;
  treeStroke: string;
  onsenTreeA: string;
  onsenTreeB: string;
  onsenTreeHi: string;
  trailCol: string;
  trailHi: string;
  waterA: string;
  waterB: string;
  isWinter: boolean;
  isAutumn: boolean;
  isSpring: boolean;
}

const SEASON_MAP_PALETTES: Readonly<Record<TownSeason, SeasonMapPalette>> = {
  spring: {
    skyTop: '#efe2bc',
    skyMid: '#f7ecc9',
    skyBot: '#ebd5a4',
    mtnFar: '#8fae9e',
    mtnNear: '#749e86',
    snowCap: '#fffdf5',
    meadowTop: '#cae4a0',
    meadowBot: '#9fc973',
    meadowPatch: '#d9eead',
    treeA: '#2a8544',
    treeB: '#46a856',
    treeHi: '#f9a8d4',
    treeStroke: '#144524',
    onsenTreeA: '#f472b6',
    onsenTreeB: '#fbcfe8',
    onsenTreeHi: '#fff1f2',
    trailCol: '#8b5a2b',
    trailHi: '#d4a373',
    waterA: '#7dd3fc',
    waterB: '#0ea5e9',
    isWinter: false,
    isAutumn: false,
    isSpring: true,
  },
  summer: {
    skyTop: '#e7deb5',
    skyMid: '#f4ebc4',
    skyBot: '#e5cf97',
    mtnFar: '#6b968e',
    mtnNear: '#4d826e',
    snowCap: '#fefce8',
    meadowTop: '#9fd479',
    meadowBot: '#73b358',
    meadowPatch: '#b7e28f',
    treeA: '#1b6b36',
    treeB: '#2d8a47',
    treeHi: '#86efac',
    treeStroke: '#0d3b1e',
    onsenTreeA: '#16a34a',
    onsenTreeB: '#4ade80',
    onsenTreeHi: '#ef4444',
    trailCol: '#7c4d24',
    trailHi: '#c89563',
    waterA: '#38bdf8',
    waterB: '#0284c7',
    isWinter: false,
    isAutumn: false,
    isSpring: false,
  },
  autumn: {
    skyTop: '#eed3a6',
    skyMid: '#f5dfb8',
    skyBot: '#e6be83',
    mtnFar: '#9c7e74',
    mtnNear: '#8a6252',
    snowCap: '#fef3c7',
    meadowTop: '#dfc17b',
    meadowBot: '#c69a4e',
    meadowPatch: '#ebce8c',
    treeA: '#c2410c',
    treeB: '#d97706',
    treeHi: '#fde047',
    treeStroke: '#451a03',
    onsenTreeA: '#dc2626',
    onsenTreeB: '#f97316',
    onsenTreeHi: '#facc15',
    trailCol: '#78350f',
    trailHi: '#d97706',
    waterA: '#60a5fa',
    waterB: '#1d4ed8',
    isWinter: false,
    isAutumn: true,
    isSpring: false,
  },
  winter: {
    skyTop: '#d7e3f0',
    skyMid: '#e6eff8',
    skyBot: '#cfddeb',
    mtnFar: '#7d96b4',
    mtnNear: '#627c9e',
    snowCap: '#ffffff',
    meadowTop: '#edf5fc',
    meadowBot: '#d3e4f4',
    meadowPatch: '#ffffff',
    treeA: '#2c5358',
    treeB: '#3b6d72',
    treeHi: '#f8fafc',
    treeStroke: '#173038',
    onsenTreeA: '#cbd5e1',
    onsenTreeB: '#f1f5f9',
    onsenTreeHi: '#ffffff',
    trailCol: '#788496',
    trailHi: '#cbd5e1',
    waterA: '#7dd3fc',
    waterB: '#0369a1',
    isWinter: true,
    isAutumn: false,
    isSpring: false,
  },
};

export function WorldMapModal({
  open,
  currentZone,
  onSelectZone,
  onOpenArcade,
  onOpen3DIsland,
  onClose,
}: WorldMapModalProps) {
  const [hoveredZone, setHoveredZone] = useState<WorldZone | null>(null);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());

  useEffect(() => {
    if (!open) return;
    setSeason(loadTownSeason());
    const sync = () => setSeason(loadTownSeason());
    window.addEventListener('dongdong:season-changed', sync);
    return () => window.removeEventListener('dongdong:season-changed', sync);
  }, [open]);

  const hollowSave = useMemo(() => {
    if (!open) return DEFAULT_HOLLOW_SAVE;
    return readHollowSave();
  }, [open]);

  const dormSave = useMemo(() => {
    if (!open) return DEFAULT_LYING_FLAT_SAVE;
    return loadLyingFlatSave();
  }, [open]);

  // ESC key dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pal = SEASON_MAP_PALETTES[season];
  const seasonMeta = getTownSeasonMeta(season);
  const activeInfoZone = hoveredZone ?? currentZone;
  const zoneMeta =
    WORLD_ZONES.find((z) => z.id === activeInfoZone) ?? WORLD_ZONES[0];

  const handleGo = (zone: WorldZone) => {
    soundEngine.playDoorOpen();
    onSelectZone(zone);
    onClose();
  };

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  const renderOverlandPin = (pin: PinDef) => {
    const isCurrent = currentZone === pin.id;
    const isHovered = hoveredZone === pin.id;
    const w = 104;
    const h = 30;

    return (
      <g
        key={pin.id}
        transform={`translate(${pin.x}, ${pin.y})`}
        onClick={() => handleGo(pin.id)}
        onMouseEnter={() => setHoveredZone(pin.id)}
        onMouseLeave={() => setHoveredZone(null)}
        className="cursor-pointer"
        role="button"
        aria-label={pin.label}
      >
        {/* Expanding radar ring on current location */}
        {isCurrent && (
          <>
            <circle cx={0} cy={-2} r={20} fill="none" stroke="#ef4444" strokeWidth={2.2} opacity={0.75}>
              <animate attributeName="r" values="14;34;14" dur="2.1s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.85;0.04;0.85" dur="2.1s" repeatCount="indefinite" />
            </circle>
            <circle cx={0} cy={-2} r={14} fill="#fde047" opacity={0.3}>
              <animate attributeName="r" values="11;20;11" dur="1.7s" repeatCount="indefinite" />
            </circle>
          </>
        )}

        {/* Warm golden hover glow */}
        {isHovered && !isCurrent && (
          <rect
            x={-w / 2 - 4}
            y={-h / 2 - 4}
            width={w + 8}
            height={h + 8}
            rx={12}
            fill="#fde047"
            opacity={0.42}
          />
        )}

        {/* Contact drop shadow */}
        <rect x={-w / 2 + 2} y={-h / 2 + 3.5} width={w} height={h} rx={9} fill="#2b1709" opacity={0.34} />

        {/* Engraved wooden-gilded parchment cartographer ribbon pill */}
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={9}
          fill={isCurrent ? '#fde68a' : isHovered ? '#fff8db' : '#fffdf4'}
          stroke={isCurrent ? '#b91c1c' : isHovered ? '#9a3412' : '#7c4a21'}
          strokeWidth={isCurrent ? 2.4 : 1.9}
        />
        {/* Crisp inner gilded hairline */}
        <rect
          x={-w / 2 + 2.5}
          y={-h / 2 + 2.5}
          width={w - 5}
          height={h - 5}
          rx={6.5}
          fill="none"
          stroke={isCurrent ? '#f59e0b' : '#e6c589'}
          strokeWidth={0.9}
        />
        {/* Left color-coded biome jewel rivet */}
        <circle cx={-w / 2 + 9} cy={0} r={2.4} fill={pin.badgeColor} />
        <circle cx={w / 2 - 9} cy={0} r={2.4} fill={pin.badgeColor} opacity={0.55} />

        {/* Pointer chevron */}
        <polygon
          points="-5,15 5,15 0,21.5"
          fill={isCurrent ? '#b91c1c' : isHovered ? '#9a3412' : '#7c4a21'}
        />

        <text
          x={0}
          y={4.5}
          textAnchor="middle"
          fontSize="12.2"
          fontWeight="900"
          fill="#3b200e"
          style={{ userSelect: 'none' }}
        >
          {pin.emoji} {pin.label}
        </text>

        {/* Current location ribbon */}
        {isCurrent && (
          <g transform="translate(34, -22)">
            <rect x={-22} y={-8.5} width={44} height={16} rx={5.5} fill="#dc2626" stroke="#fff7ed" strokeWidth={1.4} />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              fontSize="9"
              fontWeight="900"
              fill="#ffffff"
              style={{ userSelect: 'none' }}
            >
              📍当前
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderIndoorPin = (pin: PinDef) => {
    const isCurrent = currentZone === pin.id;
    const isHovered = hoveredZone === pin.id;
    const isArcade = pin.id === 'arcade';
    const w = isArcade ? 124 : 110;
    const h = 34;

    return (
      <g
        key={pin.id}
        transform={`translate(${pin.x}, ${pin.y})`}
        onClick={() => handleGo(pin.id)}
        onMouseEnter={() => setHoveredZone(pin.id)}
        onMouseLeave={() => setHoveredZone(null)}
        className="cursor-pointer"
        role="button"
        aria-label={pin.label}
      >
        {isCurrent && (
          <rect
            x={-w / 2 - 3.5}
            y={-h / 2 - 3.5}
            width={w + 7}
            height={h + 7}
            rx={10}
            fill="none"
            stroke="#ef4444"
            strokeWidth={2}
          >
            <animate attributeName="opacity" values="1;0.25;1" dur="1.6s" repeatCount="indefinite" />
          </rect>
        )}

        <rect x={-w / 2 + 1.5} y={-h / 2 + 2.5} width={w} height={h} rx={8.5} fill="#3d2210" opacity={0.26} />
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={8.5}
          fill={
            isCurrent
              ? '#fde68a'
              : isArcade
                ? isHovered
                  ? '#2e1065'
                  : '#1b1138'
                : isHovered
                  ? '#fef3c7'
                  : '#fffdf7'
          }
          stroke={
            isCurrent
              ? '#b91c1c'
              : isArcade
                ? isHovered
                  ? '#38bdf8'
                  : '#ec4899'
                : isHovered
                  ? '#8b5a2b'
                  : '#b07d48'
          }
          strokeWidth={isCurrent ? 2.3 : 1.7}
        />
        <rect
          x={-w / 2 + 2.5}
          y={-h / 2 + 2.5}
          width={w - 5}
          height={h - 5}
          rx={6}
          fill="none"
          stroke={isCurrent ? '#f59e0b' : isArcade ? '#38bdf8' : '#ead19c'}
          strokeWidth={0.85}
          opacity={isArcade && !isCurrent ? 0.65 : 1}
        />
        {isArcade && (
          <g transform={`translate(${-w / 2 + 12}, -8)`}>
            {/* Crisp miniature neon pixel arcade cabinet icon */}
            <rect x="0" y="0" width="11" height="16" rx="1.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1" />
            <rect x="1.5" y="1.5" width="8" height="2.2" fill="#facc15" />
            <rect x="1.5" y="4.8" width="8" height="5.2" fill="#ec4899" />
            <rect x="2.5" y="11.2" width="2.2" height="2.2" fill="#38bdf8" />
            <rect x="6" y="11.5" width="3" height="1.6" fill="#4ade80" />
          </g>
        )}
        <text
          x={isArcade ? 8 : 0}
          y={4.5}
          textAnchor="middle"
          fontSize="11.6"
          fontWeight="900"
          fill={isArcade && !isCurrent ? '#fef08a' : '#3d2210'}
          style={{ userSelect: 'none' }}
        >
          {isArcade ? '像素游艺厅' : `${pin.emoji} ${pin.label}`}
        </text>
        {isCurrent && (
          <g transform="translate(38, -20)">
            <rect x={-18} y={-7.5} width={36} height={14.5} rx={5} fill="#dc2626" stroke="#fff7ed" strokeWidth={1.2} />
            <text
              x={0}
              y={2.8}
              textAnchor="middle"
              fontSize="8.8"
              fontWeight="900"
              fill="#ffffff"
              style={{ userSelect: 'none' }}
            >
              当前
            </text>
          </g>
        )}
      </g>
    );
  };

  const isDungeonCurrent = currentZone === 'dungeon';
  const isDungeonHovered = hoveredZone === 'dungeon';
  const isDormCurrent = currentZone === 'dorm';
  const isDormHovered = hoveredZone === 'dorm';

  return (
    <div
      className="safe-pt safe-pb fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-xs sm:p-3.5"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="东东的小世界像素探险全图"
    >
      <div
        className="stardew-wood flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gilded Wooden Cartographer Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#a87236] bg-gradient-to-r from-[#f3d499] via-[#fbedc8] to-[#efd092] px-3 py-2 sm:px-5 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-xs font-black text-[#3b200e] sm:text-base">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#a87236] bg-[#fff7df] text-base shadow-xs">
              <Compass className="h-4 w-4 text-[#9a3412]" />
            </span>
            <span className="truncate tracking-wide">
              <span className="sm:hidden">像素探险全图</span>
              <span className="hidden sm:inline">东东的小世界 · 手绘探险全图</span>
            </span>
            <span className="hidden rounded-full border border-[#c08b4a] bg-[#fff9e8] px-2.5 py-0.5 text-[11px] font-extrabold text-[#75451d] md:inline">
              {seasonMeta.emoji} {seasonMeta.label} · {WORLD_ZONES.length} 大场景 · 点击地标瞬移
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onOpen3DIsland && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onOpen3DIsland();
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-indigo-400/90 bg-gradient-to-r from-indigo-600 via-sky-600 to-teal-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 sm:min-h-0 sm:gap-1.5 sm:px-3 sm:text-xs"
              >
                <span>🌍</span>
                <span className="sm:hidden">3D 浮空岛</span>
                <span className="hidden sm:inline">3D 浮空岛沙盘</span>
                <span className="hidden rounded bg-amber-300/95 px-1 py-0.5 text-[9px] font-black text-slate-950 sm:inline">
                  3D
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2]/80 text-[#593318] transition-colors hover:bg-[#593318]/15 sm:h-8 sm:w-8"
              aria-label="关闭世界地图"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Illustrated Antique-Parchment × Bioluminescent-Abyss RPG World Map */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#23170f] p-2 sm:p-3">
          {/* Mobile horizontal pan hint */}
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-bold text-amber-200/85 md:hidden">
            <span>👈 左右滑动浏览全图，点击地标瞬移 👉</span>
            <span>{seasonMeta.emoji} {seasonMeta.shortLabel}季</span>
          </div>
          <div className="no-scrollbar touch-pan-x-smooth relative overflow-x-auto rounded-xl border-2 border-[#a87236] shadow-[inset_0_0_24px_rgba(0,0,0,0.45)] sm:overflow-hidden">
            <svg
              viewBox="0 0 860 492"
              className="block h-auto w-[660px] min-w-[660px] select-none sm:w-full sm:min-w-0"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                {/* Seasonal Overland Parchment Sky & Meadow Gradients */}
                <linearGradient id="wmSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pal.skyTop} />
                  <stop offset="52%" stopColor={pal.skyMid} />
                  <stop offset="100%" stopColor={pal.skyBot} />
                </linearGradient>
                <linearGradient id="wmMeadow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pal.meadowTop} />
                  <stop offset="100%" stopColor={pal.meadowBot} />
                </linearGradient>
                <linearGradient id="wmRiver" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={pal.waterA} />
                  <stop offset="100%" stopColor={pal.waterB} />
                </linearGradient>
                <linearGradient id="wmOnsenWater" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#67e8f9" />
                  <stop offset="100%" stopColor="#0891b2" />
                </linearGradient>

                {/* Subtle Engraved Parchment Hatching Pattern */}
                <pattern id="wmParchmentDots" width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="3" cy="4" r="0.7" fill="#9c7340" opacity="0.14" />
                  <circle cx="11" cy="12" r="0.6" fill="#9c7340" opacity="0.12" />
                </pattern>

                {/* Earth Strata & Deep Bioluminescent Cavern Gradients */}
                <linearGradient id="wmStrata" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c4a26" />
                  <stop offset="38%" stopColor="#4c2d1d" />
                  <stop offset="100%" stopColor="#261a24" />
                </linearGradient>
                <linearGradient id="wmCavernBg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#121433" />
                  <stop offset="55%" stopColor="#191138" />
                  <stop offset="100%" stopColor="#080a1a" />
                </linearGradient>
                <linearGradient id="wmRuneShaft" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.92" />
                  <stop offset="50%" stopColor="#a855f7" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.96" />
                </linearGradient>
                <radialGradient id="wmAbyssGlow" cx="32%" cy="62%" r="48%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.34" />
                  <stop offset="65%" stopColor="#4c1d95" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#090b1a" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="wmDormGlow" cx="78%" cy="62%" r="40%">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.28" />
                  <stop offset="65%" stopColor="#581c87" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#090b1a" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="wmFlashlight" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#fef08a" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* ================= LAYER 1: SEASONAL ANTIQUE PARCHMENT OVERLAND ================= */}
              <rect x="0" y="0" width="860" height="284" fill="url(#wmSky)" />
              <rect x="0" y="0" width="860" height="284" fill="url(#wmParchmentDots)" />

              {/* Delicate Cartography Grid & Latitude/Longitude Degree Ticks */}
              <g stroke="#b89157" strokeWidth="0.9" opacity="0.28">
                <line x1="0" y1="72" x2="860" y2="72" strokeDasharray="4 7" />
                <line x1="172" y1="0" x2="172" y2="278" strokeDasharray="4 7" />
                <line x1="344" y1="0" x2="344" y2="278" strokeDasharray="4 7" />
                <line x1="516" y1="0" x2="516" y2="278" strokeDasharray="4 7" />
                <line x1="688" y1="0" x2="688" y2="278" strokeDasharray="4 7" />
              </g>
              {/* Margin degree ticks */}
              <g stroke="#8c5a2b" strokeWidth="1" opacity="0.4">
                {[80, 172, 260, 344, 430, 516, 602, 688, 774].map((tx) => (
                  <line key={tx} x1={tx} y1="0" x2={tx} y2="6" />
                ))}
              </g>

              {/* Golden Sun Emblem + Layered Fluffy Clouds */}
              <g transform="translate(790, 34)">
                <circle cx="0" cy="0" r="22" fill="#fde047" opacity="0.22" />
                <circle cx="0" cy="0" r="14" fill="#fde047" opacity="0.38" />
                <circle cx="0" cy="0" r="9.5" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
                <circle cx="-2" cy="-2" r="4" fill="#fef9c3" />
              </g>
              <g fill="#fffdf7" opacity="0.88">
                <g transform="translate(154, 24)">
                  <rect x="0" y="5" width="44" height="9" rx="4.5" />
                  <circle cx="14" cy="5" r="7" />
                  <circle cx="28" cy="4" r="8.5" />
                </g>
                <g transform="translate(410, 18)">
                  <rect x="0" y="5" width="52" height="10" rx="5" />
                  <circle cx="16" cy="5" r="8" />
                  <circle cx="32" cy="4" r="9" />
                </g>
                <g transform="translate(652, 26)">
                  <rect x="0" y="4" width="40" height="8.5" rx="4.2" />
                  <circle cx="14" cy="4" r="6.5" />
                  <circle cx="26" cy="4" r="7.5" />
                </g>
              </g>

              {/* Two-Layer Alpine Mountain Ridges with Shaded Slopes & Snow Caps */}
              <polygon
                points="0,114 48,64 114,98 184,46 254,94 334,54 416,90 498,46 576,88 658,48 738,88 806,58 860,86 860,130 0,130"
                fill={pal.mtnFar}
                opacity="0.72"
              />
              {/* Shaded right-hand alpine facets */}
              <polygon points="184,46 218,92 186,98" fill="#1e293b" opacity="0.14" />
              <polygon points="498,46 534,88 502,94" fill="#1e293b" opacity="0.14" />
              <polygon points="658,48 694,88 662,94" fill="#1e293b" opacity="0.14" />
              {/* Crisp alpine snow peaks */}
              <polygon points="184,46 168,61 178,59 184,64 191,59 200,61" fill={pal.snowCap} opacity="0.92" />
              <polygon points="334,54 322,66 334,64 346,66" fill={pal.snowCap} opacity="0.82" />
              <polygon points="498,46 483,61 493,59 499,64 506,59 514,61" fill={pal.snowCap} opacity="0.92" />
              <polygon points="658,48 644,62 654,60 659,65 666,60 673,62" fill={pal.snowCap} opacity="0.92" />
              <polygon points="806,58 794,70 806,68 818,70" fill={pal.snowCap} opacity="0.82" />

              {/* Near Foothill Silhouette Ridge */}
              <path
                d="M0,116 Q116,92 232,112 T464,104 T696,110 L860,102 L860,284 L0,284 Z"
                fill="url(#wmMeadow)"
              />
              {/* Soft Rolling Contour Band */}
              <path
                d="M0,176 Q190,156 410,172 T860,168 L860,284 L0,284 Z"
                fill={pal.meadowPatch}
                opacity="0.46"
              />

              {/* ================= CONNECTED OVERLAND TRAIL (1:1 Through All 6 Landmarks!) ================= */}
              <path
                d="M 84 134 C 142 152, 168 124, 218 128 C 276 132, 304 114, 356 122 C 412 130, 444 126, 494 126 C 546 126, 582 114, 632 122 C 686 130, 718 134, 770 134"
                fill="none"
                stroke={pal.trailHi}
                strokeWidth="8"
                strokeLinecap="round"
                opacity="0.58"
              />
              <path
                d="M 84 134 C 142 152, 168 124, 218 128 C 276 132, 304 114, 356 122 C 412 130, 444 126, 494 126 C 546 126, 582 114, 632 122 C 686 130, 718 134, 770 134"
                fill="none"
                stroke={pal.trailCol}
                strokeWidth="3.2"
                strokeDasharray="6 5"
                strokeLinecap="round"
                opacity="0.88"
              />

              {/* ================= LANDMARK 1 (x=84): 绒溪鱼塘 DIORAMA ================= */}
              <g>
                {/* Headwater brook tumbling from mountains into pond */}
                <path
                  d="M 122 96 Q 98 112 88 128 Q 74 154 94 188 Q 112 216 96 266"
                  fill="none"
                  stroke="url(#wmRiver)"
                  strokeWidth="13"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                {/* Pond shoreline stone rim & water */}
                <ellipse cx="86" cy="184" rx="50" ry="23" fill="#64748b" opacity="0.45" />
                <ellipse cx="86" cy="183" rx="47" ry="20.5" fill={pal.waterB} stroke={pal.isWinter ? '#e0f2fe' : '#0369a1'} strokeWidth="2.4" />
                <ellipse cx="82" cy="180" rx="34" ry="12" fill={pal.waterA} opacity="0.72" />
                {/* Winter crystalline ice shelf rim OR Summer lotus & koi */}
                {pal.isWinter ? (
                  <path
                    d="M 43 182 Q 58 168 86 165 Q 112 167 128 180"
                    fill="none"
                    stroke="#f0f9ff"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    opacity="0.88"
                  />
                ) : (
                  <>
                    <ellipse cx="60" cy="184" rx="6" ry="3.2" fill={pal.isAutumn ? '#b45309' : '#22c55e'} />
                    <circle cx="60" cy="183" r="2.2" fill={pal.isAutumn ? '#dc2626' : '#f472b6'} />
                  </>
                )}
                {/* Tiny animated Koi specks */}
                <ellipse cx="84" cy="181" rx="4.2" ry="1.8" fill="#fb923c" />
                <ellipse cx="86" cy="181" rx="1.6" ry="1.2" fill="#ffffff" />
                <ellipse cx="70" cy="189" rx="3.4" ry="1.5" fill="#facc15" />
                {/* Miniature wooden pier + glowing lantern */}
                <rect x="108" y="179" width="24" height="7" rx="1.2" fill="#8b5a2b" stroke="#451a03" strokeWidth="1.1" />
                <rect x="110" y="170" width="2.2" height="10" fill="#451a03" />
                <rect x="109" y="167" width="4.4" height="4" rx="1" fill="#fde047" />
                {/* Miniature weeping willow on pond's left bank */}
                <g transform="translate(40, 122)">
                  <rect x="-2.2" y="4" width="4.4" height="14" fill="#6b3e1f" />
                  {pal.isWinter ? (
                    <g stroke="#4a2c17" strokeWidth="1.6" strokeLinecap="round">
                      <line x1="0" y1="6" x2="-9" y2="-3" />
                      <line x1="0" y1="6" x2="8" y2="-4" />
                      <line x1="-6" y1="0" x2="-8" y2="8" stroke="#bae6fd" strokeWidth="1.2" />
                      <line x1="5" y1="0" x2="6" y2="7" stroke="#bae6fd" strokeWidth="1.2" />
                    </g>
                  ) : (
                    <>
                      <ellipse cx="0" cy="-3" rx="13" ry="8.5" fill={pal.isAutumn ? '#d97706' : pal.treeB} stroke={pal.treeStroke} strokeWidth="1.1" />
                      <ellipse cx="-2" cy="-5" rx="7" ry="4" fill={pal.isAutumn ? '#fde047' : pal.treeHi} opacity="0.6" />
                      <line x1="-8" y1="2" x2="-10" y2="14" stroke={pal.isAutumn ? '#f59e0b' : '#4ade80'} strokeWidth="1.4" />
                      <line x1="7" y1="2" x2="9" y2="14" stroke={pal.isAutumn ? '#f59e0b' : '#4ade80'} strokeWidth="1.4" />
                    </>
                  )}
                </g>
              </g>

              {/* ================= LANDMARK 2 (x=218): 像素农场 DIORAMA ================= */}
              <g transform="translate(218, 114)">
                {/* Miniature Red Gambrel Barn */}
                <g transform="translate(-32, 0)">
                  <rect x="-13" y="-12" width="26" height="18" fill="#dc2626" stroke="#450a0a" strokeWidth="1.3" />
                  <polygon points="-16,-12 -9,-21 9,-21 16,-12" fill={pal.isWinter ? '#f8fafc' : '#991b1b'} stroke="#450a0a" strokeWidth="1.2" />
                  <rect x="-5" y="-4" width="10" height="10" fill="#7f1d1d" stroke="#fef2f2" strokeWidth="1" />
                  <line x1="-5" y1="-4" x2="5" y2="6" stroke="#fef2f2" strokeWidth="0.9" />
                  <line x1="5" y1="-4" x2="-5" y2="6" stroke="#fef2f2" strokeWidth="0.9" />
                </g>
                {/* Miniature Dutch Windmill with softly rotating sails! */}
                <g transform="translate(26, -2)">
                  <polygon points="-6,8 -4,-14 4,-14 6,8" fill="#d9a066" stroke="#593318" strokeWidth="1.2" />
                  <polygon points="-6,-14 0,-20 6,-14" fill={pal.isWinter ? '#f8fafc' : '#9a3412'} stroke="#451a03" strokeWidth="1" />
                  <g transform="translate(0, -12)">
                    <g stroke="#593318" strokeWidth="1.8" strokeLinecap="round">
                      <line x1="-11" y1="-11" x2="11" y2="11" />
                      <line x1="11" y1="-11" x2="-11" y2="11" />
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 0 0"
                        to="360 0 0"
                        dur="14s"
                        repeatCount="indefinite"
                      />
                    </g>
                    <circle cx="0" cy="0" r="2.2" fill="#fef3c7" stroke="#593318" strokeWidth="1" />
                  </g>
                </g>
                {/* Furrowed Crop Field below Farm Pin */}
                <g transform="translate(-44, 54)">
                  <rect x="0" y="0" width="88" height="28" rx="4" fill="#8b5a2b" stroke={pal.isWinter ? '#e2e8f0' : '#451a03'} strokeWidth="1.5" />
                  <line x1="6" y1="7" x2="82" y2="7" stroke="#4ade80" strokeWidth="2.8" strokeDasharray="7 4" />
                  <line x1="6" y1="14" x2="82" y2="14" stroke="#facc15" strokeWidth="2.8" strokeDasharray="7 4" />
                  <line x1="6" y1="21" x2="82" y2="21" stroke="#fb7185" strokeWidth="2.8" strokeDasharray="7 4" />
                </g>
              </g>

              {/* ================= LANDMARK 3 (x=356): 小屋庭院 DIORAMA ================= */}
              <g transform="translate(356, 102)">
                {/* Chimney + rising animated cozy smoke puffs */}
                <rect x="13" y="-22" width="7" height="14" fill="#8c5242" stroke="#2b1812" strokeWidth="1" />
                <circle cx="17" cy="-27" r="3" fill="#ffffff" opacity="0.72">
                  <animate attributeName="cy" values="-26;-36;-26" dur="3.2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.75;0.12;0.75" dur="3.2s" repeatCount="indefinite" />
                </circle>
                <circle cx="22" cy="-33" r="3.8" fill="#ffffff" opacity="0.5">
                  <animate attributeName="cy" values="-31;-43;-31" dur="3.8s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.55;0.05;0.55" dur="3.8s" repeatCount="indefinite" />
                </circle>
                {/* Cozy Timber Cottage */}
                <rect x="-24" y="-6" width="48" height="24" rx="1.5" fill="#d3965c" stroke="#451a03" strokeWidth="1.5" />
                <polygon points="-30,-6 0,-27 30,-6" fill={pal.isWinter ? '#f8fafc' : '#b8533d'} stroke="#451a03" strokeWidth="1.5" />
                {!pal.isWinter && (
                  <polygon points="-24,-8 0,-24 24,-8" fill="#c9654d" opacity="0.45" />
                )}
                {/* Warm lit windows & wooden door */}
                <rect x="-5.5" y="4" width="11" height="14" rx="1" fill="#7c4223" stroke="#451a03" strokeWidth="1.1" />
                <circle cx="3" cy="11" r="1.2" fill="#facc15" />
                <rect x="-18" y="0" width="8.5" height="8.5" rx="1" fill="#fde047" stroke="#451a03" strokeWidth="1" />
                <rect x="9.5" y="0" width="8.5" height="8.5" rx="1" fill="#fde047" stroke="#451a03" strokeWidth="1" />
                {/* Miniature Apple Tree beside Cabin */}
                <g transform="translate(36, 4)">
                  <rect x="-2" y="2" width="4" height="11" fill="#6b3e1f" />
                  <circle cx="0" cy="-3" r="10" fill={pal.treeB} stroke={pal.treeStroke} strokeWidth="1.1" />
                  <circle cx="-3" cy="-5" r="2" fill={pal.isWinter ? '#ffffff' : pal.isSpring ? '#fbcfe8' : '#ef4444'} />
                  <circle cx="4" cy="-1" r="2" fill={pal.isWinter ? '#ffffff' : pal.isSpring ? '#f9a8d4' : '#ef4444'} />
                </g>
              </g>

              {/* ================= LANDMARK 4 (x=494): 森林车站 DIORAMA ================= */}
              <g transform="translate(494, 110)">
                {/* Railway Track Embankment */}
                <path d="M -52 10 Q 0 2 52 10" fill="none" stroke="#57534e" strokeWidth="6" strokeLinecap="round" />
                <path d="M -52 10 Q 0 2 52 10" fill="none" stroke="#e7e5e4" strokeWidth="2" strokeDasharray="5 5" />
                {/* Cobalt-Roofed Forest Station House */}
                <rect x="-24" y="-8" width="48" height="17" rx="1" fill="#d9a870" stroke="#451a03" strokeWidth="1.4" />
                <polygon points="-28,-8 0,-21 28,-8" fill={pal.isWinter ? '#f1f5f9' : '#1d4ed8'} stroke="#0f172a" strokeWidth="1.3" />
                <rect x="-12" y="-5" width="24" height="6" rx="1" fill="#ffffff" stroke="#1e3a8a" strokeWidth="0.8" />
                {/* Semaphore Signal Post */}
                <rect x="31" y="-16" width="2.2" height="24" fill="#334155" />
                <circle cx="32.1" cy="-14" r="2.8" fill="#4ade80">
                  <animate attributeName="opacity" values="1;0.35;1" dur="2.2s" repeatCount="indefinite" />
                </circle>
              </g>

              {/* ================= LANDMARK 5 (x=632): 樱花温泉 DIORAMA (NEW!) ================= */}
              <g transform="translate(632, 106)">
                {/* Seasonal Sakura / Hazakura / Momiji / Snow-Onsen Trees flanking bath! */}
                <g transform="translate(-32, -4)">
                  <rect x="-2.2" y="2" width="4.4" height="12" fill="#593318" />
                  <circle cx="0" cy="-4" r="10.5" fill={pal.onsenTreeA} stroke="#3b1d12" strokeWidth="1.1" />
                  <circle cx="-3" cy="-6" r="5" fill={pal.onsenTreeB} opacity="0.85" />
                  <circle cx="4" cy="-3" r="2.2" fill={pal.onsenTreeHi} />
                </g>
                <g transform="translate(32, -4)">
                  <rect x="-2.2" y="2" width="4.4" height="12" fill="#593318" />
                  <circle cx="0" cy="-4" r="9.5" fill={pal.onsenTreeA} stroke="#3b1d12" strokeWidth="1.1" />
                  <circle cx="2" cy="-6" r="4.5" fill={pal.onsenTreeB} opacity="0.85" />
                </g>
                {/* Bamboo Privacy Fence + Warm Glowing Lanterns */}
                <rect x="-22" y="-12" width="44" height="11" rx="1.5" fill={pal.isWinter ? '#475569' : '#15803d'} stroke="#14532d" strokeWidth="1" />
                {pal.isWinter && <rect x="-22" y="-13" width="44" height="2.8" rx="1" fill="#ffffff" />}
                <circle cx="-12" cy="-9" r="2.6" fill="#fb923c" />
                <circle cx="0" cy="-9" r="2.6" fill="#fde047" />
                <circle cx="12" cy="-9" r="2.6" fill="#fb923c" />
                {/* Steaming Turquoise Onsen Pool */}
                <ellipse cx="0" cy="7" rx="26" ry="11" fill="#64748b" stroke={pal.isWinter ? '#ffffff' : '#334155'} strokeWidth="2.2" />
                <ellipse cx="0" cy="7" rx="22" ry="8" fill="url(#wmOnsenWater)" />
                {/* Tiny yellow rubber duck / winter yuzu */}
                <circle cx="-7" cy="7" r="2.1" fill="#facc15" />
                {/* Rising animated hot-spring steam wisps */}
                <path d="M -8 2 Q -10 -4 -6 -8" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.72">
                  <animate attributeName="opacity" values="0.75;0.18;0.75" dur="2.6s" repeatCount="indefinite" />
                </path>
                <path d="M 6 3 Q 9 -3 5 -9" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.65">
                  <animate attributeName="opacity" values="0.2;0.8;0.2" dur="2.9s" repeatCount="indefinite" />
                </path>
              </g>

              {/* ================= LANDMARK 6 (x=770): 福瑞夜市 DIORAMA (NEW!) ================= */}
              <g transform="translate(770, 114)">
                {/* Festooned Glowing Lantern Garland */}
                <path d="M -42 -18 Q 0 -10 42 -18" fill="none" stroke="#78350f" strokeWidth="1.3" />
                {[-28, -14, 0, 14, 28].map((lx, i) => (
                  <circle key={lx} cx={lx} cy={-15 + Math.abs(i - 2) * -0.8} r="3" fill={i % 2 === 0 ? '#ef4444' : '#facc15'} />
                ))}
                {/* Stall 1: Crimson Fox Ramen Stall */}
                <rect x="-40" y="-4" width="24" height="17" fill="#7c2d12" stroke="#291002" strokeWidth="1.2" />
                <polygon points="-43,-4 -28,-13 -13,-4" fill={pal.isWinter ? '#f8fafc' : '#dc2626'} stroke="#450a0a" strokeWidth="1.1" />
                <rect x="-36" y="1" width="16" height="6" fill="#fef08a" opacity="0.9" />
                {/* Stall 2: Pastel Gachapon Boutique */}
                <rect x="-12" y="-6" width="24" height="19" fill="#581c87" stroke="#2e1065" strokeWidth="1.2" />
                <polygon points="-15,-6 0,-14 15,-6" fill={pal.isWinter ? '#f8fafc' : '#ec4899'} stroke="#831843" strokeWidth="1.1" />
                <circle cx="-4" cy="3" r="3" fill="#38bdf8" />
                <circle cx="4" cy="3" r="3" fill="#facc15" />
                {/* Stall 3: Cyber Arcade Corner */}
                <rect x="16" y="-4" width="24" height="17" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
                <rect x="15" y="-9" width="26" height="5" rx="1" fill={pal.isWinter ? '#f1f5f9' : '#06b6d4'} />
                <rect x="20" y="1" width="16" height="6" fill="#e879f9" opacity="0.85" />
              </g>

              {/* Scattered Seasonal Pine / Maple / Sakura Accent Trees */}
              {[
                [26, 152],
                [154, 122],
                [288, 118],
                [428, 122],
                [564, 120],
                [704, 124],
                [832, 134],
              ].map(([tx, ty], idx) => (
                <g key={idx} transform={`translate(${tx}, ${ty})`}>
                  <rect x="-2" y="4" width="4" height="8" fill="#593318" />
                  <polygon points="0,-14 -10,4 10,4" fill={idx % 2 === 0 ? pal.treeA : pal.treeB} stroke={pal.treeStroke} strokeWidth="1" />
                  <polygon points="0,-20 -7,-4 7,-4" fill={idx % 2 === 0 ? pal.treeB : pal.treeHi} opacity="0.92" />
                  {pal.isWinter && <polygon points="0,-20 -5,-10 5,-10" fill="#ffffff" />}
                </g>
              ))}

              {/* Ornate 8-Point Gilded Cartographer's Compass Rose (Top Left) */}
              <g transform="translate(46, 44)">
                <circle cx="0" cy="0" r="24" fill="#fcf3dc" stroke="#8c5a2b" strokeWidth="2.2" />
                <circle cx="0" cy="0" r="19.5" fill="none" stroke="#c89454" strokeWidth="1" strokeDasharray="2.5 2" />
                {/* Minor diagonal points */}
                <polygon points="-10,-10 -2,-5 -5,-2" fill="#b45309" opacity="0.7" />
                <polygon points="10,-10 5,-2 2,-5" fill="#b45309" opacity="0.7" />
                <polygon points="-10,10 -5,2 -2,5" fill="#b45309" opacity="0.7" />
                <polygon points="10,10 2,5 5,2" fill="#b45309" opacity="0.7" />
                {/* Major N/S/E/W compass needles */}
                <polygon points="0,-17 4.2,-3 0,-6.5 -4.2,-3" fill="#dc2626" />
                <polygon points="0,17 4.2,3 0,6.5 -4.2,3" fill="#593318" />
                <polygon points="-17,0 -3,-4.2 -6.5,0 -3,4.2" fill="#593318" />
                <polygon points="17,0 3,-4.2 6.5,0 3,4.2" fill="#593318" />
                <circle cx="0" cy="0" r="3" fill="#facc15" stroke="#593318" strokeWidth="1" />
                <text x="0" y="-26.5" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#7c2d12">N</text>
              </g>

              {/* Engraved Overland Region Scroll Banner */}
              <g transform="translate(82, 20)">
                <rect x="0" y="0" width="218" height="24" rx="7" fill="#4f2c14" stroke="#c89454" strokeWidth="1.4" opacity="0.92" />
                <text x="109" y="15.5" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#fef3c7">
                  {seasonMeta.emoji} 地上世界 · 绒谷四季漫游步道
                </text>
              </g>

              {/* ================= CABIN 4-ROOM ARCHITECTURAL INSET PANEL ================= */}
              {/* Crisp brass connector descending directly from 小屋庭院 (x=356) into Cabin Inset! */}
              <path
                d="M 356 158 L 356 196"
                fill="none"
                stroke="#b45309"
                strokeWidth="3"
                strokeDasharray="4 3.5"
              />
              <circle cx="356" cy="196" r="3.5" fill="#f59e0b" stroke="#451a03" strokeWidth="1" />

              <g>
                <rect
                  x="278"
                  y="194"
                  width="530"
                  height="74"
                  rx="12"
                  fill="#fdf5df"
                  fillOpacity="0.96"
                  stroke="#8c5a2b"
                  strokeWidth="2.2"
                />
                <rect
                  x="282"
                  y="198"
                  width="522"
                  height="66"
                  rx="9"
                  fill="none"
                  stroke="#d4a66a"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
                {/* Inset Header Pill */}
                <rect x="292" y="185" width="166" height="18" rx="6" fill="#6b3e1e" stroke="#e5b979" strokeWidth="1" />
                <text x="375" y="197.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#fef3c7">
                  🏡 东东的小屋 · 室内四厅
                </text>
                {/* Connecting indoor corridor arrows */}
                <line x1="400" y1="235" x2="416" y2="235" stroke="#8c5a2b" strokeWidth="2.4" strokeDasharray="3 3" />
                <line x1="528" y1="235" x2="544" y2="235" stroke="#8c5a2b" strokeWidth="2.4" strokeDasharray="3 3" />
                <line x1="656" y1="235" x2="672" y2="235" stroke="#ec4899" strokeWidth="2.4" strokeDasharray="3 3" />
              </g>

              {/* Render All 6 Outdoor & 3 Indoor Interactive Pins */}
              {OUTDOOR_PINS.map(renderOverlandPin)}
              {INDOOR_PINS.map(renderIndoorPin)}

              {/* ================= LAYER 2: GEOLOGICAL EARTH STRATA CROSS-SECTION ================= */}
              <rect x="0" y="278" width="860" height="22" fill="url(#wmStrata)" />
              <line x1="0" y1="278" x2="860" y2="278" stroke={pal.isWinter ? '#cbd5e1' : '#3f6212'} strokeWidth="2.5" />
              {/* Embedded bedrock stones & glowing ore flecks */}
              {[34, 114, 198, 286, 464, 578, 682, 784].map((sx, idx) => (
                <g key={idx}>
                  <rect
                    x={sx}
                    y={284 + (idx % 2) * 4}
                    width={28}
                    height={7}
                    rx={2.5}
                    fill={idx % 2 === 0 ? '#57534e' : '#44403c'}
                  />
                  {idx % 3 === 1 && <circle cx={sx + 14} cy={288} r={2} fill="#38bdf8" opacity="0.85" />}
                </g>
              ))}

              {/* ================= LAYER 3: DEEP INDIGO ABYSS & MIDNIGHT DORMITORY ================= */}
              <rect x="0" y="298" width="860" height="194" fill="url(#wmCavernBg)" />
              <rect x="0" y="298" width="860" height="194" fill="url(#wmAbyssGlow)" />
              <rect x="0" y="298" width="860" height="194" fill="url(#wmDormGlow)" />

              {/* Cavern Ceiling Stalactites */}
              <polygon
                points="0,298 34,322 66,298 106,316 140,298 258,298 286,320 314,298 556,298 588,320 620,298 684,316 720,298 776,324 818,298 860,314 860,298"
                fill="#1e1b4b"
              />

              {/* Secondary faint fissure from Pond */}
              <path
                d="M 94 204 Q 100 278 164 340"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="4 5"
                opacity="0.4"
              />

              {/* Glowing Vertical Rune Shaft descending from 一楼客厅 (x=382) into 福瑞的地牢冒险 */}
              <g>
                <rect x="371" y="252" width="22" height="72" fill="#090d1f" opacity="0.9" />
                <rect x="375" y="254" width="14" height="70" fill="url(#wmRuneShaft)" opacity="0.34">
                  <animate attributeName="opacity" values="0.22;0.58;0.22" dur="2.2s" repeatCount="indefinite" />
                </rect>
                <line x1="382" y1="254" x2="382" y2="322" stroke="#67e8f9" strokeWidth="2.4" strokeDasharray="5 4" />
                <circle cx="382" cy="264" r="3.4" fill="#e0f2fe">
                  <animate attributeName="cy" values="258;318;258" dur="2.4s" repeatCount="indefinite" />
                </circle>
                <rect x="318" y="276" width="128" height="17" rx="5.5" fill="#171940" stroke="#38bdf8" strokeWidth="1.2" />
                <text x="382" y="288" textAnchor="middle" fontSize="9.2" fontWeight="900" fill="#bae6fd">
                  🕳️ 客厅秘道 · 深渊竖井
                </text>
              </g>

              {/* Glowing Moonlight Stairway from 二楼阁楼 404门 (x=516) into 躺平发育·猛鬼宿舍 */}
              <path
                d="M 516 252 C 516 278, 560 286, 594 316"
                fill="none"
                stroke="#c084fc"
                strokeWidth="2.5"
                strokeDasharray="4 4"
                opacity="0.88"
              />
              <rect x="526" y="276" width="108" height="17" rx="5.5" fill="#231042" stroke="#c084fc" strokeWidth="1.2" />
              <text x="580" y="288" textAnchor="middle" fontSize="9" fontWeight="900" fill="#f3e8ff">
                🚪 阁楼诡异 404 门
              </text>

              {/* Glowing Cavern Crystal Clusters & Floating Soul Motes */}
              <g>
                <polygon points="10,486 18,450 28,486" fill="#a855f7" opacity="0.65" />
                <polygon points="834,486 844,448 854,486" fill="#38bdf8" opacity="0.6" />
                {[68, 168, 314, 496, 678, 816].map((mx, idx) => (
                  <circle
                    key={idx}
                    cx={mx}
                    cy={318 + (idx % 3) * 52}
                    r={idx % 2 === 0 ? 2.4 : 1.7}
                    fill={idx % 2 === 0 ? '#67e8f9' : '#d8b4fe'}
                    opacity="0.7"
                  >
                    <animate
                      attributeName="opacity"
                      values="0.2;0.95;0.2"
                      dur={`${1.9 + idx * 0.3}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ))}
              </g>

              {/* ================= LEFT REALM CARD: 🐾 福瑞的地牢冒险 ================= */}
              <g
                onClick={() => handleGo('dungeon')}
                onMouseEnter={() => setHoveredZone('dungeon')}
                onMouseLeave={() => setHoveredZone(null)}
                className="cursor-pointer"
                role="button"
                aria-label="福瑞的地牢冒险"
              >
                {isDungeonCurrent && (
                  <rect x="18" y="312" width="484" height="164" rx="16" fill="none" stroke="#22d3ee" strokeWidth="3">
                    <animate attributeName="opacity" values="0.95;0.25;0.95" dur="1.8s" repeatCount="indefinite" />
                  </rect>
                )}

                <rect
                  x="22"
                  y="316"
                  width="476"
                  height="156"
                  rx="14"
                  fill={isDungeonHovered ? '#1c1a48' : '#111231'}
                  fillOpacity="0.95"
                  stroke={isDungeonCurrent ? '#38bdf8' : isDungeonHovered ? '#c084fc' : '#4f46e5'}
                  strokeWidth={isDungeonCurrent || isDungeonHovered ? 2.4 : 1.7}
                />
                {/* Ornate inner corner brackets */}
                <rect x="27" y="321" width="466" height="146" rx="10" fill="none" stroke="#6366f1" strokeWidth="0.8" opacity="0.45" />

                <text x="38" y="340" fontSize="14" fontWeight="900" fill="#e0f2fe">
                  🐾 福瑞的地牢冒险
                </text>
                <text x="172" y="339.5" fontSize="9.8" fontWeight="700" fill="#a5b4fc">
                  5职业 · 24生态 · 504武器 · 480怪
                </text>

                <g transform="translate(436, 334)">
                  <rect
                    x="-48"
                    y="-10.5"
                    width="96"
                    height="21"
                    rx="6.5"
                    fill={isDungeonCurrent ? '#0284c7' : isDungeonHovered ? '#7c3aed' : '#312e81'}
                    stroke={isDungeonCurrent ? '#bae6fd' : '#a78bfa'}
                    strokeWidth="1.3"
                  />
                  <text x="0" y="3.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#ffffff">
                    {isDungeonCurrent ? '📍 深渊探险中' : '✨ 点击下潜'}
                  </text>
                </g>

                {/* 3-Stage Roguelike Progression Flow */}
                <g stroke="#6366f1" strokeWidth="2.2">
                  <line x1="174" y1="380" x2="192" y2="380" />
                  <polygon points="192,380 186,376 186,384" fill="#818cf8" />
                  <line x1="328" y1="380" x2="346" y2="380" />
                  <polygon points="346,380 340,376 340,384" fill="#fb7185" />
                </g>

                {DUNGEON_STAGES.map((st) => (
                  <g key={st.id}>
                    <rect
                      x={st.x}
                      y={354}
                      width={st.w}
                      height={52}
                      rx={9}
                      fill={st.bg}
                      stroke={st.accent}
                      strokeWidth="1.6"
                    />
                    <text x={st.x + st.w / 2} y={371} textAnchor="middle" fontSize="11" fontWeight="900" fill="#f8fafc">
                      {st.title}
                    </text>
                    <text x={st.x + st.w / 2} y={385} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={st.accent}>
                      {st.floor}
                    </text>
                    <text x={st.x + st.w / 2} y={398} textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#cbd5e1">
                      {st.sub}
                    </text>
                  </g>
                ))}

                {/* 4 Mastery Pills */}
                <g transform="translate(38, 418)">
                  <rect x="0" y="0" width="104" height="34" rx="7" fill="#172554" stroke="#38bdf8" strokeWidth="1.1" />
                  <text x="52" y="14" textAnchor="middle" fontSize="9.4" fontWeight="900" fill="#bae6fd">⚔️ 5大职业</text>
                  <text x="52" y="27" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#7dd3fc">含学生·召唤</text>

                  <rect x="114" y="0" width="110" height="34" rx="7" fill="#2e1065" stroke="#c084fc" strokeWidth="1.1" />
                  <text x="169" y="14" textAnchor="middle" fontSize="9.4" fontWeight="900" fill="#f3e8ff">🏛️ 立体多房</text>
                  <text x="169" y="27" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#d8b4fe">随机构筑地牢</text>

                  <rect x="234" y="0" width="104" height="34" rx="7" fill="#431407" stroke="#fb923c" strokeWidth="1.1" />
                  <text x="286" y="14" textAnchor="middle" fontSize="9.4" fontWeight="900" fill="#ffedd5">🔥 绒锋试炼</text>
                  <text x="286" y="27" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#fdba74">独立跑酷副本</text>

                  <rect
                    x="348"
                    y="0"
                    width="96"
                    height="34"
                    rx="7"
                    fill={hollowSave.bossDefeated ? '#451a03' : '#1e1b4b'}
                    stroke={hollowSave.bossDefeated ? '#facc15' : '#818cf8'}
                    strokeWidth="1.2"
                  />
                  <text
                    x="396"
                    y="14"
                    textAnchor="middle"
                    fontSize="9.4"
                    fontWeight="900"
                    fill={hollowSave.bossDefeated ? '#fef08a' : '#e0e7ff'}
                  >
                    {hollowSave.bossDefeated ? '🏆 征服深渊' : '🎵 120首BGM'}
                  </text>
                  <text
                    x="396"
                    y="27"
                    textAnchor="middle"
                    fontSize="8.2"
                    fontWeight="700"
                    fill={hollowSave.bossDefeated ? '#fde047' : '#a5b4fc'}
                  >
                    {hollowSave.bossDefeated ? '王者徽章达成' : '25种实乐器'}
                  </text>
                </g>
              </g>

              {/* ================= RIGHT REALM CARD: 🌙 躺平发育 · 猛鬼宿舍 ================= */}
              <g
                onClick={() => handleGo('dorm')}
                onMouseEnter={() => setHoveredZone('dorm')}
                onMouseLeave={() => setHoveredZone(null)}
                className="cursor-pointer"
                role="button"
                aria-label="躺平发育·猛鬼宿舍"
              >
                {isDormCurrent && (
                  <rect x="508" y="312" width="334" height="164" rx="16" fill="none" stroke="#f59e0b" strokeWidth="3">
                    <animate attributeName="opacity" values="0.95;0.25;0.95" dur="1.8s" repeatCount="indefinite" />
                  </rect>
                )}

                <rect
                  x="512"
                  y="316"
                  width="326"
                  height="156"
                  rx="14"
                  fill={isDormHovered ? '#28154a' : '#170e2e'}
                  fillOpacity="0.95"
                  stroke={isDormCurrent ? '#fbbf24' : isDormHovered ? '#e879f9' : '#7c3aed'}
                  strokeWidth={isDormCurrent || isDormHovered ? 2.4 : 1.7}
                />
                <rect x="517" y="321" width="316" height="146" rx="10" fill="none" stroke="#a855f7" strokeWidth="0.8" opacity="0.4" />

                <text x="528" y="340" fontSize="14" fontWeight="900" fill="#fef3c7">
                  🌙 躺平发育·猛鬼宿舍
                </text>
                <g transform="translate(780, 334)">
                  <rect
                    x="-44"
                    y="-10.5"
                    width="88"
                    height="21"
                    rx="6.5"
                    fill={isDormCurrent ? '#d97706' : isDormHovered ? '#9333ea' : '#4c1d95'}
                    stroke={isDormCurrent ? '#fef08a' : '#e879f9'}
                    strokeWidth="1.3"
                  />
                  <text x="0" y="3.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#ffffff">
                    {isDormCurrent ? '📍 宿管守夜中' : '🛏️ 进屋躺平'}
                  </text>
                </g>

                {/* Animated Haunted Dormitory Mini-Illustration with Sweeping Flashlight Cone! */}
                <g transform="translate(528, 352)">
                  <rect x="0" y="0" width="122" height="62" rx="9" fill="#0b071b" stroke="#6d28d9" strokeWidth="1.3" />
                  {/* Crescent Moon + Twinkling Stars */}
                  <circle cx="104" cy="14" r="7" fill="#fef08a" />
                  <circle cx="107" cy="12" r="5.8" fill="#0b071b" />
                  <circle cx="14" cy="11" r="1.2" fill="#e0f2fe" />
                  <circle cx="88" cy="10" r="1.1" fill="#fde68a" />
                  {/* Sweeping Golden Flashlight Beam across dark dorm! */}
                  <g transform="translate(46, 52)">
                    <polygon points="0,0 44,-14 44,6" fill="url(#wmFlashlight)">
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        values="-22 0 0; 10 0 0; -22 0 0"
                        dur="3.8s"
                        repeatCount="indefinite"
                      />
                    </polygon>
                  </g>
                  {/* Haunted Dorm Silhouette */}
                  <polygon points="10,24 48,9 86,24" fill="#4c1d95" stroke="#a78bfa" strokeWidth="1.1" />
                  <rect x="14" y="24" width="68" height="33" fill="#2e1065" stroke="#7c3aed" strokeWidth="1.2" />
                  {/* Warm Lit Dorm Windows */}
                  <rect x="20" y="29" width="10" height="8" rx="1" fill="#fde047" />
                  <rect x="36" y="29" width="10" height="8" rx="1" fill="#fb923c" />
                  <rect x="52" y="29" width="10" height="8" rx="1" fill="#fde047" />
                  <rect x="68" y="29" width="8" height="8" rx="1" fill="#38bdf8" />
                  <rect x="20" y="42" width="10" height="8" rx="1" fill="#fde047" />
                  <rect x="68" y="42" width="8" height="8" rx="1" fill="#fde047" />
                  {/* Door + Pulsing Blood Fountain */}
                  <rect x="42" y="42" width="12" height="15" rx="1" fill="#78350f" stroke="#fbbf24" strokeWidth="1" />
                  <circle cx="104" cy="46" r="8" fill="#7f1d1d" stroke="#f43f5e" strokeWidth="1.3" />
                  <circle cx="104" cy="46" r="3.2" fill="#fb7185">
                    <animate attributeName="r" values="2.6;4.2;2.6" dur="2s" repeatCount="indefinite" />
                  </circle>
                </g>

                {/* Persistent Dorm Stats Panel */}
                <g transform="translate(658, 352)">
                  <rect x="0" y="0" width="166" height="62" rx="9" fill="#120b27" stroke="#5b21b6" strokeWidth="1.2" />
                  <text x="11" y="18" fontSize="9.8" fontWeight="900" fill="#fde68a">
                    🍯 蜜罐币：{dormSave.honeyCoins}
                  </text>
                  <text x="11" y="36" fontSize="9.8" fontWeight="800" fill="#86efac">
                    🏆 守夜胜场：{dormSave.wins}
                  </text>
                  <text x="11" y="53" fontSize="9.8" fontWeight="800" fill="#f0abfc">
                    🔥 无尽最高：第 {dormSave.bestWave} 波
                  </text>
                </g>

                {/* Updated Accurate 3 Feature Badges */}
                <g transform="translate(528, 424)">
                  <rect x="0" y="0" width="96" height="28" rx="7" fill="#2e1065" stroke="#a855f7" strokeWidth="1.1" />
                  <text x="48" y="17.5" textAnchor="middle" fontSize="9.2" fontWeight="900" fill="#f3e8ff">🔦 熄灯手电探房</text>

                  <rect x="102" y="0" width="96" height="28" rx="7" fill="#082f49" stroke="#38bdf8" strokeWidth="1.1" />
                  <text x="150" y="17.5" textAnchor="middle" fontSize="9.2" fontWeight="900" fill="#bae6fd">⚡ 15种福瑞炮台</text>

                  <rect x="204" y="0" width="92" height="28" rx="7" fill="#4c0519" stroke="#f43f5e" strokeWidth="1.1" />
                  <text x="250" y="17.5" textAnchor="middle" fontSize="9.2" fontWeight="900" fill="#ffe4e6">🏛️ 3大图·切视角</text>
                </g>
              </g>

              {/* ================= ANTIQUE GILDED CARTOGRAPHER BORDER & CORNER FILIGREE ================= */}
              <rect
                x="5"
                y="5"
                width="850"
                height="482"
                rx="9"
                fill="none"
                stroke="#b88446"
                strokeWidth="1.6"
                opacity="0.55"
                pointerEvents="none"
              />
              {/* 4 Ornate Brass Corner Medallions */}
              {[
                [12, 12],
                [848, 12],
                [12, 480],
                [848, 480],
              ].map(([cx, cy], idx) => (
                <g key={idx} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                  <circle cx="0" cy="0" r="4.5" fill="#d9a05b" stroke="#593318" strokeWidth="1.2" />
                  <circle cx="0" cy="0" r="1.8" fill="#fef3c7" />
                </g>
              ))}
            </svg>
          </div>

          {/* Mobile Quick-Jump Pills for all 11 zones (< 768px) */}
          <div className="mt-2.5 space-y-2 rounded-xl border border-[#8c5a2b]/60 bg-[#2f1f14]/90 p-2.5 md:hidden">
            <div>
              <div className="mb-1.5 text-[11px] font-black text-amber-200/90">
                🌿 户外 6 大场景 · 一键瞬移
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {OUTDOOR_PINS.map((pin) => {
                  const active = currentZone === pin.id;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => handleGo(pin.id)}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-xs font-black transition-all ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-amber-950 shadow-sm'
                          : 'border-[#8c5a2b]/70 bg-[#fff7df] text-[#3d2210] active:scale-[0.98]'
                      }`}
                    >
                      <span>{pin.emoji}</span>
                      <span className="truncate">{pin.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-black text-amber-200/90">
                🏡 室内四厅 & 地下秘境
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {INDOOR_PINS.map((pin) => {
                  const active = currentZone === pin.id;
                  const isArcadePin = pin.id === 'arcade';
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => handleGo(pin.id)}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-xs font-black transition-all ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-amber-950 shadow-sm'
                          : isArcadePin
                            ? 'border-fuchsia-400/80 bg-[#231042] text-amber-200 active:scale-[0.98]'
                            : 'border-[#8c5a2b]/70 bg-[#fff7df] text-[#3d2210] active:scale-[0.98]'
                      }`}
                    >
                      <span>{pin.emoji}</span>
                      <span className="truncate">{pin.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleGo('dungeon')}
                  className={`col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition-all ${
                    isDungeonCurrent
                      ? 'border-indigo-300 bg-indigo-600 text-white'
                      : 'border-indigo-500/80 bg-[#18173b] text-indigo-100 active:scale-[0.98]'
                  }`}
                >
                  <span>🐾</span>
                  <span>福瑞的地牢冒险 · 24生态肉鸽</span>
                  {isDungeonCurrent && <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">当前</span>}
                </button>
                <button
                  type="button"
                  onClick={() => handleGo('train')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-rose-500/80 bg-[#2b101d] px-2 py-1.5 text-xs font-black text-rose-100 active:scale-[0.98]"
                >
                  <span>🚂</span>
                  <span className="truncate">K404 怪谈列车</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGo('seaside')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-cyan-400/85 bg-[#0c2d48] px-2 py-1.5 text-xs font-black text-cyan-100 active:scale-[0.98]"
                >
                  <span>🌊</span>
                  <span className="truncate">潮汐海滨镇</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Cartographer Info & Quick-Teleport Legend Bar */}
        <div className="flex shrink-0 flex-col gap-2 border-t-2 border-[#a87236] bg-gradient-to-r from-[#faedd0] via-[#fcf3dc] to-[#f6e3ba] px-3 py-2.5 text-[#3d2210] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#8c5a2b] bg-[#fff9eb] text-xl shadow-xs">
              {zoneMeta.emoji}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-black sm:text-sm">
                <span>{zoneMeta.name}</span>
                {zoneMeta.id === currentZone && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                    <MapPin className="h-2.5 w-2.5" />
                    当前所在
                  </span>
                )}
                {zoneMeta.group === 'underground' && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-indigo-700 px-1.5 py-0.5 text-[10px] font-black text-indigo-100">
                    <Sparkles className="h-2.5 w-2.5" />
                    地下秘境
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] font-semibold text-[#754822]">
                {zoneMeta.desc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#754822] sm:gap-2">
            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playDoorOpen();
                  onOpenArcade();
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-fuchsia-500/80 bg-[#231042] px-3 py-1.5 text-xs font-black text-fuchsia-100 shadow-sm transition hover:bg-fuchsia-900 sm:min-h-0 sm:flex-initial"
              >
                <span>🕹️</span>
                <span className="truncate">福瑞游艺厅 (29款)</span>
                <span className="hidden rounded bg-amber-400/25 px-1.5 py-0.5 text-[9px] text-amber-200 sm:inline">
                  HOT
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleGo('dorm')}
              onMouseEnter={() => setHoveredZone('dorm')}
              onMouseLeave={() => setHoveredZone(null)}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black shadow-sm transition sm:min-h-0 sm:flex-initial ${
                currentZone === 'dorm'
                  ? 'border-violet-300 bg-violet-700 text-white'
                  : 'border-violet-500/80 bg-[#1e153a] text-violet-100 hover:bg-violet-900'
              }`}
            >
              <span>🌙</span>
              <span className="truncate">猛鬼宿舍</span>
              <span className="hidden sm:inline">· 躺平发育</span>
              <span className="hidden rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] text-amber-200 sm:inline">
                NEW
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleGo('train')}
              onMouseEnter={() => setHoveredZone('train')}
              onMouseLeave={() => setHoveredZone(null)}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black shadow-sm transition sm:min-h-0 sm:flex-initial ${
                currentZone === 'train'
                  ? 'border-rose-300 bg-rose-700 text-white'
                  : 'border-rose-500/80 bg-[#2b101d] text-rose-100 hover:bg-rose-900'
              }`}
            >
              <span>🚂</span>
              <span className="truncate">K404 怪谈列车</span>
            </button>
            <button
              type="button"
              onClick={() => handleGo('seaside')}
              onMouseEnter={() => setHoveredZone('seaside')}
              onMouseLeave={() => setHoveredZone(null)}
              title="乘森林车站普通列车（或已解锁的炫酷 404 星穹专列）直达潮汐灯塔海滨镇！"
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black shadow-sm transition sm:min-h-0 sm:flex-initial ${
                currentZone === 'seaside'
                  ? 'border-cyan-300 bg-cyan-700 text-white'
                  : 'border-cyan-400/85 bg-[#0c2d48] text-cyan-100 hover:bg-cyan-900'
              }`}
            >
              <span>🌊</span>
              <span className="truncate">潮汐海滨镇</span>
              {isRailwayUnlocked() && (
                <span className="hidden rounded bg-fuchsia-400/25 px-1 py-0.5 text-[9px] text-fuchsia-200 sm:inline">
                  ⚡404专列
                </span>
              )}
            </button>
            <span className="hidden lg:inline">点击地标瞬移 · ESC 关闭</span>
          </div>
        </div>
      </div>
    </div>
  );
}
