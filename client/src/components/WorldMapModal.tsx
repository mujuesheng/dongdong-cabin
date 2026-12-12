import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Compass, MapPin, Sparkles, X } from 'lucide-react';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import { DEFAULT_LYING_FLAT_SAVE, loadLyingFlatSave } from '../lib/lyingFlatTypes';
import { isRailwayUnlocked } from '../lib/anomalyTrainData';
import { isSnowstormManorCleared } from '../lib/snowstormManorScript';
import { isMapleParadeCleared } from '../lib/mapleParadeScript';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import { isGhostShipCleared } from '../lib/ghostShipScript';
import { isLighthouseMysteryCleared } from '../lib/lighthouseStoryScript';
import { loadStoryTheaterSave } from '../lib/storyTheaterTypes';
import {
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  CityAmberOasisIcon,
  CityFluffbayIcon,
  CityFrostcrownIcon,
  CitySkyportIcon,
  CompassRoseEmblem,
  CountryAuroraPeaksIcon,
  CountryCoralIslesIcon,
  CountryCrimsonHighlandIcon,
  CountryEmeraldBayIcon,
  CurrentLocationBeacon,
  SailingClipperEmblem,
  SeasideFishingPierIcon,
  SeasideLighthouseIcon,
  SeasideOtterCafeIcon,
  SeasideStationIcon,
  SeasideTidePoolIcon,
  SeaWhaleEmblem,
  TownDongdongIcon,
  TownK404TrainIcon,
  TownMapleAcademyIcon,
  TownSeasideIcon,
  TownSpruceOnsenIcon,
  TownZhaoshengTowerIcon,
} from './WorldMapIcons';

interface WorldMapModalProps {
  open: boolean;
  currentZone: WorldZone;
  onSelectZone: (zone: WorldZone) => void;
  onOpenArcade?: () => void;
  onOpen3DIsland?: () => void;
  onClose: () => void;
}

type MapLevel = 'town_interior' | 'towns' | 'city' | 'country';
type TownId = 'dongdong' | 'seaside';

interface InspectedNode {
  id: string;
  emoji: string;
  title: string;
  subtitle?: string;
  desc: string;
  badgeText: string;
  badgeTone: 'open' | 'current' | 'locked' | 'mystery' | 'purified';
  actionLabel?: string;
  onAction?: () => void;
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

/* ============================================================================
 * SEASIDE TOWN INTERIOR LANDMARK METADATA
 * ========================================================================== */
interface SeasideLandmarkMeta {
  id: 'coast_station' | 'tide_cove' | 'otter_cafe' | 'fishing_pier' | 'lighthouse';
  emoji: string;
  label: string;
  x: number;
  y: number;
  badgeColor: string;
  desc: string;
  targetZone: WorldZone;
  tag?: string;
}

const SEASIDE_LANDMARKS: SeasideLandmarkMeta[] = [
  {
    id: 'coast_station',
    emoji: '🚉',
    label: '潮汐海滨车站',
    x: 152,
    y: 162,
    badgeColor: '#0284c7',
    desc: '连接东东绒谷与蔚蓝海岸的终点站台，点击可乘列车返回【森林车站】！',
    targetZone: 'station',
    tag: '↩️ 返程车站',
  },
  {
    id: 'tide_cove',
    emoji: '🦀',
    label: '潮汐赶海滩',
    x: 294,
    y: 318,
    badgeColor: '#0ea5e9',
    desc: '退潮后露出的 3 座晶莹潮汐池，藏着珊瑚海星、寄居蟹、珍珠贝与漂流宝藏！',
    targetZone: 'seaside',
  },
  {
    id: 'otter_cafe',
    emoji: '☕',
    label: '海獭阿浪小馆',
    x: 448,
    y: 152,
    badgeColor: '#d97706',
    desc: '海獭主厨阿浪经营的木栈道海景咖啡馆，供应海盐焦糖拿铁与现烤海鲜浓汤！',
    targetZone: 'seaside',
  },
  {
    id: 'fishing_pier',
    emoji: '🎣',
    label: '栈桥深海钓台',
    x: 590,
    y: 320,
    badgeColor: '#2563eb',
    desc: '伸入深海的百年原木钓台，可甩竿钓起银旗鱼、星光水母与深海宝箱！',
    targetZone: 'seaside',
  },
  {
    id: 'lighthouse',
    emoji: '🗼',
    label: '星穹古灯塔',
    x: 760,
    y: 186,
    badgeColor: '#dc2626',
    desc: '矗立在海岬悬崖的红白条纹灯塔，夜晚旋转的金色光束指引远航船只与星辰！',
    targetZone: 'seaside',
  },
];

/* ============================================================================
 * REUSABLE CARTOGRAPHER RIBBON PLAQUE (FOR COUNTRY / CITY / TOWN NODES)
 * ========================================================================== */
function MapNodePlaque({
  x,
  y,
  title,
  sub,
  isCurrent,
  isHovered,
  isOpen,
  accentColor,
  width = 138,
}: {
  x: number;
  y: number;
  title: string;
  sub: string;
  isCurrent?: boolean;
  isHovered?: boolean;
  isOpen?: boolean;
  accentColor: string;
  width?: number;
}) {
  const h = 36;
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Drop shadow */}
      <rect x={-width / 2 + 2} y={-h / 2 + 3} width={width} height={h} rx={10} fill="#1c1108" opacity={0.38} />
      {/* Hover halo */}
      {isHovered && (
        <rect
          x={-width / 2 - 3}
          y={-h / 2 - 3}
          width={width + 6}
          height={h + 6}
          rx={12}
          fill="#fde047"
          opacity={0.45}
        />
      )}
      {/* Parchment / slate plaque */}
      <rect
        x={-width / 2}
        y={-h / 2}
        width={width}
        height={h}
        rx={9.5}
        fill={isCurrent ? '#fef08a' : isOpen ? '#fffdf4' : '#f1f5f9'}
        stroke={isCurrent ? '#dc2626' : isHovered ? '#b45309' : isOpen ? '#7c4a21' : '#64748b'}
        strokeWidth={isCurrent ? 2.4 : 1.8}
      />
      <rect
        x={-width / 2 + 2.5}
        y={-h / 2 + 2.5}
        width={width - 5}
        height={h - 5}
        rx={7}
        fill="none"
        stroke={isCurrent ? '#f59e0b' : isOpen ? '#e6c589' : '#cbd5e1'}
        strokeWidth={0.9}
      />
      {/* Biome accent dots */}
      <circle cx={-width / 2 + 9} cy={0} r={2.6} fill={accentColor} />
      <circle cx={width / 2 - 9} cy={0} r={2.6} fill={accentColor} opacity={0.55} />
      {/* Title & Subtitle */}
      <text
        x={0}
        y={-2}
        textAnchor="middle"
        fontSize="12"
        fontWeight="900"
        fill={isOpen ? '#3b200e' : '#334155'}
        style={{ userSelect: 'none' }}
      >
        {title}
      </text>
      <text
        x={0}
        y={11.5}
        textAnchor="middle"
        fontSize="8.8"
        fontWeight="800"
        fill={isCurrent ? '#b91c1c' : isOpen ? '#854d0e' : '#64748b'}
        style={{ userSelect: 'none' }}
      >
        {sub}
      </text>
    </g>
  );
}

