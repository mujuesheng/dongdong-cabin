import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { resolvePublicAssetUrl } from '../lib/publicAssetUrl';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import { loadGameSettings } from '../lib/gameSettings';
import {
  getLivingWorldSnapshot,
  type LivingSkyMode,
  type LivingWorldSnapshot,
} from '../lib/livingNpcSchedule';
import { isRailwayUnlocked } from '../lib/anomalyTrainData';
import { isSnowstormManorCleared } from '../lib/snowstormManorScript';
import { isMapleParadeCleared } from '../lib/mapleParadeScript';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import { isGhostShipCleared } from '../lib/ghostShipScript';
import { isLighthouseMysteryCleared } from '../lib/lighthouseStoryScript';
import { isCloudObservatoryCleared } from '../lib/cloudObservatoryScript';
import { isAmberMuseumCleared } from '../lib/amberMuseumScript';
import { isMidnightCinemaCleared } from '../lib/midnightCinemaScript';
import { isHoneyMillCleared } from '../lib/honeyMillScript';
import { loadStoryTheaterSave } from '../lib/storyTheaterTypes';
import {
  getCurrentActiveStoryNode,
  getStoryNodeStatus,
  getWorldZoneLockInfo,
  getZoneRegionId,
  isStoryRegionUnlocked,
  loadMainStoryState,
  MAIN_STORY_CHANGED_EVENT,
} from '../lib/mainStoryScript';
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
  SeasideFishingPierIcon,
  SeasideLighthouseIcon,
  SeasideOtterCafeIcon,
  SeasideStationIcon,
  SeasideTidePoolIcon,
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
  skyMode?: LivingSkyMode;
  onSelectZone: (zone: WorldZone) => void;
  onOpenArcade?: () => void;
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

interface NpcRadarEntry {
  id: string;
  name: string;
  color: string;
  zone: WorldZone;
  venue?: string;
  status: string;
}

type OuterExploreKey = 'seaside' | 'coral' | 'maple' | 'aurora' | 'school' | 'zhaosheng' | 'fortress';

interface OuterExploreStatus {
  done: number;
  total: number;
  complete: boolean;
}

const DONGDONG_RADAR_ZONES: readonly WorldZone[] = [
  'living',
  'loft',
  'sunroom',
  'arcade',
  'yard',
  'pond',
  'farm',
  'station',
  'hotspring',
  'market',
];

function resolveMapSkyMode(): LivingSkyMode {
  try {
    if (!loadGameSettings().autoRealTimeSky) return 'day';
  } catch {
    // fallback to clock-derived sky mode
  }
  const hour = new Date().getHours();
  if (hour >= 6 && hour <= 16) return 'day';
  if (hour >= 17 && hour <= 19) return 'sunset';
  return 'night';
}

function buildNpcRadarByZone(snapshot: LivingWorldSnapshot): Record<string, NpcRadarEntry[]> {
  const byZone: Record<string, NpcRadarEntry[]> = {};
  const add = (zone: WorldZone, entry: Omit<NpcRadarEntry, 'zone'>) => {
    if (!byZone[zone]) byZone[zone] = [];
    byZone[zone].push({ ...entry, zone });
  };

  // 1. 东东 & 脆脆鲨 (inseparable pair across cabin rooms, town outdoors & Windwhisper Tavern)
  const resolveCuiZone = (
    loc: LivingWorldSnapshot['cuicuishaLocation']
  ): { zone: WorldZone; venue?: string } => {
    if (loc === 'cabin_living') return { zone: 'living' };
    if (loc === 'cabin_loft') return { zone: 'loft' };
    if (loc === 'cabin_sunroom') return { zone: 'sunroom' };
    if (loc === 'tavern_bar') return { zone: 'market', venue: '风语酒馆' };
    return { zone: loc };
  };
  const cuiSpot = resolveCuiZone(snapshot.cuicuishaLocation);
  add(cuiSpot.zone, {
    id: 'dongdong',
    name: '东东',
    color: '#f59e0b',
    venue: cuiSpot.venue,
    status: snapshot.dongdongStatusLabel,
  });
  add(cuiSpot.zone, {
    id: 'cuicuisha',
    name: '脆脆鲨',
    color: '#38bdf8',
    venue: cuiSpot.venue,
    status: snapshot.cuicuishaStatusLabel,
  });

  // 2. 凌巽 (Windwhisper Tavern bar/board -> Night Market, or scenic wilds)
  const lxZone: WorldZone =
    snapshot.lingxunLocation === 'tavern_bar' || snapshot.lingxunLocation === 'tavern_board'
      ? 'market'
      : snapshot.lingxunLocation;
  const lxInTavern =
    snapshot.lingxunLocation === 'tavern_bar' || snapshot.lingxunLocation === 'tavern_board';
  add(lxZone, {
    id: 'lingxun',
    name: '凌巽',
    color: '#22d3ee',
    venue: lxInTavern ? '风语酒馆' : undefined,
    status: snapshot.lingxunStatusLabel,
  });

  // 3. 溟溯 (Ramen Shop -> Night Market, or town stroll)
  const msZone: WorldZone =
    snapshot.mingsuLocation === 'ramen_shop' ? 'market' : snapshot.mingsuLocation;
  add(msZone, {
    id: 'mingsu',
    name: '溟溯',
    color: '#facc15',
    venue: snapshot.mingsuLocation === 'ramen_shop' ? '拉面馆' : undefined,
    status: snapshot.mingsuStatusLabel,
  });

  // 4. 萧羽 (Aurora Snow Town, Windwhisper Tavern, or town outdoors)
  const xyZone: WorldZone =
    snapshot.xiaoyuLocation === 'aurora_town'
      ? 'aurora'
      : snapshot.xiaoyuLocation === 'tavern_bar'
        ? 'market'
        : snapshot.xiaoyuLocation;
  add(xyZone, {
    id: 'xiaoyu',
    name: '萧羽',
    color: '#7dd3fc',
    venue: snapshot.xiaoyuLocation === 'tavern_bar' ? '风语酒馆' : undefined,
    status: snapshot.xiaoyuStatusLabel,
  });

  // 5. 拉面 & RF崔铭哲 (Night Market shopkeepers who also pop into Windwhisper Tavern)
  const ramianInTavern = snapshot.absentInteriorNpcs.has('npc_ramian');
  add('market', {
    id: 'ramian',
    name: '拉面',
    color: '#60a5fa',
    venue: ramianInTavern ? '风语酒馆' : '拉面馆',
    status: ramianInTavern ? '拉面正在风语酒馆小酌' : '拉面正在福瑞夜市拉面馆掌勺',
  });
  const rfInTavern = snapshot.absentInteriorNpcs.has('npc_rf_cui');
  add('market', {
    id: 'rf_cui',
    name: 'RF崔铭哲',
    color: '#a78bfa',
    venue: rfInTavern ? '风语酒馆' : '星弦魔法铺',
    status: rfInTavern ? 'RF崔铭哲正在风语酒馆小酌' : 'RF崔铭哲正在星弦魔法铺弹唱',
  });

  return byZone;
}

function getFriendsForMapNode(
  nodeId: string,
  byZone: Record<string, NpcRadarEntry[]>,
  fallbackZone?: WorldZone
): NpcRadarEntry[] {
  const effectiveId = nodeId === 'dongdong_default' && fallbackZone ? fallbackZone : nodeId;
  if (
    effectiveId === 'town_dongdong' ||
    effectiveId === 'city_fluffbay' ||
    effectiveId === 'prov_emerald'
  ) {
    const seen = new Set<string>();
    const list: NpcRadarEntry[] = [];
    for (const z of DONGDONG_RADAR_ZONES) {
      for (const f of byZone[z] ?? []) {
        if (!seen.has(f.id)) {
          seen.add(f.id);
          list.push(f);
        }
      }
    }
    return list;
  }
  if (
    effectiveId === 'aurora' ||
    effectiveId === 'snowstorm_manor' ||
    effectiveId === 'cloud_observatory' ||
    effectiveId === 'town_aurora' ||
    effectiveId === 'city_frostcrown' ||
    effectiveId === 'prov_aurora'
  ) {
    return byZone['aurora'] ?? [];
  }
  return byZone[effectiveId] ?? [];
}

function formatCompactFriendPill(friends: readonly NpcRadarEntry[], ultraCompact = false): string {
  if (friends.length === 0) return '';
  if (friends.length === 1) return friends[0].name;
  if (ultraCompact) return `${friends[0].name}+${friends.length - 1}`;
  if (friends.length === 2 && friends[0].name.length + friends[1].name.length <= 5) {
    return `${friends[0].name}·${friends[1].name}`;
  }
  return `${friends[0].name}等${friends.length}人`;
}

function countUniqueNonEmptyStrings(value: unknown): number {
  if (!Array.isArray(value)) return 0;
  return new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0)).size;
}

function readSingleExploreStore(
  storageKey: string,
  primaryField: 'discoveredIds' | 'visited',
  total: number
): OuterExploreStatus {
  if (typeof window === 'undefined') {
    return { done: 0, total, complete: false };
  }
  try {
    if (!window.localStorage) {
      return { done: 0, total, complete: false };
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { done: 0, total, complete: false };
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    const rawList = parsed?.[primaryField] ?? parsed?.discoveredIds ?? parsed?.visited;
    const done = Math.min(total, countUniqueNonEmptyStrings(rawList));
    return { done, total, complete: done >= total };
  } catch {
    return { done: 0, total, complete: false };
  }
}

function readOuterExploreTelemetry(): Record<OuterExploreKey, OuterExploreStatus> {
  const seaside = readSingleExploreStore('dongdong_outer_explore_seaside_v1', 'discoveredIds', 7);
  const coral = readSingleExploreStore('dongdong_outer_explore_coral_v1', 'discoveredIds', 7);
  const maple = readSingleExploreStore('dongdong_outer_explore_maple_v1', 'visited', 6);
  const aurora = readSingleExploreStore('dongdong_outer_explore_aurora_v1', 'visited', 7);

  let school: OuterExploreStatus = { done: 0, total: 5, complete: false };
  let zhaosheng: OuterExploreStatus = { done: 0, total: 5, complete: false };
  let fortress: OuterExploreStatus = { done: 0, total: 5, complete: false };

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage?.getItem('dongdong_outer_explore_hub_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<
          string,
          { visited?: unknown; discoveredIds?: unknown } | undefined
        > | null;
        const readHubZone = (k: 'school' | 'zhaosheng' | 'fortress'): OuterExploreStatus => {
          const entry = parsed?.[k];
          const done = Math.min(5, countUniqueNonEmptyStrings(entry?.visited ?? entry?.discoveredIds));
          return { done, total: 5, complete: done >= 5 };
        };
        school = readHubZone('school');
        zhaosheng = readHubZone('zhaosheng');
        fortress = readHubZone('fortress');
      }
    } catch {
      // ignore corrupted hub explore storage
    }
  }

  return { seaside, coral, maple, aurora, school, zhaosheng, fortress };
}

function resolveOuterExploreKey(nodeId: string): OuterExploreKey | null {
  switch (nodeId) {
    case 'seaside':
    case 'town_seaside':
    case 'seaside_default':
    case 'coast_station':
    case 'tide_cove':
    case 'otter_cafe':
    case 'fishing_pier':
    case 'lighthouse':
    case 'amber_museum':
      return 'seaside';
    case 'coral_island':
    case 'prov_coral':
    case 'sign_coral':
      return 'coral';
    case 'maple_town':
    case 'prov_maple':
    case 'sign_maple':
      return 'maple';
    case 'aurora':
    case 'cloud_observatory':
    case 'town_aurora':
    case 'prov_aurora':
    case 'city_frostcrown':
      return 'aurora';
    case 'school':
    case 'town_maple':
      return 'school';
    case 'zhaosheng':
    case 'town_zhaosheng':
      return 'zhaosheng';
    case 'fortress':
    case 'town_spruce':
      return 'fortress';
    default:
      return null;
  }
}

interface PinDef {
  id: WorldZone;
  label: string;
  x: number;
  y: number;
  badgeColor: string;
}

// 1:1 calibrated directly onto ui_map_dongdong_hd.webp (900x470)
const OUTDOOR_PINS: PinDef[] = [
  { id: 'farm', label: '像素农场', x: 168, y: 198, badgeColor: '#d97706' },
  { id: 'pond', label: '绒溪鱼塘', x: 156, y: 366, badgeColor: '#0284c7' },
  { id: 'yard', label: '小屋庭院', x: 462, y: 294, badgeColor: '#16a34a' },
  { id: 'station', label: '森林车站', x: 686, y: 196, badgeColor: '#2563eb' },
  { id: 'hotspring', label: '樱花温泉', x: 782, y: 296, badgeColor: '#db2777' },
  { id: 'market', label: '福瑞夜市', x: 736, y: 408, badgeColor: '#dc2626' },
];

// Compact 2x2 Cabin Interior Room Dock nestled in the open sunlit meadow below the cabin
const INDOOR_PINS: PinDef[] = [
  { id: 'living', label: '一楼客厅', x: 362, y: 394, badgeColor: '#b45309' },
  { id: 'loft', label: '二楼阁楼', x: 528, y: 394, badgeColor: '#7c3aed' },
  { id: 'sunroom', label: '星穹展馆', x: 362, y: 432, badgeColor: '#4f46e5' },
  { id: 'arcade', label: '像素游艺厅', x: 528, y: 432, badgeColor: '#e11d48' },
];

const SEASON_TINT_OVERLAY: Readonly<Record<TownSeason, { tint: string; opacity: number; accent: string }>> = {
  spring: { tint: '#fdf2f8', opacity: 0.08, accent: '#f472b6' },
  summer: { tint: '#fefce8', opacity: 0.05, accent: '#facc15' },
  autumn: { tint: '#f59e0b', opacity: 0.16, accent: '#ea580c' },
  winter: { tint: '#bae6fd', opacity: 0.24, accent: '#38bdf8' },
};

const TOWN_DISPLAY_NAME = EDITION.isPureGame ? '福瑞小镇' : '东东绒谷小镇';
const VALLEY_DISPLAY_NAME = EDITION.isPureGame ? '福瑞绒谷' : '东东绒谷';
const CABIN_DOCK_TITLE = EDITION.isPureGame ? '福瑞小屋 · 室内四厅' : '东东的小屋 · 室内四厅';

function getWorldZoneDesc(zone: (typeof WORLD_ZONES)[number]): string {
  if (!EDITION.isPureGame) return zone.desc;
  if (zone.id === 'yard') return '福瑞小镇木屋正门与信箱';
  if (zone.id === 'living') return '百变家具主题、图鉴书架与神秘宝箱';
  if (zone.id === 'arcade') {
    return '可漫步实体像素游艺厅：多台微缩街机、赛车座舱、弹珠台、酒馆牌桌与桌游雅座，点击即玩全部内置游戏！';
  }
  return zone.desc;
}

function getFooterPixelIcon(
  info: InspectedNode,
  mapLevel: MapLevel,
  selectedTown: TownId
): PixelUiIconName {
  if (info.badgeTone === 'locked') return 'lock';
  if (info.id === 'cloud_observatory') return 'star';
  if (info.id === 'amber_museum') return 'warning';
  if (info.id === 'midnight_cinema') return 'sparkle';
  if (info.id === 'honey_mill') return 'honey';
  if (info.badgeTone === 'purified') return 'sparkle';
  if (info.badgeTone === 'mystery') return 'warning';
  if (info.id === 'arcade') return 'arcade';
  if (info.id === 'living' || info.id === 'loft' || info.id === 'sunroom' || info.id === 'yard') return 'door';
  if (info.id === 'train' || info.id === 'k404_status' || info.id === 'coast_station') return 'compass';
  if (info.id === 'lighthouse') return 'star';
  if (info.id === 'otter_cafe') return 'honey';
  if (info.id === 'zoo_plaza' || info.id === 'sign_zoo') return 'paw';
  if (info.id === 'prov_aurora' || info.id === 'city_frostcrown' || info.id === 'town_aurora' || info.id === 'aurora') return 'winter';
  if (info.id === 'prov_maple' || info.id === 'town_maple' || info.id === 'sign_maple' || info.id === 'maple_town') return 'autumn';
  if (info.id === 'prov_coral' || info.id === 'sign_coral' || info.id === 'coral_island' || info.id === 'town_seaside' || selectedTown === 'seaside') return 'rain';
  if (mapLevel === 'country') return 'map';
  if (mapLevel === 'city') return 'hall';
  if (mapLevel === 'towns') return 'compass';
  return 'paw';
}

/* ============================================================================
 * SEASIDE TOWN INTERIOR LANDMARK METADATA
 * ========================================================================== */
interface SeasideLandmarkMeta {
  id: 'coast_station' | 'tide_cove' | 'otter_cafe' | 'fishing_pier' | 'lighthouse' | 'amber_museum';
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
    emoji: '◆',
    label: '潮汐海滨车站',
    x: 152,
    y: 162,
    badgeColor: '#0284c7',
    desc: `连接${VALLEY_DISPLAY_NAME}与蔚蓝海岸的终点站台，点击可乘列车返回【森林车站】！`,
    targetZone: 'station',
    tag: '返程车站',
  },
  {
    id: 'tide_cove',
    emoji: '◆',
    label: '潮汐赶海滩',
    x: 294,
    y: 318,
    badgeColor: '#0ea5e9',
    desc: '退潮后露出的 3 座晶莹潮汐池，藏着珊瑚海星、寄居蟹、珍珠贝与漂流宝藏！',
    targetZone: 'seaside',
  },
  {
    id: 'otter_cafe',
    emoji: '◆',
    label: '海獭阿浪小馆',
    x: 448,
    y: 152,
    badgeColor: '#d97706',
    desc: '海獭主厨阿浪经营的木栈道海景咖啡馆，供应海盐焦糖拿铁与现烤海鲜浓汤！',
    targetZone: 'seaside',
  },
  {
    id: 'fishing_pier',
    emoji: '◆',
    label: '栈桥深海钓台',
    x: 590,
    y: 320,
    badgeColor: '#2563eb',
    desc: '伸入深海的百年原木钓台，可甩竿钓起银旗鱼、星光水母与深海宝箱！',
    targetZone: 'seaside',
  },
  {
    id: 'lighthouse',
    emoji: '◆',
    label: '星穹古灯塔',
    x: 760,
    y: 186,
    badgeColor: '#dc2626',
    desc: '矗立在海岬悬崖的红白条纹灯塔，夜晚旋转的金色光束指引远航船只与星辰！',
    targetZone: 'seaside',
  },
  {
    id: 'amber_museum',
    emoji: '◆',
    label: '第0号展厅·琥珀月台',
    x: 712,
    y: 338,
    badgeColor: '#a855f7',
    desc: '潮汐海滨车站南侧海滨长廊下的 SUB-0 地下晶洞展厅入口，前往海滨镇即可步入探查紫晶手电与琥珀回声之谜！',
    targetZone: 'seaside',
  },
];

/* ============================================================================
 * CRISP 16-BIT PIXEL PADLOCK SVG EMBLEM (ZERO RAW OS EMOJIS)
 * ========================================================================== */
function SvgPixelLock({ x = 0, y = 0, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} pointerEvents="none" aria-hidden="true">
      {/* Shackle */}
      <rect x={-3} y={-6} width={6} height={1.5} fill="#e2e8f0" />
      <rect x={-3.5} y={-5} width={1.5} height={3.5} fill="#cbd5e1" />
      <rect x={2} y={-5} width={1.5} height={3.5} fill="#cbd5e1" />
      {/* Lock body */}
      <rect x={-4.5} y={-2} width={9} height={7} fill="#0f172a" />
      <rect x={-3.5} y={-1} width={7} height={5} fill="#f59e0b" />
      <rect x={-3.5} y={-1} width={7} height={1.2} fill="#fef08a" />
      {/* Keyhole */}
      <rect x={-0.9} y={0.5} width={1.8} height={2.6} fill="#1e293b" />
    </g>
  );
}

const LOCKED_ZONE_DISPLAY_NAMES: Partial<Record<WorldZone, string>> = {
  seaside: '潮汐灯塔海滨镇',
  seaside_cafe: '潮汐灯塔海滨镇',
  lighthouse_interior: '潮汐灯塔海滨镇',
  lighthouse_mystery: '潮汐灯塔海滨镇',
  amber_museum: '潮汐灯塔海滨镇',
  coral_island: '珊瑚珍珠岛',
  ghost_ship: '珊瑚珍珠岛',
  maple_town: '赤枫古镇',
  maple_parade: '赤枫古镇',
  aurora: '极光雪松镇',
  snowstorm_manor: '极光雪松镇',
  cloud_observatory: '极光雪松镇',
  zoo_plaza: '404 星海动物园',
  midnight_zoo: '404 星海动物园',
};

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
  isFocused,
  isOpen,
  accentColor,
  width = 138,
  friends,
  exploreStatus,
}: {
  x: number;
  y: number;
  title: string;
  sub: string;
  isCurrent?: boolean;
  isHovered?: boolean;
  isFocused?: boolean;
  isOpen?: boolean;
  accentColor: string;
  width?: number;
  friends?: readonly NpcRadarEntry[];
  exploreStatus?: OuterExploreStatus;
}) {
  const h = 36;
  const friendList = friends ?? [];
  const friendLabel = formatCompactFriendPill(friendList, true);
  const friendDots = friendList.slice(0, 3);
  const friendPillW = friendList.length > 0
    ? Math.min(width - 6, Math.max(54, friendDots.length * 6.5 + friendLabel.length * 7.8 + 18))
    : 0;
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Crisp 16-bit Pixel Drop Shadow */}
      <rect x={-width / 2 + 2.5} y={-h / 2 + 3} width={width} height={h} rx={0} fill="#1c1108" opacity={0.48} />
      {/* Hover halo */}
      {isHovered && (
        <rect
          x={-width / 2 - 3}
          y={-h / 2 - 3}
          width={width + 6}
          height={h + 6}
          rx={0}
          fill="#fde047"
          opacity={0.48}
        />
      )}
      {/* Unconditional crisp keyboard focus halo (visible even when isCurrent is true) */}
      {isFocused && (
        <rect
          x={-width / 2 - 5}
          y={-h / 2 - 5}
          width={width + 10}
          height={h + 10}
          rx={0}
          fill="none"
          stroke="#facc15"
          strokeWidth={2.6}
          pointerEvents="none"
        />
      )}
      {/* Parchment / slate pixel plaque */}
      <rect
        x={-width / 2}
        y={-h / 2}
        width={width}
        height={h}
        rx={0}
        fill={isCurrent ? '#fef08a' : isOpen ? '#fffdf4' : '#f1f5f9'}
        stroke={isCurrent ? '#dc2626' : isHovered ? '#b45309' : isOpen ? '#3b200e' : '#334155'}
        strokeWidth={isCurrent ? 2.4 : 2}
      />
      <rect
        x={-width / 2 + 2.5}
        y={-h / 2 + 2.5}
        width={width - 5}
        height={h - 5}
        rx={0}
        fill="none"
        stroke={isCurrent ? '#f59e0b' : isOpen ? '#d4a056' : '#94a3b8'}
        strokeWidth={1.1}
      />
      {/* Square pixel biome rivets */}
      <rect x={-width / 2 + 6.5} y={-2.5} width={5} height={5} fill={accentColor} stroke="#1c1108" strokeWidth={0.8} />
      <rect x={width / 2 - 11.5} y={-2.5} width={5} height={5} fill={accentColor} stroke="#1c1108" strokeWidth={0.8} opacity={0.75} />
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
      {/* Crisp Locked Corner Pip when region is fog-locked */}
      {!isOpen && (
        <g transform={`translate(${width / 2 - 11}, ${-h / 2 - 1})`} pointerEvents="none">
          <rect x={-10} y={-7.5} width={20} height={15} rx={0} fill="#1e293b" stroke="#cbd5e1" strokeWidth={1.1} />
          <SvgPixelLock x={0} y={0.5} scale={0.9} />
        </g>
      )}
      {/* Subtle Outer-World Exploration Star Corner Pip */}
      {isOpen && exploreStatus && exploreStatus.complete && (
        <g transform={`translate(${width / 2 - 17}, ${-h / 2 - 1})`} pointerEvents="none">
          <rect x={-16} y={-6.5} width={32} height={13} rx={0} fill="#f59e0b" stroke="#2b1507" strokeWidth={1.1} />
          <text
            x={0}
            y={2.8}
            textAnchor="middle"
            fontSize="7.8"
            fontWeight="900"
            fill="#2b1507"
            style={{ userSelect: 'none' }}
          >
            ★圆满
          </text>
        </g>
      )}
      {/* Subtle Live Friend Presence Mini-Pill below Plaque */}
      {friendList.length > 0 && (
        <g transform={`translate(0, ${h / 2 + 8})`} pointerEvents="none">
          <rect
            x={-friendPillW / 2 + 1.5}
            y={-5.5}
            width={friendPillW}
            height={14}
            rx={0}
            fill="#0f0905"
            opacity={0.45}
          />
          <rect
            x={-friendPillW / 2}
            y={-7}
            width={friendPillW}
            height={14}
            rx={0}
            fill="#1e120a"
            stroke="#f59e0b"
            strokeWidth={1.1}
          />
          {friendDots.map((f, idx) => (
            <rect
              key={f.id}
              x={-friendPillW / 2 + 5 + idx * 6}
              y={-2}
              width={4}
              height={4}
              fill={f.color}
            />
          ))}
          <text
            x={-friendPillW / 2 + 7 + friendDots.length * 6}
            y={2.8}
            textAnchor="start"
            fontSize="8.1"
            fontWeight="900"
            fill="#fef3c7"
            style={{ userSelect: 'none' }}
          >
            {friendLabel}
          </text>
        </g>
      )}
    </g>
  );
}