export function WorldMapModal({
  open,
  currentZone,
  onSelectZone,
  onOpenArcade,
  onOpen3DIsland,
  onClose,
}: WorldMapModalProps) {
  const [mapLevel, setMapLevel] = useState<MapLevel>('town_interior');
  const [selectedTown, setSelectedTown] = useState<TownId>('dongdong');
  const [hoveredZone, setHoveredZone] = useState<WorldZone | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [inspectedNode, setInspectedNode] = useState<InspectedNode | null>(null);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());

  // Always reset to smallest level (current town's interior, or towns map when inside a story landmark/aurora) whenever opened!
  useEffect(() => {
    if (!open) return;
    const isCountryLevelZone =
      currentZone === 'maple_town' ||
      currentZone === 'maple_parade' ||
      currentZone === 'coral_island' ||
      currentZone === 'ghost_ship';
    const isTownsLevelZone =
      currentZone === 'school' ||
      currentZone === 'school_interior' ||
      currentZone === 'zhaosheng' ||
      currentZone === 'zhaosheng_interior' ||
      currentZone === 'fortress' ||
      currentZone === 'fortress_interior' ||
      currentZone === 'aurora' ||
      currentZone === 'snowstorm_manor' ||
      currentZone === 'zoo_plaza' ||
      currentZone === 'midnight_zoo';
    const isSeasideZone =
      currentZone === 'seaside' ||
      currentZone === 'seaside_cafe' ||
      currentZone === 'lighthouse_interior' ||
      currentZone === 'lighthouse_mystery';
    setMapLevel(isCountryLevelZone ? 'country' : isTownsLevelZone ? 'towns' : 'town_interior');
    setSelectedTown(isSeasideZone ? 'seaside' : 'dongdong');
    setInspectedNode(null);
    setHoveredZone(null);
    setHoveredNodeId(null);
    setSeason(loadTownSeason());
    const sync = () => setSeason(loadTownSeason());
    window.addEventListener('dongdong:season-changed', sync);
    return () => window.removeEventListener('dongdong:season-changed', sync);
  }, [open, currentZone]);

  const hollowSave = useMemo(() => {
    if (!open) return DEFAULT_HOLLOW_SAVE;
    return readHollowSave();
  }, [open]);

  const dormSave = useMemo(() => {
    if (!open) return DEFAULT_LYING_FLAT_SAVE;
    return loadLyingFlatSave();
  }, [open]);

  const railwayPurified = useMemo(() => {
    if (!open) return false;
    return isRailwayUnlocked();
  }, [open]);

  const storySave = useMemo(() => {
    if (!open) return loadStoryTheaterSave();
    return loadStoryTheaterSave();
  }, [open]);

  const gaokaoCleared = storySave.clearedBooks.includes('gaokao');
  const zhenjiaCleared = storySave.clearedBooks.includes('zhenjiaqianjin');
  const moshiCleared = storySave.clearedBooks.includes('moshi');
  const snowstormCleared = open ? isSnowstormManorCleared() : false;
  const mapleParadeCleared = open ? isMapleParadeCleared() : false;
  const midnightZooCleared = open ? isMidnightZooCleared() : false;
  const ghostShipCleared = open ? isGhostShipCleared() : false;
  const lighthouseCleared = open ? isLighthouseMysteryCleared() : false;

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
  const playerInSeaside =
    currentZone === 'seaside' ||
    currentZone === 'seaside_cafe' ||
    currentZone === 'lighthouse_interior' ||
    currentZone === 'lighthouse_mystery';
  const playerInTrain = currentZone === 'train';
  const playerInSchool = currentZone === 'school' || currentZone === 'school_interior';
  const playerInZhaosheng = currentZone === 'zhaosheng' || currentZone === 'zhaosheng_interior';
  const playerInFortress = currentZone === 'fortress' || currentZone === 'fortress_interior';
  const playerInAurora = currentZone === 'aurora' || currentZone === 'snowstorm_manor';
  const playerInMaple = currentZone === 'maple_town' || currentZone === 'maple_parade';
  const playerInZoo = currentZone === 'midnight_zoo' || currentZone === 'zoo_plaza';
  const playerInCoral = currentZone === 'coral_island' || currentZone === 'ghost_ship';
  const playerInDongdong =
    !playerInSeaside &&
    !playerInTrain &&
    !playerInSchool &&
    !playerInZhaosheng &&
    !playerInFortress &&
    !playerInAurora &&
    !playerInMaple &&
    !playerInZoo &&
    !playerInCoral;

  const handleGo = (zone: WorldZone) => {
    soundEngine.playDoorOpen();
    onSelectZone(zone);
    onClose();
  };

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  const goLevel = (level: MapLevel, town?: TownId) => {
    soundEngine.playClick();
    if (town) setSelectedTown(town);
    setMapLevel(level);
    setInspectedNode(null);
    setHoveredNodeId(null);
    setHoveredZone(null);
  };

  const handleGoUpLevel = () => {
    if (mapLevel === 'town_interior') {
      goLevel('towns');
    } else if (mapLevel === 'towns') {
      goLevel('city');
    } else if (mapLevel === 'city') {
      goLevel('country');
    }
  };

  // Header & Back-Button labels
  const backButtonLabel =
    mapLevel === 'town_interior'
      ? '返回上一级 · 小镇群'
      : mapLevel === 'towns'
        ? '返回上一级 · 城市图'
        : mapLevel === 'city'
          ? '返回上一级 · 国家全图'
          : '国家全图 · 最高级';

  const headerTitle =
    mapLevel === 'country'
      ? '🐾 绒星联邦 · 国家全图'
      : mapLevel === 'city'
        ? '🏙️ 星绒海湾省 · 城市群图'
        : mapLevel === 'towns'
          ? '🏘️ 绒海市辖区 · 各个小镇'
          : selectedTown === 'seaside'
            ? '🌊 潮汐灯塔海滨镇 · 内部全图'
            : '🏡 东东绒谷小镇 · 内部全图';

  // Active info bar content calculation
  const activeInfoZone = hoveredZone ?? currentZone;
  const zoneMeta =
    WORLD_ZONES.find((z) => z.id === activeInfoZone) ?? WORLD_ZONES[0];

  const defaultLevelInfo: InspectedNode =
    mapLevel === 'country'
      ? {
          id: 'country_default',
          emoji: '🌍',
          title: '绒星联邦 · 四大地理省域已全部开放！',
          desc: '星绒海湾、极光雪峰、赤枫高原、珊瑚群岛四大省域现已全线贯通！点击任意省域即可直达体验！',
          badgeText: '国家全图',
          badgeTone: 'open',
          actionLabel: '🔍 进入星绒海湾省',
          onAction: () => goLevel('city'),
        }
      : mapLevel === 'city'
        ? {
            id: 'city_default',
            emoji: '🏙️',
            title: '星绒海湾省 · 城市群图',
            desc: '绒海市是联邦最温暖的森林海岸都市圈，点击【绒海市】即可查看辖区内的六大特色地标与铁路干线！',
            badgeText: '省级城市群',
            badgeTone: 'open',
            actionLabel: '🔍 进入绒海市小镇群',
            onAction: () => goLevel('towns'),
          }
        : mapLevel === 'towns'
          ? {
              id: 'towns_default',
              emoji: '🏘️',
              title: '绒海市辖区 · 七大特色地标',
              desc: '点击【东东绒谷小镇】或【潮汐灯塔海滨镇】查看内部全图；点击【极光雪松镇】体验雪境与暴风雪山庄！',
              badgeText: '市级小镇图',
              badgeTone: 'open',
              actionLabel: playerInSeaside ? '🌊 看海滨镇内部' : '🏡 看东东小镇内部',
              onAction: () => goLevel('town_interior', playerInSeaside ? 'seaside' : 'dongdong'),
            }
          : selectedTown === 'seaside'
            ? {
                id: 'seaside_default',
                emoji: '🌊',
                title: '潮汐灯塔海滨镇 · 内部全图',
                desc: '点击海滩、栈桥、灯塔或海獭小馆立即漫步海岸；点击左侧【潮汐海滨车站】乘车返回森林车站！',
                badgeText: playerInSeaside ? '当前所在' : '列车随时直达',
                badgeTone: playerInSeaside ? 'current' : 'open',
                actionLabel: playerInSeaside ? '🚉 返回森林车站' : '🚂 乘车直达海滨镇',
                onAction: () => handleGo(playerInSeaside ? 'station' : 'seaside'),
              }
            : {
                id: 'dongdong_default',
                emoji: zoneMeta.emoji,
                title: zoneMeta.name,
                desc: zoneMeta.desc,
                badgeText: zoneMeta.id === currentZone ? '当前所在' : zoneMeta.group === 'underground' ? '地下秘境' : '点击地标瞬移',
                badgeTone: zoneMeta.id === currentZone ? 'current' : zoneMeta.group === 'underground' ? 'mystery' : 'open',
              };

  const buildHoveredZoneInfo = (zoneId: WorldZone): InspectedNode => {
    const meta = WORLD_ZONES.find((z) => z.id === zoneId) ?? WORLD_ZONES[0];
    if (zoneId === 'train') {
      return {
        id: 'train',
        emoji: railwayPurified ? '✨' : '🚂',
        title: railwayPurified ? 'K404 星穹专列 · 已净化' : 'K404 午夜迷雾列车',
        desc: railwayPurified
          ? 'K404星穹专列已净化！迷雾彻底散去，可随时乘紫金星穹专列畅游全图或重温怪谈车厢！'
          : '午夜高架铁道正被诡异迷雾笼罩，登车探索 6 节守则车厢，净化异象解锁炫酷 K404 星穹专列！',
        badgeText: railwayPurified ? '✨ 已净化 · K404星穹专列已净化' : '⚠️ 异象笼罩 · 待净化',
        badgeTone: playerInTrain ? 'current' : railwayPurified ? 'purified' : 'mystery',
        actionLabel: '🚂 立即登车',
        onAction: () => handleGo('train'),
      };
    }
    if (zoneId === 'aurora' || zoneId === 'snowstorm_manor') {
      return {
        id: 'aurora',
        emoji: '❄️',
        title: snowstormCleared ? '极光雪松镇 · 雪松暖庄已净化' : '极光雪松镇 · 暴风雪山庄',
        desc: snowstormCleared
          ? '雪松暖庄已净化！风雪重归温柔，尽情赏极光、喝热可可、漫步星光冰湖与温暖山庄！'
          : '北方雪松小镇的深山庄园正被暴风雪异象笼罩，喝杯热可可后踏入《暴风雪山庄》查明真相！',
        badgeText: playerInAurora
          ? '当前所在 · 极光雪松镇'
          : snowstormCleared
            ? '✨ 已净化 · 雪松暖庄已净化'
            : '⚠️ 异象笼罩 · 待净化',
        badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
        actionLabel: '❄️ 前往雪松镇',
        onAction: () => handleGo('aurora'),
      };
    }
    if (zoneId === 'zoo_plaza' || zoneId === 'midnight_zoo') {
      return {
        id: 'zoo_plaza',
        emoji: midnightZooCleared ? '✨' : '🦁',
        title: midnightZooCleared ? '404 星海动物园 · 已净化开放' : '404 午夜动物园',
        desc: midnightZooCleared
          ? '404星海动物园已开放！守则迷雾彻底退散，暖金石柱、彩旗与星海灯火迎接每一位归来的游人！'
          : '福瑞夜市东侧铁门深处正被异象笼罩，跨入 404 午夜动物园，在真假守则之间寻找破雾之光！',
        badgeText: playerInZoo
          ? '当前所在 · 404动物园'
          : midnightZooCleared
            ? '✨ 已净化 · 404星海动物园已开放'
            : '⚠️ 异象笼罩 · 待净化',
        badgeTone: playerInZoo ? 'current' : midnightZooCleared ? 'purified' : 'mystery',
        actionLabel: midnightZooCleared ? '✨ 逛星海动物园' : '🦁 前往动物园正门',
        onAction: () => handleGo('zoo_plaza'),
      };
    }
    if (zoneId === 'seaside' || zoneId === 'lighthouse_mystery') {
      return {
        id: 'seaside',
        emoji: lighthouseCleared ? '✨' : '🗼',
        title: lighthouseCleared ? '潮汐灯塔海滨镇 · 星光灯塔重燃' : '潮汐灯塔海滨镇 · 雾海灯塔',
        desc: lighthouseCleared
          ? '星光灯塔重燃！海岸迷雾散尽，金色光束照亮蔚蓝海湾，尽情逛赶海滩、深海钓台与海獭小馆！'
          : '金色赶海滩与海獭小馆照常营业，唯独海岬悬崖上的雾海灯塔仍被异象笼罩，等待旅人重燃星光！',
        badgeText: playerInSeaside
          ? lighthouseCleared
            ? '当前所在 · ✨ 星光灯塔重燃'
            : '当前所在 · 雾海异象待净化'
          : lighthouseCleared
            ? '✨ 已净化 · 星光灯塔重燃'
            : '⚠️ 雾海异象笼罩 · 待净化',
        badgeTone: playerInSeaside ? 'current' : lighthouseCleared ? 'purified' : 'mystery',
        actionLabel: '🌊 前往海滨镇',
        onAction: () => handleGo('seaside'),
      };
    }
    if (zoneId === 'maple_town' || zoneId === 'maple_parade') {
      return {
        id: 'maple_town',
        emoji: '🍁',
        title: mapleParadeCleared ? '赤枫古镇 · 赤枫鸟居已净化' : '赤枫古镇 · 百鬼夜行',
        desc: mapleParadeCleared
          ? '赤枫鸟居已净化！丹枫山谷灯火安宁，赏锦鲤拱桥、放飞天灯、品尝鲷鱼烧，重温百鬼夜行！'
          : '层叠丹枫与天灯市集依旧热闹，但红灯笼深处的鸟居古道正被异象笼罩，静待破雾净化！',
        badgeText: playerInMaple
          ? '当前所在 · 赤枫古镇'
          : mapleParadeCleared
            ? '✨ 已净化 · 赤枫鸟居已净化'
            : '⚠️ 异象笼罩 · 待净化',
        badgeTone: playerInMaple ? 'current' : mapleParadeCleared ? 'purified' : 'mystery',
        actionLabel: '🍁 前往赤枫古镇',
        onAction: () => handleGo('maple_town'),
      };
    }
    if (zoneId === 'coral_island' || zoneId === 'ghost_ship') {
      return {
        id: 'coral_island',
        emoji: '🏝️',
        title: ghostShipCleared ? '珊瑚珍珠岛 · 星潮黄金帆船已复航' : '珊瑚珍珠岛 · 星潮幽灵船',
        desc: ghostShipCleared
          ? '星潮黄金帆船已复航！翡翠环礁与荧光夜潮恢复晴朗安宁，登岛畅饮冰椰汁、共赏归航金帆！'
          : '翡翠珊瑚环礁外海的迷雾中正被幽灵船异象笼罩，登岛喝杯冰椰汁并查明《星潮幽灵船》之谜！',
        badgeText: playerInCoral
          ? '当前所在 · 珊瑚珍珠岛'
          : ghostShipCleared
            ? '✨ 已净化 · 星潮黄金帆船已复航'
            : '⚠️ 异象笼罩 · 待净化',
        badgeTone: playerInCoral ? 'current' : ghostShipCleared ? 'purified' : 'mystery',
        actionLabel: '🏝️ 登岛珊瑚珍珠岛',
        onAction: () => handleGo('coral_island'),
      };
    }
    if (zoneId === 'market') {
      return {
        id: meta.id,
        emoji: meta.emoji,
        title: meta.name,
        desc: midnightZooCleared
          ? `${meta.desc} 东侧门楼已焕新为【✨ 404星海动物园】暖金彩旗正门！`
          : `${meta.desc} 东侧暗铁门通往异象笼罩的【🦁 404午夜动物园】……`,
        badgeText: meta.id === currentZone ? '当前所在' : midnightZooCleared ? '✨ 404星海园已开放' : '点击地标瞬移',
        badgeTone: meta.id === currentZone ? 'current' : midnightZooCleared ? 'purified' : 'open',
      };
    }
    return {
      id: meta.id,
      emoji: meta.emoji,
      title: meta.name,
      desc: meta.desc,
      badgeText: meta.id === currentZone ? '当前所在' : meta.group === 'underground' ? '地下秘境' : '一键瞬移',
      badgeTone: meta.id === currentZone ? 'current' : meta.group === 'underground' ? 'mystery' : 'open',
    };
  };

  const activeBottomInfo: InspectedNode = hoveredZone
    ? buildHoveredZoneInfo(hoveredZone)
    : inspectedNode ?? defaultLevelInfo;

  /* ==========================================================================
   * LEVEL 0-A: DONGDONG TOWN INTERIOR PINS
   * ======================================================================== */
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

        {isHovered && !isCurrent && (
          <rect x={-w / 2 - 4} y={-h / 2 - 4} width={w + 8} height={h + 8} rx={12} fill="#fde047" opacity={0.42} />
        )}

        <rect x={-w / 2 + 2} y={-h / 2 + 3.5} width={w} height={h} rx={9} fill="#2b1709" opacity={0.34} />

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
        <circle cx={-w / 2 + 9} cy={0} r={2.4} fill={pin.badgeColor} />
        <circle cx={w / 2 - 9} cy={0} r={2.4} fill={pin.badgeColor} opacity={0.55} />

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

  /* ==========================================================================
   * LEVEL 3: COUNTRY MAP — 🐾 绒星联邦 · 国家全图 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderCountryMap = () => {
    const inspectProvince = (
      id: string,
      emoji: string,
      title: string,
      desc: string,
      isOpen: boolean
    ) => {
      setInspectedNode({
        id,
        emoji,
        title,
        desc,
        badgeText: isOpen ? '已开放 · 当前所在' : '敬请期待 · 铁路延伸中',
        badgeTone: isOpen ? 'current' : 'locked',
        actionLabel: isOpen ? '🔍 缩放进入城市图' : undefined,
        onAction: isOpen ? () => goLevel('city') : undefined,
      });
    };

    return (
      <svg
        viewBox="0 0 900 470"
        className="block h-auto w-[680px] min-w-[680px] select-none sm:w-full sm:min-w-0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="cmOcean" cx="50%" cy="48%" r="65%">
            <stop offset="0%" stopColor="#2a9d8f" />
            <stop offset="55%" stopColor="#1b6b7a" />
            <stop offset="100%" stopColor="#0f3d56" />
          </radialGradient>
          <linearGradient id="cmEmeraldLand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d9f0a3" />
            <stop offset="55%" stopColor="#9bd178" />
            <stop offset="100%" stopColor="#6eb45b" />
          </linearGradient>
          <linearGradient id="cmAuroraLand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="60%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <linearGradient id="cmMapleLand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fed7aa" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#c2410c" />
          </linearGradient>
          <linearGradient id="cmCoralLand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <pattern id="cmOceanGrid" width="45" height="45" patternUnits="userSpaceOnUse">
            <path d="M 45 0 L 0 0 0 45" fill="none" stroke="#bae6fd" strokeWidth="0.6" opacity="0.16" />
          </pattern>
        </defs>

        {/* Deep Teal Cartographer's Ocean */}
        <rect x="0" y="0" width="900" height="470" fill="url(#cmOcean)" />
        <rect x="0" y="0" width="900" height="470" fill="url(#cmOceanGrid)" />

        {/* Subtle Rhumb Navigation Lines radiating from central sea */}
        <g stroke="#e0f2fe" strokeWidth="0.7" opacity="0.16" strokeDasharray="5 7">
          <line x1="450" y1="235" x2="0" y2="40" />
          <line x1="450" y1="235" x2="900" y2="60" />
          <line x1="450" y1="235" x2="0" y2="410" />
          <line x1="450" y1="235" x2="900" y2="420" />
          <circle cx="450" cy="235" r="175" fill="none" />
          <circle cx="450" cy="235" r="285" fill="none" />
        </g>

        {/* Wave Ripples scattered in open sea */}
        {[
          [92, 260],
          [148, 360],
          [320, 412],
          [540, 86],
          [820, 245],
          [498, 416],
        ].map(([wx, wy], i) => (
          <path
            key={i}
            d={`M ${wx} ${wy} q 10 -4 20 0 t 20 0`}
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.32"
          />
        ))}

        {/* ================= CONTINENT 1 (NW): 极光雪峰省 ================= */}
        <g>
          {/* Coastal shallow water halo */}
          <path
            d="M 62 96 C 95 42, 245 36, 336 68 C 362 96, 344 152, 296 176 C 234 204, 134 198, 86 168 C 52 146, 46 122, 62 96 Z"
            fill="#7dd3fc"
            opacity="0.22"
            transform="scale(1.04) translate(-8, -5)"
          />
          <path
            d="M 66 98 C 98 46, 244 40, 332 72 C 356 98, 340 150, 294 174 C 234 200, 136 196, 90 166 C 58 146, 52 122, 66 98 Z"
            fill="url(#cmAuroraLand)"
            stroke="#475569"
            strokeWidth="2.4"
          />
          {/* Painted alpine ridge strokes */}
          <polygon points="118,124 146,84 172,124" fill="#94a3b8" opacity="0.65" />
          <polygon points="246,120 278,78 308,120" fill="#64748b" opacity="0.55" />
        </g>

        {/* ================= CONTINENT 2 (NE): 赤枫高原省 ================= */}
        <g>
          <path
            d="M 556 76 C 626 42, 766 48, 834 94 C 858 134, 834 196, 766 212 C 696 226, 610 210, 566 174 C 534 146, 530 98, 556 76 Z"
            fill="#fed7aa"
            opacity="0.22"
            transform="scale(1.03) translate(-20, -4)"
          />
          <path
            d="M 560 78 C 628 46, 762 52, 828 96 C 850 134, 828 192, 764 208 C 696 222, 614 206, 570 172 C 540 146, 536 100, 560 78 Z"
            fill="url(#cmMapleLand)"
            stroke="#7c2d12"
            strokeWidth="2.4"
          />
          <path d="M 604 120 Q 656 94 714 118" fill="none" stroke="#9a3412" strokeWidth="2" opacity="0.45" />
          <path d="M 730 144 Q 774 124 808 152" fill="none" stroke="#9a3412" strokeWidth="2" opacity="0.45" />
        </g>

        {/* ================= CONTINENT 3 (CENTER-SOUTH): 星绒海湾省 (OPEN!) ================= */}
        <g>
          {/* Glowing shallow turquoise lagoon contour */}
          <path
            d="M 248 258 C 282 198, 444 176, 532 222 C 578 248, 586 304, 542 346 C 482 396, 336 392, 266 346 C 228 320, 224 286, 248 258 Z"
            fill="#67e8f9"
            opacity="0.34"
          />
          <path
            d="M 260 264 C 292 208, 440 190, 522 232 C 562 254, 570 302, 530 338 C 476 382, 344 378, 278 338 C 244 316, 240 288, 260 264 Z"
            fill="url(#cmEmeraldLand)"
            stroke="#4d7c0f"
            strokeWidth="2.8"
          />
          {/* Inner Emerald Bay Curve */}
          <path
            d="M 468 290 C 492 276, 538 278, 546 306 C 522 332, 476 322, 468 290 Z"
            fill="#22d3ee"
            stroke="#0e7490"
            strokeWidth="1.6"
            opacity="0.88"
          />
          {/* Miniature painted pine hills */}
          <polygon points="310,276 324,252 338,276" fill="#15803d" opacity="0.45" />
          <polygon points="334,282 350,256 366,282" fill="#166534" opacity="0.4" />
        </g>

        {/* ================= CONTINENT 4 (SE): 珊瑚群岛省 ================= */}
        <g>
          {/* Turquoise coral atoll shoal */}
          <ellipse cx="708" cy="346" rx="116" ry="62" fill="#22d3ee" opacity="0.24" />
          <path
            d="M 632 344 C 652 316, 718 310, 744 334 C 760 352, 728 380, 678 378 C 640 376, 618 362, 632 344 Z"
            fill="url(#cmCoralLand)"
            stroke="#b45309"
            strokeWidth="2.2"
          />
          <ellipse cx="776" cy="328" rx="28" ry="16" fill="#fde68a" stroke="#b45309" strokeWidth="1.8" />
          <ellipse cx="766" cy="378" rx="22" ry="12" fill="#fde68a" stroke="#b45309" strokeWidth="1.6" />
          <circle cx="614" cy="382" r="10" fill="#fb7185" opacity="0.72" />
        </g>

        {/* ================= FEDERATION TRANS-CONTINENTAL RAILWAY NETWORK (ALL 4 PROVINCES CONNECTED!) ================= */}
        <g fill="none" strokeLinecap="round">
          {/* 1. 北境极光快线：星绒海湾省 ↔ 极光雪峰省 */}
          <path id="cmRailAurora" d="M 380 236 Q 290 198 222 134" stroke="#334155" strokeWidth="8.5" opacity="0.9" />
          <path d="M 380 236 Q 290 198 222 134" stroke="#78350f" strokeWidth="5.5" strokeDasharray="3 5" opacity="0.95" />
          <path d="M 380 236 Q 290 198 222 134" stroke="#bae6fd" strokeWidth="2.2" />

          {/* 2. 赤枫高原干线：星绒海湾省 ↔ 赤枫高原省 */}
          <path id="cmRailMaple" d="M 462 246 Q 574 202 666 138" stroke="#451a03" strokeWidth="8.5" opacity="0.9" />
          <path d="M 462 246 Q 574 202 666 138" stroke="#92400e" strokeWidth="5.5" strokeDasharray="3 5" opacity="0.95" />
          <path d="M 462 246 Q 574 202 666 138" stroke="#fed7aa" strokeWidth="2.2" />

          {/* 3. 珊瑚跨海铁道桥与渡轮线：星绒海湾省 ↔ 珊瑚群岛省 */}
          <path id="cmRailCoral" d="M 498 300 Q 584 338 666 334" stroke="#0e7490" strokeWidth="8.5" opacity="0.88" />
          <path d="M 498 300 Q 584 338 666 334" stroke="#164e63" strokeWidth="5.5" strokeDasharray="3 5" opacity="0.95" />
          <path d="M 498 300 Q 584 338 666 334" stroke="#67e8f9" strokeWidth="2.2" />

          {/* 4. 环北雪枫观光支线：极光雪峰省 ↔ 赤枫高原省 */}
          <path d="M 284 108 Q 450 72 612 106" stroke="#334155" strokeWidth="5.5" opacity="0.65" />
          <path d="M 284 108 Q 450 72 612 106" stroke="#fef3c7" strokeWidth="1.8" strokeDasharray="5 6" opacity="0.8" />
        </g>

        {/* Live Animated Miniature Trains gliding across the Federation Railway Lines! */}
        <g pointerEvents="none">
          {/* Train 1: Aurora Snow Express */}
          <g>
            <rect x="-10" y="-3.5" width="20" height="7" rx="2" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.1" />
            <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#bae6fd" />
            <animateMotion dur="7.2s" repeatCount="indefinite" rotate="auto">
              <mpath href="#cmRailAurora" />
            </animateMotion>
          </g>
          {/* Train 2: Maple Highland Express */}
          <g>
            <rect x="-10" y="-3.5" width="20" height="7" rx="2" fill="#dc2626" stroke="#fef08a" strokeWidth="1.1" />
            <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#fed7aa" />
            <animateMotion dur="8.0s" repeatCount="indefinite" rotate="auto">
              <mpath href="#cmRailMaple" />
            </animateMotion>
          </g>
          {/* Train 3: Coral Sea-Rail Express */}
          <g>
            <rect x="-10" y="-3.5" width="20" height="7" rx="2" fill={railwayPurified ? '#6d28d9' : '#0d9488'} stroke="#fde047" strokeWidth="1.1" />
            <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
            <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#67e8f9" />
            <animateMotion dur="7.6s" repeatCount="indefinite" rotate="auto">
              <mpath href="#cmRailCoral" />
            </animateMotion>
          </g>
        </g>

        {/* Crisp Railway Line Route Badges */}
        <g pointerEvents="none" fontSize="8.2" fontWeight="900">
          <g transform="translate(292, 194)">
            <rect x="-36" y="-8" width="72" height="15" rx="5" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1" opacity="0.92" />
            <text x="0" y="2.6" textAnchor="middle" fill="#e0f2fe">🚆 极光雪线</text>
          </g>
          <g transform="translate(570, 198)">
            <rect x="-36" y="-8" width="72" height="15" rx="5" fill="#431407" stroke="#fdba74" strokeWidth="1" opacity="0.92" />
            <text x="0" y="2.6" textAnchor="middle" fill="#ffedd5">🚆 赤枫干线</text>
          </g>
          <g transform="translate(580, 336)">
            <rect x="-40" y="-8" width="80" height="15" rx="5" fill="#083344" stroke="#67e8f9" strokeWidth="1" opacity="0.92" />
            <text x="0" y="2.6" textAnchor="middle" fill="#cffafe">🚆 珊瑚海铁线</text>
          </g>
        </g>

        {/* Drifting Painted Clouds */}
        <g fill="#ffffff" opacity="0.45" pointerEvents="none">
          <g transform="translate(388, 76)">
            <rect x="0" y="6" width="54" height="10" rx="5" />
            <circle cx="16" cy="6" r="8" />
            <circle cx="34" cy="4" r="9.5" />
          </g>
          <g transform="translate(110, 312)">
            <rect x="0" y="5" width="44" height="8" rx="4" />
            <circle cx="14" cy="5" r="7" />
            <circle cx="28" cy="4" r="8" />
          </g>
        </g>

        {/* Cartographer Ornaments: Compass Rose, Sea Whale & Sailing Clipper */}
        <CompassRoseEmblem x={66} y={404} scale={1.06} />
        <SeaWhaleEmblem x={824} y={412} scale={1.08} />
        <SailingClipperEmblem x={578} y={396} scale={1.02} />

        {/* ================= INTERACTIVE PROVINCE NODES ================= */}
        {/* 1. 星绒海湾省 (OPEN — zooms to City!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="星绒海湾省（绒海市）"
          onClick={() => goLevel('city')}
          onMouseEnter={() => {
            setHoveredNodeId('prov_emerald');
            inspectProvince(
              'prov_emerald',
              '🌿',
              '星绒海湾省 · 绒海市所在',
              '温暖翠绿的森林山谷与星光海湾交汇之地，绒海市与东东绒谷、潮汐海滨镇均位于此！点击进入城市群图。',
              true
            );
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <CurrentLocationBeacon x={406} y={268} color="#ef4444" ringRadius={38} />
          <CountryEmeraldBayIcon x={406} y={268} scale={1.18} />
          <MapNodePlaque
            x={406}
            y={334}
            title="🌿 星绒海湾省"
            sub="📍 当前所在 · 点击进入城市图"
            isCurrent
            isHovered={hoveredNodeId === 'prov_emerald'}
            isOpen
            accentColor="#16a34a"
            width={168}
          />
        </g>

        {/* 2. 极光雪峰省 (OPEN — Aurora Pine Snow Town & Snowstorm Manor!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="极光雪峰省"
          onClick={() => handleGo('aurora')}
          onMouseEnter={() => {
            setHoveredNodeId('prov_aurora');
            setInspectedNode({
              id: 'prov_aurora',
              emoji: '❄️',
              title: snowstormCleared ? '极光雪峰省 · 雪松暖庄已净化' : '极光雪峰省 · 暴风雪山庄',
              desc: snowstormCleared
                ? '雪松暖庄已净化！风雪重归温柔，在极光雪松镇赏极光飘带、喝热可可、冰湖听钟，尽享冬日暖意！'
                : '北方雪境童话小镇现已通车，但深山古堡正被暴风雪异象笼罩——踏入《暴风雪山庄》探明真相！',
              badgeText: playerInAurora
                ? '当前所在 · 极光雪峰省'
                : snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄已净化'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
              actionLabel: '❄️ 直达极光雪松镇',
              onAction: () => handleGo('aurora'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInAurora && <CurrentLocationBeacon x={202} y={114} color="#38bdf8" ringRadius={36} />}
          <CountryAuroraPeaksIcon x={202} y={114} scale={1.1} />
          <g transform="translate(202, 66)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="6"
              fill={snowstormCleared ? '#b45309' : '#312e81'}
              stroke={snowstormCleared ? '#fef08a' : '#a5b4fc'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#ffffff">
              {snowstormCleared ? '✨ 雪松暖庄已净化' : '⚠️ 山庄异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={202}
            y={170}
            title="❄️ 极光雪峰省"
            sub={
              playerInAurora
                ? '📍 当前所在 · 点击返回'
                : snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄'
                  : '⚠️ 异象笼罩 · 暴风雪山庄'
            }
            isCurrent={playerInAurora}
            isHovered={hoveredNodeId === 'prov_aurora'}
            isOpen
            accentColor={snowstormCleared ? '#f59e0b' : '#0ea5e9'}
            width={162}
          />
        </g>

        {/* 3. 赤枫高原省 (OPEN — Maple Lantern Town & Lantern Parade!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="赤枫高原省"
          onClick={() => handleGo('maple_town')}
          onMouseEnter={() => {
            setHoveredNodeId('prov_maple');
            setInspectedNode({
              id: 'prov_maple',
              emoji: '🍁',
              title: mapleParadeCleared ? '赤枫高原省 · 赤枫鸟居已净化' : '赤枫高原省 · 赤枫古镇',
              desc: mapleParadeCleared
                ? '赤枫鸟居已净化！丹枫山谷灯火安宁，锦鲤拱桥、升空天灯与鲷鱼烧摊位迎接每一位安然归来的旅人！'
                : '层叠丹枫山谷与锦鲤拱桥已通车，但红灯笼古道深处正被百鬼夜行异象笼罩，等待旅人破雾净化！',
              badgeText: playerInMaple
                ? '当前所在 · 赤枫古镇'
                : mapleParadeCleared
                  ? '✨ 已净化 · 赤枫鸟居已净化'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInMaple ? 'current' : mapleParadeCleared ? 'purified' : 'mystery',
              actionLabel: '🍁 直达赤枫古镇',
              onAction: () => handleGo('maple_town'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInMaple && <CurrentLocationBeacon x={690} y={120} color="#ef4444" ringRadius={36} />}
          <CountryCrimsonHighlandIcon x={690} y={120} scale={1.1} />
          <g transform="translate(690, 72)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="6"
              fill={mapleParadeCleared ? '#b45309' : '#7f1d1d'}
              stroke={mapleParadeCleared ? '#fef08a' : '#fca5a5'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#ffffff">
              {mapleParadeCleared ? '✨ 赤枫鸟居已净化' : '⚠️ 百鬼异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={690}
            y={176}
            title="🍁 赤枫高原省"
            sub={
              playerInMaple
                ? '📍 当前所在 · 点击返回'
                : mapleParadeCleared
                  ? '✨ 已净化 · 赤枫鸟居'
                  : '⚠️ 异象笼罩 · 赤枫古镇'
            }
            isCurrent={playerInMaple}
            isHovered={hoveredNodeId === 'prov_maple'}
            isOpen
            accentColor={mapleParadeCleared ? '#f59e0b' : '#ea580c'}
            width={162}
          />
        </g>

        {/* 4. 珊瑚群岛省 (OPEN — Coral Pearl Island & Ghost Ship Mystery!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="珊瑚群岛省"
          onClick={() => handleGo('coral_island')}
          onMouseEnter={() => {
            setHoveredNodeId('prov_coral');
            setInspectedNode({
              id: 'prov_coral',
              emoji: '🏝️',
              title: ghostShipCleared ? '珊瑚群岛省 · 星潮黄金帆船已复航' : '珊瑚群岛省 · 珊瑚珍珠岛',
              desc: ghostShipCleared
                ? '星潮黄金帆船已复航！翡翠珊瑚环礁与荧光夜潮恢复晴朗安宁，登岛畅饮冰椰汁、共赏黄金帆影！'
                : '翡翠珊瑚环礁与彩羽椰汁吧已开放，但外海迷雾中正被星潮幽灵船异象笼罩，等待破雾净化！',
              badgeText: playerInCoral
                ? '当前所在 · 珊瑚珍珠岛'
                : ghostShipCleared
                  ? '✨ 已净化 · 星潮黄金帆船已复航'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInCoral ? 'current' : ghostShipCleared ? 'purified' : 'mystery',
              actionLabel: '🏝️ 登岛珊瑚珍珠岛',
              onAction: () => handleGo('coral_island'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInCoral && <CurrentLocationBeacon x={694} y={326} color="#06b6d4" ringRadius={36} />}
          <CountryCoralIslesIcon x={694} y={326} scale={1.1} />
          <g transform="translate(694, 278)">
            <rect
              x="-56"
              y="-9"
              width="112"
              height="16"
              rx="6"
              fill={ghostShipCleared ? '#b45309' : '#0f3d56'}
              stroke={ghostShipCleared ? '#fef08a' : '#67e8f9'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#ffffff">
              {ghostShipCleared ? '✨ 黄金帆船已复航' : '⚠️ 幽灵船异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={694}
            y={384}
            title="🏝️ 珊瑚群岛省"
            sub={
              playerInCoral
                ? '📍 当前所在 · 点击返回'
                : ghostShipCleared
                  ? '✨ 已净化 · 黄金帆船复航'
                  : '⚠️ 异象笼罩 · 星潮幽灵船'
            }
            isCurrent={playerInCoral}
            isHovered={hoveredNodeId === 'prov_coral'}
            isOpen
            accentColor={ghostShipCleared ? '#f59e0b' : '#06b6d4'}
            width={166}
          />
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(24, 18)" pointerEvents="none">
          <rect x="0" y="0" width="232" height="32" rx="9" fill="#3b200e" stroke="#e5b979" strokeWidth="1.8" opacity="0.95" />
          <text x="116" y="20.5" textAnchor="middle" fontSize="12.5" fontWeight="900" fill="#fef3c7">
            🐾 绒星联邦 · 国家全图 (Lv.3)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="10" fill="none" stroke="#d4a056" strokeWidth="2" opacity="0.7" pointerEvents="none" />
        {[
          [14, 14],
          [886, 14],
          [14, 456],
          [886, 456],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
            <circle cx="0" cy="0" r="4.8" fill="#d9a05b" stroke="#593318" strokeWidth="1.3" />
            <circle cx="0" cy="0" r="1.9" fill="#fef3c7" />
          </g>
        ))}
      </svg>
    );
  };

  /* ==========================================================================
   * LEVEL 2: CITY MAP — 🏙️ 星绒海湾省 · 城市群图 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderCityMap = () => {
    const inspectCity = (
      id: string,
      emoji: string,
      title: string,
      desc: string,
      isOpen: boolean
    ) => {
      setInspectedNode({
        id,
        emoji,
        title,
        desc,
        badgeText: isOpen ? '已开放 · 当前所在' : '敬请期待 · 铁路规划中',
        badgeTone: isOpen ? 'current' : 'locked',
        actionLabel: isOpen ? '🔍 进入绒海市小镇群' : undefined,
        onAction: isOpen ? () => goLevel('towns') : undefined,
      });
    };

    return (
      <svg
        viewBox="0 0 900 470"
        className="block h-auto w-[680px] min-w-[680px] select-none sm:w-full sm:min-w-0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ctBaySea" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0c4a6e" />
          </linearGradient>
          <linearGradient id="ctValley" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d9f0a3" />
            <stop offset="55%" stopColor="#a7d87a" />
            <stop offset="100%" stopColor="#72b55c" />
          </linearGradient>
          <linearGradient id="ctSnowNorth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient id="ctDesertSW" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>

        {/* Eastern Turquoise Bay Sea */}
        <rect x="0" y="0" width="900" height="470" fill="url(#ctBaySea)" />

        {/* Ocean depth ripples */}
        {[
          [740, 290],
          [790, 355],
          [690, 404],
          [820, 210],
        ].map(([wx, wy], i) => (
          <path
            key={i}
            d={`M ${wx} ${wy} q 12 -4 24 0 t 24 0`}
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.38"
          />
        ))}

        {/* Coastal Shallow Foam Contour */}
        <path
          d="M 0 0 L 760 0 C 788 76, 756 154, 682 192 C 620 224, 650 302, 706 346 C 656 410, 560 448, 456 470 L 0 470 Z"
          fill="#67e8f9"
          opacity="0.35"
        />

        {/* Main Peninsula Landmass */}
        <path
          d="M 0 0 L 742 0 C 768 72, 738 148, 668 184 C 602 216, 634 298, 686 342 C 638 402, 544 440, 444 470 L 0 470 Z"
          fill="url(#ctValley)"
          stroke="#4d7c0f"
          strokeWidth="2.6"
        />

        {/* Northern Alpine Snow Highland */}
        <path
          d="M 0 0 L 448 0 C 424 68, 376 132, 316 164 C 232 206, 108 202, 0 184 Z"
          fill="url(#ctSnowNorth)"
          opacity="0.92"
        />
        {/* Alpine Mountain Silhouettes */}
        <polygon points="88,128 134,54 182,128" fill="#94a3b8" />
        <polygon points="134,54 118,80 134,74 150,80" fill="#ffffff" />
        <polygon points="314,116 362,48 406,116" fill="#94a3b8" />
        <polygon points="362,48 346,72 362,66 378,72" fill="#ffffff" />

        {/* Southwestern Amber Oasis Plateau */}
        <path
          d="M 0 264 C 110 248, 242 266, 326 320 C 378 354, 412 414, 412 470 L 0 470 Z"
          fill="url(#ctDesertSW)"
          opacity="0.88"
        />
        <path d="M 52 380 Q 124 352 196 382" fill="none" stroke="#d97706" strokeWidth="2.2" opacity="0.45" />
        <path d="M 244 416 Q 308 394 366 420" fill="none" stroke="#d97706" strokeWidth="2" opacity="0.45" />

        {/* Winding Fluffbay River flowing from Northern Snow Peaks into Fluffbay Harbor */}
        <path
          d="M 278 136 C 344 176, 398 208, 466 238 C 534 268, 594 268, 636 274"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M 278 136 C 344 176, 398 208, 466 238 C 534 268, 594 268, 636 274"
          fill="none"
          stroke="#bae6fd"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="10 8"
          opacity="0.7"
        />

        {/* ================= RAILWAY & SKY-AIRSHIP ROUTES ================= */}
        {/* Iron Railway Routes connecting Fluffbay Metro to Alpine & Oasis Cities */}
        <g fill="none" strokeLinecap="round">
          <path d="M 508 248 Q 378 188 260 124" stroke="#57534e" strokeWidth="5.5" opacity="0.72" />
          <path d="M 508 248 Q 378 188 260 124" stroke="#fef3c7" strokeWidth="2" strokeDasharray="6 6" />
          <path d="M 504 268 Q 368 318 232 346" stroke="#78350f" strokeWidth="5.5" opacity="0.68" />
          <path d="M 504 268 Q 368 318 232 346" stroke="#fde68a" strokeWidth="2" strokeDasharray="6 6" />
        </g>

        {/* Dotted Sky-Airship Route to Skyport Citadel with live gliding miniature airship! */}
        <path
          id="skyAirshipRoute"
          d="M 516 242 C 578 192, 626 164, 686 116"
          fill="none"
          stroke="#e0e7ff"
          strokeWidth="2.4"
          strokeDasharray="5 6"
          opacity="0.88"
        />
        <g>
          <ellipse cx="0" cy="0" rx="8" ry="4" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
          <line x1="-7" y1="0" x2="7" y2="0" stroke="#fef3c7" strokeWidth="1.2" />
          <rect x="-2.5" y="4" width="5" height="2.2" fill="#7c2d12" />
          <animateMotion dur="9s" repeatCount="indefinite" rotate="auto">
            <mpath href="#skyAirshipRoute" />
          </animateMotion>
        </g>

        {/* Sailing Clipper & Compass Rose */}
        <SailingClipperEmblem x={776} y={322} scale={1.1} />
        <CompassRoseEmblem x={826} y={404} scale={1.02} />

        {/* ================= INTERACTIVE CITY NODES ================= */}
        {/* 1. 绒海市 (OPEN — zooms to Towns!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="绒海市"
          onClick={() => goLevel('towns')}
          onMouseEnter={() => {
            setHoveredNodeId('city_fluffbay');
            inspectCity(
              'city_fluffbay',
              '🏙️',
              '绒海市 · 滨海森林都市圈',
              '背靠翠绿绒谷、面朝星穹海湾的宜居名城，下辖东东绒谷、潮汐灯塔海滨镇与 K404 秘境铁道等五大镇区！点击进入小镇群。',
              true
            );
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <CurrentLocationBeacon x={508} y={258} color="#ef4444" ringRadius={38} />
          <CityFluffbayIcon x={508} y={258} scale={1.2} />
          <MapNodePlaque
            x={508}
            y={324}
            title="🏙️ 绒海市"
            sub="📍 当前所在 · 已开放 · 点击看小镇"
            isCurrent
            isHovered={hoveredNodeId === 'city_fluffbay'}
            isOpen
            accentColor="#16a34a"
            width={176}
          />
        </g>

        {/* 2. 霜冠雪原市 (OPEN — Direct to Aurora Pine Town!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="霜冠雪原市"
          onClick={() => handleGo('aurora')}
          onMouseEnter={() => {
            setHoveredNodeId('city_frostcrown');
            setInspectedNode({
              id: 'city_frostcrown',
              emoji: '🏔️',
              title: snowstormCleared ? '霜冠雪原市 · 雪松暖庄已净化' : '霜冠雪原市 · 极光雪松镇',
              desc: snowstormCleared
                ? '雪松暖庄已净化！乘北方雪松铁路漫步极光雪松镇，打卡热可可木屋、星光冰湖与温暖安宁的雪松庄园！'
                : '北方雪松铁路已通车！漫步极光雪松镇之余，深山古堡正被暴风雪异象笼罩，等待旅人前往净化！',
              badgeText: playerInAurora
                ? '当前所在 · 雪松镇'
                : snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄已净化'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
              actionLabel: '❄️ 前往极光雪松镇',
              onAction: () => handleGo('aurora'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInAurora && <CurrentLocationBeacon x={246} y={118} color="#38bdf8" ringRadius={34} />}
          <CityFrostcrownIcon x={246} y={118} scale={1.1} />
          <MapNodePlaque
            x={246}
            y={174}
            title="🏔️ 霜冠雪原市"
            sub={
              playerInAurora
                ? '📍 当前所在 · 雪松镇'
                : snowstormCleared
                  ? '✨ 雪松暖庄已净化'
                  : '⚠️ 暴风雪异象 · 待净化'
            }
            isCurrent={playerInAurora}
            isHovered={hoveredNodeId === 'city_frostcrown'}
            isOpen
            accentColor={snowstormCleared ? '#f59e0b' : '#0284c7'}
            width={162}
          />
        </g>

        {/* 3. 苍穹星港城 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="苍穹星港城"
          onClick={() => {
            soundEngine.playClick();
            inspectCity(
              'city_skyport',
              '🛸',
              '苍穹星港城',
              '悬于东北海岸云端之上的蒸汽飞艇母港与黄铜星象台，未来可乘飞艇直抵浮空群岛。敬请期待！',
              false
            );
          }}
          onMouseEnter={() => {
            setHoveredNodeId('city_skyport');
            inspectCity(
              'city_skyport',
              '🛸',
              '苍穹星港城',
              '悬于东北海岸云端之上的蒸汽飞艇母港与黄铜星象台，未来可乘飞艇直抵浮空群岛。敬请期待！',
              false
            );
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <CitySkyportIcon x={688} y={114} scale={1.08} />
          <MapNodePlaque
            x={688}
            y={170}
            title="🛸 苍穹星港城"
            sub="🔒 敬请期待 · 飞艇试航中"
            isHovered={hoveredNodeId === 'city_skyport'}
            accentColor="#8b5cf6"
            width={150}
          />
        </g>

        {/* 4. 琥珀砂海城 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="琥珀砂海城"
          onClick={() => {
            soundEngine.playClick();
            inspectCity(
              'city_oasis',
              '🏜️',
              '琥珀砂海城',
              '藏在金色沙丘尽头的翡翠绿洲商都，砂岩钟楼下聚集着来自各国的福瑞驼队与香料集市。敬请期待！',
              false
            );
          }}
          onMouseEnter={() => {
            setHoveredNodeId('city_oasis');
            inspectCity(
              'city_oasis',
              '🏜️',
              '琥珀砂海城',
              '藏在金色沙丘尽头的翡翠绿洲商都，砂岩钟楼下聚集着来自各国的福瑞驼队与香料集市。敬请期待！',
              false
            );
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <CityAmberOasisIcon x={222} y={340} scale={1.06} />
          <MapNodePlaque
            x={222}
            y={396}
            title="🏜️ 琥珀砂海城"
            sub="🔒 敬请期待 · 砂海商路未通"
            isHovered={hoveredNodeId === 'city_oasis'}
            accentColor="#d97706"
            width={154}
          />
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(24, 18)" pointerEvents="none">
          <rect x="0" y="0" width="244" height="32" rx="9" fill="#3b200e" stroke="#e5b979" strokeWidth="1.8" opacity="0.95" />
          <text x="122" y="20.5" textAnchor="middle" fontSize="12.5" fontWeight="900" fill="#fef3c7">
            🏙️ 星绒海湾省 · 城市群图 (Lv.2)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="10" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
        {[
          [14, 14],
          [886, 14],
          [14, 456],
          [886, 456],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
            <circle cx="0" cy="0" r="4.8" fill="#d9a05b" stroke="#593318" strokeWidth="1.3" />
            <circle cx="0" cy="0" r="1.9" fill="#fef3c7" />
          </g>
        ))}
      </svg>
    );
  };

  /* ==========================================================================
   * LEVEL 1: TOWNS MAP — 🏘️ 绒海市辖区 · 各个小镇 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderTownsMap = () => {
    const inspectTownNode = (node: InspectedNode) => setInspectedNode(node);

    return (
      <svg
        viewBox="0 0 900 470"
        className="block h-auto w-[680px] min-w-[680px] select-none sm:w-full sm:min-w-0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="tmValleyBg" x1="0" y1="0" x2="1" y2="0.6">
            <stop offset="0%" stopColor="#d7eea4" />
            <stop offset="55%" stopColor="#a9d97d" />
            <stop offset="100%" stopColor="#89c469" />
          </linearGradient>
          <linearGradient id="tmOceanBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
          <radialGradient id="tmK404Mist" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#581c87" stopOpacity="0.48" />
            <stop offset="65%" stopColor="#312e81" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Left & Center Lush Green Valley */}
        <rect x="0" y="0" width="900" height="470" fill="url(#tmValleyBg)" />

        {/* Top-Left Snowy Spruce Ridge */}
        <path
          d="M 0 0 L 340 0 C 314 74, 248 134, 152 162 C 88 180, 32 178, 0 170 Z"
          fill="#e2e8f0"
          opacity="0.88"
        />
        <polygon points="44,88 84,26 124,88" fill="#94a3b8" />
        <polygon points="84,26 70,50 84,44 98,50" fill="#ffffff" />

        {/* Bottom-Left Crimson Maple Foothills */}
        <path
          d="M 0 302 C 92 292, 206 318, 286 382 C 318 408, 336 442, 344 470 L 0 470 Z"
          fill="#fed7aa"
          opacity="0.86"
        />

        {/* Right-Hand Golden Sandy Coastline & Sparkling Ocean */}
        <path
          d="M 656 0 L 900 0 L 900 470 L 584 470 C 578 400, 624 342, 646 276 C 668 210, 620 120, 656 0 Z"
          fill="#fde68a"
        />
        <path
          d="M 684 0 L 900 0 L 900 470 L 622 470 C 618 406, 662 346, 682 280 C 702 214, 654 122, 684 0 Z"
          fill="url(#tmOceanBg)"
          stroke="#0284c7"
          strokeWidth="2"
        />
        {/* White surf line & ocean ripples */}
        <path
          d="M 686 6 C 658 122, 704 214, 684 280 C 664 346, 622 406, 626 468"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="3"
          strokeDasharray="10 7"
          opacity="0.72"
        />
        {[
          [790, 96],
          [812, 260],
          [758, 376],
          [826, 412],
        ].map(([wx, wy], i) => (
          <path
            key={i}
            d={`M ${wx} ${wy} q 10 -4 20 0 t 20 0`}
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.52"
          />
        ))}

        {/* Meandering Fluffvalley River flowing to Sea */}
        <path
          d="M 224 114 C 282 152, 356 144, 424 128 C 498 112, 576 122, 668 122"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Midnight Mystical Mist Aura around K404 Viaduct */}
        <ellipse cx="474" cy="336" rx="108" ry="74" fill="url(#tmK404Mist)" />

        {/* Scattered decorative pine trees */}
        {[
          [340, 178],
          [416, 176],
          [378, 254],
          [556, 176],
          [114, 224],
          [306, 326],
        ].map(([tx, ty], i) => (
          <g key={i} transform={`translate(${tx}, ${ty})`} opacity="0.75">
            <rect x="-1.6" y="4" width="3.2" height="6" fill="#593318" />
            <polygon points="0,-10 -8,4 8,4" fill="#15803d" />
            <polygon points="0,-15 -6,-3 6,-3" fill="#22c55e" />
          </g>
        ))}

        {/* ================= RAILWAY TRACKS + LIVE ANIMATED MINIATURE TRAIN ================= */}
        {/* Active branch lines connecting Dongdong Town to all 3 Story Landmarks + Northern Snow Express! */}
        <g fill="none" strokeLinecap="round" opacity="0.9">
          {/* Dongdong <-> Fortress */}
          <path d="M 254 204 Q 214 158 176 112" stroke="#475569" strokeWidth="5.5" />
          <path d="M 254 204 Q 214 158 176 112" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Dongdong <-> Aurora Pine Snow Town (Northern Snow Express Railway!) */}
          <path id="townsAuroraRail" d="M 272 198 Q 308 144 342 94" stroke="#1e3a5f" strokeWidth="7" />
          <path d="M 272 198 Q 308 144 342 94" stroke="#78350f" strokeWidth="4.4" strokeDasharray="3 5" />
          <path d="M 272 198 Q 308 144 342 94" stroke="#bae6fd" strokeWidth="2" />
          {/* Dongdong <-> School */}
          <path d="M 248 242 Q 210 302 180 356" stroke="#92400e" strokeWidth="5.5" />
          <path d="M 248 242 Q 210 302 180 356" stroke="#fde68a" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Dongdong <-> Zhaosheng Tower */}
          <path d="M 294 202 Q 388 128 486 96" stroke="#4c1d95" strokeWidth="5.5" />
          <path d="M 294 202 Q 388 128 486 96" stroke="#fbbf24" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Zhaosheng <-> Seaside */}
          <path d="M 518 102 Q 608 134 674 188" stroke="#4c1d95" strokeWidth="5" opacity="0.82" />
          <path d="M 518 102 Q 608 134 674 188" stroke="#fde047" strokeWidth="1.6" strokeDasharray="4 5" />
          {/* Inter-Provincial Trunk Lines exiting East/Northeast toward Maple Town & Coral Island */}
          <path d="M 508 86 Q 660 54 832 48" stroke="#7c2d12" strokeWidth="6.5" opacity="0.88" />
          <path d="M 508 86 Q 660 54 832 48" stroke="#fed7aa" strokeWidth="2" strokeDasharray="5 5" />
          <path d="M 702 222 Q 778 274 836 318" stroke="#0e7490" strokeWidth="6.5" opacity="0.88" />
          <path d="M 702 222 Q 778 274 836 318" stroke="#67e8f9" strokeWidth="2" strokeDasharray="5 5" />
        </g>

        {/* Live Animated Snow Express Train on the Dongdong <-> Aurora Snow Line! */}
        <g pointerEvents="none">
          <rect x="-9" y="-3.2" width="18" height="6.4" rx="2" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1" />
          <rect x="-6" y="-1.4" width="3.5" height="2.2" fill="#fef08a" />
          <rect x="-0.5" y="-1.4" width="3.5" height="2.2" fill="#fef08a" />
          <rect x="4.5" y="-1.4" width="3" height="2.2" fill="#bae6fd" />
          <animateMotion dur="6.4s" repeatCount="indefinite" rotate="auto">
            <mpath href="#townsAuroraRail" />
          </animateMotion>
        </g>

        {/* Clickable Inter-Provincial Railway Signposts & 404 Zoo Portal on Lv.1 Map */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="乘赤枫干线前往赤枫古镇"
          transform="translate(806, 48)"
          onClick={() => handleGo('maple_town')}
          onMouseEnter={() => {
            setHoveredNodeId('sign_maple');
            inspectTownNode({
              id: 'sign_maple',
              emoji: '🍁',
              title: mapleParadeCleared ? '赤枫古镇 · 赤枫鸟居已净化' : '赤枫古镇 · 百鬼夜行',
              desc: mapleParadeCleared
                ? '赤枫鸟居已净化！红枫拱桥与天灯市集灯火安宁，乘赤枫干线即可直达漫游！'
                : '赤枫古镇深处正被百鬼夜行异象笼罩，乘赤枫干线前往揭开红灯笼守则之谜！',
              badgeText: mapleParadeCleared ? '✨ 已净化 · 赤枫鸟居已净化' : '⚠️ 异象笼罩 · 待净化',
              badgeTone: mapleParadeCleared ? 'purified' : 'mystery',
              actionLabel: '🍁 直达赤枫古镇',
              onAction: () => handleGo('maple_town'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <rect
            x="-76"
            y="-13"
            width="152"
            height="26"
            rx="8"
            fill={mapleParadeCleared ? '#92400e' : '#7c2d12'}
            stroke={mapleParadeCleared ? '#fef08a' : '#fdba74'}
            strokeWidth="1.6"
          />
          <text x="0" y="3.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#ffedd5">
            {mapleParadeCleared ? '✨ 赤枫鸟居已净化 →' : '⚠️ 赤枫古镇 · 待净化 →'}
          </text>
        </g>
        <g
          className="cursor-pointer"
          role="button"
          aria-label="乘珊瑚海铁联运前往珊瑚珍珠岛"
          transform="translate(806, 326)"
          onClick={() => handleGo('coral_island')}
          onMouseEnter={() => {
            setHoveredNodeId('sign_coral');
            inspectTownNode({
              id: 'sign_coral',
              emoji: '🏝️',
              title: ghostShipCleared ? '珊瑚珍珠岛 · 星潮黄金帆船已复航' : '珊瑚珍珠岛 · 星潮幽灵船',
              desc: ghostShipCleared
                ? '星潮黄金帆船已复航！翡翠环礁波光晴朗，乘海铁联运登岛畅饮冰椰汁、共赏黄金帆影！'
                : '珊瑚珍珠岛外海正被星潮幽灵船异象笼罩，乘海铁联运登岛探索破雾！',
              badgeText: ghostShipCleared ? '✨ 已净化 · 星潮黄金帆船已复航' : '⚠️ 异象笼罩 · 待净化',
              badgeTone: ghostShipCleared ? 'purified' : 'mystery',
              actionLabel: '🏝️ 登岛珊瑚珍珠岛',
              onAction: () => handleGo('coral_island'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <rect
            x="-76"
            y="-13"
            width="152"
            height="26"
            rx="8"
            fill={ghostShipCleared ? '#0f766e' : '#0e7490'}
            stroke={ghostShipCleared ? '#fef08a' : '#67e8f9'}
            strokeWidth="1.6"
          />
          <text x="0" y="3.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#ecfeff">
            {ghostShipCleared ? '✨ 黄金帆船复航 →' : '⚠️ 珊瑚幽灵船 · 待净化 →'}
          </text>
        </g>
        <g
          className="cursor-pointer"
          role="button"
          aria-label="404 动物园"
          transform="translate(672, 392)"
          onClick={() => handleGo('zoo_plaza')}
          onMouseEnter={() => {
            setHoveredNodeId('sign_zoo');
            inspectTownNode({
              id: 'sign_zoo',
              emoji: midnightZooCleared ? '✨' : '🦁',
              title: midnightZooCleared ? '404 星海动物园 · 已净化开放' : '404 午夜动物园',
              desc: midnightZooCleared
                ? '404星海动物园已开放！守则迷雾彻底退散，暖金石柱、彩旗与星海灯火迎接每一位归来的游人！'
                : '福瑞夜市东侧铁门后的 404 动物园正被守则异象笼罩，点击直达广场探索破雾！',
              badgeText: playerInZoo
                ? '当前所在 · 404动物园'
                : midnightZooCleared
                  ? '✨ 已净化 · 404星海动物园已开放'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInZoo ? 'current' : midnightZooCleared ? 'purified' : 'mystery',
              actionLabel: midnightZooCleared ? '✨ 前往星海动物园' : '🦁 前往404动物园',
              onAction: () => handleGo('zoo_plaza'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <rect
            x="-82"
            y="-14"
            width="164"
            height="28"
            rx="8.5"
            fill={midnightZooCleared ? '#b45309' : '#1e1b4b'}
            stroke={hoveredNodeId === 'sign_zoo' ? '#fde047' : midnightZooCleared ? '#fef08a' : '#38bdf8'}
            strokeWidth="1.7"
          />
          <text x="0" y="3.8" textAnchor="middle" fontSize="9.6" fontWeight="900" fill={midnightZooCleared ? '#fffbeb' : '#e0f2fe'}>
            {midnightZooCleared ? '✨ 404星海动物园已开放' : '🦁 404动物园 · 异象待净化'}
          </text>
        </g>

        {/* Active Scenic Coastal Main Line: Dongdong -> Seaside */}
        <path
          id="townsMainRail"
          d="M 278 214 C 386 196, 536 188, 672 206"
          fill="none"
          stroke="#57534e"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path
          d="M 278 214 C 386 196, 536 188, 672 206"
          fill="none"
          stroke="#fef3c7"
          strokeWidth="2.4"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />

        {/* K404 Midnight Viaduct Branch Line: Dongdong -> K404 -> Seaside */}
        <path
          id="townsK404Rail"
          d="M 280 232 C 350 286, 408 328, 474 334 C 556 340, 622 284, 678 224"
          fill="none"
          stroke={railwayPurified ? '#6d28d9' : '#881337'}
          strokeWidth="6.5"
          strokeLinecap="round"
          opacity="0.88"
        />
        <path
          d="M 280 232 C 350 286, 408 328, 474 334 C 556 340, 622 284, 678 224"
          fill="none"
          stroke={railwayPurified ? '#fde047' : '#fda4af'}
          strokeWidth="2"
          strokeDasharray="5 6"
          strokeLinecap="round"
        />

        {/* Live Animated Miniature Pixel Train gliding along the Coastal Main Line! */}
        <g pointerEvents="none">
          {/* Glowing starlight wake if K404 purified */}
          {railwayPurified && <ellipse cx="-12" cy="0" rx="10" ry="4" fill="#c084fc" opacity="0.5" />}
          <rect
            x="-13"
            y="-4.5"
            width="24"
            height="9"
            rx="2.5"
            fill={railwayPurified ? '#4c1d95' : '#059669'}
            stroke={railwayPurified ? '#fbbf24' : '#064e3b'}
            strokeWidth="1.2"
          />
          <rect x="-10" y="-2.2" width="4.5" height="3.2" rx="0.6" fill="#fde047" />
          <rect x="-3.5" y="-2.2" width="4.5" height="3.2" rx="0.6" fill="#fde047" />
          <rect x="3" y="-2.2" width="4.5" height="3.2" rx="0.6" fill={railwayPurified ? '#38bdf8' : '#e0f2fe'} />
          <polygon points="11,-3 16,0 11,3" fill="#fde047" opacity="0.85" />
          <animateMotion dur="7.8s" repeatCount="indefinite" rotate="auto">
            <mpath href="#townsMainRail" />
          </animateMotion>
        </g>

        {/* Sailboat & Compass Rose */}
        <SailingClipperEmblem x={820} y={168} scale={1.04} />
        <CompassRoseEmblem x={832} y={408} scale={0.96} />

        {/* ================= 5 INTERACTIVE TOWN NODES ================= */}
        {/* 1. 🏡 东东绒谷小镇 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="东东绒谷小镇"
          onClick={() => goLevel('town_interior', 'dongdong')}
          onMouseEnter={() => {
            setHoveredNodeId('town_dongdong');
            inspectTownNode({
              id: 'town_dongdong',
              emoji: '🏡',
              title: '东东绒谷小镇 · 安全乡',
              desc: '东东的家园小镇！包含 6 大四季户外场景、室内四厅、地下肉鸽地牢与猛鬼宿舍。点击放大看内部地图！',
              badgeText: playerInDongdong ? '当前所在 · 安全乡' : '🛡️ 安全乡 · 已开放',
              badgeTone: playerInDongdong ? 'current' : 'open',
              actionLabel: '⚡ 瞬移回小屋庭院',
              onAction: () => handleGo('yard'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInDongdong && <CurrentLocationBeacon x={264} y={214} color="#ef4444" ringRadius={38} />}
          <TownDongdongIcon x={264} y={214} scale={1.18} />
          {/* Safety Shield Tag above Dongdong Town */}
          <g transform="translate(264, 168)">
            <rect x="-32" y="-9.5" width="64" height="17" rx="6" fill="#15803d" stroke="#dcfce7" strokeWidth="1.2" />
            <text x="0" y="2.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffffff">
              🛡️ 安全乡
            </text>
          </g>
          <MapNodePlaque
            x={264}
            y={278}
            title="🏡 东东绒谷小镇"
            sub={playerInDongdong ? '📍 当前所在 · 点击看内部' : '点击进入小镇内部全图'}
            isCurrent={playerInDongdong}
            isHovered={hoveredNodeId === 'town_dongdong'}
            isOpen
            accentColor="#16a34a"
            width={158}
          />
        </g>

        {/* 2. 🌊 潮汐灯塔海滨镇 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="潮汐灯塔海滨镇"
          onClick={() => goLevel('town_interior', 'seaside')}
          onMouseEnter={() => {
            setHoveredNodeId('town_seaside');
            inspectTownNode({
              id: 'town_seaside',
              emoji: lighthouseCleared ? '✨' : '🌊',
              title: lighthouseCleared ? '潮汐灯塔海滨镇 · 星光灯塔重燃' : '潮汐灯塔海滨镇 · 雾海灯塔',
              desc: lighthouseCleared
                ? '星光灯塔重燃！海岸迷雾散尽，森林车站列车随时直达，赶海滩、深海钓台与海獭小馆等你漫步！'
                : '森林车站列车随时直达金色赶海滩与海獭小馆，唯独海岬尽头的雾海灯塔正被海雾异象笼罩，静待重燃！',
              badgeText: playerInSeaside
                ? lighthouseCleared
                  ? '当前所在 · ✨ 星光灯塔重燃'
                  : '当前所在 · 雾海异象待净化'
                : lighthouseCleared
                  ? '✨ 已净化 · 星光灯塔重燃'
                  : '⚠️ 雾海灯塔异象 · 待净化',
              badgeTone: playerInSeaside ? 'current' : lighthouseCleared ? 'purified' : 'mystery',
              actionLabel: '🚂 乘车直达海滨镇',
              onAction: () => handleGo('seaside'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInSeaside && <CurrentLocationBeacon x={690} y={208} color="#ef4444" ringRadius={38} />}
          <TownSeasideIcon x={690} y={208} scale={1.18} />
          <g transform="translate(690, 162)">
            <rect
              x="-50"
              y="-9.5"
              width="100"
              height="17"
              rx="6"
              fill={lighthouseCleared ? '#b45309' : '#1e3a5f'}
              stroke={lighthouseCleared ? '#fef08a' : '#7dd3fc'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.4" fontWeight="900" fill="#ffffff">
              {lighthouseCleared ? '✨ 星光灯塔重燃' : '⚠️ 雾海灯塔 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={690}
            y={272}
            title="🌊 潮汐灯塔海滨镇"
            sub={
              playerInSeaside
                ? '📍 当前所在 · 点击看内部'
                : lighthouseCleared
                  ? '✨ 已净化 · 点击看海滨全图'
                  : '⚠️ 雾海异象 · 点击看内部'
            }
            isCurrent={playerInSeaside}
            isHovered={hoveredNodeId === 'town_seaside'}
            isOpen
            accentColor={lighthouseCleared ? '#f59e0b' : '#0284c7'}
            width={170}
          />
        </g>

        {/* 3. 🚂 K404 午夜迷雾铁道 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="K404 午夜迷雾铁道"
          onClick={() => handleGo('train')}
          onMouseEnter={() => {
            setHoveredNodeId('town_k404');
            inspectTownNode({
              id: 'town_k404',
              emoji: railwayPurified ? '✨' : '🚂',
              title: railwayPurified ? 'K404 星穹专列铁道 · 已净化' : 'K404 午夜迷雾铁道',
              desc: railwayPurified
                ? 'K404星穹专列已净化！可随时重温 6 节车厢，或驾驶炫酷 404 星穹豪华专列往返海滨镇！'
                : '穿行于绒谷与海岸之间的午夜高架线正被异象笼罩：探索 6 节规则车厢，净化后解锁 404 星穹专列！',
              badgeText: railwayPurified ? '✨ 已净化 · K404星穹专列已净化' : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInTrain ? 'current' : railwayPurified ? 'purified' : 'mystery',
              actionLabel: '🚂 立即登上 K404 列车',
              onAction: () => handleGo('train'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInTrain && <CurrentLocationBeacon x={474} y={334} color="#c084fc" ringRadius={36} />}
          <TownK404TrainIcon x={474} y={334} scale={1.1} purified={railwayPurified} />
          <g transform="translate(474, 292)">
            <rect
              x="-54"
              y="-9.5"
              width="108"
              height="17"
              rx="6"
              fill={railwayPurified ? '#b45309' : '#881337'}
              stroke={railwayPurified ? '#fef08a' : '#fda4af'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.4" fontWeight="900" fill="#fffbeb">
              {railwayPurified ? '✨ K404星穹专列已净化' : '⚠️ 异象笼罩 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={474}
            y={394}
            title={railwayPurified ? '✨ K404 星穹专列铁道' : '🚂 K404 午夜迷雾铁道'}
            sub={
              playerInTrain
                ? '📍 乘车探秘中 · 点击返回'
                : railwayPurified
                  ? '✨ 已净化 · 点击登车重温'
                  : '⚠️ 午夜异象 · 点击登车'
            }
            isCurrent={playerInTrain}
            isHovered={hoveredNodeId === 'town_k404'}
            isOpen
            accentColor={railwayPurified ? '#f59e0b' : '#e11d48'}
            width={176}
          />
        </g>

        {/* 4. 🏚️ 云杉雪岭 · 雾岭老宅堡垒 (OPEN Story Landmark!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="雾岭三层老宅堡垒"
          onClick={() => handleGo('fortress')}
          onMouseEnter={() => {
            setHoveredNodeId('town_spruce');
            inspectTownNode({
              id: 'town_spruce',
              emoji: '🏚️',
              title: '云杉雪岭 · 雾岭老宅堡垒',
              desc: '《末世重生》剧情副本已开放！重返灾前 72 小时，拜访德牧林越与林爷爷开启守护之战。',
              badgeText: moshiCleared ? '🛡️ 已通关 · 可重温选幕' : playerInFortress ? '当前所在 · 雪岭老宅' : '🛡️ 11幕剧情副本·可玩!',
              badgeTone: playerInFortress ? 'current' : 'mystery',
              actionLabel: '🏚️ 前往雾岭老宅',
              onAction: () => handleGo('fortress'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInFortress && <CurrentLocationBeacon x={166} y={98} color="#f59e0b" ringRadius={34} />}
          <TownSpruceOnsenIcon x={166} y={98} scale={1.06} />
          <g transform="translate(166, 56)">
            <rect
              x="-46"
              y="-9"
              width="92"
              height="16"
              rx="6"
              fill={moshiCleared ? '#b45309' : '#0f766e'}
              stroke="#fef08a"
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.4" fontWeight="900" fill="#ffffff">
              {moshiCleared ? '🛡️ 末世重生·已通' : '🛡️ 末世重生·可玩!'}
            </text>
          </g>
          <MapNodePlaque
            x={166}
            y={148}
            title="🏚️ 雾岭老宅堡垒"
            sub={playerInFortress ? '📍 当前所在 · 点击返回' : '点击进入雪岭广场'}
            isCurrent={playerInFortress}
            isHovered={hoveredNodeId === 'town_spruce'}
            isOpen
            accentColor="#0f766e"
            width={142}
          />
        </g>

        {/* 5. 🏫 枫影古巷 · 绒谷第一学园 (OPEN Playable 11-Act Story Theater!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="绒谷第一学园"
          onClick={() => handleGo('school')}
          onMouseEnter={() => {
            setHoveredNodeId('town_maple');
            inspectTownNode({
              id: 'town_maple',
              emoji: '🏫',
              title: '枫影古巷 · 绒谷第一学园',
              desc: '《重启高三》剧情副本已开放！重返考前十四天，找银耳雪狐苏晴揭开离奇失分之谜。',
              badgeText: gaokaoCleared ? '🏅 已通关 · 可重温选幕' : '📘 可玩剧情副本！',
              badgeTone: playerInSchool ? 'current' : 'mystery',
              actionLabel: '🏫 前往绒谷第一学园',
              onAction: () => handleGo('school'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInSchool && <CurrentLocationBeacon x={170} y={348} color="#ef4444" ringRadius={36} />}
          <TownMapleAcademyIcon x={170} y={348} scale={1.06} />
          <g transform="translate(170, 304)">
            <rect
              x="-48"
              y="-9.5"
              width="96"
              height="17"
              rx="6"
              fill={gaokaoCleared ? '#b45309' : '#2563eb'}
              stroke="#fef08a"
              strokeWidth="1.3"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.6" fontWeight="900" fill="#ffffff">
              {gaokaoCleared ? '🏅 重启高三·已通' : '📘 重启高三·可玩!'}
            </text>
          </g>
          <MapNodePlaque
            x={170}
            y={398}
            title="🏫 绒谷第一学园"
            sub={playerInSchool ? '📍 当前所在 · 点击进入' : '点击前往校园演剧本'}
            isCurrent={playerInSchool}
            isHovered={hoveredNodeId === 'town_maple'}
            isOpen
            accentColor="#2563eb"
            width={158}
          />
        </g>

        {/* 6. 🏢 绒海金融港 · 昭盛绒光集团大楼 (OPEN Story Landmark!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="昭盛绒光集团大楼"
          onClick={() => handleGo('zhaosheng')}
          onMouseEnter={() => {
            setHoveredNodeId('town_zhaosheng');
            inspectTownNode({
              id: 'town_zhaosheng',
              emoji: '🏢',
              title: '绒海金融港 · 昭盛集团大楼',
              desc: '《真假千金》剧情副本已开放！拜访归来的黑豹少女沈昭宁，踏入豪门暗流迷局。',
              badgeText: zhenjiaCleared ? '👑 已通关 · 可重温选幕' : playerInZhaosheng ? '当前所在 · 昭盛大楼' : '👑 11幕剧情副本·可玩!',
              badgeTone: playerInZhaosheng ? 'current' : 'mystery',
              actionLabel: '🏢 前往昭盛集团大楼',
              onAction: () => handleGo('zhaosheng'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInZhaosheng && <CurrentLocationBeacon x={488} y={96} color="#f59e0b" ringRadius={34} />}
          <TownZhaoshengTowerIcon x={488} y={96} scale={1.06} />
          <g transform="translate(488, 54)">
            <rect
              x="-48"
              y="-9"
              width="96"
              height="16"
              rx="6"
              fill={zhenjiaCleared ? '#b45309' : '#6d28d9'}
              stroke="#fde047"
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.4" fontWeight="900" fill="#fef9c3">
              {zhenjiaCleared ? '👑 真假千金·已通' : '👑 真假千金·可玩!'}
            </text>
          </g>
          <MapNodePlaque
            x={488}
            y={146}
            title="🏢 昭盛集团大楼"
            sub={playerInZhaosheng ? '📍 当前所在 · 点击返回' : '点击前往金融港广场'}
            isCurrent={playerInZhaosheng}
            isHovered={hoveredNodeId === 'town_zhaosheng'}
            isOpen
            accentColor="#7c3aed"
            width={142}
          />
        </g>

        {/* 7. ❄️ 极光雪松镇 & 暴风雪山庄 (NEW Playable Snow Town + Pure-Story Mystery!) */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="极光雪松镇与暴风雪山庄"
          onClick={() => handleGo('aurora')}
          onMouseEnter={() => {
            setHoveredNodeId('town_aurora');
            inspectTownNode({
              id: 'town_aurora',
              emoji: '❄️',
              title: snowstormCleared ? '极光雪松镇 · 雪松暖庄已净化' : '极光雪松镇 · 暴风雪山庄',
              desc: snowstormCleared
                ? '雪松暖庄已净化！风雪重归温柔，在极光飘带、霜糖热可可木屋与暖意山庄之间悠闲漫步吧！'
                : '北方雪境小镇的深山古堡正被暴风雪异象笼罩——喝杯热可可后踏入《暴风雪山庄》探明真相！',
              badgeText: playerInAurora
                ? '📍 当前所在 · 雪松镇'
                : snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄已净化'
                  : '⚠️ 异象笼罩 · 待净化',
              badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
              actionLabel: '❄️ 前往极光雪松镇',
              onAction: () => handleGo('aurora'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInAurora && <CurrentLocationBeacon x={346} y={78} color="#38bdf8" ringRadius={32} />}
          <CountryAuroraPeaksIcon x={346} y={78} scale={0.76} />
          <g transform="translate(346, 38)">
            <rect
              x="-54"
              y="-9"
              width="108"
              height="16"
              rx="6"
              fill={snowstormCleared ? '#b45309' : '#4338ca'}
              stroke={snowstormCleared ? '#fef08a' : '#bae6fd'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#ffffff">
              {snowstormCleared ? '✨ 雪松暖庄已净化' : '⚠️ 暴风雪异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={346}
            y={124}
            title="❄️ 极光雪松镇"
            sub={
              playerInAurora
                ? '📍 当前所在 · 点击返回'
                : snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄'
                  : '⚠️ 异象笼罩 · 暴风雪山庄'
            }
            isCurrent={playerInAurora}
            isHovered={hoveredNodeId === 'town_aurora'}
            isOpen
            accentColor={snowstormCleared ? '#f59e0b' : '#0284c7'}
            width={150}
          />
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(18, 16)" pointerEvents="none">
          <rect x="0" y="0" width="242" height="28" rx="9" fill="#3b200e" stroke="#e5b979" strokeWidth="1.7" opacity="0.94" />
          <text x="121" y="18.5" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#fef3c7">
            🏘️ 绒海市辖区 · 小镇铁路图 (Lv.1)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="10" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
        {[
          [14, 14],
          [886, 14],
          [14, 456],
          [886, 456],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
            <circle cx="0" cy="0" r="4.8" fill="#d9a05b" stroke="#593318" strokeWidth="1.3" />
            <circle cx="0" cy="0" r="1.9" fill="#fef3c7" />
          </g>
        ))}
      </svg>
    );
  };

  /* ==========================================================================
   * LEVEL 0-B: SEASIDE TOWN INTERIOR — 🌊 潮汐灯塔海滨镇 · 内部全图 (900x470)
   * ======================================================================== */
  const renderSeasideInteriorMap = () => {
    const handleSeasideLandmarkClick = (lm: SeasideLandmarkMeta) => {
      if (lm.targetZone === 'station') {
        handleGo('station');
      } else if (currentZone === 'seaside') {
        soundEngine.playClick();
        onClose();
      } else {
        handleGo('seaside');
      }
    };

    return (
      <svg
        viewBox="0 0 900 470"
        className="block h-auto w-[680px] min-w-[680px] select-none sm:w-full sm:min-w-0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ssSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="55%" stopColor="#bae6fd" />
            <stop offset="100%" stopColor="#fef3c7" />
          </linearGradient>
          <linearGradient id="ssOcean" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="45%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
          <linearGradient id="ssSand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="55%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f5c96b" />
          </linearGradient>
          <linearGradient id="ssBluff" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#86efac" />
            <stop offset="100%" stopColor="#22c55e" />
          </linearGradient>
        </defs>

        {/* Bright Coastal Sky */}
        <rect x="0" y="0" width="900" height="210" fill="url(#ssSky)" />

        {/* Radiant Golden Sun */}
        <g transform="translate(822, 46)">
          <circle cx="0" cy="0" r="32" fill="#fde047" opacity="0.22" />
          <circle cx="0" cy="0" r="20" fill="#fde047" opacity="0.45" />
          <circle cx="0" cy="0" r="12" fill="#facc15" stroke="#eab308" strokeWidth="1.2" />
        </g>

        {/* Fluffy Sea Clouds & Gliding Seagulls */}
        <g fill="#ffffff" opacity="0.9">
          <g transform="translate(184, 30)">
            <rect x="0" y="6" width="58" height="10" rx="5" />
            <circle cx="18" cy="6" r="9" />
            <circle cx="38" cy="4" r="11" />
          </g>
          <g transform="translate(534, 24)">
            <rect x="0" y="5" width="48" height="9" rx="4.5" />
            <circle cx="15" cy="5" r="7.5" />
            <circle cx="31" cy="4" r="9" />
          </g>
        </g>
        <g fill="none" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
          <path d="M 352 68 Q 358 62 364 68 Q 370 62 376 68" />
          <path d="M 624 58 Q 629 53 634 58 Q 639 53 644 58" />
          <path d="M 656 76 Q 660 72 664 76 Q 668 72 672 76" />
        </g>

        {/* Distant Horizon Turquoise Sea */}
        <rect x="0" y="170" width="900" height="300" fill="url(#ssOcean)" />

        {/* Sparkling Wave Crests & Distant Sailboat */}
        {[
          [490, 224],
          [682, 260],
          [788, 344],
          [464, 418],
          [668, 412],
          [812, 424],
        ].map(([wx, wy], i) => (
          <path
            key={i}
            d={`M ${wx} ${wy} q 12 -4 24 0 t 24 0`}
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.55"
          />
        ))}
        <SailingClipperEmblem x={650} y={196} scale={0.82} />

        {/* Sweeping Golden Sand Beach & Tide Cove */}
        <path
          d="M 0 132 L 544 132 C 584 132, 606 168, 560 206 C 504 252, 514 316, 444 374 C 374 432, 214 452, 0 434 Z"
          fill="url(#ssSand)"
          stroke="#d97706"
          strokeWidth="2"
        />
        {/* Animated Seafoam Shoreline Wave */}
        <path
          d="M 562 204 C 506 250, 516 318, 446 376 C 376 434, 214 454, 0 436"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeDasharray="16 8"
          strokeLinecap="round"
          opacity="0.82"
        />

        {/* Far-Right Rocky Lighthouse Headland */}
        <path
          d="M 692 178 C 722 146, 804 142, 858 174 C 874 206, 842 246, 774 248 C 712 250, 672 212, 692 178 Z"
          fill="#94a3b8"
          stroke="#475569"
          strokeWidth="2.2"
        />
        <path
          d="M 704 178 C 734 156, 796 154, 838 176 C 824 198, 742 202, 704 178 Z"
          fill="#86efac"
          opacity="0.7"
        />

        {/* Left Coastal Pine Bluff & Stone Railway Tunnel */}
        <path
          d="M 0 96 C 98 92, 224 110, 268 158 C 228 192, 114 214, 0 208 Z"
          fill="url(#ssBluff)"
          stroke="#15803d"
          strokeWidth="2"
        />
        {/* Incoming Railway Tracks from Dongdong Forest Station */}
        <path d="M 0 182 Q 72 180 148 182" fill="none" stroke="#475569" strokeWidth="8" />
        <path d="M 0 182 Q 72 180 148 182" fill="none" stroke="#e2e8f0" strokeWidth="2.2" strokeDasharray="6 6" />
        {/* Stone Railway Tunnel Portal at far left */}
        <path d="M 0 156 L 34 156 L 34 190 L 0 190 Z" fill="#64748b" stroke="#334155" strokeWidth="1.6" />
        <path d="M 0 190 L 0 164 A 14 14 0 0 1 24 176 L 24 190 Z" fill="#0f172a" />

        {/* Wooden Coastal Boardwalk Connecting All 5 Seaside Landmarks */}
        <path
          d="M 164 196 C 216 254, 244 282, 294 298 C 354 276, 404 220, 448 184 C 504 222, 538 272, 586 300 C 656 274, 712 240, 756 212"
          fill="none"
          stroke="#b4743e"
          strokeWidth="9"
          strokeLinecap="round"
          opacity="0.6"
        />
        <path
          d="M 164 196 C 216 254, 244 282, 294 298 C 354 276, 404 220, 448 184 C 504 222, 538 272, 586 300 C 656 274, 712 240, 756 212"
          fill="none"
          stroke="#78350f"
          strokeWidth="2.6"
          strokeDasharray="6 5"
          strokeLinecap="round"
        />

        {/* Decorative Coastal Pine Trees */}
        {[
          [56, 132],
          [94, 122],
          [228, 128],
          [350, 146],
        ].map(([tx, ty], i) => (
          <g key={i} transform={`translate(${tx}, ${ty})`}>
            <rect x="-2" y="4" width="4" height="8" fill="#593318" />
            <polygon points="0,-14 -10,4 10,4" fill="#15803d" stroke="#14532d" strokeWidth="1" />
            <polygon points="0,-20 -7,-4 7,-4" fill="#22c55e" />
          </g>
        ))}

        {/* ================= 5 INTERACTIVE SEASIDE LANDMARKS ================= */}
        {/* 1. 潮汐海滨车站 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="潮汐海滨车站"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[0])}
          onMouseEnter={() => {
            setHoveredNodeId('coast_station');
            setInspectedNode({
              id: 'coast_station',
              emoji: '🚉',
              title: '潮汐海滨车站',
              desc: SEASIDE_LANDMARKS[0].desc,
              badgeText: '↩️ 返回森林车站',
              badgeTone: 'open',
              actionLabel: '🚂 乘车返回森林车站',
              onAction: () => handleGo('station'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <SeasideStationIcon x={152} y={162} scale={1.16} isK404Skin={railwayPurified} />
          <MapNodePlaque
            x={152}
            y={216}
            title="🚉 潮汐海滨车站"
            sub="点击乘车返回森林车站"
            isHovered={hoveredNodeId === 'coast_station'}
            isOpen
            accentColor="#0284c7"
            width={142}
          />
        </g>

        {/* 2. 潮汐赶海滩 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="潮汐赶海滩"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[1])}
          onMouseEnter={() => {
            setHoveredNodeId('tide_cove');
            setInspectedNode({
              id: 'tide_cove',
              emoji: '🦀',
              title: '潮汐赶海滩',
              desc: SEASIDE_LANDMARKS[1].desc,
              badgeText: playerInSeaside ? '当前海滨场景' : '点击瞬移赶海',
              badgeTone: playerInSeaside ? 'current' : 'open',
              actionLabel: playerInSeaside ? '继续漫步海滨' : '🌊 瞬移去赶海',
              onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[1]),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          {playerInSeaside && <CurrentLocationBeacon x={294} y={316} color="#0284c7" ringRadius={34} />}
          <SeasideTidePoolIcon x={294} y={316} scale={1.18} />
          <MapNodePlaque
            x={294}
            y={368}
            title="🦀 潮汐赶海滩"
            sub="3大潮汐池 · 拾贝捉蟹"
            isCurrent={playerInSeaside}
            isHovered={hoveredNodeId === 'tide_cove'}
            isOpen
            accentColor="#0ea5e9"
            width={148}
          />
        </g>

        {/* 3. 海獭阿浪小馆 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="海獭阿浪小馆"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[2])}
          onMouseEnter={() => {
            setHoveredNodeId('otter_cafe');
            setInspectedNode({
              id: 'otter_cafe',
              emoji: '☕',
              title: '海獭阿浪小馆',
              desc: SEASIDE_LANDMARKS[2].desc,
              badgeText: '海景咖啡馆',
              badgeTone: 'open',
              actionLabel: '☕ 前往海獭小馆',
              onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[2]),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <SeasideOtterCafeIcon x={448} y={148} scale={1.16} />
          <MapNodePlaque
            x={448}
            y={202}
            title="☕ 海獭阿浪小馆"
            sub="海鲜浓汤 · 露台下午茶"
            isHovered={hoveredNodeId === 'otter_cafe'}
            isOpen
            accentColor="#d97706"
            width={150}
          />
        </g>

        {/* 4. 栈桥深海钓台 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="栈桥深海钓台"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[3])}
          onMouseEnter={() => {
            setHoveredNodeId('fishing_pier');
            setInspectedNode({
              id: 'fishing_pier',
              emoji: '🎣',
              title: '栈桥深海钓台',
              desc: SEASIDE_LANDMARKS[3].desc,
              badgeText: '深海垂钓点',
              badgeTone: 'open',
              actionLabel: '🎣 前往深海钓台',
              onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[3]),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <SeasideFishingPierIcon x={592} y={316} scale={1.16} />
          <MapNodePlaque
            x={592}
            y={368}
            title="🎣 栈桥深海钓台"
            sub="原木栈桥 · 远海甩竿"
            isHovered={hoveredNodeId === 'fishing_pier'}
            isOpen
            accentColor="#2563eb"
            width={150}
          />
        </g>

        {/* 5. 星穹古灯塔 / 雾海灯塔 */}
        <g
          className="cursor-pointer"
          role="button"
          aria-label="星穹古灯塔"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[4])}
          onMouseEnter={() => {
            setHoveredNodeId('lighthouse');
            setInspectedNode({
              id: 'lighthouse',
              emoji: lighthouseCleared ? '✨' : '🗼',
              title: lighthouseCleared ? '星光古灯塔 · 已净化重燃' : '雾海古灯塔 · 异象笼罩',
              desc: lighthouseCleared
                ? '星光灯塔重燃！二十八年浓雾散尽，旋转的金色星光稳稳照亮海湾，迎接归港航船！'
                : '矗立在海岬悬崖的红白条纹灯塔正被诡秘海雾异象笼罩，登塔调查往事，重燃守护海湾的星光！',
              badgeText: lighthouseCleared ? '✨ 已净化 · 星光灯塔重燃' : '⚠️ 异象笼罩 · 待净化',
              badgeTone: lighthouseCleared ? 'purified' : 'mystery',
              actionLabel: lighthouseCleared ? '✨ 前往星光灯塔' : '🗼 前往雾海灯塔',
              onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[4]),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
        >
          <SeasideLighthouseIcon x={764} y={176} scale={1.18} />
          <g transform="translate(764, 122)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16.5"
              rx="6"
              fill={lighthouseCleared ? '#b45309' : '#312e81'}
              stroke={lighthouseCleared ? '#fef08a' : '#fda4af'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.6" textAnchor="middle" fontSize="8.4" fontWeight="900" fill="#ffffff">
              {lighthouseCleared ? '✨ 星光灯塔重燃' : '⚠️ 雾海异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={764}
            y={240}
            title={lighthouseCleared ? '✨ 星光古灯塔' : '🗼 雾海古灯塔'}
            sub={lighthouseCleared ? '✨ 已净化 · 星光灯塔重燃' : '⚠️ 雾海异象笼罩 · 待净化'}
            isHovered={hoveredNodeId === 'lighthouse'}
            isOpen
            accentColor={lighthouseCleared ? '#f59e0b' : '#dc2626'}
            width={162}
          />
        </g>

        {/* Top-Right K404 Luxury Observation Car Status Badge */}
        <g
          transform="translate(566, 18)"
          onClick={() => handleGo('train')}
          onMouseEnter={() => {
            setHoveredNodeId('k404_status');
            setInspectedNode({
              id: 'k404_status',
              emoji: railwayPurified ? '✨' : '🚂',
              title: railwayPurified ? 'K404 星穹专列 · 已净化编组' : 'K404 午夜迷雾铁道 · 待净化',
              desc: railwayPurified
                ? 'K404星穹专列已净化！炫酷紫金星穹专列已投入海滨专线运行，点击可随时登车体验。'
                : '当前由普通观光列车运营海滨专线；净化异象笼罩的【K404 午夜怪谈列车】即可解锁星穹豪华专列！',
              badgeText: railwayPurified ? '✨ 已净化 · K404星穹专列已净化' : '⚠️ 异象笼罩 · 待净化',
              badgeTone: railwayPurified ? 'purified' : 'mystery',
              actionLabel: '🚂 登上 K404 列车',
              onAction: () => handleGo('train'),
            });
          }}
          onMouseLeave={() => setHoveredNodeId(null)}
          className="cursor-pointer"
          role="button"
          aria-label="K404 列车状态"
        >
          <rect
            x="0"
            y="0"
            width="230"
            height="32"
            rx="9"
            fill={railwayPurified ? '#3b0764' : '#0c4a6e'}
            stroke={hoveredNodeId === 'k404_status' ? '#fde047' : railwayPurified ? '#facc15' : '#38bdf8'}
            strokeWidth="1.8"
            opacity="0.96"
          />
          <text x="115" y="20" textAnchor="middle" fontSize="11.2" fontWeight="900" fill="#fef3c7">
            {railwayPurified ? '✨ K404 星穹专列已净化 · 运行中' : '⚠️ K404 异象待净化 · 探索专线'}
          </text>
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(22, 18)" pointerEvents="none">
          <rect x="0" y="0" width="256" height="32" rx="9" fill="#0c4a6e" stroke="#7dd3fc" strokeWidth="1.8" opacity="0.94" />
          <text x="128" y="20.5" textAnchor="middle" fontSize="12.2" fontWeight="900" fill="#f0f9ff">
            🌊 潮汐灯塔海滨镇 · 内部全图
          </text>
        </g>

        {/* Cartographer Ornaments */}
        <CompassRoseEmblem x={64} y={404} scale={0.96} />
        <SeaWhaleEmblem x={824} y={404} scale={1.04} />

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="10" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
        {[
          [14, 14],
          [886, 14],
          [14, 456],
          [886, 456],
        ].map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx}, ${cy})`} pointerEvents="none">
            <circle cx="0" cy="0" r="4.8" fill="#d9a05b" stroke="#593318" strokeWidth="1.3" />
            <circle cx="0" cy="0" r="1.9" fill="#fef3c7" />
          </g>
        ))}
      </svg>
    );
  };

  /* ==========================================================================
   * LEVEL 0-A: DONGDONG TOWN INTERIOR — PRESERVED FULL SEASONAL ATLAS (860x492)
   * ======================================================================== */
  const isDungeonCurrent = currentZone === 'dungeon';
  const isDungeonHovered = hoveredZone === 'dungeon';
  const isDormCurrent = currentZone === 'dorm';
  const isDormHovered = hoveredZone === 'dorm';

  const renderDongdongInteriorMap = () => (
    <svg
      viewBox="0 0 860 492"
      className="block h-auto w-[660px] min-w-[660px] select-none sm:w-full sm:min-w-0"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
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
        <pattern id="wmParchmentDots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="4" r="0.7" fill="#9c7340" opacity="0.14" />
          <circle cx="11" cy="12" r="0.6" fill="#9c7340" opacity="0.12" />
        </pattern>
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
      <g stroke="#8c5a2b" strokeWidth="1" opacity="0.4">
        {[80, 172, 260, 344, 430, 516, 602, 688, 774].map((tx) => (
          <line key={tx} x1={tx} y1="0" x2={tx} y2="6" />
        ))}
      </g>

      {/* Golden Sun Emblem + Layered Fluffy Clouds */}
      <g transform="translate(812, 34)">
        <circle cx="0" cy="0" r="22" fill="#fde047" opacity="0.22" />
        <circle cx="0" cy="0" r="14" fill="#fde047" opacity="0.38" />
        <circle cx="0" cy="0" r="9.5" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
        <circle cx="-2" cy="-2" r="4" fill="#fef9c3" />
      </g>
      <g fill="#fffdf7" opacity="0.88">
        <g transform="translate(310, 16)">
          <rect x="0" y="5" width="44" height="9" rx="4.5" />
          <circle cx="14" cy="5" r="7" />
          <circle cx="28" cy="4" r="8.5" />
        </g>
        <g transform="translate(410, 18)">
          <rect x="0" y="5" width="52" height="10" rx="5" />
          <circle cx="16" cy="5" r="8" />
          <circle cx="32" cy="4" r="9" />
        </g>
      </g>

      {/* Two-Layer Alpine Mountain Ridges with Shaded Slopes & Snow Caps */}
      <polygon
        points="0,114 48,64 114,98 184,46 254,94 334,54 416,90 498,46 576,88 658,48 738,88 806,58 860,86 860,130 0,130"
        fill={pal.mtnFar}
        opacity="0.72"
      />
      <polygon points="184,46 218,92 186,98" fill="#1e293b" opacity="0.14" />
      <polygon points="498,46 534,88 502,94" fill="#1e293b" opacity="0.14" />
      <polygon points="658,48 694,88 662,94" fill="#1e293b" opacity="0.14" />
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
        <path
          d="M 122 96 Q 98 112 88 128 Q 74 154 94 188 Q 112 216 96 266"
          fill="none"
          stroke="url(#wmRiver)"
          strokeWidth="13"
          strokeLinecap="round"
          opacity="0.9"
        />
        <ellipse cx="86" cy="184" rx="50" ry="23" fill="#64748b" opacity="0.45" />
        <ellipse cx="86" cy="183" rx="47" ry="20.5" fill={pal.waterB} stroke={pal.isWinter ? '#e0f2fe' : '#0369a1'} strokeWidth="2.4" />
        <ellipse cx="82" cy="180" rx="34" ry="12" fill={pal.waterA} opacity="0.72" />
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
        <ellipse cx="84" cy="181" rx="4.2" ry="1.8" fill="#fb923c" />
        <ellipse cx="86" cy="181" rx="1.6" ry="1.2" fill="#ffffff" />
        <ellipse cx="70" cy="189" rx="3.4" ry="1.5" fill="#facc15" />
        <rect x="108" y="179" width="24" height="7" rx="1.2" fill="#8b5a2b" stroke="#451a03" strokeWidth="1.1" />
        <rect x="110" y="170" width="2.2" height="10" fill="#451a03" />
        <rect x="109" y="167" width="4.4" height="4" rx="1" fill="#fde047" />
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
        <g transform="translate(-32, 0)">
          <rect x="-13" y="-12" width="26" height="18" fill="#dc2626" stroke="#450a0a" strokeWidth="1.3" />
          <polygon points="-16,-12 -9,-21 9,-21 16,-12" fill={pal.isWinter ? '#f8fafc' : '#991b1b'} stroke="#450a0a" strokeWidth="1.2" />
          <rect x="-5" y="-4" width="10" height="10" fill="#7f1d1d" stroke="#fef2f2" strokeWidth="1" />
          <line x1="-5" y1="-4" x2="5" y2="6" stroke="#fef2f2" strokeWidth="0.9" />
          <line x1="5" y1="-4" x2="-5" y2="6" stroke="#fef2f2" strokeWidth="0.9" />
        </g>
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
        <g transform="translate(-44, 54)">
          <rect x="0" y="0" width="88" height="28" rx="4" fill="#8b5a2b" stroke={pal.isWinter ? '#e2e8f0' : '#451a03'} strokeWidth="1.5" />
          <line x1="6" y1="7" x2="82" y2="7" stroke="#4ade80" strokeWidth="2.8" strokeDasharray="7 4" />
          <line x1="6" y1="14" x2="82" y2="14" stroke="#facc15" strokeWidth="2.8" strokeDasharray="7 4" />
          <line x1="6" y1="21" x2="82" y2="21" stroke="#fb7185" strokeWidth="2.8" strokeDasharray="7 4" />
        </g>
      </g>

      {/* ================= LANDMARK 3 (x=356): 小屋庭院 DIORAMA ================= */}
      <g transform="translate(356, 102)">
        <rect x="13" y="-22" width="7" height="14" fill="#8c5242" stroke="#2b1812" strokeWidth="1" />
        <circle cx="17" cy="-27" r="3" fill="#ffffff" opacity="0.72">
          <animate attributeName="cy" values="-26;-36;-26" dur="3.2s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.75;0.12;0.75" dur="3.2s" repeatCount="indefinite" />
        </circle>
        <circle cx="22" cy="-33" r="3.8" fill="#ffffff" opacity="0.5">
          <animate attributeName="cy" values="-31;-43;-31" dur="3.8s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.55;0.05;0.55" dur="3.8s" repeatCount="indefinite" />
        </circle>
        <rect x="-24" y="-6" width="48" height="24" rx="1.5" fill="#d3965c" stroke="#451a03" strokeWidth="1.5" />
        <polygon points="-30,-6 0,-27 30,-6" fill={pal.isWinter ? '#f8fafc' : '#b8533d'} stroke="#451a03" strokeWidth="1.5" />
        {!pal.isWinter && <polygon points="-24,-8 0,-24 24,-8" fill="#c9654d" opacity="0.45" />}
        <rect x="-5.5" y="4" width="11" height="14" rx="1" fill="#7c4223" stroke="#451a03" strokeWidth="1.1" />
        <circle cx="3" cy="11" r="1.2" fill="#facc15" />
        <rect x="-18" y="0" width="8.5" height="8.5" rx="1" fill="#fde047" stroke="#451a03" strokeWidth="1" />
        <rect x="9.5" y="0" width="8.5" height="8.5" rx="1" fill="#fde047" stroke="#451a03" strokeWidth="1" />
        <g transform="translate(36, 4)">
          <rect x="-2" y="2" width="4" height="11" fill="#6b3e1f" />
          <circle cx="0" cy="-3" r="10" fill={pal.treeB} stroke={pal.treeStroke} strokeWidth="1.1" />
          <circle cx="-3" cy="-5" r="2" fill={pal.isWinter ? '#ffffff' : pal.isSpring ? '#fbcfe8' : '#ef4444'} />
          <circle cx="4" cy="-1" r="2" fill={pal.isWinter ? '#ffffff' : pal.isSpring ? '#f9a8d4' : '#ef4444'} />
        </g>
      </g>

      {/* ================= LANDMARK 4 (x=494): 森林车站 DIORAMA ================= */}
      <g transform="translate(494, 110)">
        <path d="M -52 10 Q 0 2 52 10" fill="none" stroke="#57534e" strokeWidth="6" strokeLinecap="round" />
        <path d="M -52 10 Q 0 2 52 10" fill="none" stroke="#e7e5e4" strokeWidth="2" strokeDasharray="5 5" />
        <rect x="-24" y="-8" width="48" height="17" rx="1" fill="#d9a870" stroke="#451a03" strokeWidth="1.4" />
        <polygon points="-28,-8 0,-21 28,-8" fill={pal.isWinter ? '#f1f5f9' : '#1d4ed8'} stroke="#0f172a" strokeWidth="1.3" />
        <rect x="-12" y="-5" width="24" height="6" rx="1" fill="#ffffff" stroke="#1e3a8a" strokeWidth="0.8" />
        <rect x="31" y="-16" width="2.2" height="24" fill="#334155" />
        <circle cx="32.1" cy="-14" r="2.8" fill="#4ade80">
          <animate attributeName="opacity" values="1;0.35;1" dur="2.2s" repeatCount="indefinite" />
        </circle>
      </g>

      {/* ================= K404 RAILWAY & SEASIDE EXPRESS BANNER (Connected to Forest Station) ================= */}
      <path d="M 494 86 L 494 52 L 560 32" fill="none" stroke="#9333ea" strokeWidth="2" strokeDasharray="4 4" opacity="0.72" />
      <g
        transform="translate(558, 18)"
        onClick={() => handleGo('train')}
        onMouseEnter={() => setHoveredZone('train')}
        onMouseLeave={() => setHoveredZone(null)}
        className="cursor-pointer"
        role="button"
        aria-label="K404 午夜怪谈列车"
      >
        <rect
          x="0"
          y="0"
          width="216"
          height="26"
          rx="8"
          fill={hoveredZone === 'train' ? '#3b0764' : '#230c3b'}
          stroke={railwayPurified ? '#fbbf24' : '#f43f5e'}
          strokeWidth="1.5"
        />
        <text x="108" y="16.8" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fef3c7">
          {railwayPurified ? '✨ K404 星穹专列已净化 · 登车' : '⚠️ K404 午夜列车 · 异象待净化'}
        </text>
      </g>

      {/* ================= 404 ZOO PORTAL STATUS BADGE (Connected to Night Market East Gate) ================= */}
      <path d="M 770 96 L 770 80" fill="none" stroke={midnightZooCleared ? '#d97706' : '#38bdf8'} strokeWidth="1.8" strokeDasharray="3 3" opacity="0.85" />
      <g
        transform="translate(684, 56)"
        onClick={() => handleGo('zoo_plaza')}
        onMouseEnter={() => setHoveredZone('zoo_plaza')}
        onMouseLeave={() => setHoveredZone(null)}
        className="cursor-pointer"
        role="button"
        aria-label="404 动物园"
      >
        <rect
          x="0"
          y="0"
          width="162"
          height="23"
          rx="7"
          fill={midnightZooCleared ? '#b45309' : '#171333'}
          stroke={hoveredZone === 'zoo_plaza' ? '#fde047' : midnightZooCleared ? '#fef08a' : '#38bdf8'}
          strokeWidth="1.4"
        />
        <text x="81" y="15" textAnchor="middle" fontSize="9.3" fontWeight="900" fill={midnightZooCleared ? '#fffbeb' : '#e0f2fe'}>
          {midnightZooCleared ? '✨ 404星海动物园已开放' : '🦁 404动物园 · 异象待净化'}
        </text>
      </g>

      {/* ================= LANDMARK 5 (x=632): 樱花温泉 DIORAMA ================= */}
      <g transform="translate(632, 106)">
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
        <rect x="-22" y="-12" width="44" height="11" rx="1.5" fill={pal.isWinter ? '#475569' : '#15803d'} stroke="#14532d" strokeWidth="1" />
        {pal.isWinter && <rect x="-22" y="-13" width="44" height="2.8" rx="1" fill="#ffffff" />}
        <circle cx="-12" cy="-9" r="2.6" fill="#fb923c" />
        <circle cx="0" cy="-9" r="2.6" fill="#fde047" />
        <circle cx="12" cy="-9" r="2.6" fill="#fb923c" />
        <ellipse cx="0" cy="7" rx="26" ry="11" fill="#64748b" stroke={pal.isWinter ? '#ffffff' : '#334155'} strokeWidth="2.2" />
        <ellipse cx="0" cy="7" rx="22" ry="8" fill="url(#wmOnsenWater)" />
        <circle cx="-7" cy="7" r="2.1" fill="#facc15" />
        <path d="M -8 2 Q -10 -4 -6 -8" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.72">
          <animate attributeName="opacity" values="0.75;0.18;0.75" dur="2.6s" repeatCount="indefinite" />
        </path>
        <path d="M 6 3 Q 9 -3 5 -9" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.65">
          <animate attributeName="opacity" values="0.2;0.8;0.2" dur="2.9s" repeatCount="indefinite" />
        </path>
      </g>

      {/* ================= LANDMARK 6 (x=770): 福瑞夜市 DIORAMA ================= */}
      <g transform="translate(770, 114)">
        <path d="M -42 -18 Q 0 -10 42 -18" fill="none" stroke="#78350f" strokeWidth="1.3" />
        {[-28, -14, 0, 14, 28].map((lx, i) => (
          <circle key={lx} cx={lx} cy={-15 + Math.abs(i - 2) * -0.8} r="3" fill={i % 2 === 0 ? '#ef4444' : '#facc15'} />
        ))}
        <rect x="-40" y="-4" width="24" height="17" fill="#7c2d12" stroke="#291002" strokeWidth="1.2" />
        <polygon points="-43,-4 -28,-13 -13,-4" fill={pal.isWinter ? '#f8fafc' : '#dc2626'} stroke="#450a0a" strokeWidth="1.1" />
        <rect x="-36" y="1" width="16" height="6" fill="#fef08a" opacity="0.9" />
        <rect x="-12" y="-6" width="24" height="19" fill="#581c87" stroke="#2e1065" strokeWidth="1.2" />
        <polygon points="-15,-6 0,-14 15,-6" fill={pal.isWinter ? '#f8fafc' : '#ec4899'} stroke="#831843" strokeWidth="1.1" />
        <circle cx="-4" cy="3" r="3" fill="#38bdf8" />
        <circle cx="4" cy="3" r="3" fill="#facc15" />
        <rect x="16" y="-4" width="24" height="17" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
        <rect x="15" y="-9" width="26" height="5" rx="1" fill={pal.isWinter ? '#f1f5f9' : '#06b6d4'} />
        <rect x="20" y="1" width="16" height="6" fill="#e879f9" opacity="0.85" />
      </g>

      {/* Scattered Seasonal Trees */}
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

      {/* Ornate Compass Rose */}
      <CompassRoseEmblem x={46} y={44} scale={0.88} />

      {/* Engraved Overland Region Scroll Banner */}
      <g transform="translate(82, 20)">
        <rect x="0" y="0" width="218" height="24" rx="7" fill="#4f2c14" stroke="#c89454" strokeWidth="1.4" opacity="0.92" />
        <text x="109" y="15.5" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#fef3c7">
          {seasonMeta.emoji} 东东绒谷 · 四季漫游步道
        </text>
      </g>

      {/* ================= CABIN 4-ROOM ARCHITECTURAL INSET PANEL ================= */}
      <path d="M 356 158 L 356 196" fill="none" stroke="#b45309" strokeWidth="3" strokeDasharray="4 3.5" />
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
        <rect x="292" y="185" width="166" height="18" rx="6" fill="#6b3e1e" stroke="#e5b979" strokeWidth="1" />
        <text x="375" y="197.5" textAnchor="middle" fontSize="9.6" fontWeight="900" fill="#fef3c7">
          🏡 东东的小屋 · 室内四厅
        </text>
        <line x1="400" y1="235" x2="416" y2="235" stroke="#8c5a2b" strokeWidth="2.4" strokeDasharray="3 3" />
        <line x1="528" y1="235" x2="544" y2="235" stroke="#8c5a2b" strokeWidth="2.4" strokeDasharray="3 3" />
        <line x1="656" y1="235" x2="672" y2="235" stroke="#ec4899" strokeWidth="2.4" strokeDasharray="3 3" />
      </g>

      {/* Render All 6 Outdoor & 4 Indoor Interactive Pins */}
      {OUTDOOR_PINS.map(renderOverlandPin)}
      {INDOOR_PINS.map(renderIndoorPin)}

      {/* ================= LAYER 2: GEOLOGICAL EARTH STRATA CROSS-SECTION ================= */}
      <rect x="0" y="278" width="860" height="22" fill="url(#wmStrata)" />
      <line x1="0" y1="278" x2="860" y2="278" stroke={pal.isWinter ? '#cbd5e1' : '#3f6212'} strokeWidth="2.5" />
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

      <polygon
        points="0,298 34,322 66,298 106,316 140,298 258,298 286,320 314,298 556,298 588,320 620,298 684,316 720,298 776,324 818,298 860,314 860,298"
        fill="#1e1b4b"
      />

      <path
        d="M 94 204 Q 100 278 164 340"
        fill="none"
        stroke="#38bdf8"
        strokeWidth="2"
        strokeDasharray="4 5"
        opacity="0.4"
      />

      {/* Glowing Vertical Rune Shaft */}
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

      {/* Glowing Moonlight Stairway */}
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

        <g transform="translate(528, 352)">
          <rect x="0" y="0" width="122" height="62" rx="9" fill="#0b071b" stroke="#6d28d9" strokeWidth="1.3" />
          <circle cx="104" cy="14" r="7" fill="#fef08a" />
          <circle cx="107" cy="12" r="5.8" fill="#0b071b" />
          <circle cx="14" cy="11" r="1.2" fill="#e0f2fe" />
          <circle cx="88" cy="10" r="1.1" fill="#fde68a" />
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
          <polygon points="10,24 48,9 86,24" fill="#4c1d95" stroke="#a78bfa" strokeWidth="1.1" />
          <rect x="14" y="24" width="68" height="33" fill="#2e1065" stroke="#7c3aed" strokeWidth="1.2" />
          <rect x="20" y="29" width="10" height="8" rx="1" fill="#fde047" />
          <rect x="36" y="29" width="10" height="8" rx="1" fill="#fb923c" />
          <rect x="52" y="29" width="10" height="8" rx="1" fill="#fde047" />
          <rect x="68" y="29" width="8" height="8" rx="1" fill="#38bdf8" />
          <rect x="20" y="42" width="10" height="8" rx="1" fill="#fde047" />
          <rect x="68" y="42" width="8" height="8" rx="1" fill="#fde047" />
          <rect x="42" y="42" width="12" height="15" rx="1" fill="#78350f" stroke="#fbbf24" strokeWidth="1" />
          <circle cx="104" cy="46" r="8" fill="#7f1d1d" stroke="#f43f5e" strokeWidth="1.3" />
          <circle cx="104" cy="46" r="3.2" fill="#fb7185">
            <animate attributeName="r" values="2.6;4.2;2.6" dur="2s" repeatCount="indefinite" />
          </circle>
        </g>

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
  );

  return (
    <div
      className="safe-pt safe-pb fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-2 backdrop-blur-xs sm:p-3.5 [@media(max-height:480px)]:p-1.5"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="东东的小世界多级探险图集"
    >
      <div
        className="stardew-wood flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.75)] [@media(max-height:480px)]:max-h-[96dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ================= TOP GILDED WOODEN HEADER WITH PROMINENT BACK BUTTON ================= */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#a87236] bg-gradient-to-r from-[#f3d499] via-[#fbedc8] to-[#efd092] px-2.5 py-2 sm:px-4 sm:py-2.5 [@media(max-height:480px)]:py-1">
          {/* Prominent Top-Left Back Button (返回上一级) */}
          <div className="flex min-w-0 items-center gap-2">
            {mapLevel !== 'country' ? (
              <button
                type="button"
                onClick={handleGoUpLevel}
                className="inline-flex min-h-[38px] max-w-full shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#8c4a16] bg-gradient-to-b from-[#fff7dc] to-[#f4d18e] px-2.5 py-1.5 text-xs font-black text-[#451a03] shadow-sm transition hover:brightness-105 active:scale-[0.98] sm:min-h-0 sm:px-3 [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:py-1"
                title="返回上一级地图"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#9a3412]" />
                <span className="truncate">{backButtonLabel}</span>
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#b48142] bg-[#f7e7c0] px-2.5 py-1.5 text-xs font-black text-[#7c4a21] [@media(max-height:480px)]:py-1">
                <span>🌍</span>
                <span className="truncate">国家全图 · 最高级</span>
              </span>
            )}

            <div className="hidden min-w-0 items-center gap-1.5 text-sm font-black text-[#3b200e] md:flex">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#a87236] bg-[#fff7df]">
                <Compass className="h-3.5 w-3.5 text-[#9a3412]" />
              </span>
              <span className="truncate tracking-wide">{headerTitle}</span>
            </div>
          </div>

          {/* Right Action Controls (3D Island + Close) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onOpen3DIsland && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onOpen3DIsland();
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-indigo-400/90 bg-gradient-to-r from-indigo-600 via-sky-600 to-teal-600 px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 sm:min-h-0 sm:gap-1.5 sm:px-3 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:py-1"
              >
                <span>🌍</span>
                <span className="sm:hidden">3D 岛</span>
                <span className="hidden sm:inline">3D 浮空岛沙盘</span>
                <span className="hidden rounded bg-amber-300/95 px-1 py-0.5 text-[9px] font-black text-slate-950 sm:inline">
                  3D
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2]/80 text-[#593318] transition-colors hover:bg-[#593318]/15 sm:h-8 sm:w-8 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7"
              aria-label="关闭世界地图"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ================= INTERACTIVE BREADCRUMB & 4-TIER SCALE SWITCHER SUB-BAR ================= */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#8c5a2b]/70 bg-[#2d1c11] px-3 py-1.5 text-[11px] font-bold text-amber-100 sm:px-4 [@media(max-height:480px)]:py-1">
          {/* Clickable Breadcrumb Trail (single crisp row with horizontal scroll fallback on narrow phones) */}
          <nav className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap" aria-label="地图层级路径">
            <button
              type="button"
              onClick={() => goLevel('country')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                mapLevel === 'country'
                  ? 'bg-amber-400 text-[#3b200e] font-black shadow-xs'
                  : 'text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
              }`}
            >
              <span>🌍</span>
              <span>绒星联邦</span>
            </button>
            <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
            <button
              type="button"
              onClick={() => goLevel('city')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                mapLevel === 'city'
                  ? 'bg-amber-400 text-[#3b200e] font-black shadow-xs'
                  : 'text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
              }`}
            >
              <span>🏙️</span>
              <span>绒海市</span>
            </button>
            <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
            <button
              type="button"
              onClick={() => goLevel('towns')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                mapLevel === 'towns'
                  ? 'bg-amber-400 text-[#3b200e] font-black shadow-xs'
                  : 'text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
              }`}
            >
              <span>🏘️</span>
              <span>滨海群镇</span>
            </button>
            <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
            <button
              type="button"
              onClick={() => goLevel('town_interior', selectedTown)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                mapLevel === 'town_interior'
                  ? 'bg-amber-400 text-[#3b200e] font-black shadow-xs'
                  : 'text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
              }`}
            >
              <span>{selectedTown === 'seaside' ? '🌊' : '🏡'}</span>
              <span>{selectedTown === 'seaside' ? '潮汐灯塔海滨镇' : '东东绒谷小镇'}</span>
            </button>
          </nav>

          {/* 4-Tier Scale Switcher Pills */}
          <div className="hidden shrink-0 items-center gap-1 rounded-lg border border-[#8c5a2b]/60 bg-[#1d120a] p-0.5 sm:flex">
            {(
              [
                { id: 'country', label: '国家' },
                { id: 'city', label: '城市' },
                { id: 'towns', label: '小镇' },
                { id: 'town_interior', label: '内部' },
              ] as const
            ).map((tier) => {
              const active = mapLevel === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => goLevel(tier.id)}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-black transition ${
                    active
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#3b200e] shadow-xs'
                      : 'text-amber-200/75 hover:bg-amber-200/10 hover:text-amber-100'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= MAIN ILLUSTRATED ATLAS CANVAS ================= */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#23170f] p-2 sm:p-3 [@media(max-height:480px)]:p-1.5">
          {/* Mobile horizontal pan hint */}
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-bold text-amber-200/85 md:hidden">
            <span>👈 左右滑动浏览图集，点击地标缩放或瞬移 👉</span>
            <span className="shrink-0">{seasonMeta.emoji} {seasonMeta.shortLabel}季</span>
          </div>

          <div className="no-scrollbar touch-pan-x-smooth relative overflow-x-auto rounded-xl border-2 border-[#a87236] shadow-[inset_0_0_24px_rgba(0,0,0,0.45)] sm:overflow-hidden [@media(max-height:480px)]:mx-auto [@media(max-height:480px)]:max-w-[540px]">
            {mapLevel === 'country' && renderCountryMap()}
            {mapLevel === 'city' && renderCityMap()}
            {mapLevel === 'towns' && renderTownsMap()}
            {mapLevel === 'town_interior' &&
              (selectedTown === 'seaside'
                ? renderSeasideInteriorMap()
                : renderDongdongInteriorMap())}
          </div>

          {/* Mobile Quick-Jump Pills tailored to the active level (< 768px) */}
          <div className="mt-2.5 space-y-2 rounded-xl border border-[#8c5a2b]/60 bg-[#2f1f14]/90 p-2.5 md:hidden">
            {mapLevel === 'town_interior' && selectedTown === 'dongdong' && (
              <>
                <div>
                  <div className="mb-1.5 text-[11px] font-black text-amber-200/90">
                    🌿 东东小镇 · 户外 6 大场景一键瞬移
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
                    🏡 室内四厅 & 地下秘境 / 跨镇专线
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
                  </div>
                </div>
              </>
            )}

            {mapLevel === 'town_interior' && selectedTown === 'seaside' && (
              <div>
                <div className="mb-1.5 text-[11px] font-black text-cyan-200">
                  🌊 潮汐灯塔海滨镇 · 快捷前往
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleGo('seaside')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-cyan-300 bg-cyan-600 px-3 py-1.5 text-xs font-black text-white"
                  >
                    <span>🌊</span>
                    <span>{playerInSeaside ? '留在海滨镇漫步' : '乘车直达海滨镇'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGo('station')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-[#fff7df] px-3 py-1.5 text-xs font-black text-[#3d2210]"
                  >
                    <span>🚉</span>
                    <span>返回森林车站</span>
                  </button>
                </div>
              </div>
            )}

            {mapLevel === 'towns' && (
              <div>
                <div className="mb-1.5 text-[11px] font-black text-amber-200/90">
                  🏘️ 绒海市辖区 · 快速切换小镇
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => goLevel('town_interior', 'dongdong')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-emerald-400 bg-[#fff7df] px-2 py-1.5 text-xs font-black text-[#14532d]"
                  >
                    <span>🏡</span>
                    <span>东东小镇</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goLevel('town_interior', 'seaside')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-cyan-400 bg-[#0c2d48] px-2 py-1.5 text-xs font-black text-cyan-100"
                  >
                    <span>🌊</span>
                    <span>海滨镇</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGo('train')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-rose-400 bg-[#2b101d] px-2 py-1.5 text-xs font-black text-rose-100"
                  >
                    <span>🚂</span>
                    <span>K404 列车</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGo('school')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-sky-400 bg-[#0c2348] px-2 py-1.5 text-xs font-black text-sky-100"
                  >
                    <span>🏫</span>
                    <span>绒谷学园</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGo('zhaosheng')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-amber-400 bg-[#231442] px-2 py-1.5 text-xs font-black text-amber-100"
                  >
                    <span>🏢</span>
                    <span>昭盛大楼</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGo('fortress')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-emerald-400 bg-[#0d2b2a] px-2 py-1.5 text-xs font-black text-emerald-100"
                  >
                    <span>🏚️</span>
                    <span>雾岭老宅</span>
                  </button>
                </div>
              </div>
            )}

            {(mapLevel === 'city' || mapLevel === 'country') && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-100">
                  {mapLevel === 'country' ? '点击星绒海湾省放大查看城市图' : '点击绒海市放大查看下辖小镇'}
                </span>
                <button
                  type="button"
                  onClick={() => goLevel(mapLevel === 'country' ? 'city' : 'towns')}
                  className="shrink-0 rounded-xl border-2 border-amber-300 bg-amber-400 px-3 py-1.5 text-xs font-black text-amber-950"
                >
                  {mapLevel === 'country' ? '进入城市图 →' : '进入小镇群 →'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ================= BOTTOM CARTOGRAPHER INFO & QUICK-TELEPORT BAR (2-Tier: Zero Description Squeezing!) ================= */}
        <div className="flex shrink-0 flex-col gap-2 border-t-2 border-[#a87236] bg-gradient-to-r from-[#faedd0] via-[#fcf3dc] to-[#f6e3ba] px-3 py-2 text-[#3d2210] sm:px-4 sm:py-2.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:py-1.5">
          {/* Tier 1: Full-Width Readable Location Info + Contextual Primary CTA */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#8c5a2b] bg-[#fff9eb] text-lg shadow-xs sm:h-9 sm:w-9 sm:text-xl [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 [@media(max-height:480px)]:text-base">
                {activeBottomInfo.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-black sm:text-sm [@media(max-height:480px)]:text-xs">
                  <span className="truncate">{activeBottomInfo.title}</span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-black ${
                      activeBottomInfo.badgeTone === 'current'
                        ? 'bg-rose-600 text-white'
                        : activeBottomInfo.badgeTone === 'purified'
                          ? 'bg-amber-400 text-[#3b200e]'
                          : activeBottomInfo.badgeTone === 'mystery'
                            ? 'bg-indigo-700 text-indigo-100'
                            : activeBottomInfo.badgeTone === 'locked'
                              ? 'bg-slate-600 text-slate-100'
                              : 'bg-emerald-700 text-emerald-50'
                    }`}
                  >
                    {activeBottomInfo.badgeTone === 'current' && <MapPin className="h-2.5 w-2.5" />}
                    {(activeBottomInfo.badgeTone === 'mystery' || activeBottomInfo.badgeTone === 'purified') && (
                      <Sparkles className="h-2.5 w-2.5" />
                    )}
                    {activeBottomInfo.badgeText}
                  </span>
                </div>
                <p className="line-clamp-2 text-[11px] leading-snug font-semibold text-[#754822] [@media(max-height:480px)]:line-clamp-1 [@media(max-height:480px)]:text-[10.5px]">
                  {activeBottomInfo.desc}
                </p>
              </div>
            </div>

            {activeBottomInfo.actionLabel && activeBottomInfo.onAction && (
              <button
                type="button"
                onClick={activeBottomInfo.onAction}
                className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-amber-600 bg-gradient-to-b from-amber-400 to-amber-500 px-3 py-1.5 text-xs font-black whitespace-nowrap text-[#3b200e] shadow-sm transition hover:brightness-105 sm:min-h-0 [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[11px]"
              >
                {activeBottomInfo.actionLabel}
              </button>
            )}
          </div>

          {/* Tier 2: Crisp Quick-Teleport & 3-Story-Dungeon Shortcut Strip (Fits all 11 pills cleanly even at 844×390) */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px] font-bold text-[#754822] md:flex-wrap md:overflow-visible md:pb-0 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:overflow-x-auto">
            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playDoorOpen();
                  onOpenArcade();
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 border-fuchsia-500/80 bg-[#231042] px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-fuchsia-100 shadow-xs transition hover:bg-fuchsia-900 sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]"
              >
                <span>🕹️</span>
                <span>游艺厅</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleGo('dorm')}
              onMouseEnter={() => setHoveredZone('dorm')}
              onMouseLeave={() => setHoveredZone(null)}
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'dorm'
                  ? 'border-violet-300 bg-violet-700 text-white'
                  : 'border-violet-500/80 bg-[#1e153a] text-violet-100 hover:bg-violet-900'
              }`}
            >
              <span>🌙</span>
              <span>猛鬼宿舍</span>
            </button>

            <button
              type="button"
              onClick={() => handleGo('train')}
              onMouseEnter={() => setHoveredZone('train')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                railwayPurified
                  ? '✨ 已净化 · K404星穹专列已净化，随时登车重温或畅游全图！'
                  : '⚠️ 异象笼罩 · 待净化：登上 K404 午夜怪谈列车，净化后解锁星穹专列！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'train'
                  ? 'border-rose-300 bg-rose-700 text-white'
                  : 'border-rose-500/80 bg-[#2b101d] text-rose-100 hover:bg-rose-900'
              }`}
            >
              <span>🚂</span>
              <span>K404列车</span>
              {railwayPurified && <span className="text-[10px] text-amber-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('seaside')}
              onMouseEnter={() => setHoveredZone('seaside')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                lighthouseCleared
                  ? '✨ 已净化 · 星光灯塔重燃！直达潮汐灯塔海滨镇漫步海湾！'
                  : '⚠️ 雾海灯塔异象笼罩 · 待净化：直达潮汐灯塔海滨镇探索雾海灯塔！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'seaside'
                  ? 'border-cyan-300 bg-cyan-700 text-white'
                  : 'border-cyan-400/85 bg-[#0c2d48] text-cyan-100 hover:bg-cyan-900'
              }`}
            >
              <span>🌊</span>
              <span>潮汐海滨镇</span>
              {lighthouseCleared && <span className="text-[10px] text-amber-300">✓</span>}
              {railwayPurified && (
                <span className="rounded bg-fuchsia-400/25 px-1 py-0.5 text-[9px] text-fuchsia-200 [@media(max-height:480px)]:hidden">
                  ⚡404
                </span>
              )}
            </button>

            <span className="mx-0.5 h-4 w-px shrink-0 bg-[#b48142]/60 [@media(max-height:480px)]:hidden" aria-hidden="true" />

            {/* All 3 Interactive Story Theater Landmarks */}
            <button
              type="button"
              onClick={() => handleGo('school')}
              onMouseEnter={() => setHoveredZone('school')}
              onMouseLeave={() => setHoveredZone(null)}
              title="前往绒谷第一学园，游玩《重启高三 · 绒毛状元反杀录》剧情演绎副本！"
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'school'
                  ? 'border-sky-300 bg-sky-700 text-white'
                  : 'border-sky-400/85 bg-[#0f2547] text-sky-100 hover:bg-sky-900'
              }`}
            >
              <span>🏫</span>
              <span>绒谷学园</span>
              {gaokaoCleared && <span className="text-[10px] text-emerald-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('zhaosheng')}
              onMouseEnter={() => setHoveredZone('zhaosheng')}
              onMouseLeave={() => setHoveredZone(null)}
              title="前往昭盛绒光集团大楼，游玩《真假千金 · 昭盛股权大翻盘》剧情演绎副本！"
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'zhaosheng'
                  ? 'border-amber-300 bg-amber-700 text-white'
                  : 'border-amber-400/85 bg-[#261645] text-amber-100 hover:bg-[#382166]'
              }`}
            >
              <span>🏢</span>
              <span>昭盛大楼</span>
              {zhenjiaCleared && <span className="text-[10px] text-emerald-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('fortress')}
              onMouseEnter={() => setHoveredZone('fortress')}
              onMouseLeave={() => setHoveredZone(null)}
              title="前往雾岭三层老宅堡垒，游玩《末世重生 · 雾岭安全屋》剧情演绎副本！"
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                currentZone === 'fortress'
                  ? 'border-emerald-300 bg-emerald-700 text-white'
                  : 'border-emerald-400/85 bg-[#0d2b2a] text-emerald-100 hover:bg-emerald-900'
              }`}
            >
              <span>🏚️</span>
              <span>雾岭老宅</span>
              {moshiCleared && <span className="text-[10px] text-amber-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('aurora')}
              onMouseEnter={() => setHoveredZone('aurora')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                snowstormCleared
                  ? '✨ 已净化 · 雪松暖庄已净化！前往极光雪松镇赏极光、喝热可可！'
                  : '⚠️ 异象笼罩 · 待净化：前往极光雪松镇探索《暴风雪山庄》推理副本！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                playerInAurora
                  ? 'border-sky-200 bg-sky-600 text-white'
                  : 'border-sky-400/85 bg-[#0c2340] text-sky-100 hover:bg-sky-900'
              }`}
            >
              <span>❄️</span>
              <span>极光雪镇</span>
              {snowstormCleared && <span className="text-[10px] text-amber-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('maple_town')}
              onMouseEnter={() => setHoveredZone('maple_town')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                mapleParadeCleared
                  ? '✨ 已净化 · 赤枫鸟居已净化！前往赤枫古镇赏红枫拱桥与天灯！'
                  : '⚠️ 异象笼罩 · 待净化：前往赤枫古镇探索《赤枫百鬼夜行》守则副本！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                playerInMaple
                  ? 'border-orange-200 bg-orange-600 text-white'
                  : 'border-orange-400/85 bg-[#3b150c] text-orange-100 hover:bg-orange-900'
              }`}
            >
              <span>🍁</span>
              <span>赤枫古镇</span>
              {mapleParadeCleared && <span className="text-[10px] text-amber-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('zoo_plaza')}
              onMouseEnter={() => setHoveredZone('zoo_plaza')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                midnightZooCleared
                  ? '✨ 已净化 · 404星海动物园已开放！漫步晴朗焕新的星海动物园正门！'
                  : '⚠️ 异象笼罩 · 待净化：前往 404 午夜动物园广场，探索守则怪谈漫游！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                playerInZoo
                  ? 'border-indigo-200 bg-indigo-600 text-white'
                  : 'border-indigo-400/85 bg-[#151438] text-indigo-100 hover:bg-indigo-900'
              }`}
            >
              <span>🦁</span>
              <span>404动物园</span>
              {midnightZooCleared && <span className="text-[10px] text-amber-300">✓</span>}
            </button>

            <button
              type="button"
              onClick={() => handleGo('coral_island')}
              onMouseEnter={() => setHoveredZone('coral_island')}
              onMouseLeave={() => setHoveredZone(null)}
              title={
                ghostShipCleared
                  ? '✨ 已净化 · 星潮黄金帆船已复航！登岛珊瑚珍珠岛赏荧光夜潮！'
                  : '⚠️ 异象笼罩 · 待净化：登岛珊瑚珍珠岛，探索《星潮幽灵船》怪谈！'
              }
              className={`inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-black whitespace-nowrap shadow-xs transition sm:min-h-0 sm:text-xs [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                playerInCoral
                  ? 'border-teal-200 bg-teal-600 text-white'
                  : 'border-teal-400/85 bg-[#082f3a] text-teal-100 hover:bg-teal-900'
              }`}
            >
              <span>🏝️</span>
              <span>珊瑚珍珠岛</span>
              {ghostShipCleared && <span className="text-[10px] text-amber-300">✓</span>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