const MAP_BG_PRELOAD_SRCS = [
  resolvePublicAssetUrl('ui/hd/ui_map_dongdong_hd.webp'),
  resolvePublicAssetUrl('ui/hd/ui_map_seaside_hd.webp'),
  resolvePublicAssetUrl('ui/hd/ui_map_towns_hd.webp'),
  resolvePublicAssetUrl('ui/hd/ui_map_city_hd.webp'),
  resolvePublicAssetUrl('ui/hd/ui_map_country_hd.webp'),
] as const;

const PRELOADED_MAP_IMAGES = new Map<string, HTMLImageElement>();

function preloadMapBgImages(): void {
  if (typeof window === 'undefined') return;
  for (const src of MAP_BG_PRELOAD_SRCS) {
    if (PRELOADED_MAP_IMAGES.has(src)) continue;
    const img = new Image();
    img.decoding = 'sync';
    img.onerror = () => {
      PRELOADED_MAP_IMAGES.delete(src);
    };
    img.src = src;
    PRELOADED_MAP_IMAGES.set(src, img);
  }
}

function resolveInitialMapView(currentZone: WorldZone): {
  level: MapLevel;
  town: TownId;
} {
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
    currentZone === 'cloud_observatory' ||
    currentZone === 'zoo_plaza' ||
    currentZone === 'midnight_zoo';
  const isSeasideZone =
    currentZone === 'seaside' ||
    currentZone === 'seaside_cafe' ||
    currentZone === 'lighthouse_interior' ||
    currentZone === 'lighthouse_mystery' ||
    currentZone === 'amber_museum';
  const initialStory = loadMainStoryState();
  const initialSeasideOpen = isStoryRegionUnlocked('seaside', initialStory);
  return {
    level: isCountryLevelZone ? 'country' : isTownsLevelZone ? 'towns' : 'town_interior',
    town: isSeasideZone && initialSeasideOpen ? 'seaside' : 'dongdong',
  };
}

function suppressTrailingActivationKeyUp(key: string, code: string) {
  if (typeof window === 'undefined') return;
  const onKeyUp = (ev: KeyboardEvent) => {
    if (ev.key === key || (code && ev.code === code)) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      cleanup();
    }
  };
  const cleanup = () => {
    window.removeEventListener('keyup', onKeyUp, true);
    window.clearTimeout(timer);
  };
  const timer = window.setTimeout(cleanup, 350);
  window.addEventListener('keyup', onKeyUp, true);
}

function handleSvgNodeKeyDown(
  e: ReactKeyboardEvent<SVGGElement>,
  onActivate: () => void
) {
  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space') {
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    suppressTrailingActivationKeyUp(e.key, e.code);
    onActivate();
  }
}

function resolveActiveMapPinX(
  mapLevel: MapLevel,
  effectiveInteriorTown: TownId,
  currentZone: WorldZone
): number | null {
  if (mapLevel === 'town_interior') {
    if (effectiveInteriorTown === 'seaside') {
      if (currentZone === 'amber_museum') return 712;
      if (currentZone === 'seaside_cafe') return 424;
      if (currentZone === 'lighthouse_interior' || currentZone === 'lighthouse_mystery') return 748;
      if (currentZone === 'seaside') return 218;
      return null;
    }
    if (currentZone === 'honey_mill') return 168;
    if (currentZone === 'midnight_cinema') return 666;
    const normalizedZone: WorldZone =
      currentZone === 'barn' || currentZone === 'windmill'
        ? 'farm'
        : currentZone === 'ramen_interior' ||
            currentZone === 'magic_shop_interior' ||
            currentZone === 'tavern_interior'
          ? 'market'
          : currentZone;
    if (
      normalizedZone === 'living' ||
      normalizedZone === 'loft' ||
      normalizedZone === 'sunroom' ||
      normalizedZone === 'arcade' ||
      normalizedZone === 'yard'
    ) {
      return 445;
    }
    const matchedPin =
      OUTDOOR_PINS.find((pin) => pin.id === normalizedZone) ??
      INDOOR_PINS.find((pin) => pin.id === normalizedZone);
    return matchedPin ? matchedPin.x : null;
  }
  if (mapLevel === 'towns') {
    if (
      currentZone === 'seaside' ||
      currentZone === 'seaside_cafe' ||
      currentZone === 'lighthouse_interior' ||
      currentZone === 'lighthouse_mystery' ||
      currentZone === 'amber_museum'
    ) {
      return 712;
    }
    if (currentZone === 'cloud_observatory') return 488;
    if (currentZone === 'train') return 476;
    if (currentZone === 'fortress' || currentZone === 'fortress_interior') return 132;
    if (currentZone === 'school' || currentZone === 'school_interior') return 160;
    if (currentZone === 'zhaosheng' || currentZone === 'zhaosheng_interior') return 552;
    if (currentZone === 'aurora' || currentZone === 'snowstorm_manor') return 348;
    if (currentZone === 'zoo_plaza' || currentZone === 'midnight_zoo') return 744;
    if (currentZone === 'coral_island' || currentZone === 'ghost_ship') return 806;
    if (currentZone === 'maple_town' || currentZone === 'maple_parade') return 806;
    return 320;
  }
  if (mapLevel === 'city') {
    if (
      currentZone === 'aurora' ||
      currentZone === 'snowstorm_manor' ||
      currentZone === 'cloud_observatory'
    ) {
      return 236;
    }
    return 505;
  }
  if (mapLevel === 'country') {
    if (
      currentZone === 'aurora' ||
      currentZone === 'snowstorm_manor' ||
      currentZone === 'cloud_observatory'
    ) {
      return 212;
    }
    if (currentZone === 'maple_town' || currentZone === 'maple_parade') return 648;
    if (currentZone === 'coral_island' || currentZone === 'ghost_ship') return 716;
    return 410;
  }
  return null;
}

export function WorldMapModal({
  open,
  currentZone,
  skyMode,
  onSelectZone,
  onOpenArcade,
  onClose,
}: WorldMapModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const mapBgImgRef = useRef<HTMLImageElement>(null);
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const [panState, setPanState] = useState<{ canPanLeft: boolean; canPanRight: boolean }>({
    canPanLeft: false,
    canPanRight: false,
  });
  const hoverIntentTimerRef = useRef<number | null>(null);
  const clearHoverIntentTimer = () => {
    if (hoverIntentTimerRef.current !== null) {
      window.clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
  };
  const [mapLevel, setMapLevel] = useState<MapLevel>(() => resolveInitialMapView(currentZone).level);
  const [selectedTown, setSelectedTown] = useState<TownId>(() => resolveInitialMapView(currentZone).town);
  const [hoveredZone, setHoveredZone] = useState<WorldZone | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedPinId, setFocusedPinId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [inspectedNode, setInspectedNode] = useState<InspectedNode | null>(null);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [storyVersion, setStoryVersion] = useState(0);
  const [radarTick, setRadarTick] = useState(0);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [focusedRegionCrumb, setFocusedRegionCrumb] = useState<{
    label: string;
    locked: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (ev?: MediaQueryListEvent) => {
      setReducedMotion(ev ? ev.matches : mq.matches);
    };
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(sync);
      return () => mq.removeListener(sync);
    }
    return undefined;
  }, []);

  // Clear any pending hover-intent timer on unmount
  useEffect(() => {
    return () => {
      clearHoverIntentTimer();
    };
  }, []);

  // Always reset backdropDownRef when modal open state changes
  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Always reset to smallest level (current town's interior, or towns map when inside a story landmark/aurora) whenever opened!
  useEffect(() => {
    if (!open) {
      clearHoverIntentTimer();
      return;
    }
    clearHoverIntentTimer();
    const initialView = resolveInitialMapView(currentZone);
    setMapLevel(initialView.level);
    setSelectedTown(initialView.town);
    setInspectedNode(null);
    setHoveredZone(null);
    setHoveredNodeId(null);
    setFocusedPinId(null);
    setSeason(loadTownSeason());
    setStoryVersion((v) => v + 1);
    setLockNotice(null);
    setFocusedRegionCrumb(null);
    setRadarTick((t) => t + 1);
    preloadMapBgImages();
    const sync = () => setSeason(loadTownSeason());
    const syncStory = () => setStoryVersion((v) => v + 1);
    const syncRadar = () => setRadarTick((t) => t + 1);
    const syncStorage = () => {
      setSeason(loadTownSeason());
      setStoryVersion((v) => v + 1);
      setRadarTick((t) => t + 1);
    };
    const handleSaveSlotChanged = () => {
      clearHoverIntentTimer();
      setInspectedNode(null);
      setLockNotice(null);
      setFocusedRegionCrumb(null);
      syncStorage();
    };
    const storySyncEvents = [
      MAIN_STORY_CHANGED_EVENT,
      'dongdong:story-theater-changed',
      'dongdong:achievement-check',
      'dongdong:lighthouse-mystery-changed',
      'dongdong:ghost-ship-changed',
      'dongdong:maple-parade-changed',
      'dongdong:snowstorm-manor-changed',
      'dongdong:midnight-zoo-changed',
      'dongdong:anomaly-train-changed',
      'dongdong:cloud-observatory-changed',
      'dongdong:amber-museum-changed',
      'dongdong:midnight-cinema-changed',
      'dongdong:honey-mill-changed',
    ] as const;
    const radarTimer = window.setInterval(syncRadar, 20000);
    window.addEventListener('dongdong:season-changed', sync);
    for (const evt of storySyncEvents) {
      window.addEventListener(evt, syncStory);
    }
    window.addEventListener('storage', syncStorage);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.clearInterval(radarTimer);
      window.removeEventListener('dongdong:season-changed', sync);
      for (const evt of storySyncEvents) {
        window.removeEventListener(evt, syncStory);
      }
      window.removeEventListener('storage', syncStorage);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [open, currentZone]);

  const railwayPurified = useMemo(() => {
    void radarTick;
    void storyVersion;
    if (!open) return false;
    return isRailwayUnlocked();
  }, [open, radarTick, storyVersion]);

  const storySave = useMemo(() => {
    void radarTick;
    void storyVersion;
    if (!open) return loadStoryTheaterSave();
    return loadStoryTheaterSave();
  }, [open, radarTick, storyVersion]);

  const gaokaoCleared = storySave.clearedBooks.includes('gaokao');
  const zhenjiaCleared = storySave.clearedBooks.includes('zhenjiaqianjin');
  const moshiCleared = storySave.clearedBooks.includes('moshi');
  const snowstormCleared = open ? isSnowstormManorCleared() : false;
  const mapleParadeCleared = open ? isMapleParadeCleared() : false;
  const midnightZooCleared = open ? isMidnightZooCleared() : false;
  const ghostShipCleared = open ? isGhostShipCleared() : false;
  const lighthouseCleared = open ? isLighthouseMysteryCleared() : false;
  const cloudObservatoryCleared = open ? isCloudObservatoryCleared() : false;
  const amberMuseumCleared = open ? isAmberMuseumCleared() : false;
  const midnightCinemaCleared = open ? isMidnightCinemaCleared() : false;
  const honeyMillCleared = open ? isHoneyMillCleared() : false;
  const mainStoryState = useMemo(() => {
    void radarTick;
    void storyVersion;
    return loadMainStoryState();
  }, [open, radarTick, storyVersion]);

  const npcRadarByZone = useMemo(() => {
    if (!open) return {} as Record<string, NpcRadarEntry[]>;
    void radarTick;
    try {
      const snapshot = getLivingWorldSnapshot(skyMode ?? resolveMapSkyMode());
      return buildNpcRadarByZone(snapshot);
    } catch {
      return {} as Record<string, NpcRadarEntry[]>;
    }
  }, [open, radarTick, skyMode]);

  const outerExploreTelemetry = useMemo(() => {
    void radarTick;
    if (!open) {
      return {
        seaside: { done: 0, total: 7, complete: false },
        coral: { done: 0, total: 7, complete: false },
        maple: { done: 0, total: 6, complete: false },
        aurora: { done: 0, total: 7, complete: false },
        school: { done: 0, total: 5, complete: false },
        zhaosheng: { done: 0, total: 5, complete: false },
        fortress: { done: 0, total: 5, complete: false },
      } as Record<OuterExploreKey, OuterExploreStatus>;
    }
    return readOuterExploreTelemetry();
  }, [open, radarTick]);

  const activeStoryQuickJump = useMemo(() => {
    void currentZone;
    if (!open) return null;
    const active = getCurrentActiveStoryNode(mainStoryState);
    if (!active) return null;
    const status = getStoryNodeStatus(active.id, mainStoryState);
    let targetZone: WorldZone = active.targetZone;
    if (status === 'active_gated' && active.gate.type !== 'none') {
      targetZone = active.gate.targetZone;
    } else {
      const primaryLock = getWorldZoneLockInfo(active.targetZone, mainStoryState);
      if (!primaryLock.unlocked) return null;
    }
    const lockInfo = getWorldZoneLockInfo(targetZone, mainStoryState);
    if (!lockInfo.unlocked) return null;
    const targetZoneMeta = WORLD_ZONES.find((z) => z.id === targetZone);
    return {
      node: active,
      targetZone,
      targetLabel: targetZoneMeta?.name ?? active.locationLabel,
    };
  }, [open, currentZone, mainStoryState]);

  const seasideRegionOpen = isStoryRegionUnlocked('seaside', mainStoryState);
  const coralRegionOpen = isStoryRegionUnlocked('coral', mainStoryState);
  const mapleRegionOpen = isStoryRegionUnlocked('maple', mainStoryState);
  const auroraRegionOpen = isStoryRegionUnlocked('aurora', mainStoryState);
  const zooRegionOpen = isStoryRegionUnlocked('zoo_finale', mainStoryState);

  const effectiveInteriorTown: TownId =
    selectedTown === 'seaside' && seasideRegionOpen ? 'seaside' : 'dongdong';

  const activeMapBgSrc: string = resolvePublicAssetUrl(
    mapLevel === 'country'
      ? 'ui/hd/ui_map_country_hd.webp'
      : mapLevel === 'city'
        ? 'ui/hd/ui_map_city_hd.webp'
        : mapLevel === 'towns'
          ? 'ui/hd/ui_map_towns_hd.webp'
          : effectiveInteriorTown === 'seaside'
            ? 'ui/hd/ui_map_seaside_hd.webp'
            : 'ui/hd/ui_map_dongdong_hd.webp'
  );

  useEffect(() => {
    if (!open) return;
    const imgEl = mapBgImgRef.current;
    if (!imgEl) return;
    const currentAttr = imgEl.getAttribute('src');
    if (!currentAttr || (imgEl.complete && imgEl.naturalWidth === 0)) {
      imgEl.src = activeMapBgSrc;
    }
  }, [open, activeMapBgSrc]);

  const getVisibleModalFocusables = (modalEl: HTMLElement): Array<HTMLElement | SVGElement> =>
    Array.from(
      modalEl.querySelectorAll<HTMLElement | SVGElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => {
      if (!el.isConnected || el.closest('[aria-hidden="true"], [inert], [hidden]')) return false;
      if (el.getClientRects().length === 0) {
        if (el instanceof SVGElement) {
          const r = el.getBoundingClientRect();
          if (r.width <= 0 && r.height <= 0) return false;
        } else {
          return false;
        }
      }
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });

  // Center horizontal map viewport on the active zone pin and track pan hints on mobile
  useEffect(() => {
    if (!open) return;
    const el = mapScrollRef.current;
    if (!el) return;

    const syncPanState = () => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 2) {
        setPanState((prev) =>
          !prev.canPanLeft && !prev.canPanRight
            ? prev
            : { canPanLeft: false, canPanRight: false }
        );
        return;
      }
      const canPanLeft = el.scrollLeft > 4;
      const canPanRight = el.scrollLeft < maxScroll - 4;
      setPanState((prev) =>
        prev.canPanLeft === canPanLeft && prev.canPanRight === canPanRight
          ? prev
          : { canPanLeft, canPanRight }
      );
    };

    const centerActivePin = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll > 0) {
        const pinX = resolveActiveMapPinX(mapLevel, effectiveInteriorTown, currentZone);
        const targetLeft =
          pinX !== null
            ? (pinX / 900) * el.scrollWidth - el.clientWidth / 2
            : maxScroll / 2;
        el.scrollLeft = Math.max(0, Math.min(maxScroll, Math.round(targetLeft)));
      }
      syncPanState();
    };

    centerActivePin();
    const rafId = window.requestAnimationFrame(centerActivePin);
    el.addEventListener('scroll', syncPanState, { passive: true });
    window.addEventListener('resize', syncPanState);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncPanState);
      ro.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', syncPanState);
      window.removeEventListener('resize', syncPanState);
      ro?.disconnect();
    };
  }, [open, mapLevel, effectiveInteriorTown, currentZone]);

  // Keep keyboard focus inside the atlas after goLevel() swaps the active SVG layer
  useEffect(() => {
    if (!open) return;
    const modalEl = modalRef.current;
    if (!modalEl) return;
    const active = document.activeElement;
    if (active !== document.body && active && modalEl.contains(active)) return;
    const pins = getVisibleModalFocusables(modalEl).filter(
      (el): el is SVGElement => el instanceof SVGElement
    );
    const target = pins[0] ?? modalEl;
    target.focus({ preventScroll: true });
  }, [open, mapLevel, effectiveInteriorTown]);

  // Fullscreen-first ESC key dismissal (only when WorldMapModal is the topmost open dialog)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (!isElementTopmostDialog(modalRef.current)) return;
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
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const seasonTint = SEASON_TINT_OVERLAY[season];
  const seasonMeta = getTownSeasonMeta(season);
  const playerInSeaside =
    currentZone === 'seaside' ||
    currentZone === 'seaside_cafe' ||
    currentZone === 'lighthouse_interior' ||
    currentZone === 'lighthouse_mystery' ||
    currentZone === 'amber_museum';
  const playerInTrain = currentZone === 'train';
  const playerInSchool = currentZone === 'school' || currentZone === 'school_interior';
  const playerInZhaosheng = currentZone === 'zhaosheng' || currentZone === 'zhaosheng_interior';
  const playerInFortress = currentZone === 'fortress' || currentZone === 'fortress_interior';
  const playerInAurora =
    currentZone === 'aurora' ||
    currentZone === 'snowstorm_manor' ||
    currentZone === 'cloud_observatory';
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

  const buildLockedInspectedNode = (
    id: string,
    title: string,
    zone: WorldZone
  ): InspectedNode => {
    const lockInfo = getWorldZoneLockInfo(zone, mainStoryState);
    const activeQuest = getCurrentActiveStoryNode(mainStoryState);
    const activeStatus = activeQuest ? getStoryNodeStatus(activeQuest.id, mainStoryState) : null;
    const routedZone: WorldZone | null = activeQuest
      ? activeStatus === 'active_gated' && activeQuest.gate.type !== 'none'
        ? activeQuest.gate.targetZone
        : activeQuest.targetZone
      : null;
    const routedUnlocked =
      routedZone !== null && getWorldZoneLockInfo(routedZone, mainStoryState).unlocked;

    return {
      id,
      emoji: '◆',
      title: title,
      desc: lockInfo.lockReason || '推进前章主线即可解除该地区迷雾封锁。',
      badgeText: '迷雾封锁',
      badgeTone: 'locked',
      actionLabel: routedUnlocked ? '前往当前主线' : undefined,
      onAction:
        routedUnlocked && routedZone
          ? () => {
              handleGo(routedZone);
            }
          : undefined,
    };
  };

  const handleGo = (zone: WorldZone) => {
    clearHoverIntentTimer();
    const latestStoryState = loadMainStoryState();
    const lockInfo = getWorldZoneLockInfo(zone, latestStoryState);
    if (!lockInfo.unlocked) {
      soundEngine.playClick();
      const zoneLabel =
        LOCKED_ZONE_DISPLAY_NAMES[zone] ??
        WORLD_ZONES.find((z) => z.id === zone)?.name ??
        '未解锁地区';
      setLockNotice(`${zoneLabel}尚未解锁 · ${lockInfo.lockReason}`);
      setFocusedRegionCrumb({ label: zoneLabel, locked: true });
      setInspectedNode(buildLockedInspectedNode(zone, zoneLabel, zone));
      return;
    }
    setLockNotice(null);
    setFocusedRegionCrumb(null);
    soundEngine.playDoorOpen();
    onSelectZone(zone);
    onClose();
  };

  const handleClose = () => {
    backdropDownRef.current = false;
    clearHoverIntentTimer();
    soundEngine.playClick();
    onClose();
  };

  const goLevel = (level: MapLevel, town?: TownId) => {
    clearHoverIntentTimer();
    if (level === 'town_interior' && town === 'seaside' && !seasideRegionOpen) {
      handleGo('seaside');
      return;
    }
    soundEngine.playClick();
    if (level === 'town_interior') {
      const nextTown: TownId =
        town === 'seaside' && seasideRegionOpen
          ? 'seaside'
          : town === 'dongdong'
            ? 'dongdong'
            : selectedTown === 'seaside' && !seasideRegionOpen
              ? 'dongdong'
              : selectedTown;
      setSelectedTown(nextTown);
    } else if (town) {
      setSelectedTown(town === 'seaside' && !seasideRegionOpen ? 'dongdong' : town);
    } else if (!playerInSeaside) {
      setSelectedTown('dongdong');
    }
    setMapLevel(level);
    setInspectedNode(null);
    setHoveredNodeId(null);
    setHoveredZone(null);
    setFocusedPinId(null);
    setLockNotice(null);
    setFocusedRegionCrumb(null);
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

  const backButtonShortLabel =
    mapLevel === 'town_interior'
      ? '小镇群'
      : mapLevel === 'towns'
        ? '城市图'
        : mapLevel === 'city'
          ? '国家图'
          : '国家图';

  const headerTitle =
    mapLevel === 'country'
      ? '绒星联邦 · 国家全图'
      : mapLevel === 'city'
        ? '星绒海湾省 · 城市群图'
        : mapLevel === 'towns'
          ? '绒海市辖区 · 各个小镇'
          : effectiveInteriorTown === 'seaside'
            ? '潮汐灯塔海滨镇 · 内部全图'
            : `${TOWN_DISPLAY_NAME} · 内部全图`;

  // Active info bar content calculation
  const activeInfoZone = currentZone;
  const zoneMeta =
    WORLD_ZONES.find((z) => z.id === activeInfoZone) ?? WORLD_ZONES[0];

  const openProvinceNames = [
    '星绒海湾省',
    ...(coralRegionOpen ? ['珊瑚群岛省'] : []),
    ...(mapleRegionOpen ? ['赤枫高原省'] : []),
    ...(auroraRegionOpen ? ['极光雪峰省'] : []),
  ];
  const lockedProvinceNames = [
    ...(!coralRegionOpen ? ['珊瑚群岛省'] : []),
    ...(!mapleRegionOpen ? ['赤枫高原省'] : []),
    ...(!auroraRegionOpen ? ['极光雪峰省'] : []),
  ];
  const openProvinceCount = openProvinceNames.length;

  const defaultLevelInfo: InspectedNode =
    mapLevel === 'country'
      ? {
          id: 'country_default',
          emoji: '◆',
          title:
            openProvinceCount === 4
              ? '绒星联邦 · 四大地理省域已全部开放'
              : `绒星联邦 · 已开放 ${openProvinceCount}/4 地理省域`,
          desc:
            openProvinceCount === 4
              ? '星绒海湾、极光雪峰、赤枫高原、珊瑚群岛四大省域现已全线贯通，点击任意省域即可直达体验。'
              : `已开放：${openProvinceNames.join('、')}；迷雾封锁：${lockedProvinceNames.join('、')}（推进主线逐章解锁）。`,
          badgeText: openProvinceCount === 4 ? '国家全图 · 全境贯通' : `国家全图 · ${openProvinceCount}/4 已开放`,
          badgeTone: 'open',
          actionLabel: '进入星绒海湾省',
          onAction: () => goLevel('city'),
        }
      : mapLevel === 'city'
        ? {
            id: 'city_default',
            emoji: '◆',
            title: '星绒海湾省 · 城市群图',
            desc: '绒海市是联邦最温暖的森林海岸都市圈，点击【绒海市】即可查看辖区内的特色小镇与铁路干线。',
            badgeText: '省级城市群',
            badgeTone: 'open',
            actionLabel: '进入绒海市小镇群',
            onAction: () => goLevel('towns'),
          }
        : mapLevel === 'towns'
          ? {
              id: 'towns_default',
              emoji: '◆',
              title: '绒海市辖区 · 特色镇区与铁道网',
              desc: seasideRegionOpen
                ? `点击【${TOWN_DISPLAY_NAME}】或【潮汐灯塔海滨镇】查看内部全图；其余外域随主线推进逐章解除迷雾封锁。`
                : `点击【${TOWN_DISPLAY_NAME}】查看内部全图；【潮汐灯塔海滨镇】等外域将在推进主线后逐章解除迷雾封锁。`,
              badgeText: '市级小镇图',
              badgeTone: 'open',
              actionLabel:
                playerInSeaside && seasideRegionOpen
                  ? '看海滨镇内部'
                  : EDITION.isPureGame
                    ? '看福瑞小镇内部'
                    : '看东东小镇内部',
              onAction: () =>
                goLevel('town_interior', playerInSeaside && seasideRegionOpen ? 'seaside' : 'dongdong'),
            }
          : effectiveInteriorTown === 'seaside'
            ? {
                id: 'seaside_default',
                emoji: '◆',
                title: '潮汐灯塔海滨镇 · 内部全图',
                desc: '点击海滩、栈桥、灯塔或海獭小馆立即漫步海岸；点击左侧【潮汐海滨车站】乘车返回森林车站。',
                badgeText: playerInSeaside ? '当前所在' : '列车随时直达',
                badgeTone: playerInSeaside ? 'current' : 'open',
                actionLabel: playerInSeaside ? '返回森林车站' : '乘车直达海滨镇',
                onAction: () => handleGo(playerInSeaside ? 'station' : 'seaside'),
              }
            : getZoneRegionId(currentZone) === 'valley' &&
                currentZone !== 'train' &&
                playerInDongdong
              ? {
                  id: 'dongdong_default',
                  emoji: '◆',
                  title: zoneMeta.name,
                  desc: getWorldZoneDesc(zoneMeta),
                  badgeText: zoneMeta.id === currentZone ? '当前所在' : '点击地标瞬移',
                  badgeTone: zoneMeta.id === currentZone ? 'current' : 'open',
                }
              : {
                  id: 'dongdong_default',
                  emoji: '◆',
                  title: `${TOWN_DISPLAY_NAME} · 内部全图`,
                  desc: `点击湖畔钓台、果蔬农场、森林温泉、福瑞夜市或${EDITION.isPureGame ? '树屋小屋' : '东东的小屋'}即可瞬移直达。`,
                  badgeText: '点击地标瞬移',
                  badgeTone: 'open',
                  actionLabel: `前往${TOWN_DISPLAY_NAME}`,
                  onAction: () => handleGo('yard'),
                };

  const buildHoveredZoneInfo = (zoneId: WorldZone): InspectedNode => {
    const meta = WORLD_ZONES.find((z) => z.id === zoneId) ?? WORLD_ZONES[0];
    const metaDesc = getWorldZoneDesc(meta);
    if (zoneId === 'train') {
      return {
        id: 'train',
        emoji: '◆',
        title: railwayPurified ? 'K404 星穹专列 · 已净化' : 'K404 午夜迷雾列车',
        desc: railwayPurified
          ? 'K404星穹专列已净化！迷雾彻底散去，可随时乘紫金星穹专列畅游全图或重温怪谈车厢！'
          : '午夜高架铁道正被诡异迷雾笼罩，登车探索 6 节守则车厢，净化异象解锁炫酷 K404 星穹专列！',
        badgeText: railwayPurified ? '已净化 · K404星穹专列已净化' : '异象笼罩 · 待净化',
        badgeTone: playerInTrain ? 'current' : railwayPurified ? 'purified' : 'mystery',
        actionLabel: '立即登车',
        onAction: () => handleGo('train'),
      };
    }
    if (zoneId === 'aurora' || zoneId === 'snowstorm_manor') {
      if (!auroraRegionOpen) {
        return buildLockedInspectedNode('aurora', '极光雪松镇', 'aurora');
      }
      return {
        id: 'aurora',
        emoji: '◆',
        title: snowstormCleared ? '极光雪松镇 · 雪松暖庄已净化' : '极光雪松镇 · 暴风雪山庄',
        desc: snowstormCleared
          ? '雪松暖庄已净化！风雪重归温柔，尽情赏极光、喝热可可、漫步星光冰湖与温暖山庄！'
          : '北方雪松小镇的深山庄园正被暴风雪异象笼罩，喝杯热可可后踏入《暴风雪山庄》查明真相！',
        badgeText: playerInAurora
          ? '当前所在 · 极光雪松镇'
          : snowstormCleared
            ? '已净化 · 雪松暖庄已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
        actionLabel: '前往雪松镇',
        onAction: () => handleGo('aurora'),
      };
    }
    if (zoneId === 'zoo_plaza' || zoneId === 'midnight_zoo') {
      if (!zooRegionOpen) {
        return buildLockedInspectedNode('zoo_plaza', '404 星海动物园', 'zoo_plaza');
      }
      return {
        id: 'zoo_plaza',
        emoji: '◆',
        title: midnightZooCleared ? '404 星海动物园 · 已净化开放' : '404 午夜动物园',
        desc: midnightZooCleared
          ? '404星海动物园已开放！守则迷雾彻底退散，暖金石柱、彩旗与星海灯火迎接每一位归来的游人！'
          : '福瑞夜市东侧铁门深处正被异象笼罩，跨入 404 午夜动物园，在真假守则之间寻找破雾之光！',
        badgeText: playerInZoo
          ? '当前所在 · 404动物园'
          : midnightZooCleared
            ? '已净化 · 404星海动物园已开放'
            : '异象笼罩 · 待净化',
        badgeTone: playerInZoo ? 'current' : midnightZooCleared ? 'purified' : 'mystery',
        actionLabel: midnightZooCleared ? '逛星海动物园' : '前往动物园正门',
        onAction: () => handleGo('zoo_plaza'),
      };
    }
    if (zoneId === 'seaside' || zoneId === 'lighthouse_mystery') {
      if (!seasideRegionOpen) {
        return buildLockedInspectedNode('seaside', '潮汐灯塔海滨镇', 'seaside');
      }
      return {
        id: 'seaside',
        emoji: '◆',
        title: lighthouseCleared ? '潮汐灯塔海滨镇 · 星光灯塔重燃' : '潮汐灯塔海滨镇 · 雾海灯塔',
        desc: lighthouseCleared
          ? '星光灯塔重燃！海岸迷雾散尽，金色光束照亮蔚蓝海湾，尽情逛赶海滩、深海钓台与海獭小馆！'
          : '金色赶海滩与海獭小馆照常营业，唯独海岬悬崖上的雾海灯塔仍被异象笼罩，等待旅人重燃星光！',
        badgeText: playerInSeaside
          ? lighthouseCleared
            ? '当前所在 · 星光灯塔重燃'
            : '当前所在 · 雾海异象待净化'
          : lighthouseCleared
            ? '已净化 · 星光灯塔重燃'
            : '雾海异象笼罩 · 待净化',
        badgeTone: playerInSeaside ? 'current' : lighthouseCleared ? 'purified' : 'mystery',
        actionLabel: '前往海滨镇',
        onAction: () => handleGo('seaside'),
      };
    }
    if (zoneId === 'maple_town' || zoneId === 'maple_parade') {
      if (!mapleRegionOpen) {
        return buildLockedInspectedNode('maple_town', '赤枫古镇', 'maple_town');
      }
      return {
        id: 'maple_town',
        emoji: '◆',
        title: mapleParadeCleared ? '赤枫古镇 · 赤枫鸟居已净化' : '赤枫古镇 · 百鬼夜行',
        desc: mapleParadeCleared
          ? '赤枫鸟居已净化！丹枫山谷灯火安宁，赏锦鲤拱桥、放飞天灯、品尝鲷鱼烧，重温百鬼夜行！'
          : '层叠丹枫与天灯市集依旧热闹，但红灯笼深处的鸟居古道正被异象笼罩，静待破雾净化！',
        badgeText: playerInMaple
          ? '当前所在 · 赤枫古镇'
          : mapleParadeCleared
            ? '已净化 · 赤枫鸟居已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInMaple ? 'current' : mapleParadeCleared ? 'purified' : 'mystery',
        actionLabel: '前往赤枫古镇',
        onAction: () => handleGo('maple_town'),
      };
    }
    if (zoneId === 'coral_island' || zoneId === 'ghost_ship') {
      if (!coralRegionOpen) {
        return buildLockedInspectedNode('coral_island', '珊瑚珍珠岛', 'coral_island');
      }
      return {
        id: 'coral_island',
        emoji: '◆',
        title: ghostShipCleared ? '珊瑚珍珠岛 · 星潮黄金帆船已复航' : '珊瑚珍珠岛 · 星潮幽灵船',
        desc: ghostShipCleared
          ? '星潮黄金帆船已复航！翡翠环礁与荧光夜潮恢复晴朗安宁，登岛畅饮冰椰汁、共赏归航金帆！'
          : '翡翠珊瑚环礁外海的迷雾中正被幽灵船异象笼罩，登岛喝杯冰椰汁并查明《星潮幽灵船》之谜！',
        badgeText: playerInCoral
          ? '当前所在 · 珊瑚珍珠岛'
          : ghostShipCleared
            ? '已净化 · 星潮黄金帆船已复航'
            : '异象笼罩 · 待净化',
        badgeTone: playerInCoral ? 'current' : ghostShipCleared ? 'purified' : 'mystery',
        actionLabel: '登岛珊瑚珍珠岛',
        onAction: () => handleGo('coral_island'),
      };
    }
    if (zoneId === 'cloud_observatory') {
      if (!auroraRegionOpen) {
        return buildLockedInspectedNode('cloud_observatory', '停摆的云钟天文馆', 'aurora');
      }
      return {
        id: 'cloud_observatory',
        emoji: '◆',
        title: cloudObservatoryCleared ? '云钟天文馆 · 已重鸣' : '停摆的云钟天文馆',
        desc: '位于极光雪松镇东侧高台的星轨缆车站，前往极光雪松镇即可乘缆车登顶！',
        badgeText:
          currentZone === 'cloud_observatory'
            ? '当前所在 · 云钟天文馆'
            : cloudObservatoryCleared
              ? '已重鸣 · 云钟天文馆'
              : '星轨缆车站 · 待重鸣',
        badgeTone:
          currentZone === 'cloud_observatory'
            ? 'current'
            : cloudObservatoryCleared
              ? 'purified'
              : 'mystery',
        actionLabel: '前往极光雪松镇',
        onAction: () => handleGo('aurora'),
      };
    }
    if (zoneId === 'amber_museum') {
      if (!seasideRegionOpen) {
        return buildLockedInspectedNode('amber_museum', '第0号展厅·琥珀月台', 'seaside');
      }
      return {
        id: 'amber_museum',
        emoji: '◆',
        title: amberMuseumCleared ? '第0号展厅·琥珀月台 · 已共鸣' : '第0号展厅·琥珀月台',
        desc: '潮汐海滨车站南侧海滨长廊下的 SUB-0 地下晶洞展厅入口，前往海滨镇即可步入探查紫晶手电与琥珀回声之谜！',
        badgeText:
          currentZone === 'amber_museum'
            ? '当前所在 · SUB-0 展厅'
            : amberMuseumCleared
              ? '已共鸣 · SUB-0 入口'
              : 'SUB-0 入口 · 待探查',
        badgeTone:
          currentZone === 'amber_museum'
            ? 'current'
            : amberMuseumCleared
              ? 'purified'
              : 'mystery',
        actionLabel: '前往海滨镇',
        onAction: () => handleGo('seaside'),
      };
    }
    if (zoneId === 'midnight_cinema') {
      return {
        id: 'midnight_cinema',
        emoji: '◆',
        title: midnightCinemaCleared ? '午夜老影院·第13排 · 已谢幕' : '午夜老影院·第13排',
        desc: '位于福瑞夜市东南侧复古霓虹老影院门头，前往福瑞夜市即可步入！',
        badgeText:
          currentZone === 'midnight_cinema'
            ? '当前所在 · 午夜影院'
            : midnightCinemaCleared
              ? '已谢幕 · 第13排'
              : '复古霓虹门头 · 第13排',
        badgeTone:
          currentZone === 'midnight_cinema'
            ? 'current'
            : midnightCinemaCleared
              ? 'purified'
              : 'mystery',
        actionLabel: '前往福瑞夜市',
        onAction: () => handleGo('market'),
      };
    }
    if (zoneId === 'honey_mill') {
      return {
        id: 'honey_mill',
        emoji: '◆',
        title: honeyMillCleared ? '风车蜜坊谷 · 已通关' : '风车蜜坊谷 · 蜜酵案',
        desc: '位于像素农场大风车南侧的谷地拱桥入口，前往像素农场即可步入！',
        badgeText:
          currentZone === 'honey_mill'
            ? '当前所在 · 风车蜜坊谷'
            : honeyMillCleared
              ? '已通关 · 蜜坊谷'
              : '谷地拱桥入口 · 蜜酵案',
        badgeTone:
          currentZone === 'honey_mill'
            ? 'current'
            : honeyMillCleared
              ? 'purified'
              : 'mystery',
        actionLabel: '前往像素农场',
        onAction: () => handleGo('farm'),
      };
    }
    if (zoneId === 'market') {
      return {
        id: meta.id,
        emoji: '◆',
        title: meta.name,
        desc: midnightZooCleared
          ? `${metaDesc} 东侧门楼已焕新为【404星海动物园】暖金彩旗正门！`
          : `${metaDesc} 东侧暗铁门通往异象笼罩的【404午夜动物园】……`,
        badgeText: meta.id === currentZone ? '当前所在' : midnightZooCleared ? '404星海园已开放' : '点击地标瞬移',
        badgeTone: meta.id === currentZone ? 'current' : midnightZooCleared ? 'purified' : 'open',
      };
    }
    return {
      id: meta.id,
      emoji: '◆',
      title: meta.name,
      desc: metaDesc,
      badgeText: meta.id === currentZone ? '当前所在' : meta.group === 'underground' ? '地下秘境' : '一键瞬移',
      badgeTone: meta.id === currentZone ? 'current' : meta.group === 'underground' ? 'mystery' : 'open',
    };
  };

  const scheduleZoneHoverInspect = (zoneId: WorldZone) => {
    clearHoverIntentTimer();
    hoverIntentTimerRef.current = window.setTimeout(() => {
      hoverIntentTimerRef.current = null;
      setInspectedNode(buildHoveredZoneInfo(zoneId));
    }, 160);
  };

  const activeBottomInfo: InspectedNode = inspectedNode ?? defaultLevelInfo;

  const activeBottomFriends = getFriendsForMapNode(
    activeBottomInfo.id,
    npcRadarByZone,
    activeInfoZone
  );
  const activeBottomExploreKey = resolveOuterExploreKey(activeBottomInfo.id);
  const activeBottomExplore =
    activeBottomExploreKey && activeBottomInfo.badgeTone !== 'locked'
      ? outerExploreTelemetry[activeBottomExploreKey]
      : null;

  /* ==========================================================================
   * LEVEL 0-A: DONGDONG TOWN INTERIOR PINS
   * ======================================================================== */
  const renderOverlandPin = (pin: PinDef) => {
    const isCurrent =
      currentZone === pin.id ||
      (pin.id === 'farm' && (currentZone === 'barn' || currentZone === 'windmill')) ||
      (pin.id === 'market' &&
        (currentZone === 'ramen_interior' ||
          currentZone === 'magic_shop_interior' ||
          currentZone === 'tavern_interior'));
    const isHovered = hoveredZone === pin.id;
    const isFocused = focusedPinId === pin.id;
    const friendsHere = npcRadarByZone[pin.id] ?? [];
    const friendPillLabel = formatCompactFriendPill(friendsHere, isCurrent);
    const friendDots = friendsHere.slice(0, 3);
    const friendPillW =
      friendsHere.length > 0
        ? Math.min(isCurrent ? 64 : 88, Math.max(44, friendDots.length * 6 + friendPillLabel.length * 7.8 + 14))
        : 0;
    const w = 104;
    const h = 30;

    return (
      <g
        key={pin.id}
        transform={`translate(${pin.x}, ${pin.y})`}
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo(pin.id));
          handleGo(pin.id);
        }}
        onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo(pin.id))}
        onMouseEnter={() => {
          setHoveredZone(pin.id);
          scheduleZoneHoverInspect(pin.id);
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone(pin.id);
          setInspectedNode(buildHoveredZoneInfo(pin.id));
          setFocusedPinId(pin.id);
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === pin.id ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label={`前往${pin.label}`}
      >
        {isCurrent && (
          <>
            <circle cx={0} cy={-2} r={20} fill="none" stroke="#ef4444" strokeWidth={2.2} opacity={0.75}>
              {!reducedMotion && (
                <>
                  <animate attributeName="r" values="14;34;14" dur="2.1s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.85;0.04;0.85" dur="2.1s" repeatCount="indefinite" />
                </>
              )}
            </circle>
            <circle cx={0} cy={-2} r={14} fill="#fde047" opacity={0.3}>
              {!reducedMotion && (
                <animate attributeName="r" values="11;20;11" dur="1.7s" repeatCount="indefinite" />
              )}
            </circle>
          </>
        )}

        {isHovered && !isCurrent && (
          <rect x={-w / 2 - 4} y={-h / 2 - 4} width={w + 8} height={h + 8} rx={0} fill="#fde047" opacity={0.45} />
        )}

        {isFocused && (
          <rect
            x={-w / 2 - 5}
            y={-h / 2 - 5}
            width={w + 10}
            height={h + 10}
            rx={0}
            fill="none"
            stroke="#facc15"
            strokeWidth={2.6}
            pointerEvents="none"
          />
        )}

        <rect x={-w / 2 + 2.5} y={-h / 2 + 3.5} width={w} height={h} rx={0} fill="#2b1709" opacity={0.45} />

        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={0}
          fill={isCurrent ? '#fde68a' : isHovered ? '#fff8db' : '#fffdf4'}
          stroke={isCurrent ? '#b91c1c' : isHovered ? '#9a3412' : '#3b200e'}
          strokeWidth={isCurrent ? 2.4 : 2}
        />
        <rect
          x={-w / 2 + 2.5}
          y={-h / 2 + 2.5}
          width={w - 5}
          height={h - 5}
          rx={0}
          fill="none"
          stroke={isCurrent ? '#f59e0b' : '#d4a056'}
          strokeWidth={1.1}
        />
        <rect x={-w / 2 + 6} y={-2.2} width={4.5} height={4.5} fill={pin.badgeColor} stroke="#2b1709" strokeWidth={0.8} />
        <rect x={w / 2 - 10.5} y={-2.2} width={4.5} height={4.5} fill={pin.badgeColor} stroke="#2b1709" strokeWidth={0.8} opacity={0.75} />

        <polygon
          points="-5,15 5,15 0,21.5"
          fill={isCurrent ? '#b91c1c' : isHovered ? '#9a3412' : '#3b200e'}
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
          {pin.label}
        </text>

        {friendsHere.length > 0 && (
          <g transform={`translate(${isCurrent ? -24 : 0}, -22)`} pointerEvents="none">
            <rect
              x={-friendPillW / 2 + 1.5}
              y={-6.5}
              width={friendPillW}
              height={14.5}
              rx={0}
              fill="#120a05"
              opacity={0.48}
            />
            <rect
              x={-friendPillW / 2}
              y={-8}
              width={friendPillW}
              height={14.5}
              rx={0}
              fill="#1e120a"
              stroke="#f59e0b"
              strokeWidth={1.2}
            />
            {friendDots.map((friend, idx) => (
              <rect
                key={friend.id}
                x={-friendPillW / 2 + 4.5 + idx * 5.5}
                y={-2.8}
                width={3.8}
                height={3.8}
                fill={friend.color}
              />
            ))}
            <text
              x={-friendPillW / 2 + 6 + friendDots.length * 5.5}
              y={2.1}
              textAnchor="start"
              fontSize="8"
              fontWeight="900"
              fill="#fef3c7"
              style={{ userSelect: 'none' }}
            >
              {friendPillLabel}
            </text>
          </g>
        )}

        {isCurrent && (
          <g transform="translate(34, -22)">
            <rect x={-20} y={-8.5} width={40} height={16} rx={0} fill="#dc2626" stroke="#2b1709" strokeWidth={1.6} />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              fontSize="9"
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

  const renderIndoorPin = (pin: PinDef) => {
    const isCurrent = currentZone === pin.id;
    const isHovered = hoveredZone === pin.id;
    const isFocused = focusedPinId === pin.id;
    const isArcade = pin.id === 'arcade';
    const friendsHere = npcRadarByZone[pin.id] ?? [];
    const friendPillLabel = formatCompactFriendPill(friendsHere, true);
    const friendDots = friendsHere.slice(0, 2);
    const w = 148;
    const h = 30;

    return (
      <g
        key={pin.id}
        transform={`translate(${pin.x}, ${pin.y})`}
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo(pin.id));
          handleGo(pin.id);
        }}
        onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo(pin.id))}
        onMouseEnter={() => {
          setHoveredZone(pin.id);
          scheduleZoneHoverInspect(pin.id);
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone(pin.id);
          setInspectedNode(buildHoveredZoneInfo(pin.id));
          setFocusedPinId(pin.id);
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === pin.id ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label={`前往${pin.label}`}
      >
        {isCurrent && (
          <rect
            x={-w / 2 - 3.5}
            y={-h / 2 - 3.5}
            width={w + 7}
            height={h + 7}
            rx={0}
            fill="none"
            stroke="#ef4444"
            strokeWidth={2}
          >
            {!reducedMotion && (
              <animate attributeName="opacity" values="1;0.25;1" dur="1.6s" repeatCount="indefinite" />
            )}
          </rect>
        )}

        {isFocused && (
          <rect
            x={-w / 2 - 5}
            y={-h / 2 - 5}
            width={w + 10}
            height={h + 10}
            rx={0}
            fill="none"
            stroke="#facc15"
            strokeWidth={2.6}
            pointerEvents="none"
          />
        )}

        <rect x={-w / 2 + 2} y={-h / 2 + 2.5} width={w} height={h} rx={0} fill="#2b1709" opacity={0.42} />
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={0}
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
                  ? '#5c3416'
                  : '#3b200e'
          }
          strokeWidth={isCurrent ? 2.2 : 1.8}
        />
        <rect
          x={-w / 2 + 2.5}
          y={-h / 2 + 2.5}
          width={w - 5}
          height={h - 5}
          rx={0}
          fill="none"
          stroke={isCurrent ? '#f59e0b' : isArcade ? '#38bdf8' : '#d4a056'}
          strokeWidth={1}
          opacity={isArcade && !isCurrent ? 0.78 : 1}
        />
        <rect
          x={-w / 2 + 7}
          y={-2.5}
          width={5}
          height={5}
          fill={pin.badgeColor}
          stroke="#1c1108"
          strokeWidth={0.8}
        />
        <rect
          x={w / 2 - 12}
          y={-2.5}
          width={5}
          height={5}
          fill={pin.badgeColor}
          stroke="#1c1108"
          strokeWidth={0.8}
          opacity={0.75}
        />
        <text
          x={friendsHere.length > 0 ? -24 : 0}
          y={4}
          textAnchor="middle"
          fontSize="11.5"
          fontWeight="900"
          fill={isArcade && !isCurrent ? '#fef08a' : '#3d2210'}
          style={{ userSelect: 'none' }}
        >
          {pin.label}
        </text>
        {friendsHere.length > 0 && (
          <g transform="translate(35, 0)" pointerEvents="none">
            <rect
              x={-26}
              y={-7.5}
              width={52}
              height={15}
              rx={0}
              fill="#1e120a"
              stroke="#f59e0b"
              strokeWidth={1.1}
            />
            {friendDots.map((friend, idx) => (
              <rect
                key={friend.id}
                x={-22 + idx * 5}
                y={-2}
                width={3.5}
                height={3.5}
                fill={friend.color}
              />
            ))}
            <text
              x={-20 + friendDots.length * 5}
              y={2.7}
              textAnchor="start"
              fontSize="7.8"
              fontWeight="900"
              fill="#fef08a"
              style={{ userSelect: 'none' }}
            >
              {friendPillLabel}
            </text>
          </g>
        )}
        {isCurrent && (
          <g transform="translate(54, -17)">
            <rect x={-18} y={-7.5} width={36} height={14.5} rx={0} fill="#dc2626" stroke="#2b1709" strokeWidth={1.5} />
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
   * LEVEL 3: COUNTRY MAP — 绒星联邦 · 国家全图 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderCountryMap = () => {
    const playerInEmeraldProvince = !playerInAurora && !playerInMaple && !playerInCoral;
    const inspectProvince = (
      id: string,
      emoji: string,
      title: string,
      desc: string,
      isOpen: boolean,
      isCurrent = false
    ) => {
      setInspectedNode({
        id,
        emoji,
        title,
        desc,
        badgeText: isOpen
          ? isCurrent
            ? '已开放 · 当前所在'
            : '已开放 · 点击进入城市图'
          : '敬请期待 · 铁路延伸中',
        badgeTone: isOpen ? (isCurrent ? 'current' : 'open') : 'locked',
        actionLabel: isOpen ? '缩放进入城市图' : undefined,
        onAction: isOpen ? () => goLevel('city') : undefined,
      });
    };

    const focusProvEmerald = () => {
      setHoveredNodeId('prov_emerald');
      inspectProvince(
        'prov_emerald',
        '',
        '星绒海湾省 · 绒海市所在',
        `温暖翠绿的森林山谷与星光海湾交汇之地，绒海市与${VALLEY_DISPLAY_NAME}、潮汐海滨镇均位于此！点击进入城市群图。`,
        true,
        playerInEmeraldProvince
      );
    };
    const focusProvAurora = () => {
      setHoveredNodeId('prov_aurora');
      if (!auroraRegionOpen) {
        setInspectedNode(buildLockedInspectedNode('prov_aurora', '极光雪峰省', 'aurora'));
        return;
      }
      setInspectedNode({
        id: 'prov_aurora',
        emoji: '◆',
        title: snowstormCleared ? '极光雪峰省 · 雪松暖庄已净化' : '极光雪峰省 · 暴风雪山庄',
        desc: snowstormCleared
          ? '雪松暖庄已净化！风雪重归温柔，在极光雪松镇赏极光飘带、喝热可可、冰湖听钟，还可乘东侧高台缆车登顶【云钟天文馆】！'
          : '北方雪境童话小镇现已通车，东侧高台设星轨缆车站通往【云钟天文馆】，深山古堡正被暴风雪异象笼罩——踏入《暴风雪山庄》探明真相！',
        badgeText: playerInAurora
          ? '当前所在 · 极光雪峰省'
          : snowstormCleared
            ? '已净化 · 雪松暖庄已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
        actionLabel: '直达极光雪松镇',
        onAction: () => handleGo('aurora'),
      });
    };
    const focusProvMaple = () => {
      setHoveredNodeId('prov_maple');
      if (!mapleRegionOpen) {
        setInspectedNode(buildLockedInspectedNode('prov_maple', '赤枫高原省', 'maple_town'));
        return;
      }
      setInspectedNode({
        id: 'prov_maple',
        emoji: '◆',
        title: mapleParadeCleared ? '赤枫高原省 · 赤枫鸟居已净化' : '赤枫高原省 · 赤枫古镇',
        desc: mapleParadeCleared
          ? '赤枫鸟居已净化！丹枫山谷灯火安宁，锦鲤拱桥、升空天灯与鲷鱼烧摊位迎接每一位安然归来的旅人！'
          : '层叠丹枫山谷与锦鲤拱桥已通车，但红灯笼古道深处正被百鬼夜行异象笼罩，等待旅人破雾净化！',
        badgeText: playerInMaple
          ? '当前所在 · 赤枫古镇'
          : mapleParadeCleared
            ? '已净化 · 赤枫鸟居已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInMaple ? 'current' : mapleParadeCleared ? 'purified' : 'mystery',
        actionLabel: '直达赤枫古镇',
        onAction: () => handleGo('maple_town'),
      });
    };
    const focusProvCoral = () => {
      setHoveredNodeId('prov_coral');
      if (!coralRegionOpen) {
        setInspectedNode(buildLockedInspectedNode('prov_coral', '珊瑚群岛省', 'coral_island'));
        return;
      }
      setInspectedNode({
        id: 'prov_coral',
        emoji: '◆',
        title: ghostShipCleared ? '珊瑚群岛省 · 星潮黄金帆船已复航' : '珊瑚群岛省 · 珊瑚珍珠岛',
        desc: ghostShipCleared
          ? '星潮黄金帆船已复航！翡翠珊瑚环礁与荧光夜潮恢复晴朗安宁，登岛畅饮冰椰汁、共赏黄金帆影！'
          : '翡翠珊瑚环礁与彩羽椰汁吧已开放，但外海迷雾中正被星潮幽灵船异象笼罩，等待破雾净化！',
        badgeText: playerInCoral
          ? '当前所在 · 珊瑚珍珠岛'
          : ghostShipCleared
            ? '已净化 · 星潮黄金帆船已复航'
            : '异象笼罩 · 待净化',
        badgeTone: playerInCoral ? 'current' : ghostShipCleared ? 'purified' : 'mystery',
        actionLabel: '登岛珊瑚珍珠岛',
        onAction: () => handleGo('coral_island'),
      });
    };

    return (
      <svg
        key="map-country"
        role="group"
        aria-label={headerTitle}
        viewBox="0 0 900 470"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-[1] block h-full w-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >

        {/* Subtle Dark Vignette Frame for Cartographic Depth */}
        <defs>
          <radialGradient id="cmVignette" cx="50%" cy="50%" r="65%">
            <stop offset="68%" stopColor="#0f172a" stopOpacity="0" />
            <stop offset="100%" stopColor="#081421" stopOpacity="0.34" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="900" height="470" fill="url(#cmVignette)" pointerEvents="none" />

        {/* ================= FEDERATION TRANS-CONTINENTAL RAILWAY NETWORK (ALL 4 PROVINCES CONNECTED!) ================= */}
        <g fill="none" strokeLinecap="round">
          {/* 1. 北境极光快线：星绒海湾省 (410,292) 极光雪峰省 (212,152) */}
          <path id="cmRailAurora" d="M 382 266 Q 302 214 234 166" stroke="#0f172a" strokeWidth="7.5" opacity="0.82" />
          <path d="M 382 266 Q 302 214 234 166" stroke="#78350f" strokeWidth="4.6" strokeDasharray="3 5" opacity="0.92" />
          <path d="M 382 266 Q 302 214 234 166" stroke="#bae6fd" strokeWidth="2" />

          {/* 2. 赤枫高原干线：星绒海湾省 (410,292) 赤枫高原省 (648,140) */}
          <path id="cmRailMaple" d="M 448 264 Q 546 206 626 154" stroke="#291206" strokeWidth="7.5" opacity="0.82" />
          <path d="M 448 264 Q 546 206 626 154" stroke="#92400e" strokeWidth="4.6" strokeDasharray="3 5" opacity="0.92" />
          <path d="M 448 264 Q 546 206 626 154" stroke="#fed7aa" strokeWidth="2" />

          {/* 3. 珊瑚跨海铁道桥与渡轮线：星绒海湾省 (410,292) 珊瑚群岛省 (716,352) */}
          <path id="cmRailCoral" d="M 468 310 Q 586 352 686 352" stroke="#083344" strokeWidth="7.5" opacity="0.8" />
          <path d="M 468 310 Q 586 352 686 352" stroke="#164e63" strokeWidth="4.6" strokeDasharray="3 5" opacity="0.92" />
          <path d="M 468 310 Q 586 352 686 352" stroke="#67e8f9" strokeWidth="2" />

          {/* 4. 环北雪枫观光支线：极光雪峰省 赤枫高原省 */}
          <path d="M 274 134 Q 442 94 588 124" stroke="#0f172a" strokeWidth="4.8" opacity="0.58" />
          <path d="M 274 134 Q 442 94 588 124" stroke="#fef3c7" strokeWidth="1.6" strokeDasharray="5 6" opacity="0.78" />
        </g>

        {/* Live Animated Miniature Trains gliding across unlocked Federation Railway Lines! */}
        <g pointerEvents="none">
          {/* Train 1: Aurora Snow Express */}
          {auroraRegionOpen && (
            <g transform={reducedMotion ? 'translate(305, 215) rotate(-146)' : undefined}>
              <rect x="-10" y="-3.5" width="20" height="7" rx="1" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.1" />
              <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#bae6fd" />
              {!reducedMotion && (
                <animateMotion dur="7.2s" repeatCount="indefinite" rotate="auto">
                  <mpath href="#cmRailAurora" />
                </animateMotion>
              )}
            </g>
          )}
          {/* Train 2: Maple Highland Express */}
          {mapleRegionOpen && (
            <g transform={reducedMotion ? 'translate(541, 208) rotate(-32)' : undefined}>
              <rect x="-10" y="-3.5" width="20" height="7" rx="1" fill="#dc2626" stroke="#fef08a" strokeWidth="1.1" />
              <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#fed7aa" />
              {!reducedMotion && (
                <animateMotion dur="8.0s" repeatCount="indefinite" rotate="auto">
                  <mpath href="#cmRailMaple" />
                </animateMotion>
              )}
            </g>
          )}
          {/* Train 3: Coral Sea-Rail Express */}
          {coralRegionOpen && (
            <g transform={reducedMotion ? 'translate(581, 342) rotate(11)' : undefined}>
              <rect x="-10" y="-3.5" width="20" height="7" rx="1" fill={railwayPurified ? '#6d28d9' : '#0d9488'} stroke="#fde047" strokeWidth="1.1" />
              <rect x="-7" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="-1.5" y="-1.6" width="3.8" height="2.4" fill="#fef08a" />
              <rect x="4" y="-1.6" width="3.8" height="2.4" fill="#67e8f9" />
              {!reducedMotion && (
                <animateMotion dur="7.6s" repeatCount="indefinite" rotate="auto">
                  <mpath href="#cmRailCoral" />
                </animateMotion>
              )}
            </g>
          )}
        </g>

        {/* Crisp Railway Line Route Badges */}
        <g pointerEvents="none" fontSize="8.2" fontWeight="900">
          <g transform="translate(310, 206)">
            <rect x="-34" y="-8" width="68" height="15" rx="0" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1.1" opacity="0.94" />
            <text x="0" y="2.6" textAnchor="middle" fill="#e0f2fe">极光雪线</text>
          </g>
          <g transform="translate(534, 212)">
            <rect x="-34" y="-8" width="68" height="15" rx="0" fill="#431407" stroke="#fdba74" strokeWidth="1.1" opacity="0.94" />
            <text x="0" y="2.6" textAnchor="middle" fill="#ffedd5">赤枫干线</text>
          </g>
          <g transform="translate(580, 344)">
            <rect x="-38" y="-8" width="76" height="15" rx="0" fill="#083344" stroke="#67e8f9" strokeWidth="1.1" opacity="0.94" />
            <text x="0" y="2.6" textAnchor="middle" fill="#cffafe">珊瑚海铁线</text>
          </g>
        </g>

        {/* Cartographer Ornament: Compass Rose in Open Lower-Left Sea */}
        <CompassRoseEmblem x={66} y={404} scale={1.04} />

        {/* ================= INTERACTIVE PROVINCE NODES ================= */}
        {/* 1. 星绒海湾省 (OPEN — zooms to City!) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="星绒海湾省（绒海市）"
          onClick={() => goLevel('city')}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => goLevel('city'))}
          onMouseEnter={focusProvEmerald}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusProvEmerald();
            setFocusedPinId('prov_emerald');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'prov_emerald' ? null : prev));
            setFocusedPinId((prev) => (prev === 'prov_emerald' ? null : prev));
          }}
        >
          {playerInEmeraldProvince && (
            <CurrentLocationBeacon x={410} y={292} color="#ef4444" ringRadius={38} reducedMotion={reducedMotion} />
          )}
          <CountryEmeraldBayIcon x={410} y={292} scale={1.12} />
          <MapNodePlaque
            x={410}
            y={356}
            title="星绒海湾省"
            sub={playerInEmeraldProvince ? '当前所在 · 点击进入城市图' : '点击进入城市图'}
            isCurrent={playerInEmeraldProvince}
            isHovered={hoveredNodeId === 'prov_emerald'}
            isFocused={focusedPinId === 'prov_emerald'}
            isOpen
            accentColor="#16a34a"
            width={160}
            friends={getFriendsForMapNode('prov_emerald', npcRadarByZone)}
          />
        </g>

        {/* 2. 极光雪峰省 (Dynamically gated by auroraRegionOpen) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={auroraRegionOpen ? '极光雪峰省' : '极光雪峰省（迷雾封锁）'}
          onClick={() => handleGo('aurora')}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('aurora'))}
          onMouseEnter={focusProvAurora}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusProvAurora();
            setFocusedPinId('prov_aurora');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'prov_aurora' ? null : prev));
            setFocusedPinId((prev) => (prev === 'prov_aurora' ? null : prev));
          }}
        >
          {playerInAurora && auroraRegionOpen && (
            <CurrentLocationBeacon x={212} y={152} color="#38bdf8" ringRadius={36} reducedMotion={reducedMotion} />
          )}
          <g opacity={auroraRegionOpen ? 1 : 0.62}>
            <CountryAuroraPeaksIcon x={212} y={152} scale={1.06} />
          </g>
          <g transform="translate(212, 102)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="0"
              fill={!auroraRegionOpen ? '#334155' : snowstormCleared ? '#b45309' : '#312e81'}
              stroke={!auroraRegionOpen ? '#cbd5e1' : snowstormCleared ? '#fef08a' : '#a5b4fc'}
              strokeWidth="1.2"
            />
            {!auroraRegionOpen && <SvgPixelLock x={-41} y={-0.5} scale={0.82} />}
            <text
              x={!auroraRegionOpen ? 6 : 0}
              y="2.5"
              textAnchor="middle"
              fontSize="8.2"
              fontWeight="900"
              fill="#ffffff"
            >
              {!auroraRegionOpen
                ? '迷雾封锁 · 主线解锁'
                : snowstormCleared
                  ? '雪松暖庄已净化'
                  : '山庄异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={212}
            y={212}
            title="极光雪峰省"
            sub={
              !auroraRegionOpen
                ? '迷雾封锁 · 推进主线解锁'
                : playerInAurora
                  ? '当前所在 · 点击返回'
                  : snowstormCleared
                    ? '已净化 · 雪松暖庄'
                    : '异象笼罩 · 暴风雪山庄'
            }
            isCurrent={playerInAurora && auroraRegionOpen}
            isHovered={hoveredNodeId === 'prov_aurora'}
            isFocused={focusedPinId === 'prov_aurora'}
            isOpen={auroraRegionOpen}
            accentColor={!auroraRegionOpen ? '#64748b' : snowstormCleared ? '#f59e0b' : '#0ea5e9'}
            width={154}
            friends={auroraRegionOpen ? getFriendsForMapNode('prov_aurora', npcRadarByZone) : undefined}
            exploreStatus={auroraRegionOpen ? outerExploreTelemetry.aurora : undefined}
          />
        </g>

        {/* 3. 赤枫高原省 (Dynamically gated by mapleRegionOpen) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={mapleRegionOpen ? '赤枫高原省' : '赤枫高原省（迷雾封锁）'}
          onClick={(e) => {
            e.stopPropagation();
            handleGo('maple_town');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('maple_town'))}
          onMouseEnter={focusProvMaple}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusProvMaple();
            setFocusedPinId('prov_maple');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'prov_maple' ? null : prev));
            setFocusedPinId((prev) => (prev === 'prov_maple' ? null : prev));
          }}
        >
          {playerInMaple && mapleRegionOpen && (
            <CurrentLocationBeacon x={648} y={140} color="#ef4444" ringRadius={36} reducedMotion={reducedMotion} />
          )}
          <g opacity={mapleRegionOpen ? 1 : 0.62}>
            <CountryCrimsonHighlandIcon x={648} y={140} scale={1.06} />
          </g>
          <g transform="translate(648, 90)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="0"
              fill={!mapleRegionOpen ? '#334155' : mapleParadeCleared ? '#b45309' : '#7f1d1d'}
              stroke={!mapleRegionOpen ? '#cbd5e1' : mapleParadeCleared ? '#fef08a' : '#fca5a5'}
              strokeWidth="1.2"
            />
            {!mapleRegionOpen && <SvgPixelLock x={-41} y={-0.5} scale={0.82} />}
            <text
              x={!mapleRegionOpen ? 6 : 0}
              y="2.5"
              textAnchor="middle"
              fontSize="8.2"
              fontWeight="900"
              fill="#ffffff"
            >
              {!mapleRegionOpen
                ? '迷雾封锁 · 主线解锁'
                : mapleParadeCleared
                  ? '赤枫鸟居已净化'
                  : '百鬼异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={648}
            y={200}
            title="赤枫高原省"
            sub={
              !mapleRegionOpen
                ? '迷雾封锁 · 推进主线解锁'
                : playerInMaple
                  ? '当前所在 · 点击返回'
                  : mapleParadeCleared
                    ? '已净化 · 赤枫鸟居'
                    : '异象笼罩 · 赤枫古镇'
            }
            isCurrent={playerInMaple && mapleRegionOpen}
            isHovered={hoveredNodeId === 'prov_maple'}
            isFocused={focusedPinId === 'prov_maple'}
            isOpen={mapleRegionOpen}
            accentColor={!mapleRegionOpen ? '#64748b' : mapleParadeCleared ? '#f59e0b' : '#ea580c'}
            width={154}
            exploreStatus={mapleRegionOpen ? outerExploreTelemetry.maple : undefined}
          />
        </g>

        {/* 4. 珊瑚群岛省 (Dynamically gated by coralRegionOpen) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={coralRegionOpen ? '珊瑚群岛省' : '珊瑚群岛省（迷雾封锁）'}
          onClick={(e) => {
            e.stopPropagation();
            handleGo('coral_island');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('coral_island'))}
          onMouseEnter={focusProvCoral}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusProvCoral();
            setFocusedPinId('prov_coral');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'prov_coral' ? null : prev));
            setFocusedPinId((prev) => (prev === 'prov_coral' ? null : prev));
          }}
        >
          {playerInCoral && coralRegionOpen && (
            <CurrentLocationBeacon x={716} y={352} color="#06b6d4" ringRadius={36} reducedMotion={reducedMotion} />
          )}
          <g opacity={coralRegionOpen ? 1 : 0.62}>
            <CountryCoralIslesIcon x={716} y={352} scale={1.06} />
          </g>
          <g transform="translate(716, 304)">
            <rect
              x="-54"
              y="-9"
              width="108"
              height="16"
              rx="0"
              fill={!coralRegionOpen ? '#334155' : ghostShipCleared ? '#b45309' : '#0f3d56'}
              stroke={!coralRegionOpen ? '#cbd5e1' : ghostShipCleared ? '#fef08a' : '#67e8f9'}
              strokeWidth="1.2"
            />
            {!coralRegionOpen && <SvgPixelLock x={-43} y={-0.5} scale={0.82} />}
            <text
              x={!coralRegionOpen ? 6 : 0}
              y="2.5"
              textAnchor="middle"
              fontSize="8.2"
              fontWeight="900"
              fill="#ffffff"
            >
              {!coralRegionOpen
                ? '迷雾封锁 · 主线解锁'
                : ghostShipCleared
                  ? '黄金帆船已复航'
                  : '幽灵船异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={716}
            y={412}
            title="珊瑚群岛省"
            sub={
              !coralRegionOpen
                ? '迷雾封锁 · 推进主线解锁'
                : playerInCoral
                  ? '当前所在 · 点击返回'
                  : ghostShipCleared
                    ? '已净化 · 黄金帆船复航'
                    : '异象笼罩 · 星潮幽灵船'
            }
            isCurrent={playerInCoral && coralRegionOpen}
            isHovered={hoveredNodeId === 'prov_coral'}
            isFocused={focusedPinId === 'prov_coral'}
            isOpen={coralRegionOpen}
            accentColor={!coralRegionOpen ? '#64748b' : ghostShipCleared ? '#f59e0b' : '#06b6d4'}
            width={158}
            exploreStatus={coralRegionOpen ? outerExploreTelemetry.coral : undefined}
          />
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(22, 16)" pointerEvents="none">
          <rect x="2" y="3" width="224" height="30" rx="0" fill="#0f172a" opacity="0.55" />
          <rect x="0" y="0" width="224" height="30" rx="0" fill="#2d190b" stroke="#e5b979" strokeWidth="1.8" opacity="0.96" />
          <rect x="3" y="3" width="218" height="24" rx="0" fill="none" stroke="#a87236" strokeWidth="0.9" />
          <rect x="10" y="12.5" width="5" height="5" fill="#f59e0b" />
          <rect x="209" y="12.5" width="5" height="5" fill="#f59e0b" />
          <text x="112" y="19.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#fef3c7">
            绒星联邦 · 国家全图 (Lv.3)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="0" fill="none" stroke="#d4a056" strokeWidth="2" opacity="0.7" pointerEvents="none" />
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
   * LEVEL 2: CITY MAP — 星绒海湾省 · 城市群图 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderCityMap = () => {
    const playerInVelvetSeaCity = !playerInAurora && !playerInMaple && !playerInCoral;
    const inspectCity = (
      id: string,
      emoji: string,
      title: string,
      desc: string,
      isOpen: boolean,
      isCurrent = false
    ) => {
      setInspectedNode({
        id,
        emoji,
        title,
        desc,
        badgeText: isOpen
          ? isCurrent
            ? '已开放 · 当前所在'
            : '已开放 · 点击看小镇'
          : '敬请期待 · 铁路规划中',
        badgeTone: isOpen ? (isCurrent ? 'current' : 'open') : 'locked',
        actionLabel: isOpen ? '进入绒海市小镇群' : undefined,
        onAction: isOpen ? () => goLevel('towns') : undefined,
      });
    };

    const focusCityFluffbay = () => {
      setHoveredNodeId('city_fluffbay');
      inspectCity(
        'city_fluffbay',
        '',
        '绒海市 · 滨海森林都市圈',
        `背靠翠绿绒谷、面朝星穹海湾的宜居名城，下辖${VALLEY_DISPLAY_NAME}、潮汐灯塔海滨镇与 K404 秘境铁道等特色镇区！点击进入小镇群。`,
        true,
        playerInVelvetSeaCity
      );
    };
    const focusCityFrostcrown = () => {
      setHoveredNodeId('city_frostcrown');
      if (!auroraRegionOpen) {
        setInspectedNode(buildLockedInspectedNode('city_frostcrown', '霜冠雪原市 · 极光雪松镇', 'aurora'));
        return;
      }
      setInspectedNode({
        id: 'city_frostcrown',
        emoji: '◆',
        title: snowstormCleared ? '霜冠雪原市 · 雪松暖庄已净化' : '霜冠雪原市 · 极光雪松镇',
        desc: snowstormCleared
          ? '雪松暖庄已净化！乘北方雪松铁路漫步极光雪松镇，打卡热可可木屋、星光冰湖、暖意山庄与东侧缆车直达的【云钟天文馆】！'
          : '北方雪松铁路已通车！漫步极光雪松镇可乘东侧星轨缆车登顶【云钟天文馆】，深山古堡正被暴风雪异象笼罩，等待旅人前往净化！',
        badgeText: playerInAurora
          ? '当前所在 · 雪松镇'
          : snowstormCleared
            ? '已净化 · 雪松暖庄已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
        actionLabel: '前往极光雪松镇',
        onAction: () => handleGo('aurora'),
      });
    };
    const focusCitySkyport = () => {
      setHoveredNodeId('city_skyport');
      inspectCity(
        'city_skyport',
        '',
        '苍穹星港城',
        '悬于东北海岸云端之上的蒸汽飞艇母港与黄铜星象台，未来可乘飞艇巡游星海航线。敬请期待！',
        false
      );
    };
    const focusCityOasis = () => {
      setHoveredNodeId('city_oasis');
      inspectCity(
        'city_oasis',
        '',
        '琥珀砂海城',
        '藏在金色沙丘尽头的翡翠绿洲商都，砂岩钟楼下聚集着来自各国的福瑞驼队与香料集市。敬请期待！',
        false
      );
    };

    return (
      <svg
        key="map-city"
        role="group"
        aria-label={headerTitle}
        viewBox="0 0 900 470"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-[1] block h-full w-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >

        {/* ================= RAILWAY & SKY-AIRSHIP ROUTES ================= */}
        {/* Iron Railway Routes connecting Fluffbay Metro (505,248) to Alpine (236,128) & Oasis (168,344) */}
        <g fill="none" strokeLinecap="round">
          <path d="M 484 236 Q 368 184 256 138" stroke="#1e293b" strokeWidth="6" opacity="0.78" />
          <path d="M 484 236 Q 368 184 256 138" stroke="#fef3c7" strokeWidth="2" strokeDasharray="6 6" />
          <path d="M 482 262 Q 332 316 196 346" stroke="#451a03" strokeWidth="6" opacity="0.75" />
          <path d="M 482 262 Q 332 316 196 346" stroke="#fde68a" strokeWidth="2" strokeDasharray="6 6" />
        </g>

        {/* Dotted Sky-Airship Route to Skyport Citadel (648,114) with live gliding miniature airship! */}
        <path
          id="skyAirshipRoute"
          d="M 518 228 C 562 184, 602 152, 646 118"
          fill="none"
          stroke="#fef3c7"
          strokeWidth="2.4"
          strokeDasharray="5 6"
          opacity="0.9"
        />
        <g pointerEvents="none" transform={reducedMotion ? 'translate(582, 170) rotate(-39)' : undefined}>
          <ellipse cx="0" cy="0" rx="8" ry="4" fill="#f59e0b" stroke="#451a03" strokeWidth="1.2" />
          <line x1="-7" y1="0" x2="7" y2="0" stroke="#fef3c7" strokeWidth="1.2" />
          <rect x="-2.5" y="4" width="5" height="2.2" fill="#7c2d12" />
          {!reducedMotion && (
            <animateMotion dur="8.6s" repeatCount="indefinite" rotate="auto">
              <mpath href="#skyAirshipRoute" />
            </animateMotion>
          )}
        </g>

        {/* Compass Rose in Open Lower-Right Ocean */}
        <CompassRoseEmblem x={832} y={406} scale={1.02} />

        {/* ================= INTERACTIVE CITY NODES ================= */}
        {/* 1. 绒海市 (OPEN — zooms to Towns!) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="绒海市"
          onClick={() => goLevel('towns')}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => goLevel('towns'))}
          onMouseEnter={focusCityFluffbay}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCityFluffbay();
            setFocusedPinId('city_fluffbay');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'city_fluffbay' ? null : prev));
            setFocusedPinId((prev) => (prev === 'city_fluffbay' ? null : prev));
          }}
        >
          {playerInVelvetSeaCity && (
            <CurrentLocationBeacon x={505} y={248} color="#ef4444" ringRadius={38} reducedMotion={reducedMotion} />
          )}
          <CityFluffbayIcon x={505} y={248} scale={1.14} />
          <MapNodePlaque
            x={505}
            y={312}
            title="绒海市"
            sub={
              playerInVelvetSeaCity
                ? '当前所在 · 已开放 · 点击看小镇'
                : '已开放 · 点击看小镇'
            }
            isCurrent={playerInVelvetSeaCity}
            isHovered={hoveredNodeId === 'city_fluffbay'}
            isFocused={focusedPinId === 'city_fluffbay'}
            isOpen
            accentColor="#16a34a"
            width={168}
            friends={getFriendsForMapNode('city_fluffbay', npcRadarByZone)}
          />
        </g>

        {/* 2. 霜冠雪原市 (Dynamically gated by auroraRegionOpen) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={auroraRegionOpen ? '霜冠雪原市' : '霜冠雪原市（迷雾封锁）'}
          onClick={() => handleGo('aurora')}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('aurora'))}
          onMouseEnter={focusCityFrostcrown}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCityFrostcrown();
            setFocusedPinId('city_frostcrown');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'city_frostcrown' ? null : prev));
            setFocusedPinId((prev) => (prev === 'city_frostcrown' ? null : prev));
          }}
        >
          {playerInAurora && auroraRegionOpen && (
            <CurrentLocationBeacon x={236} y={128} color="#38bdf8" ringRadius={34} reducedMotion={reducedMotion} />
          )}
          <g opacity={auroraRegionOpen ? 1 : 0.62}>
            <CityFrostcrownIcon x={236} y={128} scale={1.06} />
          </g>
          <MapNodePlaque
            x={236}
            y={184}
            title="霜冠雪原市"
            sub={
              !auroraRegionOpen
                ? '迷雾封锁 · 推进主线解锁'
                : playerInAurora
                  ? '当前所在 · 雪松镇'
                  : snowstormCleared
                    ? '雪松暖庄已净化'
                    : '暴风雪异象 · 待净化'
            }
            isCurrent={playerInAurora && auroraRegionOpen}
            isHovered={hoveredNodeId === 'city_frostcrown'}
            isFocused={focusedPinId === 'city_frostcrown'}
            isOpen={auroraRegionOpen}
            accentColor={!auroraRegionOpen ? '#64748b' : snowstormCleared ? '#f59e0b' : '#0284c7'}
            width={154}
            friends={auroraRegionOpen ? getFriendsForMapNode('city_frostcrown', npcRadarByZone) : undefined}
            exploreStatus={auroraRegionOpen ? outerExploreTelemetry.aurora : undefined}
          />
        </g>

        {/* 3. 苍穹星港城 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="苍穹星港城"
          onClick={() => {
            soundEngine.playClick();
            setFocusedRegionCrumb({ label: '苍穹星港城', locked: true });
            inspectCity(
              'city_skyport',
              '',
              '苍穹星港城',
              '悬于东北海岸云端之上的蒸汽飞艇母港与黄铜星象台，未来可乘飞艇巡游星海航线。敬请期待！',
              false
            );
          }}
          onKeyDown={(e) =>
            handleSvgNodeKeyDown(e, () => {
              soundEngine.playClick();
              setFocusedRegionCrumb({ label: '苍穹星港城', locked: true });
              inspectCity(
                'city_skyport',
                '',
                '苍穹星港城',
                '悬于东北海岸云端之上的蒸汽飞艇母港与黄铜星象台，未来可乘飞艇巡游星海航线。敬请期待！',
                false
              );
            })
          }
          onMouseEnter={focusCitySkyport}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCitySkyport();
            setFocusedPinId('city_skyport');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'city_skyport' ? null : prev));
            setFocusedPinId((prev) => (prev === 'city_skyport' ? null : prev));
          }}
        >
          <CitySkyportIcon x={648} y={114} scale={1.04} />
          <MapNodePlaque
            x={648}
            y={170}
            title="苍穹星港城"
            sub="敬请期待 · 飞艇试航中"
            isHovered={hoveredNodeId === 'city_skyport'}
            isFocused={focusedPinId === 'city_skyport'}
            accentColor="#8b5cf6"
            width={146}
          />
        </g>

        {/* 4. 琥珀砂海城 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="琥珀砂海城"
          onClick={() => {
            soundEngine.playClick();
            setFocusedRegionCrumb({ label: '琥珀砂海城', locked: true });
            inspectCity(
              'city_oasis',
              '',
              '琥珀砂海城',
              '藏在金色沙丘尽头的翡翠绿洲商都，砂岩钟楼下聚集着来自各国的福瑞驼队与香料集市。敬请期待！',
              false
            );
          }}
          onKeyDown={(e) =>
            handleSvgNodeKeyDown(e, () => {
              soundEngine.playClick();
              setFocusedRegionCrumb({ label: '琥珀砂海城', locked: true });
              inspectCity(
                'city_oasis',
                '',
                '琥珀砂海城',
                '藏在金色沙丘尽头的翡翠绿洲商都，砂岩钟楼下聚集着来自各国的福瑞驼队与香料集市。敬请期待！',
                false
              );
            })
          }
          onMouseEnter={focusCityOasis}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCityOasis();
            setFocusedPinId('city_oasis');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'city_oasis' ? null : prev));
            setFocusedPinId((prev) => (prev === 'city_oasis' ? null : prev));
          }}
        >
          <CityAmberOasisIcon x={168} y={344} scale={1.04} />
          <MapNodePlaque
            x={168}
            y={404}
            title="琥珀砂海城"
            sub="敬请期待 · 砂海商路未通"
            isHovered={hoveredNodeId === 'city_oasis'}
            isFocused={focusedPinId === 'city_oasis'}
            accentColor="#d97706"
            width={148}
          />
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(22, 16)" pointerEvents="none">
          <rect x="2" y="3" width="232" height="30" rx="0" fill="#0f172a" opacity="0.55" />
          <rect x="0" y="0" width="232" height="30" rx="0" fill="#2d190b" stroke="#e5b979" strokeWidth="1.8" opacity="0.96" />
          <rect x="3" y="3" width="226" height="24" rx="0" fill="none" stroke="#a87236" strokeWidth="0.9" />
          <rect x="10" y="12.5" width="5" height="5" fill="#38bdf8" />
          <rect x="217" y="12.5" width="5" height="5" fill="#38bdf8" />
          <text x="116" y="19.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#fef3c7">
            星绒海湾省 · 城市群图 (Lv.2)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="0" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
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
   * LEVEL 1: TOWNS MAP — 绒海市辖区 · 各个小镇 (viewBox="0 0 900 470")
   * ======================================================================== */
  const renderTownsMap = () => {
    const inspectTownNode = (node: InspectedNode) => setInspectedNode(node);

    const focusSignMaple = () => {
      setHoveredNodeId('sign_maple');
      if (!mapleRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('sign_maple', '赤枫古镇', 'maple_town'));
        return;
      }
      inspectTownNode({
        id: 'sign_maple',
        emoji: '◆',
        title: mapleParadeCleared ? '赤枫古镇 · 赤枫鸟居已净化' : '赤枫古镇 · 百鬼夜行',
        desc: mapleParadeCleared
          ? '赤枫鸟居已净化！红枫拱桥与天灯市集灯火安宁，乘赤枫干线即可直达漫游！'
          : '赤枫古镇深处正被百鬼夜行异象笼罩，乘赤枫干线前往揭开红灯笼守则之谜！',
        badgeText: mapleParadeCleared ? '已净化 · 赤枫鸟居已净化' : '异象笼罩 · 待净化',
        badgeTone: mapleParadeCleared ? 'purified' : 'mystery',
        actionLabel: '直达赤枫古镇',
        onAction: () => handleGo('maple_town'),
      });
    };
    const focusSignCoral = () => {
      setHoveredNodeId('sign_coral');
      if (!coralRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('sign_coral', '珊瑚珍珠岛', 'coral_island'));
        return;
      }
      inspectTownNode({
        id: 'sign_coral',
        emoji: '◆',
        title: ghostShipCleared ? '珊瑚珍珠岛 · 星潮黄金帆船已复航' : '珊瑚珍珠岛 · 星潮幽灵船',
        desc: ghostShipCleared
          ? '星潮黄金帆船已复航！翡翠环礁波光晴朗，乘海铁联运登岛畅饮冰椰汁、共赏黄金帆影！'
          : '珊瑚珍珠岛外海正被星潮幽灵船异象笼罩，乘海铁联运登岛探索破雾！',
        badgeText: ghostShipCleared ? '已净化 · 星潮黄金帆船已复航' : '异象笼罩 · 待净化',
        badgeTone: ghostShipCleared ? 'purified' : 'mystery',
        actionLabel: '登岛珊瑚珍珠岛',
        onAction: () => handleGo('coral_island'),
      });
    };
    const focusSignZoo = () => {
      setHoveredNodeId('sign_zoo');
      if (!zooRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('sign_zoo', '404 星海动物园', 'zoo_plaza'));
        return;
      }
      inspectTownNode({
        id: 'sign_zoo',
        emoji: '◆',
        title: midnightZooCleared ? '404 星海动物园 · 已净化开放' : '404 午夜动物园',
        desc: midnightZooCleared
          ? '404星海动物园已开放！守则迷雾彻底退散，暖金石柱、彩旗与星海灯火迎接每一位归来的游人！'
          : '福瑞夜市东侧铁门后的 404 动物园正被守则异象笼罩，点击直达广场探索破雾！',
        badgeText: playerInZoo
          ? '当前所在 · 404动物园'
          : midnightZooCleared
            ? '已净化 · 404星海动物园已开放'
            : '异象笼罩 · 待净化',
        badgeTone: playerInZoo ? 'current' : midnightZooCleared ? 'purified' : 'mystery',
        actionLabel: midnightZooCleared ? '前往星海动物园' : '前往404动物园',
        onAction: () => handleGo('zoo_plaza'),
      });
    };
    const focusTownDongdong = () => {
      setHoveredNodeId('town_dongdong');
      inspectTownNode({
        id: 'town_dongdong',
        emoji: '◆',
        title: `${TOWN_DISPLAY_NAME} · 安全乡`,
        desc: EDITION.isPureGame
          ? '温馨治愈的福瑞家园小镇！包含 6 大四季户外漫游场景与小屋室内四厅，点击放大查看内部全图。'
          : '东东的家园小镇！包含 6 大四季户外漫游场景与小屋室内四厅，点击放大查看内部全图。',
        badgeText: playerInDongdong ? '当前所在 · 安全乡' : '安全乡 · 已开放',
        badgeTone: playerInDongdong ? 'current' : 'open',
        actionLabel: '瞬移回小屋庭院',
        onAction: () => handleGo('yard'),
      });
    };
    const focusTownSeaside = () => {
      setHoveredNodeId('town_seaside');
      if (!seasideRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('town_seaside', '潮汐灯塔海滨镇', 'seaside'));
        return;
      }
      inspectTownNode({
        id: 'town_seaside',
        emoji: '◆',
        title: lighthouseCleared ? '潮汐灯塔海滨镇 · 星光灯塔重燃' : '潮汐灯塔海滨镇 · 雾海灯塔',
        desc: lighthouseCleared
          ? '星光灯塔重燃！海岸迷雾散尽，森林车站列车随时直达，赶海滩、深海钓台、海獭小馆与长廊下的第 0 号展厅等你漫步探索！'
          : '森林车站列车随时直达金色赶海滩、海獭小馆与海滨长廊下的第 0 号展厅入口，唯独海岬尽头的雾海灯塔正被海雾异象笼罩，静待重燃！',
        badgeText: playerInSeaside
          ? lighthouseCleared
            ? '当前所在 · 星光灯塔重燃'
            : '当前所在 · 雾海异象待净化'
          : lighthouseCleared
            ? '已净化 · 星光灯塔重燃'
            : '雾海灯塔异象 · 待净化',
        badgeTone: playerInSeaside ? 'current' : lighthouseCleared ? 'purified' : 'mystery',
        actionLabel: '乘车直达海滨镇',
        onAction: () => handleGo('seaside'),
      });
    };
    const focusTownK404 = () => {
      setHoveredNodeId('town_k404');
      inspectTownNode({
        id: 'town_k404',
        emoji: '◆',
        title: railwayPurified ? 'K404 星穹专列铁道 · 已净化' : 'K404 午夜迷雾铁道',
        desc: railwayPurified
          ? 'K404星穹专列已净化！可随时重温 6 节车厢，或驾驶炫酷 404 星穹豪华专列往返海滨镇！'
          : '穿行于绒谷与海岸之间的午夜高架线正被异象笼罩：探索 6 节规则车厢，净化后解锁 404 星穹专列！',
        badgeText: railwayPurified ? '已净化 · K404星穹专列已净化' : '异象笼罩 · 待净化',
        badgeTone: playerInTrain ? 'current' : railwayPurified ? 'purified' : 'mystery',
        actionLabel: '立即登上 K404 列车',
        onAction: () => handleGo('train'),
      });
    };
    const focusTownSpruce = () => {
      setHoveredNodeId('town_spruce');
      inspectTownNode({
        id: 'town_spruce',
        emoji: '◆',
        title: '云杉雪岭 · 雾岭老宅堡垒',
        desc: '《末世重生》剧情副本已开放！重返灾前 72 小时，拜访柴犬林越与林爷爷开启守护之战。',
        badgeText: moshiCleared ? '已通关 · 可重温选幕' : playerInFortress ? '当前所在 · 雪岭老宅' : '11幕剧情副本 · 可玩',
        badgeTone: playerInFortress ? 'current' : moshiCleared ? 'purified' : 'mystery',
        actionLabel: '前往雾岭老宅',
        onAction: () => handleGo('fortress'),
      });
    };
    const focusTownMaple = () => {
      setHoveredNodeId('town_maple');
      inspectTownNode({
        id: 'town_maple',
        emoji: '◆',
        title: '枫影古巷 · 绒谷第一学园',
        desc: '《重启高三》剧情副本已开放！重返考前十四天，找银耳雪狐苏晴揭开离奇失分之谜。',
        badgeText: gaokaoCleared ? '已通关 · 可重温选幕' : '可玩剧情副本',
        badgeTone: playerInSchool ? 'current' : gaokaoCleared ? 'purified' : 'mystery',
        actionLabel: '前往绒谷第一学园',
        onAction: () => handleGo('school'),
      });
    };
    const focusTownZhaosheng = () => {
      setHoveredNodeId('town_zhaosheng');
      inspectTownNode({
        id: 'town_zhaosheng',
        emoji: '◆',
        title: '绒海金融港 · 昭盛集团大楼',
        desc: '《真假千金》剧情副本已开放！拜访归来的黑豹少女沈昭宁，踏入豪门暗流迷局。',
        badgeText: zhenjiaCleared ? '已通关 · 可重温选幕' : playerInZhaosheng ? '当前所在 · 昭盛大楼' : '11幕剧情副本 · 可玩',
        badgeTone: playerInZhaosheng ? 'current' : zhenjiaCleared ? 'purified' : 'mystery',
        actionLabel: '前往昭盛集团大楼',
        onAction: () => handleGo('zhaosheng'),
      });
    };
    const focusTownAurora = () => {
      setHoveredNodeId('town_aurora');
      if (!auroraRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('town_aurora', '极光雪松镇', 'aurora'));
        return;
      }
      inspectTownNode({
        id: 'town_aurora',
        emoji: '◆',
        title: snowstormCleared ? '极光雪松镇 · 雪松暖庄已净化' : '极光雪松镇 · 暴风雪山庄',
        desc: snowstormCleared
          ? '雪松暖庄已净化！风雪重归温柔，在极光飘带、霜糖热可可木屋与暖意山庄之间漫步，也可从东侧高台乘缆车前往【云钟天文馆】！'
          : '北方雪境小镇东侧高台通往【云钟天文馆】，深山古堡正被暴风雪异象笼罩——喝杯热可可后踏入《暴风雪山庄》探明真相！',
        badgeText: playerInAurora
          ? '当前所在 · 雪松镇'
          : snowstormCleared
            ? '已净化 · 雪松暖庄已净化'
            : '异象笼罩 · 待净化',
        badgeTone: playerInAurora ? 'current' : snowstormCleared ? 'purified' : 'mystery',
        actionLabel: '前往极光雪松镇',
        onAction: () => handleGo('aurora'),
      });
    };
    const focusCloudObservatory = () => {
      setHoveredNodeId('cloud_observatory');
      if (!auroraRegionOpen) {
        inspectTownNode(buildLockedInspectedNode('cloud_observatory', '停摆的云钟天文馆', 'aurora'));
        return;
      }
      inspectTownNode({
        id: 'cloud_observatory',
        emoji: '◆',
        title: cloudObservatoryCleared ? '云钟天文馆 · 已重鸣' : '停摆的云钟天文馆',
        desc: '位于极光雪松镇东侧高台的星轨缆车站，前往极光雪松镇即可乘缆车登顶！',
        badgeText:
          currentZone === 'cloud_observatory'
            ? '当前所在 · 云钟天文馆'
            : cloudObservatoryCleared
              ? '已重鸣 · 缆车站开放'
              : '星轨缆车站 · 待重鸣',
        badgeTone:
          currentZone === 'cloud_observatory'
            ? 'current'
            : cloudObservatoryCleared
              ? 'purified'
              : 'mystery',
        actionLabel: '前往极光雪松镇',
        onAction: () => handleGo('aurora'),
      });
    };

    return (
      <svg
        key="map-towns"
        role="group"
        aria-label={headerTitle}
        viewBox="0 0 900 470"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-[1] block h-full w-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="tmK404Mist" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#581c87" stopOpacity="0.42" />
            <stop offset="65%" stopColor="#312e81" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle Mystical Mist Aura over the South-Center K404 Strait */}
        <ellipse cx="476" cy="346" rx="96" ry="62" fill="url(#tmK404Mist)" pointerEvents="none" />

        {/* ================= RAILWAY TRACKS + LIVE ANIMATED MINIATURE TRAINS ================= */}
        <g fill="none" strokeLinecap="round" opacity="0.92">
          {/* Dongdong (262,214) <-> Fortress (132,100) */}
          <path d="M 248 202 Q 192 152 146 110" stroke="#1e293b" strokeWidth="5.2" />
          <path d="M 248 202 Q 192 152 146 110" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Dongdong (262,214) <-> Aurora Pine Snow Town (348,78) */}
          <path id="townsAuroraRail" d="M 272 194 Q 308 140 342 94" stroke="#1e3a5f" strokeWidth="6.5" />
          <path d="M 272 194 Q 308 140 342 94" stroke="#78350f" strokeWidth="4.2" strokeDasharray="3 5" />
          <path d="M 272 194 Q 308 140 342 94" stroke="#bae6fd" strokeWidth="1.9" />
          {/* Dongdong (262,214) <-> School (160,360) */}
          <path d="M 248 238 Q 204 302 172 348" stroke="#78350f" strokeWidth="5.2" />
          <path d="M 248 238 Q 204 302 172 348" stroke="#fde68a" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Dongdong (262,214) <-> Zhaosheng Tower (552,96) */}
          <path d="M 294 198 Q 418 130 536 102" stroke="#4c1d95" strokeWidth="5.2" />
          <path d="M 294 198 Q 418 130 536 102" stroke="#fbbf24" strokeWidth="1.8" strokeDasharray="4 5" />
          {/* Zhaosheng (552,94) <-> Seaside (712,194) */}
          <path d="M 578 106 Q 648 142 696 180" stroke="#4c1d95" strokeWidth="4.8" opacity="0.86" />
          <path d="M 578 106 Q 648 142 696 180" stroke="#fde047" strokeWidth="1.6" strokeDasharray="4 5" />
          {/* Inter-Provincial Trunk Lines exiting East toward Maple Town & Coral Island */}
          <path d="M 578 86 Q 690 54 812 44" stroke="#7c2d12" strokeWidth="6" opacity="0.88" />
          <path d="M 578 86 Q 690 54 812 44" stroke="#fed7aa" strokeWidth="1.9" strokeDasharray="5 5" />
          <path d="M 728 214 Q 778 262 812 308" stroke="#0e7490" strokeWidth="6" opacity="0.88" />
          <path d="M 728 214 Q 778 262 812 308" stroke="#67e8f9" strokeWidth="1.9" strokeDasharray="5 5" />
        </g>

        {/* Live Animated Snow Express Train on the Dongdong <-> Aurora Snow Line (when unlocked)! */}
        {auroraRegionOpen && (
          <g pointerEvents="none" transform={reducedMotion ? 'translate(308, 142) rotate(-55)' : undefined}>
            <rect x="-9" y="-3.2" width="18" height="6.4" rx="1" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1" />
            <rect x="-6" y="-1.4" width="3.5" height="2.2" fill="#fef08a" />
            <rect x="-0.5" y="-1.4" width="3.5" height="2.2" fill="#fef08a" />
            <rect x="4.5" y="-1.4" width="3" height="2.2" fill="#bae6fd" />
            {!reducedMotion && (
              <animateMotion dur="6.4s" repeatCount="indefinite" rotate="auto">
                <mpath href="#townsAuroraRail" />
              </animateMotion>
            )}
          </g>
        )}

        {/* Clickable Inter-Provincial Railway Signposts & 404 Zoo Landmark on Lv.1 Map */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={mapleRegionOpen ? '乘赤枫干线前往赤枫古镇' : '赤枫古镇（迷雾封锁）'}
          transform="translate(806, 44)"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('maple_town');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('maple_town'))}
          onMouseEnter={focusSignMaple}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusSignMaple();
            setFocusedPinId('sign_maple');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'sign_maple' ? null : prev));
            setFocusedPinId((prev) => (prev === 'sign_maple' ? null : prev));
          }}
        >
          {focusedPinId === 'sign_maple' && (
            <rect x="-80" y="-17" width="160" height="34" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
          )}
          <rect x="-74" y="-11" width="152" height="26" rx="0" fill="#1c1108" opacity="0.48" />
          <rect
            x="-76"
            y="-13"
            width="152"
            height="26"
            rx="0"
            fill={!mapleRegionOpen ? '#334155' : mapleParadeCleared ? '#92400e' : '#7c2d12'}
            stroke={
              hoveredNodeId === 'sign_maple'
                ? '#fde047'
                : !mapleRegionOpen
                  ? '#cbd5e1'
                  : mapleParadeCleared
                    ? '#fef08a'
                    : '#fdba74'
            }
            strokeWidth="1.7"
          />
          {!mapleRegionOpen && <SvgPixelLock x={-62} y={0} scale={0.95} />}
          <text
            x={!mapleRegionOpen ? 8 : 0}
            y="3.5"
            textAnchor="middle"
            fontSize="9.6"
            fontWeight="900"
            fill={!mapleRegionOpen ? '#e2e8f0' : '#ffedd5'}
          >
            {!mapleRegionOpen
              ? '赤枫古镇 · 迷雾封锁'
              : mapleParadeCleared
                ? '赤枫鸟居已净化 →'
                : '赤枫古镇 · 待净化 →'}
          </text>
        </g>
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={coralRegionOpen ? '乘珊瑚海铁联运前往珊瑚珍珠岛' : '珊瑚珍珠岛（迷雾封锁）'}
          transform="translate(806, 312)"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('coral_island');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('coral_island'))}
          onMouseEnter={focusSignCoral}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusSignCoral();
            setFocusedPinId('sign_coral');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'sign_coral' ? null : prev));
            setFocusedPinId((prev) => (prev === 'sign_coral' ? null : prev));
          }}
        >
          {focusedPinId === 'sign_coral' && (
            <rect x="-80" y="-17" width="160" height="34" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
          )}
          <rect x="-74" y="-11" width="152" height="26" rx="0" fill="#1c1108" opacity="0.48" />
          <rect
            x="-76"
            y="-13"
            width="152"
            height="26"
            rx="0"
            fill={!coralRegionOpen ? '#334155' : ghostShipCleared ? '#0f766e' : '#0e7490'}
            stroke={
              hoveredNodeId === 'sign_coral'
                ? '#fde047'
                : !coralRegionOpen
                  ? '#cbd5e1'
                  : ghostShipCleared
                    ? '#fef08a'
                    : '#67e8f9'
            }
            strokeWidth="1.7"
          />
          {!coralRegionOpen && <SvgPixelLock x={-62} y={0} scale={0.95} />}
          <text
            x={!coralRegionOpen ? 8 : 0}
            y="3.5"
            textAnchor="middle"
            fontSize="9.6"
            fontWeight="900"
            fill={!coralRegionOpen ? '#e2e8f0' : '#ecfeff'}
          >
            {!coralRegionOpen
              ? '珊瑚珍珠岛 · 迷雾封锁'
              : ghostShipCleared
                ? '黄金帆船复航 →'
                : '珊瑚幽灵船 · 待净化 →'}
          </text>
        </g>
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={zooRegionOpen ? '404 动物园' : '404 动物园（迷雾封锁）'}
          transform="translate(744, 392)"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('zoo_plaza');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('zoo_plaza'))}
          onMouseEnter={focusSignZoo}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusSignZoo();
            setFocusedPinId('sign_zoo');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'sign_zoo' ? null : prev));
            setFocusedPinId((prev) => (prev === 'sign_zoo' ? null : prev));
          }}
        >
          {playerInZoo && zooRegionOpen && (
            <CurrentLocationBeacon x={0} y={0} color="#38bdf8" ringRadius={32} reducedMotion={reducedMotion} />
          )}
          {focusedPinId === 'sign_zoo' && (
            <rect x="-86" y="-18" width="172" height="36" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
          )}
          <rect x="-80" y="-12" width="164" height="28" rx="0" fill="#1c1108" opacity="0.52" />
          <rect
            x="-82"
            y="-14"
            width="164"
            height="28"
            rx="0"
            fill={!zooRegionOpen ? '#334155' : midnightZooCleared ? '#b45309' : '#1e1b4b'}
            stroke={
              hoveredNodeId === 'sign_zoo'
                ? '#fde047'
                : !zooRegionOpen
                  ? '#cbd5e1'
                  : midnightZooCleared
                    ? '#fef08a'
                    : '#38bdf8'
            }
            strokeWidth="1.8"
          />
          {!zooRegionOpen && <SvgPixelLock x={-67} y={0} scale={0.95} />}
          <text
            x={!zooRegionOpen ? 8 : 0}
            y="3.8"
            textAnchor="middle"
            fontSize="9.6"
            fontWeight="900"
            fill={!zooRegionOpen ? '#e2e8f0' : midnightZooCleared ? '#fffbeb' : '#e0f2fe'}
          >
            {!zooRegionOpen
              ? '404动物园 · 迷雾封锁'
              : midnightZooCleared
                ? '404星海动物园 · 已开放'
                : '404动物园 · 异象待净化'}
          </text>
        </g>

        {/* Active Scenic Coastal Main Line: Dongdong (262,214) -> Seaside (712,194) */}
        <path
          id="townsMainRail"
          d="M 278 212 C 400 196, 554 186, 694 196"
          fill="none"
          stroke="#292524"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          d="M 278 212 C 400 196, 554 186, 694 196"
          fill="none"
          stroke="#fef3c7"
          strokeWidth="2.2"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />

        {/* K404 Midnight Viaduct Branch Line: Dongdong -> K404 (476,346) -> Seaside */}
        <path
          id="townsK404Rail"
          d="M 280 228 C 350 288, 410 340, 476 346 C 556 352, 636 286, 696 212"
          fill="none"
          stroke={railwayPurified ? '#6d28d9' : '#881337'}
          strokeWidth="6.2"
          strokeLinecap="round"
          opacity="0.9"
        />
        <path
          d="M 280 228 C 350 288, 410 340, 476 346 C 556 352, 636 286, 696 212"
          fill="none"
          stroke={railwayPurified ? '#fde047' : '#fda4af'}
          strokeWidth="1.9"
          strokeDasharray="5 6"
          strokeLinecap="round"
        />

        {/* Live Animated Miniature Pixel Train gliding along the Coastal Main Line (when Seaside unlocked)! */}
        {seasideRegionOpen && (
          <g pointerEvents="none" transform={reducedMotion ? 'translate(480, 195) rotate(-3)' : undefined}>
            {railwayPurified && <ellipse cx="-12" cy="0" rx="10" ry="4" fill="#c084fc" opacity="0.5" />}
            <rect
              x="-13"
              y="-4.5"
              width="24"
              height="9"
              rx="1"
              fill={railwayPurified ? '#4c1d95' : '#059669'}
              stroke={railwayPurified ? '#fbbf24' : '#064e3b'}
              strokeWidth="1.2"
            />
            <rect x="-10" y="-2.2" width="4.5" height="3.2" fill="#fde047" />
            <rect x="-3.5" y="-2.2" width="4.5" height="3.2" fill="#fde047" />
            <rect x="3" y="-2.2" width="4.5" height="3.2" fill={railwayPurified ? '#38bdf8' : '#e0f2fe'} />
            <polygon points="11,-3 16,0 11,3" fill="#fde047" opacity="0.85" />
            {!reducedMotion && (
              <animateMotion dur="7.8s" repeatCount="indefinite" rotate="auto">
                <mpath href="#townsMainRail" />
              </animateMotion>
            )}
          </g>
        )}

        {/* Compass Rose in Open Eastern Ocean */}
        <CompassRoseEmblem x={846} y={118} scale={0.92} />

        {/* ================= 7 INTERACTIVE TOWN NODES ================= */}
        {/* 1. 东东绒谷小镇 / 福瑞小镇 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={TOWN_DISPLAY_NAME}
          onClick={(e) => {
            e.stopPropagation();
            goLevel('town_interior', 'dongdong');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => goLevel('town_interior', 'dongdong'))}
          onMouseEnter={focusTownDongdong}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownDongdong();
            setFocusedPinId('town_dongdong');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_dongdong' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_dongdong' ? null : prev));
          }}
        >
          <rect x={182} y={156} width={160} height={138} fill="transparent" pointerEvents="all" />
          {playerInDongdong && <CurrentLocationBeacon x={262} y={214} color="#ef4444" ringRadius={38} reducedMotion={reducedMotion} />}
          <TownDongdongIcon x={262} y={214} scale={1.12} />
          <g transform="translate(262, 168)">
            <rect x="-30" y="-9" width="60" height="16" rx="0" fill="#15803d" stroke="#dcfce7" strokeWidth="1.2" />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.8" fontWeight="900" fill="#ffffff">
              安全乡
            </text>
          </g>
          <MapNodePlaque
            x={262}
            y={272}
            title={TOWN_DISPLAY_NAME}
            sub={playerInDongdong ? '当前所在 · 点击看内部' : '点击进入小镇内部全图'}
            isCurrent={playerInDongdong}
            isHovered={hoveredNodeId === 'town_dongdong'}
            isFocused={focusedPinId === 'town_dongdong'}
            isOpen
            accentColor="#16a34a"
            width={154}
            friends={getFriendsForMapNode('town_dongdong', npcRadarByZone)}
          />
        </g>

        {/* 2. 潮汐灯塔海滨镇 (Blocked from drilling into interior when locked!) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={seasideRegionOpen ? '潮汐灯塔海滨镇' : '潮汐灯塔海滨镇（迷雾封锁）'}
          onClick={(e) => {
            e.stopPropagation();
            if (seasideRegionOpen) {
              goLevel('town_interior', 'seaside');
            } else {
              handleGo('seaside');
            }
          }}
          onKeyDown={(e) =>
            handleSvgNodeKeyDown(e, () =>
              seasideRegionOpen ? goLevel('town_interior', 'seaside') : handleGo('seaside')
            )
          }
          onMouseEnter={focusTownSeaside}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownSeaside();
            setFocusedPinId('town_seaside');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_seaside' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_seaside' ? null : prev));
          }}
        >
          <rect x={628} y={136} width={168} height={140} fill="transparent" pointerEvents="all" />
          {playerInSeaside && seasideRegionOpen && (
            <CurrentLocationBeacon x={712} y={194} color="#ef4444" ringRadius={38} reducedMotion={reducedMotion} />
          )}
          <g opacity={seasideRegionOpen ? 1 : 0.62}>
            <TownSeasideIcon x={712} y={194} scale={1.12} reducedMotion={reducedMotion} />
          </g>
          <g transform="translate(712, 148)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="0"
              fill={!seasideRegionOpen ? '#334155' : lighthouseCleared ? '#b45309' : '#1e3a5f'}
              stroke={!seasideRegionOpen ? '#cbd5e1' : lighthouseCleared ? '#fef08a' : '#7dd3fc'}
              strokeWidth="1.2"
            />
            {!seasideRegionOpen && <SvgPixelLock x={-41} y={-0.5} scale={0.82} />}
            <text
              x={!seasideRegionOpen ? 6 : 0}
              y="2.5"
              textAnchor="middle"
              fontSize="8.2"
              fontWeight="900"
              fill="#ffffff"
            >
              {!seasideRegionOpen
                ? '迷雾封锁 · 序章解锁'
                : lighthouseCleared
                  ? '星光灯塔重燃'
                  : '雾海灯塔 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={712}
            y={254}
            title="潮汐灯塔海滨镇"
            sub={
              !seasideRegionOpen
                ? '迷雾封锁 · 完成序章解锁'
                : playerInSeaside
                  ? '当前所在 · 点击看内部'
                  : lighthouseCleared
                    ? '已净化 · 点击看海滨全图'
                    : '雾海异象 · 点击看内部'
            }
            isCurrent={playerInSeaside && seasideRegionOpen}
            isHovered={hoveredNodeId === 'town_seaside'}
            isFocused={focusedPinId === 'town_seaside'}
            isOpen={seasideRegionOpen}
            accentColor={!seasideRegionOpen ? '#64748b' : lighthouseCleared ? '#f59e0b' : '#0284c7'}
            width={162}
            exploreStatus={seasideRegionOpen ? outerExploreTelemetry.seaside : undefined}
          />
        </g>

        {/* 3. K404 午夜迷雾铁道 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="K404 午夜迷雾铁道"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('train');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('train'))}
          onMouseEnter={focusTownK404}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownK404();
            setFocusedPinId('town_k404');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_k404' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_k404' ? null : prev));
          }}
        >
          <rect x={390} y={292} width={172} height={134} fill="transparent" pointerEvents="all" />
          {playerInTrain && <CurrentLocationBeacon x={476} y={346} color="#c084fc" ringRadius={36} reducedMotion={reducedMotion} />}
          <TownK404TrainIcon x={476} y={346} scale={1.08} purified={railwayPurified} />
          <g transform="translate(476, 304)">
            <rect
              x="-52"
              y="-9"
              width="104"
              height="16"
              rx="0"
              fill={railwayPurified ? '#b45309' : '#881337'}
              stroke={railwayPurified ? '#fef08a' : '#fda4af'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#fffbeb">
              {railwayPurified ? 'K404星穹专列已净化' : '异象笼罩 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={476}
            y={404}
            title={railwayPurified ? 'K404 星穹专列铁道' : 'K404 午夜迷雾铁道'}
            sub={
              playerInTrain
                ? '乘车探秘中 · 点击返回'
                : railwayPurified
                  ? '已净化 · 点击登车重温'
                  : '午夜异象 · 点击登车'
            }
            isCurrent={playerInTrain}
            isHovered={hoveredNodeId === 'town_k404'}
            isFocused={focusedPinId === 'town_k404'}
            isOpen
            accentColor={railwayPurified ? '#f59e0b' : '#e11d48'}
            width={166}
          />
        </g>

        {/* 4. 云杉雪岭 · 雾岭老宅堡垒 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="雾岭三层老宅堡垒"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('fortress');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('fortress'))}
          onMouseEnter={focusTownSpruce}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownSpruce();
            setFocusedPinId('town_spruce');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_spruce' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_spruce' ? null : prev));
          }}
        >
          <rect x={60} y={46} width={144} height={124} fill="transparent" pointerEvents="all" />
          {playerInFortress && <CurrentLocationBeacon x={132} y={100} color="#f59e0b" ringRadius={34} reducedMotion={reducedMotion} />}
          <TownSpruceOnsenIcon x={132} y={100} scale={1.02} />
          <g transform="translate(132, 58)">
            <rect
              x="-44"
              y="-8.5"
              width="88"
              height="15.5"
              rx="0"
              fill={moshiCleared ? '#b45309' : '#0f766e'}
              stroke="#fef08a"
              strokeWidth="1.2"
            />
            <text x="0" y="2.4" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#ffffff">
              {moshiCleared ? '末世重生 · 已通' : '末世重生 · 可玩'}
            </text>
          </g>
          <MapNodePlaque
            x={132}
            y={148}
            title="雾岭老宅堡垒"
            sub={playerInFortress ? '当前所在 · 点击返回' : '点击进入雪岭广场'}
            isCurrent={playerInFortress}
            isHovered={hoveredNodeId === 'town_spruce'}
            isFocused={focusedPinId === 'town_spruce'}
            isOpen
            accentColor="#0f766e"
            width={136}
            exploreStatus={outerExploreTelemetry.fortress}
          />
        </g>

        {/* 5. 枫影古巷 · 绒谷第一学园 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="绒谷第一学园"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('school');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('school'))}
          onMouseEnter={focusTownMaple}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownMaple();
            setFocusedPinId('town_maple');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_maple' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_maple' ? null : prev));
          }}
        >
          <rect x={82} y={305} width={156} height={128} fill="transparent" pointerEvents="all" />
          {playerInSchool && <CurrentLocationBeacon x={160} y={360} color="#ef4444" ringRadius={36} reducedMotion={reducedMotion} />}
          <TownMapleAcademyIcon x={160} y={360} scale={1.04} />
          <g transform="translate(160, 316)">
            <rect
              x="-46"
              y="-9"
              width="92"
              height="16"
              rx="0"
              fill={gaokaoCleared ? '#b45309' : '#2563eb'}
              stroke="#fef08a"
              strokeWidth="1.2"
            />
            <text x="0" y="2.4" textAnchor="middle" fontSize="8.3" fontWeight="900" fill="#ffffff">
              {gaokaoCleared ? '重启高三 · 已通' : '重启高三 · 可玩'}
            </text>
          </g>
          <MapNodePlaque
            x={160}
            y={410}
            title="绒谷第一学园"
            sub={playerInSchool ? '当前所在 · 点击进入' : '点击前往校园演剧本'}
            isCurrent={playerInSchool}
            isHovered={hoveredNodeId === 'town_maple'}
            isFocused={focusedPinId === 'town_maple'}
            isOpen
            accentColor="#2563eb"
            width={150}
            exploreStatus={outerExploreTelemetry.school}
          />
        </g>

        {/* 6. 绒海金融港 · 昭盛绒光集团大楼 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="昭盛绒光集团大楼"
          onClick={(e) => {
            e.stopPropagation();
            handleGo('zhaosheng');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('zhaosheng'))}
          onMouseEnter={focusTownZhaosheng}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownZhaosheng();
            setFocusedPinId('town_zhaosheng');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_zhaosheng' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_zhaosheng' ? null : prev));
          }}
        >
          <rect x={480} y={55} width={144} height={111} fill="transparent" pointerEvents="all" />
          {playerInZhaosheng && <CurrentLocationBeacon x={552} y={96} color="#f59e0b" ringRadius={34} reducedMotion={reducedMotion} />}
          <TownZhaoshengTowerIcon x={552} y={96} scale={1.04} />
          <g transform="translate(552, 63)">
            <rect
              x="-44"
              y="-8.5"
              width="88"
              height="15.5"
              rx="0"
              fill={zhenjiaCleared ? '#b45309' : '#6d28d9'}
              stroke="#fde047"
              strokeWidth="1.2"
            />
            <text x="0" y="2.4" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#fef9c3">
              {zhenjiaCleared ? '真假千金 · 已通' : '真假千金 · 可玩'}
            </text>
          </g>
          <MapNodePlaque
            x={552}
            y={144}
            title="昭盛集团大楼"
            sub={playerInZhaosheng ? '当前所在 · 点击返回' : '点击前往金融港广场'}
            isCurrent={playerInZhaosheng}
            isHovered={hoveredNodeId === 'town_zhaosheng'}
            isFocused={focusedPinId === 'town_zhaosheng'}
            isOpen
            accentColor="#7c3aed"
            width={138}
            exploreStatus={outerExploreTelemetry.zhaosheng}
          />
        </g>

        {/* 7. 极光雪松镇 & 暴风雪山庄 (Dynamically gated by auroraRegionOpen) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={auroraRegionOpen ? '极光雪松镇与暴风雪山庄' : '极光雪松镇（迷雾封锁）'}
          onClick={(e) => {
            e.stopPropagation();
            handleGo('aurora');
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('aurora'))}
          onMouseEnter={focusTownAurora}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTownAurora();
            setFocusedPinId('town_aurora');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'town_aurora' ? null : prev));
            setFocusedPinId((prev) => (prev === 'town_aurora' ? null : prev));
          }}
        >
          <rect x={273} y={26} width={150} height={120} fill="transparent" pointerEvents="all" />
          {(currentZone === 'aurora' || currentZone === 'snowstorm_manor') && auroraRegionOpen && (
            <CurrentLocationBeacon x={348} y={78} color="#38bdf8" ringRadius={32} reducedMotion={reducedMotion} />
          )}
          <g opacity={auroraRegionOpen ? 1 : 0.62}>
            <CountryAuroraPeaksIcon x={348} y={78} scale={0.74} />
          </g>
          <g transform="translate(348, 38)">
            <rect
              x="-52"
              y="-8.5"
              width="104"
              height="15.5"
              rx="0"
              fill={!auroraRegionOpen ? '#334155' : snowstormCleared ? '#b45309' : '#4338ca'}
              stroke={!auroraRegionOpen ? '#cbd5e1' : snowstormCleared ? '#fef08a' : '#bae6fd'}
              strokeWidth="1.2"
            />
            {!auroraRegionOpen && <SvgPixelLock x={-41} y={-0.5} scale={0.82} />}
            <text
              x={!auroraRegionOpen ? 6 : 0}
              y="2.4"
              textAnchor="middle"
              fontSize="8.2"
              fontWeight="900"
              fill="#ffffff"
            >
              {!auroraRegionOpen
                ? '迷雾封锁 · 主线解锁'
                : snowstormCleared
                  ? '雪松暖庄已净化'
                  : '暴风雪异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={348}
            y={124}
            title="极光雪松镇"
            sub={
              !auroraRegionOpen
                ? '迷雾封锁 · 推进主线解锁'
                : currentZone === 'aurora' || currentZone === 'snowstorm_manor'
                  ? '当前所在 · 点击返回'
                  : snowstormCleared
                    ? '已净化 · 雪松暖庄'
                    : '异象笼罩 · 暴风雪山庄'
            }
            isCurrent={(currentZone === 'aurora' || currentZone === 'snowstorm_manor') && auroraRegionOpen}
            isHovered={hoveredNodeId === 'town_aurora'}
            isFocused={focusedPinId === 'town_aurora'}
            isOpen={auroraRegionOpen}
            accentColor={!auroraRegionOpen ? '#64748b' : snowstormCleared ? '#f59e0b' : '#0284c7'}
            width={144}
            friends={auroraRegionOpen ? getFriendsForMapNode('town_aurora', npcRadarByZone) : undefined}
            exploreStatus={auroraRegionOpen ? outerExploreTelemetry.aurora : undefined}
          />
        </g>

        {/* 7B. 云钟天文馆 — Linked Sky-Spire Cable Car Landmark East of 极光雪松镇 */}
        <path
          d="M 370 70 Q 398 52 421 44"
          fill="none"
          stroke={auroraRegionOpen ? '#38bdf8' : '#94a3b8'}
          strokeWidth="2.2"
          strokeDasharray="4 3.5"
          strokeLinecap="round"
          opacity={auroraRegionOpen ? 0.92 : 0.65}
          pointerEvents="none"
        />
        <rect
          x="394"
          y="53"
          width="5"
          height="3.5"
          fill={auroraRegionOpen ? '#fef08a' : '#cbd5e1'}
          stroke="#0f172a"
          strokeWidth="0.8"
          pointerEvents="none"
        />
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label={auroraRegionOpen ? '云钟天文馆（经极光雪松镇乘缆车登顶）' : '停摆的云钟天文馆（迷雾封锁）'}
          transform="translate(488, 42)"
          onClick={(e) => {
            e.stopPropagation();
            focusCloudObservatory();
            if (auroraRegionOpen) {
              handleGo('aurora');
            } else {
              soundEngine.playHurt();
              const lockInfo = getWorldZoneLockInfo('cloud_observatory', loadMainStoryState());
              setLockNotice(
                `停摆的云钟天文馆尚未解锁 · ${lockInfo.lockReason || '推进主线解锁极光雪松镇后即可乘缆车登顶。'}`
              );
              setFocusedRegionCrumb({ label: '停摆的云钟天文馆', locked: true });
            }
          }}
          onKeyDown={(e) =>
            handleSvgNodeKeyDown(e, () => {
              focusCloudObservatory();
              if (auroraRegionOpen) {
                handleGo('aurora');
              } else {
                soundEngine.playHurt();
                const lockInfo = getWorldZoneLockInfo('cloud_observatory', loadMainStoryState());
                setLockNotice(
                  `停摆的云钟天文馆尚未解锁 · ${lockInfo.lockReason || '推进主线解锁极光雪松镇后即可乘缆车登顶。'}`
                );
                setFocusedRegionCrumb({ label: '停摆的云钟天文馆', locked: true });
              }
            })
          }
          onMouseEnter={focusCloudObservatory}
          onPointerEnter={focusCloudObservatory}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCloudObservatory();
            setFocusedPinId('cloud_observatory');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'cloud_observatory' ? null : prev));
            setFocusedPinId((prev) => (prev === 'cloud_observatory' ? null : prev));
          }}
        >
          <rect x={-64} y={-12} width={128} height={24} fill="transparent" pointerEvents="all" />
          {currentZone === 'cloud_observatory' && auroraRegionOpen && (
            <CurrentLocationBeacon x={0} y={0} color="#38bdf8" ringRadius={28} reducedMotion={reducedMotion} />
          )}
          {focusedPinId === 'cloud_observatory' && (
            <rect x="-67" y="-15" width="134" height="30" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
          )}
          <rect x="-61" y="-9" width="126" height="22" rx="0" fill="#0f172a" opacity="0.5" pointerEvents="none" />
          <rect
            x="-63"
            y="-11"
            width="126"
            height="22"
            rx="0"
            fill={
              !auroraRegionOpen
                ? '#334155'
                : currentZone === 'cloud_observatory'
                  ? '#1d4ed8'
                  : cloudObservatoryCleared
                    ? '#92400e'
                    : '#0c4a6e'
            }
            stroke={
              hoveredNodeId === 'cloud_observatory'
                ? '#fde047'
                : !auroraRegionOpen
                  ? '#cbd5e1'
                  : cloudObservatoryCleared
                    ? '#fef08a'
                    : '#38bdf8'
            }
            strokeWidth="1.6"
            pointerEvents="none"
          />
          {!auroraRegionOpen && (
            <g pointerEvents="none">
              <SvgPixelLock x={-50} y={0} scale={0.85} />
            </g>
          )}
          <text
            x={!auroraRegionOpen ? 8 : 0}
            y="3.2"
            textAnchor="middle"
            fontSize="8.9"
            fontWeight="900"
            fill={!auroraRegionOpen ? '#e2e8f0' : cloudObservatoryCleared ? '#fffbeb' : '#e0f2fe'}
            pointerEvents="none"
          >
            {!auroraRegionOpen
              ? '云钟天文馆 · 封锁'
              : cloudObservatoryCleared
                ? '云钟天文馆 · 已重鸣'
                : '云钟天文馆 · 缆车站'}
          </text>
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(16, 14)" pointerEvents="none">
          <rect x="2" y="3" width="232" height="28" rx="0" fill="#0f172a" opacity="0.52" />
          <rect x="0" y="0" width="232" height="28" rx="0" fill="#2d190b" stroke="#e5b979" strokeWidth="1.7" opacity="0.96" />
          <rect x="3" y="3" width="226" height="22" rx="0" fill="none" stroke="#a87236" strokeWidth="0.9" />
          <rect x="9" y="11.5" width="5" height="5" fill="#4ade80" />
          <rect x="218" y="11.5" width="5" height="5" fill="#4ade80" />
          <text x="116" y="18.2" textAnchor="middle" fontSize="11.3" fontWeight="900" fill="#fef3c7">
            绒海市辖区 · 小镇铁路图 (Lv.1)
          </text>
        </g>

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="0" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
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
   * LEVEL 0-B: SEASIDE TOWN INTERIOR — 潮汐灯塔海滨镇 · 内部全图 (900x470)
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

    const focusCoastStation = () => {
      setHoveredNodeId('coast_station');
      setInspectedNode({
        id: 'coast_station',
        emoji: '◆',
        title: '潮汐海滨车站',
        desc: SEASIDE_LANDMARKS[0].desc,
        badgeText: '返回森林车站',
        badgeTone: 'open',
        actionLabel: '乘车返回森林车站',
        onAction: () => handleGo('station'),
      });
    };
    const focusTideCove = () => {
      setHoveredNodeId('tide_cove');
      setInspectedNode({
        id: 'tide_cove',
        emoji: '◆',
        title: '潮汐赶海滩',
        desc: SEASIDE_LANDMARKS[1].desc,
        badgeText: playerInSeaside ? '当前海滨场景' : '点击瞬移赶海',
        badgeTone: playerInSeaside ? 'current' : 'open',
        actionLabel: playerInSeaside ? '继续漫步海滨' : '瞬移去赶海',
        onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[1]),
      });
    };
    const focusOtterCafe = () => {
      setHoveredNodeId('otter_cafe');
      setInspectedNode({
        id: 'otter_cafe',
        emoji: '◆',
        title: '海獭阿浪小馆',
        desc: SEASIDE_LANDMARKS[2].desc,
        badgeText: '海景咖啡馆',
        badgeTone: 'open',
        actionLabel: '前往海獭小馆',
        onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[2]),
      });
    };
    const focusFishingPier = () => {
      setHoveredNodeId('fishing_pier');
      setInspectedNode({
        id: 'fishing_pier',
        emoji: '◆',
        title: '栈桥深海钓台',
        desc: SEASIDE_LANDMARKS[3].desc,
        badgeText: '深海垂钓点',
        badgeTone: 'open',
        actionLabel: '前往深海钓台',
        onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[3]),
      });
    };
    const focusLighthouse = () => {
      setHoveredNodeId('lighthouse');
      setInspectedNode({
        id: 'lighthouse',
        emoji: '◆',
        title: lighthouseCleared ? '星光古灯塔 · 已净化重燃' : '雾海古灯塔 · 异象笼罩',
        desc: lighthouseCleared
          ? '星光灯塔重燃！二十八年浓雾散尽，旋转的金色星光稳稳照亮海湾，迎接归港航船！'
          : '矗立在海岬悬崖的红白条纹灯塔正被诡秘海雾异象笼罩，登塔调查往事，重燃守护海湾的星光！',
        badgeText: lighthouseCleared ? '已净化 · 星光灯塔重燃' : '异象笼罩 · 待净化',
        badgeTone: lighthouseCleared ? 'purified' : 'mystery',
        actionLabel: lighthouseCleared ? '前往星光灯塔' : '前往雾海灯塔',
        onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[4]),
      });
    };
    const focusAmberMuseum = () => {
      setHoveredNodeId('amber_museum');
      setInspectedNode({
        id: 'amber_museum',
        emoji: '◆',
        title: amberMuseumCleared ? '第0号展厅·琥珀月台 · 已共鸣' : '第0号展厅·琥珀月台',
        desc: SEASIDE_LANDMARKS[5].desc,
        badgeText:
          currentZone === 'amber_museum'
            ? '当前所在 · SUB-0 展厅'
            : amberMuseumCleared
              ? '已共鸣 · SUB-0 入口'
              : 'SUB-0 入口 · 海滨长廊下',
        badgeTone:
          currentZone === 'amber_museum'
            ? 'current'
            : amberMuseumCleared
              ? 'purified'
              : 'mystery',
        actionLabel: currentZone === 'seaside' ? '继续漫步海滨' : '前往海滨镇',
        onAction: () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[5]),
      });
    };
    const focusK404Status = () => {
      setHoveredNodeId('k404_status');
      setInspectedNode({
        id: 'k404_status',
        emoji: '◆',
        title: railwayPurified ? 'K404 星穹专列 · 已净化编组' : 'K404 午夜迷雾铁道 · 待净化',
        desc: railwayPurified
          ? 'K404星穹专列已净化！炫酷紫金星穹专列已投入海滨专线运行，点击可随时登车体验。'
          : '当前由普通观光列车运营海滨专线；净化异象笼罩的【K404 午夜怪谈列车】即可解锁星穹豪华专列！',
        badgeText: railwayPurified ? '已净化 · K404星穹专列已净化' : '异象笼罩 · 待净化',
        badgeTone: railwayPurified ? 'purified' : 'mystery',
        actionLabel: '登上 K404 列车',
        onAction: () => handleGo('train'),
      });
    };

    return (
      <svg
        key="map-seaside"
        role="group"
        aria-label={headerTitle}
        viewBox="0 0 900 470"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-[1] block h-full w-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >

        {/* Subtle Dotted Coastal Walk Route Linking All 6 Landmarks */}
        <path
          d="M 148 206 C 178 264, 198 308, 218 338 C 296 290, 366 206, 424 166 C 472 222, 498 282, 528 326 C 602 276, 682 224, 748 182"
          fill="none"
          stroke="#fef3c7"
          strokeWidth="2.4"
          strokeDasharray="6 6"
          strokeLinecap="round"
          opacity="0.72"
          pointerEvents="none"
        />
        {/* Violet-Amber Underground Spur from Coastal Boardwalk to SUB-0 Amber Museum */}
        <path
          d="M 556 324 Q 634 316 696 336"
          fill="none"
          stroke="#4c1d95"
          strokeWidth="4.2"
          strokeDasharray="5 5"
          strokeLinecap="round"
          opacity="0.65"
          pointerEvents="none"
        />
        <path
          d="M 556 324 Q 634 316 696 336"
          fill="none"
          stroke="#d8b4fe"
          strokeWidth="2"
          strokeDasharray="5 5"
          strokeLinecap="round"
          opacity="0.92"
          pointerEvents="none"
        />

        {/* ================= 5 INTERACTIVE SEASIDE LANDMARKS ================= */}
        {/* 1. 潮汐海滨车站 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="潮汐海滨车站"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[0])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[0]))}
          onMouseEnter={focusCoastStation}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusCoastStation();
            setFocusedPinId('coast_station');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'coast_station' ? null : prev));
            setFocusedPinId((prev) => (prev === 'coast_station' ? null : prev));
          }}
        >
          <SeasideStationIcon x={132} y={178} scale={1.12} isK404Skin={railwayPurified} />
          <MapNodePlaque
            x={132}
            y={234}
            title="潮汐海滨车站"
            sub="点击乘车返回森林车站"
            isHovered={hoveredNodeId === 'coast_station'}
            isFocused={focusedPinId === 'coast_station'}
            isOpen
            accentColor="#0284c7"
            width={138}
          />
        </g>

        {/* 2. 潮汐赶海滩 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="潮汐赶海滩"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[1])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[1]))}
          onMouseEnter={focusTideCove}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusTideCove();
            setFocusedPinId('tide_cove');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'tide_cove' ? null : prev));
            setFocusedPinId((prev) => (prev === 'tide_cove' ? null : prev));
          }}
        >
          {playerInSeaside && currentZone !== 'amber_museum' && (
            <CurrentLocationBeacon x={218} y={338} color="#0284c7" ringRadius={34} reducedMotion={reducedMotion} />
          )}
          <SeasideTidePoolIcon x={218} y={338} scale={1.12} />
          <MapNodePlaque
            x={218}
            y={392}
            title="潮汐赶海滩"
            sub="3大潮汐池 · 拾贝捉蟹"
            isCurrent={playerInSeaside && currentZone !== 'amber_museum'}
            isHovered={hoveredNodeId === 'tide_cove'}
            isFocused={focusedPinId === 'tide_cove'}
            isOpen
            accentColor="#0ea5e9"
            width={142}
          />
        </g>

        {/* 3. 海獭阿浪小馆 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="海獭阿浪小馆"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[2])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[2]))}
          onMouseEnter={focusOtterCafe}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusOtterCafe();
            setFocusedPinId('otter_cafe');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'otter_cafe' ? null : prev));
            setFocusedPinId((prev) => (prev === 'otter_cafe' ? null : prev));
          }}
        >
          <SeasideOtterCafeIcon x={424} y={152} scale={1.12} />
          <MapNodePlaque
            x={424}
            y={208}
            title="海獭阿浪小馆"
            sub="海鲜浓汤 · 露台下午茶"
            isHovered={hoveredNodeId === 'otter_cafe'}
            isFocused={focusedPinId === 'otter_cafe'}
            isOpen
            accentColor="#d97706"
            width={144}
          />
        </g>

        {/* 4. 栈桥深海钓台 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="栈桥深海钓台"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[3])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[3]))}
          onMouseEnter={focusFishingPier}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusFishingPier();
            setFocusedPinId('fishing_pier');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'fishing_pier' ? null : prev));
            setFocusedPinId((prev) => (prev === 'fishing_pier' ? null : prev));
          }}
        >
          <SeasideFishingPierIcon x={528} y={326} scale={1.12} />
          <MapNodePlaque
            x={528}
            y={384}
            title="栈桥深海钓台"
            sub="原木栈桥 · 远海甩竿"
            isHovered={hoveredNodeId === 'fishing_pier'}
            isFocused={focusedPinId === 'fishing_pier'}
            isOpen
            accentColor="#2563eb"
            width={144}
          />
        </g>

        {/* 5. 星穹古灯塔 / 雾海灯塔 */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="星穹古灯塔"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[4])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[4]))}
          onMouseEnter={focusLighthouse}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusLighthouse();
            setFocusedPinId('lighthouse');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'lighthouse' ? null : prev));
            setFocusedPinId((prev) => (prev === 'lighthouse' ? null : prev));
          }}
        >
          <SeasideLighthouseIcon x={748} y={174} scale={1.14} reducedMotion={reducedMotion} />
          <g transform="translate(748, 118)">
            <rect
              x="-50"
              y="-9"
              width="100"
              height="16.5"
              rx="0"
              fill={lighthouseCleared ? '#b45309' : '#312e81'}
              stroke={lighthouseCleared ? '#fef08a' : '#fda4af'}
              strokeWidth="1.2"
            />
            <text x="0" y="2.6" textAnchor="middle" fontSize="8.3" fontWeight="900" fill="#ffffff">
              {lighthouseCleared ? '星光灯塔重燃' : '雾海异象 · 待净化'}
            </text>
          </g>
          <MapNodePlaque
            x={748}
            y={240}
            title={lighthouseCleared ? '星光古灯塔' : '雾海古灯塔'}
            sub={lighthouseCleared ? '已净化 · 星光灯塔重燃' : '雾海异象笼罩 · 待净化'}
            isHovered={hoveredNodeId === 'lighthouse'}
            isFocused={focusedPinId === 'lighthouse'}
            isOpen
            accentColor={lighthouseCleared ? '#f59e0b' : '#dc2626'}
            width={154}
          />
        </g>

        {/* 6. 第0号展厅·琥珀月台 (SUB-0 Underground Crystal Cave Entrance under Coastal Promenade) */}
        <g
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="第0号展厅·琥珀月台（海滨长廊下 SUB-0 入口）"
          onClick={() => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[5])}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleSeasideLandmarkClick(SEASIDE_LANDMARKS[5]))}
          onMouseEnter={focusAmberMuseum}
          onPointerEnter={focusAmberMuseum}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusAmberMuseum();
            setFocusedPinId('amber_museum');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'amber_museum' ? null : prev));
            setFocusedPinId((prev) => (prev === 'amber_museum' ? null : prev));
          }}
        >
          <rect x={638} y={284} width={148} height={128} fill="transparent" pointerEvents="all" />
          {currentZone === 'amber_museum' && (
            <CurrentLocationBeacon x={712} y={338} color="#a855f7" ringRadius={34} reducedMotion={reducedMotion} />
          )}
          {/* Crisp 16-bit Violet-Amber Crystal Marker matching Seaside PixelDiamondMarker */}
          <g transform="translate(712, 338) scale(1.12)" shapeRendering="crispEdges" pointerEvents="none">
            <rect x="-8" y="14" width="16" height="4" fill="#0f172a" opacity="0.4" />
            <rect x="-5" y="17" width="10" height="2" fill="#0f172a" opacity="0.25" />
            <rect x="-3" y="11" width="6" height="3" fill="#1f1108" />
            <rect x="-1.5" y="14" width="3" height="3" fill="#1f1108" />
            <rect x="-1.5" y="11" width="3" height="3" fill="#a855f7" />
            <rect x="-11" y="-13" width="22" height="26" fill="#1f1108" />
            <rect x="-13" y="-11" width="26" height="22" fill="#1f1108" />
            <rect x="-9" y="-11" width="18" height="22" fill="#a855f7" />
            <rect x="-11" y="-9" width="22" height="18" fill="#a855f7" />
            <rect x="-9" y="-11" width="18" height="2" fill="#f3e8ff" opacity="0.72" />
            <rect x="-9" y="-9" width="18" height="18" fill="#1f1108" />
            <rect x="-7" y="-7" width="14" height="14" fill="#2e1065" />
            {/* Stepped amber-violet crystal prism */}
            <rect x="-2" y="-5" width="4" height="10" fill="#f59e0b" />
            <rect x="-4" y="-3" width="8" height="6" fill="#fbbf24" />
            <rect x="-1" y="-4" width="2" height="3" fill="#fef3c7" />
            <rect x="-6" y="1" width="3" height="4" fill="#c084fc" />
            <rect x="3" y="0" width="3" height="5" fill="#c084fc" />
          </g>
          <g transform="translate(712, 294)" pointerEvents="none">
            <rect
              x="-44"
              y="-8.5"
              width="88"
              height="16"
              rx="0"
              fill={amberMuseumCleared ? '#b45309' : '#4c1d95'}
              stroke={amberMuseumCleared ? '#fef08a' : '#d8b4fe'}
              strokeWidth="1.2"
              pointerEvents="none"
            />
            <text x="0" y="2.6" textAnchor="middle" fontSize="8.3" fontWeight="900" fill="#ffffff" pointerEvents="none">
              {amberMuseumCleared ? '已共鸣' : 'SUB-0 入口'}
            </text>
          </g>
          <g pointerEvents="none">
            <MapNodePlaque
              x={712}
              y={392}
              title="第0号展厅·琥珀月台"
              sub={amberMuseumCleared ? '已共鸣 · 海滨长廊下' : '地下晶洞 · 海滨长廊下'}
              isCurrent={currentZone === 'amber_museum'}
              isHovered={hoveredNodeId === 'amber_museum'}
              isFocused={focusedPinId === 'amber_museum'}
              isOpen
              accentColor={amberMuseumCleared ? '#f59e0b' : '#a855f7'}
              width={148}
            />
          </g>
        </g>

        {/* Top-Right K404 Luxury Observation Car Status Badge */}
        <g
          transform="translate(646, 16)"
          onClick={() => handleGo('train')}
          onMouseEnter={focusK404Status}
          onMouseLeave={() => setHoveredNodeId(null)}
          onFocus={() => {
            focusK404Status();
            setFocusedPinId('k404_status');
          }}
          onBlur={() => {
            setHoveredNodeId((prev) => (prev === 'k404_status' ? null : prev));
            setFocusedPinId((prev) => (prev === 'k404_status' ? null : prev));
          }}
          onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('train'))}
          className="cursor-pointer focus:outline-none"
          role="button"
          tabIndex={0}
          aria-label="K404 列车状态"
        >
          {focusedPinId === 'k404_status' && (
            <rect x="-4" y="-4" width="236" height="36" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
          )}
          <rect x="2" y="3" width="228" height="28" rx="0" fill="#0f172a" opacity="0.48" />
          <rect
            x="0"
            y="0"
            width="228"
            height="28"
            rx="0"
            fill={railwayPurified ? '#3b0764' : '#0c4a6e'}
            stroke={hoveredNodeId === 'k404_status' ? '#fde047' : railwayPurified ? '#facc15' : '#38bdf8'}
            strokeWidth="1.7"
            opacity="0.96"
          />
          <text x="114" y="18" textAnchor="middle" fontSize="10.8" fontWeight="900" fill="#fef3c7">
            {railwayPurified ? 'K404 星穹专列已净化 · 运行中' : 'K404 异象待净化 · 探索专线'}
          </text>
        </g>

        {/* Title Cartouche Banner */}
        <g transform="translate(20, 16)" pointerEvents="none">
          <rect x="2" y="3" width="232" height="28" rx="0" fill="#0f172a" opacity="0.48" />
          <rect x="0" y="0" width="232" height="28" rx="0" fill="#0c4a6e" stroke="#7dd3fc" strokeWidth="1.7" opacity="0.96" />
          <rect x="3" y="3" width="226" height="22" rx="0" fill="none" stroke="#38bdf8" strokeWidth="0.9" opacity="0.7" />
          <rect x="9" y="11.5" width="5" height="5" fill="#7dd3fc" />
          <rect x="218" y="11.5" width="5" height="5" fill="#7dd3fc" />
          <text x="116" y="18.2" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#f0f9ff">
            潮汐灯塔海滨镇 · 内部全图
          </text>
        </g>

        {/* Compass Rose in Open Lower-Right Ocean */}
        <CompassRoseEmblem x={838} y={408} scale={0.96} />

        {/* Gilded Cartographer Frame */}
        <rect x="6" y="6" width="888" height="458" rx="0" fill="none" stroke="#c89454" strokeWidth="2" opacity="0.72" pointerEvents="none" />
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
   * LEVEL 0-A: DONGDONG TOWN INTERIOR — PURE SUNLIT 16-BIT TOWN ATLAS (900x470)
   * Pure geographic map: 6 sunlit valley landmarks + Cabin 4-room dock (zero promo cards!)
   * ======================================================================== */
  const renderDongdongInteriorMap = () => (
    <svg
      key="map-dongdong"
      role="group"
      aria-label={headerTitle}
      viewBox="0 0 900 470"
      preserveAspectRatio="xMidYMid meet"
      className="relative z-[1] block h-full w-full select-none"
      xmlns="http://www.w3.org/2000/svg"
    >

      {/* Non-destructive live seasonal atmospheric tint (keeps HD pixel art 100% crisp) */}
      <rect
        x="0"
        y="0"
        width="900"
        height="470"
        fill={seasonTint.tint}
        opacity={seasonTint.opacity}
        pointerEvents="none"
      />

      {/* Subtle drifting seasonal ambiance motes (spring petals / autumn leaves / winter snow) */}
      {season !== 'summer' && (
        <g pointerEvents="none" opacity="0.82">
          {[
            [116, 84],
            [292, 62],
            [522, 92],
            [674, 68],
            [812, 134],
            [368, 178],
            [596, 232],
          ].map(([px, py], i) => (
            <rect
              key={i}
              x={px}
              y={py}
              width={season === 'winter' ? 3 : 4}
              height={season === 'winter' ? 3 : 2.5}
              fill={season === 'winter' ? '#ffffff' : season === 'spring' ? '#fbcfe8' : '#fb923c'}
            >
              {!reducedMotion && (
                <>
                  <animate
                    attributeName="y"
                    values={`${py};${py + 28};${py}`}
                    dur={`${3.4 + (i % 3) * 0.9}s`}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.2;0.9;0.2"
                    dur={`${3.4 + (i % 3) * 0.9}s`}
                    repeatCount="indefinite"
                  />
                </>
              )}
            </rect>
          ))}
        </g>
      )}

      {/* Title Cartouche Banner (Top-Left Sky) */}
      <g transform="translate(20, 14)" pointerEvents="none">
        <rect x="2" y="3" width="236" height="28" rx="0" fill="#1c1108" opacity="0.52" />
        <rect x="0" y="0" width="236" height="28" rx="0" fill="#2d190b" stroke="#e5b979" strokeWidth="1.7" opacity="0.96" />
        <rect x="3" y="3" width="230" height="22" rx="0" fill="none" stroke="#a87236" strokeWidth="0.9" />
        <rect x="9" y="11.5" width="5" height="5" fill={seasonTint.accent} />
        <rect x="222" y="11.5" width="5" height="5" fill={seasonTint.accent} />
        <text x="118" y="18.2" textAnchor="middle" fontSize="11.4" fontWeight="900" fill="#fef3c7">
          {TOWN_DISPLAY_NAME} · {seasonMeta.label}地图
        </text>
      </g>

      {/* Ornate Compass Rose in Open Upper-Right Sky */}
      <CompassRoseEmblem x={858} y={44} scale={0.78} />

      {/* ================= GEOGRAPHIC EXIT SIGNPOST 1: K404 RAILWAY (NE Tracks) ================= */}
      <path d="M 716 146 Q 748 116 774 96" fill="none" stroke={railwayPurified ? '#facc15' : '#fda4af'} strokeWidth="2" strokeDasharray="4 4" opacity="0.88" pointerEvents="none" />
      <g
        transform="translate(658, 72)"
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo('train'));
          handleGo('train');
        }}
        onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('train'))}
        onMouseEnter={() => {
          setHoveredZone('train');
          scheduleZoneHoverInspect('train');
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone('train');
          setInspectedNode(buildHoveredZoneInfo('train'));
          setFocusedPinId('train');
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === 'train' ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label="K404 午夜怪谈列车"
      >
        {focusedPinId === 'train' && (
          <rect x="-4" y="-4" width="176" height="31" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
        )}
        <rect x="2" y="2.5" width="168" height="23" rx="0" fill="#0f172a" opacity="0.48" />
        <rect
          x="0"
          y="0"
          width="168"
          height="23"
          rx="0"
          fill={hoveredZone === 'train' ? '#3b0764' : '#230c3b'}
          stroke={railwayPurified ? '#fbbf24' : '#f43f5e'}
          strokeWidth="1.5"
        />
        <text x="84" y="15" textAnchor="middle" fontSize="9.3" fontWeight="900" fill="#fef3c7">
          {railwayPurified ? 'K404 星穹专列 · 登车 →' : 'K404 午夜铁道 · 待净化 →'}
        </text>
      </g>

      {/* ================= GEOGRAPHIC EXIT SIGNPOST 2: 404 ZOO EAST GATE ================= */}
      <g
        transform="translate(736, 336)"
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo('zoo_plaza'));
          handleGo('zoo_plaza');
        }}
        onKeyDown={(e) => handleSvgNodeKeyDown(e, () => handleGo('zoo_plaza'))}
        onMouseEnter={() => {
          setHoveredZone('zoo_plaza');
          scheduleZoneHoverInspect('zoo_plaza');
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone('zoo_plaza');
          setInspectedNode(buildHoveredZoneInfo('zoo_plaza'));
          setFocusedPinId('zoo_plaza');
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === 'zoo_plaza' ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label={zooRegionOpen ? '404 动物园' : '404 动物园（迷雾封锁）'}
      >
        {focusedPinId === 'zoo_plaza' && (
          <rect x="-4" y="-4" width="152" height="30" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
        )}
        <rect x="2" y="2.5" width="144" height="22" rx="0" fill="#0f172a" opacity="0.48" />
        <rect
          x="0"
          y="0"
          width="144"
          height="22"
          rx="0"
          fill={!zooRegionOpen ? '#334155' : midnightZooCleared ? '#b45309' : '#171333'}
          stroke={
            hoveredZone === 'zoo_plaza'
              ? '#fde047'
              : !zooRegionOpen
                ? '#cbd5e1'
                : midnightZooCleared
                  ? '#fef08a'
                  : '#38bdf8'
          }
          strokeWidth="1.4"
        />
        {!zooRegionOpen && <SvgPixelLock x={14} y={11} scale={0.85} />}
        <text
          x={!zooRegionOpen ? 80 : 72}
          y="14.5"
          textAnchor="middle"
          fontSize="9"
          fontWeight="900"
          fill={!zooRegionOpen ? '#e2e8f0' : midnightZooCleared ? '#fffbeb' : '#e0f2fe'}
        >
          {!zooRegionOpen
            ? '东门 · 404动物园 (封锁)'
            : midnightZooCleared
              ? '东门 · 404星海动物园 →'
              : '东门 · 404动物园 →'}
        </text>
      </g>

      {/* ================= GEOGRAPHIC EXIT SIGNPOST 3: WINDMILL HONEY VALLEY (South of Farm) ================= */}
      <path
        d="M 168 183 L 168 136"
        fill="none"
        stroke={honeyMillCleared ? '#fef08a' : '#f59e0b'}
        strokeWidth="2.2"
        strokeDasharray="4 3.5"
        opacity="0.92"
        pointerEvents="none"
      />
      <g
        transform="translate(96, 114)"
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo('honey_mill'));
          handleGo('farm');
        }}
        onKeyDown={(e) =>
          handleSvgNodeKeyDown(e, () => {
            clearHoverIntentTimer();
            setInspectedNode(buildHoveredZoneInfo('honey_mill'));
            handleGo('farm');
          })
        }
        onMouseEnter={() => {
          clearHoverIntentTimer();
          setHoveredZone('honey_mill');
          setInspectedNode(buildHoveredZoneInfo('honey_mill'));
        }}
        onPointerEnter={() => {
          clearHoverIntentTimer();
          setHoveredZone('honey_mill');
          setInspectedNode(buildHoveredZoneInfo('honey_mill'));
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone('honey_mill');
          setInspectedNode(buildHoveredZoneInfo('honey_mill'));
          setFocusedPinId('honey_mill');
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === 'honey_mill' ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label="风车蜜坊谷（经像素农场步入）"
      >
        <rect x={0} y={0} width={144} height={22} fill="transparent" pointerEvents="all" />
        {currentZone === 'honey_mill' && (
          <CurrentLocationBeacon x={72} y={11} color="#f59e0b" ringRadius={28} reducedMotion={reducedMotion} />
        )}
        {focusedPinId === 'honey_mill' && (
          <rect x="-4" y="-4" width="152" height="30" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
        )}
        <rect x="2" y="2.5" width="144" height="22" rx="0" fill="#1c1108" opacity="0.48" pointerEvents="none" />
        <rect
          x="0"
          y="0"
          width="144"
          height="22"
          rx="0"
          fill={
            currentZone === 'honey_mill'
              ? '#b45309'
              : hoveredZone === 'honey_mill'
                ? '#78350f'
                : honeyMillCleared
                  ? '#92400e'
                  : '#451a03'
          }
          stroke={
            hoveredZone === 'honey_mill'
              ? '#fde047'
              : honeyMillCleared
                ? '#fef08a'
                : '#f59e0b'
          }
          strokeWidth="1.5"
          pointerEvents="none"
        />
        <text x="72" y="14.5" textAnchor="middle" fontSize="9.1" fontWeight="900" fill="#fef3c7" pointerEvents="none">
          {honeyMillCleared ? '风车蜜坊谷 · 已通关' : '风车蜜坊谷 · 蜜酵案'}
        </text>
      </g>

      {/* ================= GEOGRAPHIC EXIT SIGNPOST 4: MIDNIGHT CINEMA (SE of Night Market) ================= */}
      <path
        d="M 718 393 L 680 358"
        fill="none"
        stroke={midnightCinemaCleared ? '#fef08a' : '#fb7185'}
        strokeWidth="2.2"
        strokeDasharray="4 3.5"
        opacity="0.92"
        pointerEvents="none"
      />
      <g
        transform="translate(604, 336)"
        onClick={() => {
          clearHoverIntentTimer();
          setInspectedNode(buildHoveredZoneInfo('midnight_cinema'));
          handleGo('market');
        }}
        onKeyDown={(e) =>
          handleSvgNodeKeyDown(e, () => {
            clearHoverIntentTimer();
            setInspectedNode(buildHoveredZoneInfo('midnight_cinema'));
            handleGo('market');
          })
        }
        onMouseEnter={() => {
          clearHoverIntentTimer();
          setHoveredZone('midnight_cinema');
          setInspectedNode(buildHoveredZoneInfo('midnight_cinema'));
        }}
        onPointerEnter={() => {
          clearHoverIntentTimer();
          setHoveredZone('midnight_cinema');
          setInspectedNode(buildHoveredZoneInfo('midnight_cinema'));
        }}
        onMouseLeave={() => {
          clearHoverIntentTimer();
          setHoveredZone(null);
        }}
        onFocus={() => {
          clearHoverIntentTimer();
          setHoveredZone('midnight_cinema');
          setInspectedNode(buildHoveredZoneInfo('midnight_cinema'));
          setFocusedPinId('midnight_cinema');
        }}
        onBlur={() => {
          setHoveredZone(null);
          setFocusedPinId((prev) => (prev === 'midnight_cinema' ? null : prev));
        }}
        className="cursor-pointer focus:outline-none"
        role="button"
        tabIndex={0}
        aria-label="午夜老影院·第13排（经福瑞夜市步入）"
      >
        <rect x={0} y={0} width={124} height={22} fill="transparent" pointerEvents="all" />
        {currentZone === 'midnight_cinema' && (
          <CurrentLocationBeacon x={62} y={11} color="#f43f5e" ringRadius={28} reducedMotion={reducedMotion} />
        )}
        {focusedPinId === 'midnight_cinema' && (
          <rect x="-4" y="-4" width="132" height="30" rx="0" fill="none" stroke="#facc15" strokeWidth="2.6" pointerEvents="none" />
        )}
        <rect x="2" y="2.5" width="124" height="22" rx="0" fill="#0f172a" opacity="0.48" pointerEvents="none" />
        <rect
          x="0"
          y="0"
          width="124"
          height="22"
          rx="0"
          fill={
            currentZone === 'midnight_cinema'
              ? '#9f1239'
              : hoveredZone === 'midnight_cinema'
                ? '#7f1d1d'
                : midnightCinemaCleared
                  ? '#92400e'
                  : '#3b0a1a'
          }
          stroke={
            hoveredZone === 'midnight_cinema'
              ? '#fde047'
              : midnightCinemaCleared
                ? '#fef08a'
                : '#fb7185'
          }
          strokeWidth="1.5"
          pointerEvents="none"
        />
        <text x="62" y="14.5" textAnchor="middle" fontSize="9.1" fontWeight="900" fill="#fff1f2" pointerEvents="none">
          {midnightCinemaCleared ? '午夜影院 · 已谢幕' : '午夜影院 · 第13排'}
        </text>
      </g>

      {/* ================= COMPACT CABIN 4-ROOM ARCHITECTURAL DOCK (Open Sunlit Lawn Below Cabin) ================= */}
      <path d="M 462 316 L 446 364" fill="none" stroke="#92400e" strokeWidth="2.6" strokeDasharray="4 3.5" pointerEvents="none" />
      <circle cx="446" cy="364" r="3.2" fill="#f59e0b" stroke="#2b1709" strokeWidth="1" pointerEvents="none" />

      <g>
        <rect x="278" y="365" width="338" height="88" rx="0" fill="#1c1108" opacity="0.42" />
        <rect
          x="276"
          y="362"
          width="338"
          height="88"
          rx="0"
          fill="#fdf5df"
          fillOpacity="0.94"
          stroke="#5c3416"
          strokeWidth="2.2"
        />
        <rect
          x="280"
          y="366"
          width="330"
          height="80"
          rx="0"
          fill="none"
          stroke="#d4a66a"
          strokeWidth="1.1"
          strokeDasharray="4 3"
        />
        <rect x="366" y="352" width="158" height="18" rx="0" fill="#4f2c14" stroke="#e5b979" strokeWidth="1.2" />
        <text x="445" y="364.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fef3c7">
          {CABIN_DOCK_TITLE}
        </text>
      </g>

      {/* Render All 6 Outdoor Landmarks & 4 Cabin Indoor Rooms */}
      {OUTDOOR_PINS.map(renderOverlandPin)}
      {INDOOR_PINS.map(renderIndoorPin)}

      {/* ================= ANTIQUE GILDED CARTOGRAPHER BORDER & CORNER FILIGREE ================= */}
      <rect
        x="6"
        y="6"
        width="888"
        height="458"
        rx="0"
        fill="none"
        stroke="#c89454"
        strokeWidth="2"
        opacity="0.72"
        pointerEvents="none"
      />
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

  const mapAspect = 900 / 470;

  // Keep Tab focus cycling smoothly across all modal controls and focusable SVG <g role="button"> map pins
  const handleModalKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
    const modalEl = modalRef.current;
    if (!modalEl) return;
    const active = document.activeElement;
    if (!(active instanceof HTMLElement || active instanceof SVGElement) || !modalEl.contains(active)) return;
    const focusables = getVisibleModalFocusables(modalEl);
    if (focusables.length === 0) return;
    const idx = focusables.indexOf(active);
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
    if (idx === -1) {
      const target = e.shiftKey ? focusables[focusables.length - 1] : focusables[0];
      target?.focus({ preventScroll: true });
      return;
    }
    const nextIdx = e.shiftKey
      ? (idx - 1 + focusables.length) % focusables.length
      : (idx + 1) % focusables.length;
    focusables[nextIdx]?.focus({ preventScroll: true });
  };

  return (
    <div
      data-px-theme="atlas"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/72 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇探险图集' : '东东的小世界探险图集'}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleModalKeyDown}
        className="px-modal group flex max-h-full flex-col overflow-hidden outline-none sm:h-[min(100%,calc(100vw*470/900+156px),720px)] [@media(max-height:480px)]:h-full"
        style={{
          width: `min(100%, 1120px, max(min(100%, 720px), calc((94dvh - 140px) * ${mapAspect.toFixed(4)} + 8px)))`,
        }}
      >
        {/* ================= TOP GILDED WALNUT ATLAS HEADER (STRICTLY SINGLE-LINE FLEX-NOWRAP) ================= */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-1.5 !px-2.5 sm:gap-2 sm:!px-4 [@media(max-height:480px)]:!py-0.5">
          {/* Top-Left Back Button / Atlas Nameplate */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {mapLevel !== 'country' ? (
              <button
                type="button"
                onClick={handleGoUpLevel}
                className="px-btn min-w-0 max-w-full [@media(max-height:480px)]:shrink-0"
                title="返回上一级地图"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate sm:hidden [@media(max-height:480px)]:!inline">{backButtonShortLabel}</span>
                <span className="hidden truncate sm:inline [@media(max-height:480px)]:!hidden">{backButtonLabel}</span>
              </button>
            ) : (
              <span className="px-plate inline-flex min-w-0 max-w-full items-center gap-1.5 truncate">
                <PixelUiIcon name="map" size={16} className="shrink-0" />
                <span className="min-w-0 truncate">绒星联邦全图</span>
              </span>
            )}

            <div className="hidden min-w-0 items-center gap-1.5 text-sm font-black md:flex">
              <PixelUiIcon name="compass" size={18} />
              <span className="truncate tracking-wide">{headerTitle}</span>
            </div>
          </div>

          {/* Right Action Controls (Active Main Story Quick-Jump + Close) */}
          <div className="flex shrink-0 items-center gap-1.5">
            {activeStoryQuickJump && (
              <button
                type="button"
                onClick={() => handleGo(activeStoryQuickJump.targetZone)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-2 border-[#78350f] bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#d97706] px-2 py-1 text-[11px] font-black text-[#2b1507] shadow-[0_2px_0_#1c1108] transition hover:brightness-105 active:translate-y-[1px] sm:px-2.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
                title={`${activeStoryQuickJump.node.code} ${activeStoryQuickJump.node.title} · ${activeStoryQuickJump.node.objectiveLine}`}
              >
                <PixelUiIcon name="star" size={12} className="shrink-0" />
                <span className="sm:hidden">追踪主线</span>
                <span className="hidden max-w-[230px] truncate sm:inline [@media(max-height:480px)]:max-w-[240px]">
                  <span className="[@media(max-height:480px)]:hidden">[!] </span>追踪主线 · <span className="[@media(max-height:480px)]:hidden">前往</span>{activeStoryQuickJump.targetLabel}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="px-close"
              aria-label="关闭世界地图"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ================= INTERACTIVE BREADCRUMB & 4-TIER SCALE SWITCHER SUB-BAR ================= */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#8c5a2b]/70 bg-[#2d1c11] px-2 py-1.5 text-[11px] font-bold text-amber-100 sm:px-4 [@media(max-height:480px)]:py-0.5">
          {/* Clickable Breadcrumb Trail (instant crisp pixel state, updates cleanly on locked-region focus) */}
          <nav className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto whitespace-nowrap sm:gap-1" aria-label="地图层级路径">
            <button
              type="button"
              aria-current={mapLevel === 'country' && !focusedRegionCrumb ? 'location' : undefined}
              onClick={() => goLevel('country')}
              className={`inline-flex shrink-0 items-center gap-1 px-1 py-0.5 sm:px-1.5 ${
                mapLevel === 'country' && !focusedRegionCrumb
                  ? 'border border-[#fef08a] bg-[#f5c249] font-black text-[#2b1507]'
                  : 'border border-transparent text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
              }`}
            >
              <PixelUiIcon name="map" size={14} className="hidden max-sm:hidden sm:inline-block [@media(max-height:480px)]:!hidden" />
              <span>绒星联邦</span>
            </button>
            {(!focusedRegionCrumb || mapLevel !== 'country') && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
                <button
                  type="button"
                  aria-current={mapLevel === 'city' && !focusedRegionCrumb ? 'location' : undefined}
                  onClick={() => goLevel('city')}
                  className={`inline-flex shrink-0 items-center gap-1 px-1 py-0.5 sm:px-1.5 ${
                    mapLevel === 'city' && !focusedRegionCrumb
                      ? 'border border-[#fef08a] bg-[#f5c249] font-black text-[#2b1507]'
                      : 'border border-transparent text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
                  }`}
                >
                  <PixelUiIcon name="hall" size={14} className="hidden max-sm:hidden sm:inline-block [@media(max-height:480px)]:!hidden" />
                  <span>绒海市</span>
                </button>
              </>
            )}
            {(!focusedRegionCrumb || mapLevel === 'towns' || mapLevel === 'town_interior') && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
                <button
                  type="button"
                  aria-current={mapLevel === 'towns' && !focusedRegionCrumb ? 'location' : undefined}
                  onClick={() => goLevel('towns')}
                  className={`inline-flex shrink-0 items-center gap-1 px-1 py-0.5 sm:px-1.5 ${
                    mapLevel === 'towns' && !focusedRegionCrumb
                      ? 'border border-[#fef08a] bg-[#f5c249] font-black text-[#2b1507]'
                      : 'border border-transparent text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
                  }`}
                >
                  <PixelUiIcon name="compass" size={14} className="hidden max-sm:hidden sm:inline-block [@media(max-height:480px)]:!hidden" />
                  <span>滨海群镇</span>
                </button>
              </>
            )}
            {focusedRegionCrumb ? (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
                <span
                  aria-current="location"
                  className="inline-flex shrink-0 items-center gap-1 border border-slate-300/80 bg-slate-700 px-1 py-0.5 font-black text-slate-100 sm:px-1.5"
                >
                  <PixelUiIcon name={focusedRegionCrumb.locked ? 'lock' : 'compass'} size={13} className="hidden max-sm:hidden sm:inline-block [@media(max-height:480px)]:!hidden" />
                  <span>{focusedRegionCrumb.label}</span>
                </span>
              </>
            ) : (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-amber-400/60" />
                <button
                  type="button"
                  aria-current={mapLevel === 'town_interior' ? 'location' : undefined}
                  onClick={() => goLevel('town_interior', effectiveInteriorTown)}
                  className={`inline-flex shrink-0 items-center gap-1 px-1 py-0.5 sm:px-1.5 ${
                    mapLevel === 'town_interior'
                      ? 'border border-[#fef08a] bg-[#f5c249] font-black text-[#2b1507]'
                      : 'border border-transparent text-amber-200/85 hover:bg-amber-200/15 hover:text-amber-100'
                  }`}
                >
                  <PixelUiIcon name={effectiveInteriorTown === 'seaside' ? 'rain' : 'door'} size={14} className="hidden max-sm:hidden sm:inline-block [@media(max-height:480px)]:!hidden" />
                  <span>{effectiveInteriorTown === 'seaside' ? '潮汐灯塔海滨镇' : TOWN_DISPLAY_NAME}</span>
                </button>
              </>
            )}
          </nav>

          {/* 4-Tier Scale Switcher Pills (instant crisp 16-bit highlight) */}
          <div
            role="group"
            aria-label="地图层级切换"
            className="hidden shrink-0 items-center gap-1 border border-[#8c5a2b]/70 bg-[#1d120a] p-0.5 sm:flex [@media(max-height:480px)]:!hidden"
          >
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
                  aria-pressed={active}
                  onClick={() => goLevel(tier.id)}
                  className={`px-2 py-0.5 text-[10.5px] font-black ${
                    active
                      ? 'border border-[#fef08a] bg-[#f5c249] text-[#2b1507]'
                      : 'border border-transparent text-amber-200/80 hover:bg-amber-200/15 hover:text-amber-100'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= MAIN ILLUSTRATED ATLAS CANVAS (NATIVE HTML <IMG> + 1:1 ASPECT-LOCKED SVG OVERLAY) ================= */}
        <div className="px-fs-expand relative flex min-h-0 w-full flex-auto items-center justify-center overflow-hidden bg-[#1a1009]">
          {lockNotice && (
            <div
              role="status"
              aria-live="polite"
              className="absolute top-2 left-1/2 z-20 flex w-max max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-1.5 border-2 border-[#facc15] bg-[#1e120a]/95 px-3 py-1 text-[11px] font-black text-[#fef08a] shadow-[0_3px_0_rgba(0,0,0,0.75)]"
            >
              <PixelUiIcon name="lock" size={12} />
              <span>{lockNotice}</span>
            </div>
          )}
          {panState.canPanLeft && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-[#1a1009]/85 to-transparent sm:hidden"
            />
          )}
          {panState.canPanRight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-[#1a1009]/85 to-transparent sm:hidden"
            />
          )}
          <div
            ref={mapScrollRef}
            className="touch-pan-x-smooth flex h-full w-full items-center justify-start overflow-x-auto overflow-y-hidden sm:[container-type:size] sm:justify-center sm:overflow-hidden [@media(max-height:480px)]:[container-type:size] [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:overflow-hidden"
          >
            <div
              className="px-fs-expand relative mx-0 aspect-[900/470] max-h-full min-w-[640px] shrink-0 overflow-hidden bg-[#2d1c11] sm:mx-auto sm:aspect-auto sm:h-[min(100cqh,calc(100cqw*470/900))] sm:w-[min(100cqw,calc(100cqh*900/470))] sm:min-w-0 [@media(max-height:480px)]:mx-auto [@media(max-height:480px)]:aspect-auto [@media(max-height:480px)]:h-[min(100cqh,calc(100cqw*470/900))] [@media(max-height:480px)]:w-[min(100cqw,calc(100cqh*900/470))] [@media(max-height:480px)]:min-w-0"
            >
              <img
                ref={mapBgImgRef}
                src={activeMapBgSrc}
                alt=""
                aria-hidden="true"
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                draggable={false}
                onLoad={(e) => {
                  delete e.currentTarget.dataset.retrySrc;
                  delete e.currentTarget.dataset.retryCount;
                }}
                onError={(e) => {
                  const el = e.currentTarget;
                  const prevSrc = el.dataset.retrySrc;
                  const attempt =
                    prevSrc === activeMapBgSrc ? Number(el.dataset.retryCount || '0') : 0;
                  el.dataset.retrySrc = activeMapBgSrc;
                  if (attempt === 0) {
                    el.dataset.retryCount = '1';
                    el.src = activeMapBgSrc.replace(/^\.\//, '/');
                  } else if (attempt === 1) {
                    el.dataset.retryCount = '2';
                    el.src = `${activeMapBgSrc}?retry=1`;
                  }
                }}
                className="pointer-events-none absolute inset-0 block h-full w-full object-fill select-none"
                style={{ imageRendering: 'pixelated' }}
              />
              {mapLevel === 'country' && renderCountryMap()}
              {mapLevel === 'city' && renderCityMap()}
              {mapLevel === 'towns' && renderTownsMap()}
              {mapLevel === 'town_interior' &&
                (effectiveInteriorTown === 'seaside'
                  ? renderSeasideInteriorMap()
                  : renderDongdongInteriorMap())}
            </div>
          </div>
        </div>
        {(panState.canPanLeft || panState.canPanRight) && (
          <div
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center border-t border-[#8c5a2b]/50 bg-[#1a1009] py-0.5 text-[10px] font-black text-[#fef08a] sm:hidden"
          >
            ← 左右滑动浏览全图 →
          </div>
        )}

        {/* ================= ULTRA-SLIM LOCATION FOOTER (SINGLE-LINE ON DESKTOP, COMPACT 2ND-LINE DESC ON MOBILE) ================= */}
        <div className="flex shrink-0 flex-col items-stretch gap-1.5 border-t-2 border-[#a87236] bg-gradient-to-r from-[#faedd0] via-[#fcf3dc] to-[#f6e3ba] px-3 py-1.5 text-[#3d2210] sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:gap-2 sm:px-4 [@media(max-height:480px)_and_(min-width:480px)]:flex-row [@media(max-height:480px)_and_(min-width:480px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:480px)]:items-center [@media(max-height:480px)_and_(min-width:480px)]:justify-between [@media(max-height:480px)_and_(min-width:480px)]:gap-2 [@media(max-height:480px)_and_(min-width:480px)]:py-0.5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-nowrap sm:overflow-hidden [@media(max-height:480px)_and_(min-width:480px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:480px)]:overflow-hidden">
              <span className="inline-flex shrink-0 items-center justify-center border border-[#8c5a2b]/70 bg-[#2d1c11] p-1 shadow-xs">
                <PixelUiIcon name={getFooterPixelIcon(activeBottomInfo, mapLevel, effectiveInteriorTown)} size={15} />
              </span>
              <span className="min-w-0 truncate text-xs font-black">{activeBottomInfo.title}</span>
              <span
                className={`inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 text-[10px] font-black ${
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
                {activeBottomInfo.badgeTone === 'current' && <PixelUiIcon name="compass" size={12} />}
                {activeBottomInfo.badgeTone === 'purified' && <PixelUiIcon name="sparkle" size={12} />}
                {activeBottomInfo.badgeTone === 'mystery' && <PixelUiIcon name="warning" size={12} />}
                {activeBottomInfo.badgeTone === 'locked' && <PixelUiIcon name="lock" size={12} />}
                {activeBottomInfo.badgeText}
              </span>
              {activeBottomExplore && (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[10px] font-black ${
                    activeBottomExplore.complete
                      ? 'border-[#92400e] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#2b1507]'
                      : 'border-[#0e7490] bg-[#0c4a6e] text-sky-100'
                  }`}
                  title={`外域地标打卡进度：${activeBottomExplore.done}/${activeBottomExplore.total}`}
                >
                  {activeBottomExplore.complete ? (
                    <span>★ 探索圆满</span>
                  ) : (
                    <>
                      <PixelUiIcon name="compass" size={11} />
                      <span>
                        探索 {activeBottomExplore.done}/{activeBottomExplore.total}
                      </span>
                    </>
                  )}
                </span>
              )}
              {activeBottomFriends.length > 0 && (
                <div
                  className="inline-flex shrink-0 items-center gap-1 border border-[#8c5a2b] bg-[#2d1c11] px-1.5 py-0.5 text-[10px] font-black text-amber-100"
                  title={activeBottomFriends.map((f) => f.status).join(' | ')}
                >
                  <span className="hidden text-amber-300 sm:inline">当前在场亲友</span>
                  {activeBottomFriends.slice(0, 3).map((friend) => (
                    <span
                      key={friend.id}
                      className="inline-flex items-center gap-1 border border-amber-300/35 bg-[#1a1009] px-1 text-[10px] font-black text-amber-50"
                      title={friend.status}
                    >
                      <span
                        className="inline-block h-1.5 w-1.5 shrink-0"
                        style={{ backgroundColor: friend.color }}
                      />
                      <span>{friend.name}</span>
                    </span>
                  ))}
                  {activeBottomFriends.length > 3 && (
                    <span className="text-[10px] font-black text-amber-300">
                      +{activeBottomFriends.length - 3}
                    </span>
                  )}
                </div>
              )}
              <span className="hidden min-w-0 flex-1 truncate text-[11px] font-semibold text-[#754822] lg:inline [@media(max-height:480px)_and_(min-width:640px)]:inline">
                {activeBottomInfo.desc}
              </span>
            </div>
            {activeBottomInfo.desc && (
              <p className="line-clamp-2 text-[10.5px] leading-tight font-semibold text-[#754822] lg:hidden [@media(max-height:480px)_and_(min-width:480px)]:hidden">
                {activeBottomInfo.desc}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <span className="hidden shrink-0 whitespace-nowrap border border-[#b88246]/75 bg-[#f4e2bc] px-1.5 py-0.5 text-[10px] font-bold text-[#6b3d1e] lg:inline-flex">
              Esc 退出全屏 / 关闭
            </span>
            {activeBottomInfo.actionLabel && activeBottomInfo.onAction && (
              <button
                type="button"
                onClick={activeBottomInfo.onAction}
                className="px-btn px-btn-accent shrink-0 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
              >
                <PixelUiIcon name="compass" size={13} />
                <span>{activeBottomInfo.actionLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
