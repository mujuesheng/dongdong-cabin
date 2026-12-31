import type { PoseBackdrop } from '../lib/photoCapture';
import { isAndroidSyntheticBackEscape } from '../lib/androidBridge';
import { EDITION } from '../lib/editionConfig';
import { FurryTownTitleScreen } from '../components/FurryTownTitleScreen';
import { GamePauseModal } from '../components/GamePauseModal';
import { PixelLoadingOverlay } from '../components/PixelLoadingOverlay';
import { PixelUiIcon } from '../components/PixelUiIcons';
import { TownAtmosphereOverlay } from '../components/TownAtmosphereOverlay';
import {
  disposeInstanceAmbient,
  getActiveInstanceAmbient,
  setInstanceAmbientMuted,
  stopInstanceAmbient,
  unlockInstanceAmbient,
} from '../lib/instanceAmbientAudio';
import { clearFireworks, disposeFireworkAudio } from '../lib/townFireworks';
import { disposeOtherworldAudio } from '../lib/otherworldShiftEngine';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { horrorAudio } from '../lib/horrorTheaterEngine';
import { disposeHorrorChaseAudio } from '../lib/horrorChaseEngine';
import { clearCompositedBackdropCache } from '../lib/hdSceneBackdrop';
import { disposeNb3CustomizationCache } from '../lib/nb3Customization';
import { disposeNb3SpriteCaches } from '../lib/nb3SpriteEngine';
import {
  PixelSceneTransition,
  getPixelTransitionKind,
  getPixelTransitionTiming,
  prefersReducedPixelMotion,
  type PixelTransitionKind,
  type PixelTransitionPhase,
} from '../components/PixelSceneTransition';
import {
  ensureSlotsInitialized,
  hasAnyPopulatedSaveSlot,
  saveActiveSlotSnapshot,
} from '../lib/saveSlotManager';
import { getFreshVisibleDialogs } from '../lib/externalDialogTracker';
import {
  onDesktopPrepareQuit,
  pushSteamCloudBackup,
  syncAchievementsToSteam,
  updateSteamRichPresence,
} from '../lib/steamBridge';
import {
  startGamepadEngine,
  stopGamepadEngine,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
  type GamepadLayout,
} from '../lib/gamepadEngine';
import {
  KEYBINDS_CHANGED_EVENT,
  loadKeybinds,
  saveKeybinds,
  type KeybindMap,
} from '../lib/keybinds';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  invalidateGameSettingsCache,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';
import { invalidateAnomalyTrainSaveCache } from '../lib/anomalyTrainData';
import { invalidateIndoorPropsStoryCache } from '../lib/hiResIndoorProps';
import { invalidateLivingWorldSnapshotCache } from '../lib/livingNpcSchedule';
import { invalidateCustomMuralCache } from '../lib/pixelMural';
import { soundEngine } from '../lib/sound';
import { Suspense, useEffect, useRef, useState } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { SkyMode } from '../components/PixelCabinExterior';
import type { OutdoorZone } from '../components/PixelOutdoorWorld';
import type { IndoorRoom } from '../components/PixelRoomInterior';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { TownGuideModalKey } from '../components/TownGuideModal';
import type { CommandActionId } from '../components/CommandPaletteModal';
import { getEquippedTitle } from '../lib/townPassport';
import { getAchievementSummary } from '../lib/townAchievements';
import { loadTownSeason } from '../lib/townSeason';
import { FRIEND_BOND_CHANGED_EVENT } from '../lib/friendBonding';
import { GAMEPLAY_LOOP_CHANGED_EVENT } from '../lib/townGameplayLoop';
import {
  MAIN_STORY_CHANGED_EVENT,
  MAIN_STORY_WAYFIND_EVENT,
  OPEN_MAIN_STORY_NODE_EVENT,
  getCurrentActiveStoryNode,
  getWorldZoneLockInfo,
  invalidateMainStoryCache,
  isStoryNodeGateSatisfied,
  type StoryQuestNodeId,
  type StoryWorldAnchor,
} from '../lib/mainStoryScript';
import {
  OPEN_SIDE_QUEST_EVENT,
  type SideQuestId,
} from '../lib/storyArcs/sideQuests';
import { OPEN_LORE_PICKUP_EVENT, invalidateWorldLoreCache } from '../lib/storyArcs/worldLoreEggs';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import { MainStoryTrackerHud } from '../components/MainStoryTrackerHud';
import { WorldLorePickupCard } from '../components/WorldLorePickupCard';
import { tickAutoFarm } from '../lib/farmState';
import { loadDailyQuestBoard } from '../lib/townQuests';
import { worldBgmEngine, type WorldBgmZone } from '../lib/worldBgm';
import {
  loadExplorationProgress,
  loadOrCreateCharacter,
  loadOrCreatePet,
  markExplorationDone,
  saveCharacter,
  savePet,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import {
  getCompleteFurnitureSet,
  loadRoomDecor,
  saveRoomDecor,
  type RoomDecorConfig,
  type WorldZone,
} from '../lib/world';

const PixelOutdoorWorld = lazyWithRetry(() =>
  import('../components/PixelOutdoorWorld').then((m) => ({ default: m.PixelOutdoorWorld })),
);
const PixelRoomInterior = lazyWithRetry(() =>
  import('../components/PixelRoomInterior').then((m) => ({ default: m.PixelRoomInterior })),
);
const WorldMapModal = lazyWithRetry(() =>
  import('../components/WorldMapModal').then((m) => ({ default: m.WorldMapModal })),
);
const CommandPaletteModal = lazyWithRetry(() =>
  import('../components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })),
);
const HollowDungeonGame = lazyWithRetry(() =>
  import('../components/HollowDungeonGame').then((m) => ({ default: m.HollowDungeonGame })),
);
const LyingFlatGame = lazyWithRetry(() =>
  import('../components/LyingFlatGame').then((m) => ({ default: m.LyingFlatGame })),
);
const MidnightTrainGame = lazyWithRetry(() =>
  import('../components/MidnightTrainGame').then((m) => ({ default: m.MidnightTrainGame })),
);
const PixelSeasideTown = lazyWithRetry(() =>
  import('../components/PixelSeasideTown').then((m) => ({ default: m.PixelSeasideTown })),
);
const PixelStoryLandmarkHub = lazyWithRetry(() =>
  import('../components/PixelStoryLandmarkHub').then((m) => ({ default: m.PixelStoryLandmarkHub })),
);
const PixelBuildingInterior = lazyWithRetry(() =>
  import('../components/PixelBuildingInterior').then((m) => ({ default: m.PixelBuildingInterior })),
);
const PixelAuroraTown = lazyWithRetry(() =>
  import('../components/PixelAuroraTown').then((m) => ({ default: m.PixelAuroraTown })),
);
const SnowstormManorGame = lazyWithRetry(() =>
  import('../components/SnowstormManorGame').then((m) => ({ default: m.SnowstormManorGame })),
);
const LighthouseMysteryGame = lazyWithRetry(() =>
  import('../components/LighthouseMysteryGame').then((m) => ({ default: m.LighthouseMysteryGame })),
);
const PixelMapleTown = lazyWithRetry(() =>
  import('../components/PixelMapleTown').then((m) => ({ default: m.PixelMapleTown })),
);
const PixelZooPlaza = lazyWithRetry(() =>
  import('../components/PixelZooPlaza').then((m) => ({ default: m.PixelZooPlaza })),
);
const MapleNightParadeGame = lazyWithRetry(() =>
  import('../components/MapleNightParadeGame').then((m) => ({ default: m.MapleNightParadeGame })),
);
const MidnightZooGame = lazyWithRetry(() =>
  import('../components/MidnightZooGame').then((m) => ({ default: m.MidnightZooGame })),
);
const PixelCoralIsland = lazyWithRetry(() =>
  import('../components/PixelCoralIsland').then((m) => ({ default: m.PixelCoralIsland })),
);
const GhostShipMysteryGame = lazyWithRetry(() =>
  import('../components/GhostShipMysteryGame').then((m) => ({ default: m.GhostShipMysteryGame })),
);
const CloudObservatoryGame = lazyWithRetry(() =>
  import('../components/CloudObservatoryGame').then((m) => ({ default: m.CloudObservatoryGame })),
);
const AmberMuseumGame = lazyWithRetry(() =>
  import('../components/AmberMuseumGame').then((m) => ({ default: m.AmberMuseumGame })),
);
const MidnightCinemaGame = lazyWithRetry(() =>
  import('../components/MidnightCinemaGame').then((m) => ({ default: m.MidnightCinemaGame })),
);
const HoneyMillGame = lazyWithRetry(() =>
  import('../components/HoneyMillGame').then((m) => ({ default: m.HoneyMillGame })),
);
const FurryArcadeHubModal = lazyWithRetry(() =>
  import('../components/FurryArcadeHubModal').then((m) => ({ default: m.FurryArcadeHubModal })),
);
const PixelArcadeHall = lazyWithRetry(() =>
  import('../components/PixelArcadeHall').then((m) => ({ default: m.PixelArcadeHall })),
);
const GachaViewer3DModal = lazyWithRetry(() =>
  import('../components/GachaViewer3DModal').then((m) => ({ default: m.GachaViewer3DModal })),
);
const CharacterStudioModal = lazyWithRetry(() =>
  import('../components/CharacterStudioModal').then((m) => ({ default: m.CharacterStudioModal })),
);
const RoomDecoratorModal = lazyWithRetry(() =>
  import('../components/RoomDecoratorModal').then((m) => ({ default: m.RoomDecoratorModal })),
);
const TownTrophyHallModal = lazyWithRetry(() =>
  import('../components/TownTrophyHallModal').then((m) => ({ default: m.TownTrophyHallModal })),
);
const TreasureHuntModal = lazyWithRetry(() =>
  import('../components/TreasureHuntModal').then((m) => ({ default: m.TreasureHuntModal })),
);
const DailyFortuneModal = lazyWithRetry(() =>
  import('../components/DailyFortuneModal').then((m) => ({ default: m.DailyFortuneModal })),
);
const PetCareModal = lazyWithRetry(() =>
  import('../components/PetCareModal').then((m) => ({ default: m.PetCareModal })),
);
const AquariumModal = lazyWithRetry(() =>
  import('../components/AquariumModal').then((m) => ({ default: m.AquariumModal })),
);
const PixelMusicBoxModal = lazyWithRetry(() =>
  import('../components/PixelMusicBoxModal').then((m) => ({ default: m.PixelMusicBoxModal })),
);
const PixelPhotoStudioModal = lazyWithRetry(() =>
  import('../components/PixelPhotoStudioModal').then((m) => ({ default: m.PixelPhotoStudioModal })),
);
const PixelKitchenModal = lazyWithRetry(() =>
  import('../components/PixelKitchenModal').then((m) => ({ default: m.PixelKitchenModal })),
);
const TownPassportModal = lazyWithRetry(() =>
  import('../components/TownPassportModal').then((m) => ({ default: m.TownPassportModal })),
);
const TownJukeboxModal = lazyWithRetry(() =>
  import('../components/TownJukeboxModal').then((m) => ({ default: m.TownJukeboxModal })),
);
const GuestbookModal = lazyWithRetry(() =>
  import('../components/GuestbookModal').then((m) => ({ default: m.GuestbookModal })),
);
const TownGuideModal = lazyWithRetry(() =>
  import('../components/TownGuideModal').then((m) => ({ default: m.TownGuideModal })),
);
const DailyQuestsModal = lazyWithRetry(() =>
  import('../components/DailyQuestsModal').then((m) => ({ default: m.DailyQuestsModal })),
);
const FurryCSQuizModal = lazyWithRetry(() =>
  import('../components/FurryCSQuizModal').then((m) => ({ default: m.FurryCSQuizModal })),
);
const FurryGaokaoAcademyModal = lazyWithRetry(() =>
  import('../components/FurryGaokaoAcademyModal').then((m) => ({ default: m.FurryGaokaoAcademyModal })),
);
const PomodoroStudyModal = lazyWithRetry(() =>
  import('../components/PomodoroStudyModal').then((m) => ({ default: m.PomodoroStudyModal })),
);
const PixelCanvasStudioModal = lazyWithRetry(() =>
  import('../components/PixelCanvasStudioModal').then((m) => ({ default: m.PixelCanvasStudioModal })),
);
const SaveBackupModal = lazyWithRetry(() =>
  import('../components/SaveBackupModal').then((m) => ({ default: m.SaveBackupModal })),
);
const KeybindSettingsModal = lazyWithRetry(() =>
  import('../components/KeybindSettingsModal').then((m) => ({ default: m.KeybindSettingsModal })),
);
const GameSettingsModal = lazyWithRetry(() =>
  import('../components/GameSettingsModal').then((m) => ({ default: m.GameSettingsModal })),
);
const TownDailyNewsModal = lazyWithRetry(() =>
  import('../components/TownDailyNewsModal').then((m) => ({ default: m.TownDailyNewsModal })),
);
const MainStoryTheaterModal = lazyWithRetry(() =>
  import('../components/MainStoryTheaterModal').then((m) => ({ default: m.MainStoryTheaterModal })),
);
const SideQuestTheaterModal = lazyWithRetry(() =>
  import('../components/SideQuestTheaterModal').then((m) => ({ default: m.SideQuestTheaterModal })),
);

const DAILY_FORTUNE_STORAGE_KEY = 'dongdong_daily_fortune_v1';
const MENU_BADGE_DISMISS_STORAGE_KEY = 'dongdong_menu_badge_dismissed_v1';

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function isMenuBadgeDismissedToday(unclaimedAch: number): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(MENU_BADGE_DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { date?: unknown; dismissedAchCount?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return false;
    if (parsed.date !== getTodayDateKey()) return false;
    const dismissedCount =
      typeof parsed.dismissedAchCount === 'number' && Number.isFinite(parsed.dismissedAchCount)
        ? parsed.dismissedAchCount
        : 0;
    return unclaimedAch <= dismissedCount;
  } catch {
    return false;
  }
}

function saveMenuBadgeDismissedToday(unclaimedAch: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      MENU_BADGE_DISMISS_STORAGE_KEY,
      JSON.stringify({ date: getTodayDateKey(), dismissedAchCount: unclaimedAch }),
    );
  } catch {
    // ignore storage failures
  }
}

function hasDailyFortuneAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(DAILY_FORTUNE_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { lastFreeDate?: unknown; lastFreeSpinDate?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return true;
    const today = getTodayDateKey();
    const lastFreeDate =
      typeof parsed.lastFreeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastFreeDate)
        ? parsed.lastFreeDate
        : null;
    const lastFreeSpinDate =
      typeof parsed.lastFreeSpinDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastFreeSpinDate)
        ? parsed.lastFreeSpinDate
        : null;
    return (!lastFreeDate || lastFreeDate < today) || (!lastFreeSpinDate || lastFreeSpinDate < today);
  } catch {
    return true;
  }
}

function LazyModalFallback({ label = '加载星穹场景中...' }: { label?: string }) {
  return <PixelLoadingOverlay label={label} />;
}

function FpsCounterBadge() {
  const [visible, setVisible] = useState<boolean>(() => loadGameSettings().showFpsCounter);
  const [fps, setFps] = useState<number>(60);

  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setVisible(
        typeof detail?.showFpsCounter === 'boolean'
          ? detail.showFpsCounter
          : loadGameSettings().showFpsCounter,
      );
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;
    let frames = 0;
    let windowStart = performance.now();

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - windowStart;
      if (elapsed >= 400) {
        setFps(Math.max(1, Math.round((frames * 1000) / elapsed)));
        frames = 0;
        windowStart = now;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId || document.hidden) return;
      frames = 0;
      windowStart = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (!rafId) return;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopLoop();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-live="off"
      className="pointer-events-none fixed bottom-[calc(max(0.5rem,var(--safe-bottom))+3rem)] right-[max(0.5rem,var(--safe-right))] z-[35] inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#1a1226]/88 px-2 py-0.5 font-mono text-[11px] font-black text-[#86efac] shadow-[2px_2px_0_#0b0712] md:bottom-auto md:top-[calc(max(0.5rem,var(--safe-top))+48px)] md:right-[max(0.75rem,var(--safe-right))] [@media(max-height:540px)]:top-[max(0.375rem,var(--safe-top))] [@media(max-height:540px)]:left-1/2 [@media(max-height:540px)]:right-auto [@media(max-height:540px)]:bottom-auto [@media(max-height:540px)]:-translate-x-1/2"
    >
      <PixelUiIcon name="clock" size={11} />
      <span>{fps} FPS</span>
    </div>
  );
}

const SKY_ORDER: SkyMode[] = ['day', 'sunset', 'night'];
const GAMEPAD_TOAST_DURATION_MS = 2800;

const GAMEPAD_LAYOUT_BADGES: Record<GamepadLayout, string> = {
  xbox: 'Xbox',
  playstation: 'DualSense / PS',
  switch: 'Switch',
  generic: '标准手柄',
};

function resolveRealTimeSkyMode(date = new Date()): SkyMode {
  const hour = date.getHours();
  if (hour >= 6 && hour <= 16) return 'day';
  if (hour >= 17 && hour <= 19) return 'sunset';
  return 'night';
}

function formatGamepadToastLabel(raw: string): string {
  const cleaned = raw
    .replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '')
    .replace(/\s*\([^)]*STANDARD GAMEPAD[^)]*\)/gi, '')
    .trim();
  const label = cleaned || raw.trim() || '标准手柄';
  return label.length > 28 ? `${label.slice(0, 27)}…` : label;
}
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';
const CROSS_TAB_AUDIO_PREF_KEYS: ReadonlySet<string> = new Set([
  'dongdong_audio_prefs_v1',
  'dongdong_world_bgm_v1',
  'dongdong_jukebox_mode_v1',
  'dongdong_dungeon_bgm_muted',
  'dongdong_dungeon_bgm_vol',
  'lying_flat_bgm_muted',
  'lying_flat_bgm_volume',
]);
const OUTDOOR_SET = new Set<WorldZone>(['pond', 'farm', 'yard', 'station', 'hotspring', 'market']);
const FULLSCREEN_MINIGAME_ZONES = new Set<WorldZone>([
  'dungeon',
  'dorm',
  'train',
  'snowstorm_manor',
  'lighthouse_mystery',
  'maple_parade',
  'midnight_zoo',
  'ghost_ship',
  'cloud_observatory',
  'amber_museum',
  'midnight_cinema',
  'honey_mill',
]);

const ZONE_PRESENCE_LABELS: Partial<Record<WorldZone, string>> = {
  yard: '小屋庭院',
  living: '一楼客厅',
  loft: '二楼阁楼',
  sunroom: '星空展馆',
  arcade: '像素游艺厅',
  pond: '绒溪鱼塘',
  farm: '像素农场',
  station: '森林车站',
  hotspring: '樱花温泉',
  market: '福瑞夜市',
  seaside: '潮汐灯塔海滨镇',
  aurora: '极光雪松镇',
  maple_town: '赤枫古镇',
  coral_island: '珊瑚珍珠岛',
  zoo_plaza: '午夜动物园广场',
  dungeon: '空洞肉鸽地牢',
  dorm: '猛鬼宿舍',
  train: 'K404 午夜列车',
  cloud_observatory: '停摆的云钟天文馆',
  amber_museum: '第 0 号展厅·琥珀回声',
  midnight_cinema: '午夜加映·第 13 排',
  honey_mill: '风车蜜坊谷',
};

const ZONE_TRANSITION_LABELS: Record<WorldZone, string> = {
  pond: '绒溪鱼塘',
  farm: '像素农场',
  yard: '小屋庭院',
  station: '森林车站',
  hotspring: '樱花温泉',
  market: '福瑞夜市',
  living: '一楼客厅',
  loft: '二楼阁楼',
  sunroom: '星穹观星展馆',
  arcade: '像素游艺厅',
  dungeon: '福瑞地牢冒险',
  dorm: '猛鬼宿舍',
  train: 'K404 午夜列车',
  seaside: '潮汐灯塔海滨镇',
  school: '绒谷第一学园',
  zhaosheng: '昭盛绒光大楼',
  fortress: '雾岭老宅堡垒',
  barn: '农场红谷仓',
  windmill: '农场风车塔',
  school_interior: '学园教学楼',
  zhaosheng_interior: '昭盛晶辉大堂',
  seaside_cafe: '海獭阿浪小馆',
  lighthouse_interior: '星穹古灯塔',
  lighthouse_mystery: '雾海灯塔',
  aurora: '极光雪松镇',
  snowstorm_manor: '暴风雪山庄',
  maple_town: '赤枫古镇',
  maple_parade: '赤枫百鬼夜行',
  zoo_plaza: '午夜动物园广场',
  midnight_zoo: '404 午夜动物园',
  coral_island: '珊瑚珍珠岛',
  ghost_ship: '星潮幽灵船',
  fortress_interior: '地下安全屋',
  ramen_interior: '蓝熊猫拉面馆',
  magic_shop_interior: '星弦魔法铺',
  tavern_interior: '风语酒馆',
  cloud_observatory: '云钟天文馆',
  amber_museum: '第 0 号展厅',
  midnight_cinema: '胶片第 13 排',
  honey_mill: '风车蜜坊谷',
};

export function CabinPage() {
  const navigate = useNavigate();
  const { settings } = useApp();
  const [zone, setZone] = useState<WorldZone>('yard');
  const zoneRef = useRef<WorldZone>('yard');
  zoneRef.current = zone;
  const pendingZoneRef = useRef<WorldZone | null>(null);
  const previousZoneRef = useRef<WorldZone>('yard');
  const lastZoneRef = useRef<WorldZone>('yard');
  const [autoRealTimeSky, setAutoRealTimeSky] = useState<boolean>(
    () => loadGameSettings().autoRealTimeSky,
  );
  const [skyMode, setSkyMode] = useState<SkyMode>(() =>
    loadGameSettings().autoRealTimeSky ? resolveRealTimeSkyMode() : 'day',
  );
  const [gamepadToast, setGamepadToast] = useState<{
    connected: boolean;
    name: string;
    layout: GamepadLayout;
    id: number;
  } | null>(null);
  const gamepadToastTimerRef = useRef<number | null>(null);
  const gamepadToastSeqRef = useRef(0);
  const [zoneLockToast, setZoneLockToast] = useState<{
    label: string;
    reason: string;
    id: number;
    kind?: 'lock' | 'wayfind';
  } | null>(null);
  const zoneLockToastTimerRef = useRef<number | null>(null);
  const zoneLockToastSeqRef = useRef(0);
  const [sceneTransition, setSceneTransition] = useState<{
    phase: PixelTransitionPhase;
    kind: PixelTransitionKind;
    label: string;
    runId: number;
    coverMs: number;
    revealMs: number;
  }>({
    phase: 'idle',
    kind: 'shutter',
    label: '',
    runId: 0,
    coverMs: 115,
    revealMs: 150,
  });
  const sceneTransitionTimersRef = useRef<number[]>([]);
  const pendingKitchenOpenRef = useRef(false);

  const clearSceneTransitionTimers = () => {
    for (const id of sceneTransitionTimersRef.current) {
      window.clearTimeout(id);
    }
    sceneTransitionTimersRef.current = [];
    pendingKitchenOpenRef.current = false;
  };

  const recoverToZone = (target: WorldZone) => {
    clearSceneTransitionTimers();
    pendingZoneRef.current = null;
    setSceneTransition((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle' }));
    closeAllTransientModals();
    zoneRef.current = target;
    setZone(target);
  };

  const showZoneLockToast = (targetZone: WorldZone, lockReason: string) => {
    const label =
      ZONE_TRANSITION_LABELS[targetZone] ?? ZONE_PRESENCE_LABELS[targetZone] ?? '未解锁区域';
    zoneLockToastSeqRef.current += 1;
    setZoneLockToast({
      label,
      reason: lockReason || '请先推进主线剧情以解锁该区域',
      id: zoneLockToastSeqRef.current,
      kind: 'lock',
    });
    if (zoneLockToastTimerRef.current !== null) {
      window.clearTimeout(zoneLockToastTimerRef.current);
    }
    zoneLockToastTimerRef.current = window.setTimeout(() => {
      setZoneLockToast(null);
      zoneLockToastTimerRef.current = null;
    }, 3200);
  };

  const showWayfindHintToast = (targetZone: WorldZone, hintText: string) => {
    const label =
      ZONE_TRANSITION_LABELS[targetZone] ?? ZONE_PRESENCE_LABELS[targetZone] ?? '当前区域';
    zoneLockToastSeqRef.current += 1;
    setZoneLockToast({
      label,
      reason: hintText,
      id: zoneLockToastSeqRef.current,
      kind: 'wayfind',
    });
    if (zoneLockToastTimerRef.current !== null) {
      window.clearTimeout(zoneLockToastTimerRef.current);
    }
    zoneLockToastTimerRef.current = window.setTimeout(() => {
      setZoneLockToast(null);
      zoneLockToastTimerRef.current = null;
    }, 3600);
  };

  useEffect(() => {
    return () => {
      clearSceneTransitionTimers();
      pendingZoneRef.current = null;
      if (zoneLockToastTimerRef.current !== null) {
        window.clearTimeout(zoneLockToastTimerRef.current);
        zoneLockToastTimerRef.current = null;
      }
    };
  }, []);

  const navigateToZone = (next: WorldZone) => {
    // Ignore redundant navigation to the already-active or already-pending zone
    const effectiveTarget = pendingZoneRef.current ?? zoneRef.current;
    if (next === effectiveTarget) return;

    // Enforce central region progression locks so direct transfers/shortcuts cannot bypass locks
    const lockInfo = getWorldZoneLockInfo(next);
    if (!lockInfo.unlocked) {
      showZoneLockToast(next, lockInfo.lockReason);
      return;
    }

    closeAllTransientModals();
    clearSceneTransitionTimers();
    pendingZoneRef.current = next;

    const kind = getPixelTransitionKind(next);
    const reduced = prefersReducedPixelMotion();
    const { coverMs, revealMs } = getPixelTransitionTiming(kind, reduced);
    const label = ZONE_TRANSITION_LABELS[next] ?? ZONE_PRESENCE_LABELS[next] ?? '福瑞小镇';

    setSceneTransition((prev) => ({
      phase: 'covering',
      kind,
      label,
      runId: prev.runId + 1,
      coverMs,
      revealMs,
    }));

    const swapTimer = window.setTimeout(() => {
      pendingZoneRef.current = null;
      if (FULLSCREEN_MINIGAME_ZONES.has(next)) {
        closeAllTransientModals();
      }
      if (next === 'dungeon') {
        clearCompositedBackdropCache();
        disposeNb3CustomizationCache();
        disposeNb3SpriteCaches();
      }
      const prev = zoneRef.current;
      if (prev !== next) {
        lastZoneRef.current = prev;
        if (!FULLSCREEN_MINIGAME_ZONES.has(prev)) {
          previousZoneRef.current = prev;
        }
      }
      zoneRef.current = next;
      setZone(next);
      if (next === 'living' && pendingKitchenOpenRef.current) {
        pendingKitchenOpenRef.current = false;
        setKitchenOpen(true);
      }

      setSceneTransition((prev) => ({
        ...prev,
        phase: 'revealing',
      }));

      const idleTimer = window.setTimeout(() => {
        setSceneTransition((prev) =>
          prev.phase === 'revealing' ? { ...prev, phase: 'idle' } : prev,
        );
      }, revealMs + 20);
      sceneTransitionTimersRef.current.push(idleTimer);
    }, coverMs);

    sceneTransitionTimersRef.current.push(swapTimer);
  };

  const [character, setCharacter] = useState<CharacterConfig>(() => {
    ensureSlotsInitialized();
    return loadOrCreateCharacter();
  });
  const [pet, setPet] = useState<PetConfig>(() => loadOrCreatePet());
  const [decor, setDecor] = useState<RoomDecorConfig>(() => loadRoomDecor());
  const [explored, setExplored] = useState<string[]>(() => loadExplorationProgress());
  const [saveSlotEpoch, setSaveSlotEpoch] = useState(0);
  const [pauseOpen, setPauseOpen] = useState(false);
  const pauseOpenRef = useRef(pauseOpen);
  pauseOpenRef.current = pauseOpen;
  const [showGameSettings, setShowGameSettings] = useState(false);
  const [keybindsOpen, setKeybindsOpen] = useState(false);
  const [dungeonKeybinds, setDungeonKeybinds] = useState<KeybindMap>(() => loadKeybinds());

  useEffect(() => {
    const syncKeybinds = () => {
      setDungeonKeybinds(loadKeybinds());
    };
    window.addEventListener(KEYBINDS_CHANGED_EVENT, syncKeybinds);
    window.addEventListener('storage', syncKeybinds);
    return () => {
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, syncKeybinds);
      window.removeEventListener('storage', syncKeybinds);
    };
  }, []);

  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'character' | 'pet'>('character');
  const [decoratorOpen, setDecoratorOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [arcadeInitialGame, setArcadeInitialGame] = useState<string | null>(null);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const [treasureOpen, setTreasureOpen] = useState(false);
  const [viewer3DOpen, setViewer3DOpen] = useState(false);
  const [viewer3DItem, setViewer3DItem] = useState<string>('avatar');
  const [fortuneOpen, setFortuneOpen] = useState(false);
  const [petCareOpen, setPetCareOpen] = useState(false);
  const [aquariumOpen, setAquariumOpen] = useState(false);
  const [musicBoxOpen, setMusicBoxOpen] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [csQuizOpen, setCsQuizOpen] = useState(false);
  const [gaokaoAcademyOpen, setGaokaoAcademyOpen] = useState(false);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [muralOpen, setMuralOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [dailyNewsOpen, setDailyNewsOpen] = useState(false);
  const [storyTheaterState, setStoryTheaterState] = useState<{
    nodeId: StoryQuestNodeId;
    anchor?: StoryWorldAnchor;
  } | null>(null);
  const [sideQuestId, setSideQuestId] = useState<SideQuestId | null>(null);
  const [lorePickup, setLorePickup] = useState<{
    eggId: string;
    firstCollect: boolean;
    rewardCoinsGranted: number;
  } | null>(null);
  const [photoModal, setPhotoModal] = useState<{ open: boolean; dataUrl: string | null; zoneLabel: string; backdrop?: PoseBackdrop }>({
    open: false,
    dataUrl: null,
    zoneLabel: '小屋庭院',
  });
  const photoModalRef = useRef(photoModal);
  photoModalRef.current = photoModal;

  function closeAllTransientModals(options?: { keepPause?: boolean; keepBackup?: boolean }) {
    if (!options?.keepPause) {
      setPauseOpen(false);
    }
    setShowGameSettings(false);
    setKeybindsOpen(false);
    setStudioOpen(false);
    setDecoratorOpen(false);
    setMapOpen(false);
    setArcadeInitialGame(null);
    setArcadeOpen(false);
    try {
      sessionStorage.removeItem('dongdong_pending_arcade_game');
    } catch {
      // ignore
    }
    setTrophyOpen(false);
    setTreasureOpen(false);
    setViewer3DOpen(false);
    setFortuneOpen(false);
    setPetCareOpen(false);
    setAquariumOpen(false);
    setMusicBoxOpen(false);
    setKitchenOpen(false);
    setPassportOpen(false);
    setJukeboxOpen(false);
    setGuestbookOpen(false);
    setGuideOpen(false);
    setQuestsOpen(false);
    setCsQuizOpen(false);
    setGaokaoAcademyOpen(false);
    setPomodoroOpen(false);
    setPaletteOpen(false);
    setMuralOpen(false);
    if (!options?.keepBackup) {
      setBackupOpen(false);
    }
    setDailyNewsOpen(false);
    setStoryTheaterState(null);
    setSideQuestId(null);
    setLorePickup(null);
    setPhotoModal((prev) => {
      if (!prev.open && !prev.backdrop) return prev;
      prev.backdrop?.dispose?.();
      return { open: false, dataUrl: null, zoneLabel: '' };
    });
  }
  const [showTitleScreen, setShowTitleScreen] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.titleScreenOpen = EDITION.showTitleScreen ? 'true' : 'false';
    }
    return EDITION.showTitleScreen;
  });
  const showTitleScreenRef = useRef<boolean>(showTitleScreen);
  showTitleScreenRef.current = showTitleScreen;
  const [equippedTitle, setEquippedTitle] = useState(() => getEquippedTitle());

  // Broadcast title screen open state so nested HUD overlays (e.g. MainStoryTrackerHud) suppress Welcome Card cleanly
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.titleScreenOpen = showTitleScreen ? 'true' : 'false';
      window.dispatchEvent(
        new CustomEvent('furrytown:title-screen-changed', {
          detail: { open: showTitleScreen },
        }),
      );
    }
  }, [showTitleScreen]);

  // Snapshot today's Daily Quest baseline upon entering gameplay (never passively on Title Screen)
  useEffect(() => {
    if (showTitleScreen || pauseOpen || !hasAnyPopulatedSaveSlot()) return;
    loadDailyQuestBoard();
  }, [showTitleScreen, pauseOpen, saveSlotEpoch]);

  // Listen for Main Story Floating Bubble launch, Side Quests, Lore Pickups & Story Wayfinding
  useEffect(() => {
    const onOpenStoryNode = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ nodeId?: StoryQuestNodeId; anchor?: StoryWorldAnchor }> | undefined
      )?.detail;
      if (detail?.nodeId) {
        setPassportOpen(false);
        setSideQuestId(null);
        setStoryTheaterState({ nodeId: detail.nodeId, anchor: detail.anchor });
      }
    };
    const onWayfind = (ev: Event) => {
      const effectiveZone = pendingZoneRef.current ?? zoneRef.current;
      if (showTitleScreenRef.current || FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) {
        return;
      }
      const detail = (
        ev as CustomEvent<{ targetZone?: WorldZone; zone?: WorldZone }> | undefined
      )?.detail;
      const targetZone = detail?.targetZone ?? detail?.zone;
      if (!targetZone) return;
      closeAllTransientModals();
      const lockInfo = getWorldZoneLockInfo(targetZone);
      if (!lockInfo.unlocked) {
        setMapOpen(true);
        return;
      }
      if (targetZone === effectiveZone) {
        const activeNode = getCurrentActiveStoryNode();
        const hint =
          activeNode &&
          activeNode.gate.type !== 'none' &&
          !isStoryNodeGateSatisfied(activeNode)
            ? activeNode.gate.hintText
            : activeNode
              ? `已身处目标区域，请前往 ${activeNode.targetNpcLabel}`
              : '已身处目标区域，请在当前场景探索交互';
        showWayfindHintToast(targetZone, hint);
        return;
      }
      navigateToZone(targetZone);
    };
    const onOpenSideQuest = (ev: Event) => {
      const detail = (ev as CustomEvent<{ questId?: SideQuestId }> | undefined)?.detail;
      if (detail?.questId) {
        setPassportOpen(false);
        setStoryTheaterState(null);
        setSideQuestId(detail.questId);
      }
    };
    const onOpenLorePickup = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          eggId?: string;
          firstCollect?: boolean;
          rewardCoinsGranted?: number;
        }> | undefined
      )?.detail;
      if (detail?.eggId) {
        setLorePickup({
          eggId: detail.eggId,
          firstCollect: Boolean(detail.firstCollect),
          rewardCoinsGranted: detail.rewardCoinsGranted ?? 0,
        });
      }
    };
    window.addEventListener(OPEN_MAIN_STORY_NODE_EVENT, onOpenStoryNode);
    window.addEventListener(OPEN_SIDE_QUEST_EVENT, onOpenSideQuest);
    window.addEventListener(OPEN_LORE_PICKUP_EVENT, onOpenLorePickup);
    window.addEventListener(MAIN_STORY_WAYFIND_EVENT, onWayfind);
    return () => {
      window.removeEventListener(OPEN_MAIN_STORY_NODE_EVENT, onOpenStoryNode);
      window.removeEventListener(OPEN_SIDE_QUEST_EVENT, onOpenSideQuest);
      window.removeEventListener(OPEN_LORE_PICKUP_EVENT, onOpenLorePickup);
      window.removeEventListener(MAIN_STORY_WAYFIND_EVENT, onWayfind);
    };
  }, []);

  // Start native Gamepad keyboard-synthesis engine on mount & surface 2.8s connect/disconnect toast
  useEffect(() => {
    startGamepadEngine();

    const unsubConnection = subscribeGamepadConnection((info) => {
      gamepadToastSeqRef.current += 1;
      setGamepadToast({
        connected: info.connected,
        name: info.name || info.padName,
        layout: info.layout,
        id: gamepadToastSeqRef.current,
      });

      if (gamepadToastTimerRef.current !== null) {
        window.clearTimeout(gamepadToastTimerRef.current);
      }
      gamepadToastTimerRef.current = window.setTimeout(() => {
        setGamepadToast(null);
        gamepadToastTimerRef.current = null;
      }, GAMEPAD_TOAST_DURATION_MS);
    });

    return () => {
      unsubConnection();
      if (gamepadToastTimerRef.current !== null) {
        window.clearTimeout(gamepadToastTimerRef.current);
        gamepadToastTimerRef.current = null;
      }
      stopGamepadEngine();
    };
  }, []);

  // Sync autoRealTimeSky setting live and align skyMode to local clock every 60s when enabled
  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setAutoRealTimeSky(
        typeof detail?.autoRealTimeSky === 'boolean'
          ? detail.autoRealTimeSky
          : loadGameSettings().autoRealTimeSky,
      );
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
  }, []);

  useEffect(() => {
    if (!autoRealTimeSky) return;
    setSkyMode(resolveRealTimeSkyMode());
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setSkyMode(resolveRealTimeSkyMode());
    }, 60_000);
    const onVisibilityChange = () => {
      if (!document.hidden) {
        setSkyMode(resolveRealTimeSkyMode());
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      window.clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [autoRealTimeSky]);

  // Global background Auto-Farm Manager idle earnings ticker (earns coins indoors or in mini-games; skipped on Title Screen and outdoor zones ticked by PixelOutdoorWorld)
  useEffect(() => {
    if (showTitleScreen) return;
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!OUTDOOR_SET.has(zone)) {
        tickAutoFarm(Date.now());
      }
    }, 3500);
    const onVisibilityChange = () => {
      if (!document.hidden && !OUTDOOR_SET.has(zone)) {
        tickAutoFarm(Date.now());
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      window.clearInterval(id);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [zone, showTitleScreen]);

  // Subtle layered WebAudio town soundscapes (waves / hot-spring stream / hearth / meadow breeze)
  const townAmbientOwnedRef = useRef(false);
  useEffect(() => {
    const onUnlock = () => unlockInstanceAmbient();
    window.addEventListener('pointerdown', onUnlock, { once: true, passive: true });
    window.addEventListener('keydown', onUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
    };
  }, []);

  useEffect(() => {
    if (showTitleScreen || FULLSCREEN_MINIGAME_ZONES.has(zone) || arcadeOpen) {
      if (townAmbientOwnedRef.current) {
        townAmbientOwnedRef.current = false;
        stopInstanceAmbient(0.3);
      }
      return;
    }

    const syncTownAmbient = (status: ReturnType<typeof worldBgmEngine.getStatus>) => {
      // WorldBgmEngine owns town ambience presets ('rain' | 'fireplace' | 'breeze' | 'windchime')
      // and 'off' explicitly means "纯净原声 — 仅播放工作室原声，不叠加环境白噪音".
      // Never overlap CabinPage's town_* instanceAmbientAudio on top of either state, and only
      // touch instanceAmbientAudio mute when town_* ambient is actually owned/active.
      const activeId = getActiveInstanceAmbient();
      if (townAmbientOwnedRef.current || (activeId && activeId.startsWith('town_'))) {
        setInstanceAmbientMuted(Boolean(status.muted));
        townAmbientOwnedRef.current = false;
        stopInstanceAmbient(0.3);
      }
    };

    const unsub = worldBgmEngine.subscribe(syncTownAmbient);

    return () => {
      unsub();
      if (townAmbientOwnedRef.current) {
        townAmbientOwnedRef.current = false;
        stopInstanceAmbient(0.25);
      }
    };
  }, [zone, showTitleScreen, arcadeOpen]);

  // Mirror modal/zone state into a render-updated ref so the global keydown + gamepad effect stays mounted with [] deps
  const uiStateRef = useRef({
    zone,
    showTitleScreen,
    pauseOpen,
    studioOpen,
    decoratorOpen,
    mapOpen,
    arcadeOpen,
    trophyOpen,
    treasureOpen,
    viewer3DOpen,
    fortuneOpen,
    petCareOpen,
    aquariumOpen,
    musicBoxOpen,
    kitchenOpen,
    passportOpen,
    jukeboxOpen,
    guestbookOpen,
    guideOpen,
    questsOpen,
    csQuizOpen,
    gaokaoAcademyOpen,
    pomodoroOpen,
    paletteOpen,
    muralOpen,
    backupOpen,
    dailyNewsOpen,
    showGameSettings,
    keybindsOpen,
    photoModalOpen: photoModal.open,
    storyTheaterOpen: storyTheaterState !== null,
    sideQuestOpen: sideQuestId !== null,
    lorePickupOpen: lorePickup !== null,
  });
  uiStateRef.current = {
    zone,
    showTitleScreen,
    pauseOpen,
    studioOpen,
    decoratorOpen,
    mapOpen,
    arcadeOpen,
    trophyOpen,
    treasureOpen,
    viewer3DOpen,
    fortuneOpen,
    petCareOpen,
    aquariumOpen,
    musicBoxOpen,
    kitchenOpen,
    passportOpen,
    jukeboxOpen,
    guestbookOpen,
    guideOpen,
    questsOpen,
    csQuizOpen,
    gaokaoAcademyOpen,
    pomodoroOpen,
    paletteOpen,
    muralOpen,
    backupOpen,
    dailyNewsOpen,
    showGameSettings,
    keybindsOpen,
    photoModalOpen: photoModal.open,
    storyTheaterOpen: storyTheaterState !== null,
    sideQuestOpen: sideQuestId !== null,
    lorePickupOpen: lorePickup !== null,
  };

  // Global Ctrl+K / Cmd+K (or '/' outside inputs) Starlight Command Palette + Steam Esc/Start Pause Menu
  useEffect(() => {
    const hasBlockingModalExcludingMap = () => {
      const ui = uiStateRef.current;
      return (
        ui.pauseOpen ||
        ui.studioOpen ||
        ui.decoratorOpen ||
        ui.arcadeOpen ||
        ui.trophyOpen ||
        ui.treasureOpen ||
        ui.viewer3DOpen ||
        ui.fortuneOpen ||
        ui.petCareOpen ||
        ui.aquariumOpen ||
        ui.musicBoxOpen ||
        ui.kitchenOpen ||
        ui.passportOpen ||
        ui.jukeboxOpen ||
        ui.guestbookOpen ||
        ui.guideOpen ||
        ui.questsOpen ||
        ui.csQuizOpen ||
        ui.gaokaoAcademyOpen ||
        ui.pomodoroOpen ||
        ui.paletteOpen ||
        ui.muralOpen ||
        ui.backupOpen ||
        ui.dailyNewsOpen ||
        ui.showGameSettings ||
        ui.keybindsOpen ||
        ui.photoModalOpen ||
        ui.storyTheaterOpen ||
        ui.sideQuestOpen ||
        ui.lorePickupOpen
      );
    };

    const hasBlockingModalExcludingPassport = () => {
      const ui = uiStateRef.current;
      return (
        ui.pauseOpen ||
        ui.studioOpen ||
        ui.decoratorOpen ||
        ui.mapOpen ||
        ui.arcadeOpen ||
        ui.trophyOpen ||
        ui.treasureOpen ||
        ui.viewer3DOpen ||
        ui.fortuneOpen ||
        ui.petCareOpen ||
        ui.aquariumOpen ||
        ui.musicBoxOpen ||
        ui.kitchenOpen ||
        ui.jukeboxOpen ||
        ui.guestbookOpen ||
        ui.guideOpen ||
        ui.questsOpen ||
        ui.csQuizOpen ||
        ui.gaokaoAcademyOpen ||
        ui.pomodoroOpen ||
        ui.paletteOpen ||
        ui.muralOpen ||
        ui.backupOpen ||
        ui.dailyNewsOpen ||
        ui.showGameSettings ||
        ui.keybindsOpen ||
        ui.photoModalOpen ||
        ui.storyTheaterOpen ||
        ui.sideQuestOpen ||
        ui.lorePickupOpen
      );
    };

    const hasOpenDomDialog = () => getFreshVisibleDialogs(true).length > 0;

    const canOpenPauseMenu = () => {
      const ui = uiStateRef.current;
      if (ui.showTitleScreen || ui.pauseOpen) return false;
      const effectiveZone = pendingZoneRef.current ?? ui.zone;
      if (pendingZoneRef.current !== null || FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) {
        return false;
      }
      if (ui.mapOpen || hasBlockingModalExcludingMap()) {
        return false;
      }
      if (hasOpenDomDialog()) {
        return false;
      }
      return true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const ui = uiStateRef.current;
      if (e.defaultPrevented) return;
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (ui.pauseOpen) return;
      const effectiveZone = pendingZoneRef.current ?? ui.zone;
      const isZoneTransitioning = pendingZoneRef.current !== null;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      const hasExternalKeybindDialog =
        typeof document !== 'undefined' &&
        Boolean(document.querySelector('[aria-labelledby="keybind-settings-title"]'));
      if (
        e.key === 'F2' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !isTyping &&
        !ui.keybindsOpen &&
        !hasExternalKeybindDialog &&
        !isZoneTransitioning &&
        !FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)
      ) {
        if (ui.showGameSettings) {
          if (getFreshVisibleDialogs(false).length > 1) {
            return;
          }
        } else if (ui.mapOpen || hasBlockingModalExcludingMap() || hasOpenDomDialog()) {
          return;
        }
        e.preventDefault();
        soundEngine.playClick();
        setShowGameSettings((v) => !v);
        return;
      }
      if (ui.showTitleScreen) return;
      if (
        e.key === 'F1' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !isTyping &&
        !ui.keybindsOpen &&
        !hasExternalKeybindDialog &&
        !isZoneTransitioning &&
        !FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)
      ) {
        if (ui.showGameSettings) {
          if (getFreshVisibleDialogs(false).length > 1) {
            return;
          }
        } else if (ui.mapOpen || hasBlockingModalExcludingMap() || hasOpenDomDialog()) {
          return;
        }
        e.preventDefault();
        soundEngine.playClick();
        setShowGameSettings((v) => !v);
        return;
      }
      if (
        (e.key === 'j' || e.key === 'J') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTyping &&
        !isZoneTransitioning &&
        !FULLSCREEN_MINIGAME_ZONES.has(effectiveZone) &&
        !ui.mapOpen
      ) {
        const otherModalOpen = hasBlockingModalExcludingPassport();
        if (ui.passportOpen) {
          if (otherModalOpen || getFreshVisibleDialogs(false).length > 1) {
            return;
          }
          e.preventDefault();
          soundEngine.playClick();
          setPassportOpen(false);
          refreshAchievements();
          return;
        }
        if (!otherModalOpen && !hasOpenDomDialog()) {
          e.preventDefault();
          soundEngine.playClick();
          setPassportOpen(true);
          return;
        }
      }
      if (
        (e.key === 'm' || e.key === 'M') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTyping &&
        !isZoneTransitioning &&
        !FULLSCREEN_MINIGAME_ZONES.has(effectiveZone) &&
        !hasBlockingModalExcludingMap()
      ) {
        if (ui.mapOpen) {
          if (getFreshVisibleDialogs(false).length > 1) {
            return;
          }
          e.preventDefault();
          soundEngine.playClick();
          setMapOpen(false);
          return;
        }
        if (!hasOpenDomDialog()) {
          e.preventDefault();
          soundEngine.playClick();
          setMapOpen(true);
          return;
        }
      }
      if (
        e.key === 'Escape' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !isTyping &&
        canOpenPauseMenu()
      ) {
        if (document.fullscreenElement) return;
        if (isAndroidSyntheticBackEscape(e) && !EDITION.showTitleScreen) return;
        e.preventDefault();
        setPauseOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        if (isZoneTransitioning || FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) return;
        if (ui.keybindsOpen) return;
        if (
          typeof document !== 'undefined' &&
          Boolean(document.querySelector('[data-keybind-capturing="true"]'))
        ) {
          return;
        }
        if (
          !ui.paletteOpen &&
          (ui.mapOpen || hasBlockingModalExcludingMap() || hasOpenDomDialog())
        ) {
          return;
        }
        e.preventDefault();
        const nextPaletteOpen = !ui.paletteOpen;
        setPaletteOpen(nextPaletteOpen);
        if (nextPaletteOpen && ui.showGameSettings) {
          setShowGameSettings(false);
        }
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTyping &&
        !isZoneTransitioning &&
        !FULLSCREEN_MINIGAME_ZONES.has(effectiveZone) &&
        !ui.mapOpen &&
        !hasBlockingModalExcludingMap() &&
        !hasOpenDomDialog()
      ) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    const onOpenSettingsEvent = () => {
      const effectiveZone = pendingZoneRef.current ?? zoneRef.current;
      if (pendingZoneRef.current !== null || FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) return;
      setShowGameSettings(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('furrytown:open-settings', onOpenSettingsEvent);

    const unsubscribeGamepad = subscribeGamepadFrame((snap) => {
      const ui = uiStateRef.current;
      if (!snap.connected) return;
      if (snap.justPressed.start) {
        if (canOpenPauseMenu()) {
          setPauseOpen(true);
        }
        return;
      }
      const effectiveZone = pendingZoneRef.current ?? ui.zone;
      if (
        ui.showTitleScreen ||
        pendingZoneRef.current !== null ||
        FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)
      ) {
        return;
      }

      if (snap.justPressed.select) {
        if (!hasBlockingModalExcludingMap()) {
          if (ui.mapOpen) {
            if (getFreshVisibleDialogs(false).length <= 1) {
              soundEngine.playClick();
              setMapOpen(false);
            }
          } else if (!hasOpenDomDialog()) {
            soundEngine.playClick();
            setMapOpen(true);
          }
        }
        return;
      }

      if (snap.justPressed.attack) {
        if (!hasBlockingModalExcludingPassport()) {
          if (ui.passportOpen) {
            if (getFreshVisibleDialogs(false).length <= 1) {
              soundEngine.playClick();
              setPassportOpen(false);
              refreshAchievements();
            }
          } else if (!hasOpenDomDialog()) {
            soundEngine.playClick();
            setPassportOpen(true);
          }
        }
      }
    });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('furrytown:open-settings', onOpenSettingsEvent);
      unsubscribeGamepad();
    };
  }, []);

  const handleExecuteCommand = (actionId: CommandActionId): boolean => {
    const effectiveZone = pendingZoneRef.current ?? zoneRef.current;
    if (FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) {
      showWayfindHintToast(effectiveZone, '当前处于全屏小游戏，请先退出后再打开小镇功能');
      return false;
    }
    if (
      (actionId === 'pomodoro' ||
        actionId === 'csquiz' ||
        actionId === 'gaokao' ||
        actionId === 'route_resources' ||
        actionId === 'route_notes' ||
        actionId === 'route_games') &&
      !EDITION.hasStudyFeatures
    ) {
      return false;
    }
    if (actionId === 'route_admin' && !EDITION.hasAdminFeatures) {
      return false;
    }
    closeAllTransientModals();
    switch (actionId) {
      case 'arcade': openArcadeHub(); break;
      case 'trophy': setTrophyOpen(true); break;
      case 'passport': setPassportOpen(true); break;
      case 'treasure': setTreasureOpen(true); break;
      case 'fortune': setFortuneOpen(true); break;
      case 'quests': setQuestsOpen(true); break;
      case 'pet': setPetCareOpen(true); break;
      case 'aquarium': setAquariumOpen(true); break;
      case 'kitchen': setKitchenOpen(true); break;
      case 'musicbox': setMusicBoxOpen(true); break;
      case 'jukebox': setJukeboxOpen(true); break;
      case 'guestbook': setGuestbookOpen(true); break;
      case 'guide': setGuideOpen(true); break;
      case 'photo': openPhotoStudio(null, EDITION.appTitle); break;
      case 'mural': setMuralOpen(true); break;
      case 'backup': setBackupOpen(true); break;
      case 'settings': setShowGameSettings(true); break;
      case 'pause': setPauseOpen(true); break;
      case 'keybinds': setKeybindsOpen(true); break;
      case 'dailynews': setDailyNewsOpen(true); break;
      case 'pomodoro': setPomodoroOpen(true); break;
      case 'csquiz': setCsQuizOpen(true); break;
      case 'gaokao': setGaokaoAcademyOpen(true); break;
      case '3dview': open3DViewer('avatar'); break;
      case 'studio': openStudio('character'); break;
      case 'decorator': setDecoratorOpen(true); break;
      case 'map': setMapOpen(true); break;
      case 'route_resources': navigate('/resources'); break;
      case 'route_notes': navigate('/notes'); break;
      case 'route_games': navigate('/games'); break;
      case 'route_admin': navigate('/admin'); break;
    }
    return true;
  };

  const handleOpenGuideModal = (modal: TownGuideModalKey) => {
    const effectiveZone = pendingZoneRef.current ?? zoneRef.current;
    if (FULLSCREEN_MINIGAME_ZONES.has(effectiveZone)) {
      return;
    }
    switch (modal) {
      case 'arcade': openArcadeHub(); break;
      case 'trophy': setTrophyOpen(true); break;
      case 'passport': setPassportOpen(true); break;
      case 'treasure': setTreasureOpen(true); break;
      case 'fortune': setFortuneOpen(true); break;
      case 'pet': setPetCareOpen(true); break;
      case 'aquarium': setAquariumOpen(true); break;
      case 'kitchen':
        if (zoneRef.current === 'living' && pendingZoneRef.current === null) {
          setKitchenOpen(true);
        } else {
          navigateToZone('living');
          if (pendingZoneRef.current === 'living') {
            pendingKitchenOpenRef.current = true;
          }
        }
        break;
      case 'dailynews': setDailyNewsOpen(true); break;
      case 'photo': openPhotoStudio(null, EDITION.appTitle); break;
      case 'musicbox': setMusicBoxOpen(true); break;
      case 'jukebox': setJukeboxOpen(true); break;
      case 'guestbook': setGuestbookOpen(true); break;
      case '3dview': open3DViewer('avatar'); break;
    }
  };
  const [fortuneReady, setFortuneReady] = useState<boolean>(() => hasDailyFortuneAvailable());

  const openPhotoStudio = (dataUrl: string | null, zoneLabel: string, backdrop?: PoseBackdrop) => {
    setPhotoModal((prev) => {
      if (prev.backdrop && prev.backdrop !== backdrop) {
        prev.backdrop.dispose?.();
      }
      return { open: true, dataUrl, zoneLabel, backdrop };
    });
  };

  const closePhotoStudio = () => {
    setPhotoModal((prev) => {
      prev.backdrop?.dispose?.();
      return { open: false, dataUrl: null, zoneLabel: '' };
    });
    refreshAchievements();
  };
  const [unclaimedAch, setUnclaimedAch] = useState<number>(() => getAchievementSummary().unclaimedReady);
  const [menuBadgeDismissed, setMenuBadgeDismissed] = useState<boolean>(() =>
    isMenuBadgeDismissedToday(getAchievementSummary().unclaimedReady),
  );

  const open3DViewer = (itemId = 'avatar') => {
    setViewer3DItem(itemId);
    setViewer3DOpen(true);
  };

  const refreshAchievements = () => {
    const nextUnclaimed = getAchievementSummary().unclaimedReady;
    setUnclaimedAch(nextUnclaimed);
    setFortuneReady(hasDailyFortuneAvailable());
    setMenuBadgeDismissed(isMenuBadgeDismissedToday(nextUnclaimed));
    setEquippedTitle(getEquippedTitle());
    void syncAchievementsToSteam();
  };

  const isHandlingSaveSlotChangeRef = useRef(false);
  const skipNextAutoSaveRef = useRef(false);

  const handleSaveSlotChanged = (options?: {
    preservePause?: boolean;
    preserveBackup?: boolean;
    skipBroadcastSlotEvent?: boolean;
  }) => {
    if (isHandlingSaveSlotChangeRef.current) return;
    isHandlingSaveSlotChangeRef.current = true;
    try {
      if (zone !== 'yard') {
        skipNextAutoSaveRef.current = true;
      }
      clearSceneTransitionTimers();
      pendingZoneRef.current = null;
      setSceneTransition((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle' }));
      invalidateGameSettingsCache();
      invalidateCustomMuralCache();
      invalidateAnomalyTrainSaveCache();
      invalidateMainStoryCache();
      invalidateWorldLoreCache();
      invalidateIndoorPropsStoryCache();
      invalidateLivingWorldSnapshotCache();
      setCharacter(loadOrCreateCharacter());
      setPet(loadOrCreatePet());
      setDecor(loadRoomDecor());
      setExplored(loadExplorationProgress());
      setDungeonKeybinds(loadKeybinds());
      const nextSettings = loadGameSettings();
      setAutoRealTimeSky(nextSettings.autoRealTimeSky);
      if (nextSettings.autoRealTimeSky) {
        setSkyMode(resolveRealTimeSkyMode());
      }
      zoneRef.current = 'yard';
      previousZoneRef.current = 'yard';
      lastZoneRef.current = 'yard';
      setZone('yard');
      closeAllTransientModals({
        keepPause: options?.preservePause,
        keepBackup: options?.preserveBackup,
      });
      if (zoneLockToastTimerRef.current !== null) {
        window.clearTimeout(zoneLockToastTimerRef.current);
        zoneLockToastTimerRef.current = null;
      }
      setZoneLockToast(null);
      setSaveSlotEpoch((n) => n + 1);
      if (typeof window !== 'undefined') {
        if (!options?.skipBroadcastSlotEvent) {
          window.dispatchEvent(new Event('furrytown:save-slot-changed'));
        }
        window.dispatchEvent(new Event(MAIN_STORY_CHANGED_EVENT));
        window.dispatchEvent(
          new CustomEvent('dongdong:season-changed', { detail: loadTownSeason() }),
        );
        window.dispatchEvent(
          new CustomEvent<GameSettings>(GAME_SETTINGS_CHANGED_EVENT, { detail: nextSettings }),
        );
      }
      refreshAchievements();
    } finally {
      isHandlingSaveSlotChangeRef.current = false;
    }
  };

  const handleSaveSlotChangedRef = useRef(handleSaveSlotChanged);
  handleSaveSlotChangedRef.current = handleSaveSlotChanged;

  useEffect(() => {
    const onCrossTabStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (ev.key === null || CROSS_TAB_AUDIO_PREF_KEYS.has(ev.key)) {
        try {
          window.dispatchEvent(
            new CustomEvent<{ directCalled: boolean }>(RELOAD_AUDIO_PREFS_EVENT, {
              detail: { directCalled: false },
            }),
          );
        } catch {
          // Ignore environments without CustomEvent/dispatchEvent
        }
      }
      if (ev.key === 'furry_town_active_slot_v1' || ev.key === null) {
        handleSaveSlotChangedRef.current({ preservePause: true, preserveBackup: true });
        return;
      }
      if (ev.key === 'dongdong_cabin_character_v1') {
        setCharacter(loadOrCreateCharacter());
      } else if (ev.key === 'dongdong_cabin_pet_v1') {
        setPet(loadOrCreatePet());
      } else if (ev.key === 'dongdong_cabin_decor_v2') {
        setDecor(loadRoomDecor());
      } else if (ev.key === 'dongdong_cabin_explore_v1') {
        setExplored(loadExplorationProgress());
      }
    };
    const onExternalSlotChanged = () => {
      handleSaveSlotChangedRef.current({
        preservePause: true,
        preserveBackup: true,
        skipBroadcastSlotEvent: true,
      });
    };
    window.addEventListener('storage', onCrossTabStorage);
    window.addEventListener('furrytown:save-slot-changed', onExternalSlotChanged);
    return () => {
      window.removeEventListener('storage', onCrossTabStorage);
      window.removeEventListener('furrytown:save-slot-changed', onExternalSlotChanged);
    };
  }, []);

  const [autoSaveFlash, setAutoSaveFlash] = useState(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const pulseAutoSave = () => {
    setAutoSaveFlash(true);
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      setAutoSaveFlash(false);
      autoSaveTimerRef.current = null;
    }, 1350);
  };

  useEffect(() => {
    const label = showTitleScreen
      ? '主界面'
      : ZONE_PRESENCE_LABELS[zone] ?? '探索福瑞小镇';
    updateSteamRichPresence(label);
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    if (!showTitleScreen) {
      if (pauseOpenRef.current && !hasAnyPopulatedSaveSlot()) {
        return;
      }
      saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
      pulseAutoSave();
    }
  }, [zone, showTitleScreen]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const allowCreateOnSave = () =>
      !showTitleScreenRef.current && !(pauseOpenRef.current && !hasAnyPopulatedSaveSlot());
    const onBeforeUnload = () => {
      saveActiveSlotSnapshot({ allowCreateIfEmpty: allowCreateOnSave() });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    const onMuralChanged = () => {
      saveActiveSlotSnapshot({ allowCreateIfEmpty: allowCreateOnSave() });
    };
    window.addEventListener('dongdong:mural-changed', onMuralChanged);
    const unsubPrepareQuit = onDesktopPrepareQuit(async () => {
      saveActiveSlotSnapshot({ allowCreateIfEmpty: allowCreateOnSave() });
      if (allowCreateOnSave() || hasAnyPopulatedSaveSlot()) {
        await pushSteamCloudBackup({ waitForInFlight: true, timeoutMs: 2200 });
      }
    });
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
      window.removeEventListener('dongdong:mural-changed', onMuralChanged);
      unsubPrepareQuit();
    };
  }, []);

  const handleReturnToTitle = () => {
    clearSceneTransitionTimers();
    pendingZoneRef.current = null;
    setSceneTransition((prev) => (prev.phase === 'idle' ? prev : { ...prev, phase: 'idle' }));
    if (zoneLockToastTimerRef.current !== null) {
      window.clearTimeout(zoneLockToastTimerRef.current);
      zoneLockToastTimerRef.current = null;
    }
    setZoneLockToast(null);
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setAutoSaveFlash(false);
    saveActiveSlotSnapshot({
      allowCreateIfEmpty: !showTitleScreenRef.current && !(pauseOpenRef.current && !hasAnyPopulatedSaveSlot()),
    });
    closeAllTransientModals();
    clearCompositedBackdropCache();
    disposeNb3CustomizationCache();
    disposeNb3SpriteCaches();
    setShowTitleScreen(true);
  };

  const handleDismissMenuBadge = () => {
    saveMenuBadgeDismissedToday(unclaimedAch);
    setMenuBadgeDismissed(true);
  };

  useEffect(() => {
    refreshAchievements();
  }, [zone, explored, arcadeOpen, studioOpen, trophyOpen, treasureOpen, fortuneOpen, petCareOpen, aquariumOpen, kitchenOpen, passportOpen]);

  useEffect(() => {
    const onAchSync = () => {
      refreshAchievements();
      setExplored((prev) => {
        const next = loadExplorationProgress();
        return prev.length === next.length && prev.every((k, i) => k === next[i]) ? prev : next;
      });
    };
    const events = [
      'dongdong:coins-changed',
      'dongdong:achievement-check',
      'dongdong:photo-album-changed',
      'dongdong:equipped-title-changed',
      GAMEPLAY_LOOP_CHANGED_EVENT,
      'dongdong:pet-bond-changed',
      FRIEND_BOND_CHANGED_EVENT,
    ] as const;
    for (const ev of events) {
      window.addEventListener(ev, onAchSync);
    }
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onAchSync);
      }
    };
  }, []);

  const handleUpdateCharacter = (next: CharacterConfig) => {
    setCharacter(next);
    saveCharacter(next);
    setExplored(markExplorationDone('dressup'));
    saveActiveSlotSnapshot({ allowCreateIfEmpty: !showTitleScreenRef.current });
  };

  const handleUpdatePet = (next: PetConfig) => {
    setPet(next);
    savePet(next);
    setExplored(markExplorationDone('pet'));
    saveActiveSlotSnapshot({ allowCreateIfEmpty: !showTitleScreenRef.current });
  };

  const handleUpdateDecor = (next: RoomDecorConfig) => {
    setDecor(next);
    saveRoomDecor(next);
    saveActiveSlotSnapshot({ allowCreateIfEmpty: !showTitleScreenRef.current });
  };

  const handleMarkExplored = (key: string) => {
    setExplored(markExplorationDone(key));
  };

  const openStudio = (tab: 'character' | 'pet' = 'character') => {
    setStudioTab(tab);
    setStudioOpen(true);
  };

  const handleCycleSky = () => {
    setSkyMode((prev) => SKY_ORDER[(SKY_ORDER.indexOf(prev) + 1) % SKY_ORDER.length]);
  };

  // Drive seamless Scene BGM (auto-stops inside Dungeon, Lying Flat, K404 Midnight Train & Arcade Minigames!)
  // Complete 8/8 matching furniture set in the living cabin unlocks its theme soundtrack; mix-and-match plays initial cabin BGM.
  const completeDecorSet = getCompleteFurnitureSet(decor);
  useEffect(() => {
    if (showTitleScreen) {
      worldBgmEngine.playZone('yard', skyMode);
      return;
    }
    if (
      zone === 'dungeon' ||
      zone === 'dorm' ||
      zone === 'train' ||
      zone === 'snowstorm_manor' ||
      zone === 'lighthouse_mystery' ||
      zone === 'maple_parade' ||
      zone === 'midnight_zoo' ||
      zone === 'ghost_ship' ||
      zone === 'cloud_observatory' ||
      zone === 'amber_museum' ||
      zone === 'midnight_cinema' ||
      zone === 'honey_mill' ||
      arcadeOpen
    ) {
      worldBgmEngine.stop(0.65);
      if (
        zone === 'dorm' ||
        zone === 'train' ||
        zone === 'snowstorm_manor' ||
        zone === 'lighthouse_mystery' ||
        zone === 'maple_parade' ||
        zone === 'midnight_zoo' ||
        zone === 'ghost_ship' ||
        zone === 'cloud_observatory' ||
        zone === 'amber_museum' ||
        zone === 'midnight_cinema' ||
        zone === 'honey_mill'
      ) {
        soundEngine.stopBgm();
      }
    } else if (zone === 'magic_shop_interior') {
      worldBgmEngine.stop(0.4);
    } else if (zone === 'school' || zone === 'school_interior') {
      worldBgmEngine.playZone('yard', skyMode);
    } else if (
      zone === 'zhaosheng' ||
      zone === 'zhaosheng_interior' ||
      zone === 'ramen_interior' ||
      zone === 'tavern_interior' ||
      zone === 'zoo_plaza'
    ) {
      worldBgmEngine.playZone('market', skyMode);
    } else if (zone === 'fortress' || zone === 'fortress_interior') {
      worldBgmEngine.playZone('station', skyMode);
    } else if (zone === 'barn' || zone === 'windmill') {
      worldBgmEngine.playZone('farm', skyMode);
    } else if (zone === 'seaside_cafe' || zone === 'lighthouse_interior' || zone === 'coral_island') {
      worldBgmEngine.playZone('seaside', skyMode);
    } else if (zone === 'aurora') {
      worldBgmEngine.playZone('sunroom', skyMode);
    } else if (zone === 'maple_town') {
      worldBgmEngine.playZone('hotspring', skyMode);
    } else {
      worldBgmEngine.playZone(zone as WorldBgmZone, skyMode, completeDecorSet);
    }
  }, [showTitleScreen, zone, skyMode, arcadeOpen, completeDecorSet]);

  // Acquire ref-counted external mute lock while Arcade Hub is open so RF Bard MP3 also ducks cleanly
  useEffect(() => {
    if (!arcadeOpen) return;
    worldBgmEngine.setExternalMute(true, 'arcade_hub');
    return () => {
      worldBgmEngine.setExternalMute(false, 'arcade_hub');
    };
  }, [arcadeOpen]);

  useEffect(() => {
    return () => {
      photoModalRef.current.backdrop?.dispose?.();
      worldBgmEngine.stop(0.35);
      clearFireworks();
      disposeFireworkAudio();
      disposeOtherworldAudio();
      disposePixelcoreLightingResources();
      horrorAudio.dispose();
      disposeHorrorChaseAudio();
      disposeInstanceAmbient();
      clearCompositedBackdropCache();
      disposeNb3CustomizationCache();
      disposeNb3SpriteCaches();
    };
  }, []);

  const openArcadeHub = () => {
    try {
      sessionStorage.removeItem('dongdong_pending_arcade_game');
    } catch {
      // ignore
    }
    setArcadeInitialGame(null);
    setArcadeOpen(true);
  };

  const handleLaunchArcadeGame = (gameId: string) => {
    try {
      sessionStorage.setItem('dongdong_pending_arcade_game', gameId);
    } catch {
      // ignore
    }
    setArcadeInitialGame(gameId);
    setArcadeOpen(true);
  };

  const handleCloseArcadeHub = () => {
    try {
      sessionStorage.removeItem('dongdong_pending_arcade_game');
    } catch {
      // ignore
    }
    setArcadeInitialGame(null);
    setArcadeOpen(false);
    refreshAchievements();
  };

  const isOutdoor = OUTDOOR_SET.has(zone);
  const effectiveAtmosphereSkyMode: SkyMode =
    zone === 'market' || (zone === 'zoo_plaza' && !isMidnightZooCleared())
      ? 'night'
      : skyMode;

  return (
    <div
      className="pixel-ui-scope relative flex h-full w-full items-center justify-center overflow-hidden bg-[#120d0a]"
      data-fullscreen-minigame={!showTitleScreen && FULLSCREEN_MINIGAME_ZONES.has(zone) ? 'true' : undefined}
    >
      <div className="game-stage-viewport h-full w-full">
      {zone === 'dungeon' ? (
        <ErrorBoundary
          label="福瑞地牢冒险"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载福瑞地牢冒险中..." />}>
            <HollowDungeonGame
              key={`dungeon-${saveSlotEpoch}`}
              character={character}
              pet={pet}
              returnZone={previousZoneRef.current}
              onExitToWorld={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onBossDefeated={() => handleMarkExplored('dungeon')}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'dorm' ? (
        <ErrorBoundary
          label="猛鬼宿舍战局"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载猛鬼宿舍战局中..." />}>
            <LyingFlatGame
              key={`dorm-${saveSlotEpoch}`}
              character={character}
              returnZone={previousZoneRef.current}
              onExitToWorld={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onVictory={() => handleMarkExplored('dorm')}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'train' ? (
        <ErrorBoundary
          label="K404 午夜规则怪谈列车"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="K404 次午夜列车进站中..." />}>
            <MidnightTrainGame
              key={`train-${saveSlotEpoch}`}
              character={character}
              returnZone={previousZoneRef.current}
              onExitToWorld={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onRailwayUnlocked={() => {
                handleMarkExplored('train');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'school' || zone === 'zhaosheng' || zone === 'fortress' ? (
        <ErrorBoundary
          label={
            zone === 'school'
              ? '绒谷第一学园'
              : zone === 'zhaosheng'
                ? '昭盛绒光集团大楼'
                : '雾岭三层老宅堡垒'
          }
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载剧情副本广场中..." />}>
            <PixelStoryLandmarkHub
              key={`landmark-${zone}-${saveSlotEpoch}`}
              landmark={zone}
              spawnFromZone={lastZoneRef.current}
              skyMode={skyMode}
              character={character}
              pet={pet}
              onCycleSky={handleCycleSky}
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onOpenArcade={openArcadeHub}
              onOpenStudio={openStudio}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onTakePhoto={openPhotoStudio}
              equippedTitleLabel={equippedTitle.name}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'ghost_ship' ? (
        <ErrorBoundary
          label="星潮幽灵船 · 珍珠罗盘航海录"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('coral_island')}
        >
          <Suspense fallback={<LazyModalFallback label="登上星潮幽灵古帆船中..." />}>
            <GhostShipMysteryGame
              key={`ghost-ship-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('coral_island')}
              onCleared={() => {
                handleMarkExplored('ghost_ship');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'coral_island' ? (
        <ErrorBoundary
          label="珊瑚珍珠岛"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() =>
            recoverToZone(getWorldZoneLockInfo('seaside').unlocked ? 'seaside' : 'station')
          }
        >
          <Suspense fallback={<LazyModalFallback label="远洋帆船正驶入珊瑚珍珠岛..." />}>
            <PixelCoralIsland
              key={`coral-${saveSlotEpoch}`}
              character={character}
              pet={pet}
              skyMode={skyMode}
              spawnFromZone={lastZoneRef.current}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnSeaside={() =>
                navigateToZone(getWorldZoneLockInfo('seaside').unlocked ? 'seaside' : 'station')
              }
              onOpenGhostShip={() => navigateToZone('ghost_ship')}
              onOpenArcade={openArcadeHub}
              onTakePhoto={openPhotoStudio}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'zoo_plaza' ? (
        <ErrorBoundary
          label="404 午夜动物园 · 正门广场"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('market')}
        >
          <Suspense fallback={<LazyModalFallback label="步入 404 午夜动物园正门广场..." />}>
            <PixelZooPlaza
              key={`zoo-plaza-${saveSlotEpoch}`}
              character={character}
              pet={pet}
              skyMode={skyMode}
              spawnFromZone={lastZoneRef.current}
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'midnight_zoo' ? (
        <ErrorBoundary
          label="404 午夜动物园 · 守则怪谈漫游"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('zoo_plaza')}
        >
          <Suspense fallback={<LazyModalFallback label="推开 404 午夜动物园铁门中..." />}>
            <MidnightZooGame
              key={`midnight-zoo-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('zoo_plaza')}
              onCleared={() => {
                handleMarkExplored('midnight_zoo');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'maple_parade' ? (
        <ErrorBoundary
          label="赤枫百鬼夜行 · 红灯笼守则录"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('maple_town')}
        >
          <Suspense fallback={<LazyModalFallback label="步入赤枫红灯笼鸟居巷中..." />}>
            <MapleNightParadeGame
              key={`maple-parade-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('maple_town')}
              onCleared={() => {
                handleMarkExplored('maple_parade');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'maple_town' ? (
        <ErrorBoundary
          label="赤枫古镇"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="红叶专列正驶入赤枫古镇..." />}>
            <PixelMapleTown
              key={`maple-${saveSlotEpoch}`}
              character={character}
              pet={pet}
              skyMode={skyMode}
              spawnFromZone={lastZoneRef.current}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnStation={() => navigateToZone('station')}
              onOpenMapleParade={() => navigateToZone('maple_parade')}
              onOpenArcade={openArcadeHub}
              onTakePhoto={openPhotoStudio}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'lighthouse_mystery' ? (
        <ErrorBoundary
          label="雾海灯塔 · 守夜人回声"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('lighthouse_interior')}
        >
          <Suspense fallback={<LazyModalFallback label="登临雾海古灯塔中..." />}>
            <LighthouseMysteryGame
              key={`lighthouse-mystery-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('lighthouse_interior')}
              onCleared={() => {
                handleMarkExplored('lighthouse_mystery');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'snowstorm_manor' ? (
        <ErrorBoundary
          label="暴风雪山庄 · 雪松古堡密室录"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('aurora')}
        >
          <Suspense fallback={<LazyModalFallback label="踏入暴风雪山庄古堡中..." />}>
            <SnowstormManorGame
              key={`snowstorm-manor-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('aurora')}
              onCleared={() => {
                handleMarkExplored('snowstorm_manor');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'cloud_observatory' ? (
        <ErrorBoundary
          label="停摆的云钟天文馆"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone(getWorldZoneLockInfo('aurora').unlocked ? 'aurora' : 'yard')}
        >
          <Suspense fallback={<LazyModalFallback label="搭乘蒸汽云梯登临云钟天文馆..." />}>
            <CloudObservatoryGame
              key={`cloud-observatory-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone(getWorldZoneLockInfo('aurora').unlocked ? 'aurora' : 'yard')}
              onCleared={() => {
                handleMarkExplored('cloud_observatory');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'amber_museum' ? (
        <ErrorBoundary
          label="第 0 号展厅 · 琥珀回声"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone(getWorldZoneLockInfo('seaside').unlocked ? 'seaside' : 'yard')}
        >
          <Suspense fallback={<LazyModalFallback label="点亮手电步入地下第 0 号展厅..." />}>
            <AmberMuseumGame
              key={`amber-museum-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone(getWorldZoneLockInfo('seaside').unlocked ? 'seaside' : 'yard')}
              onCleared={() => {
                handleMarkExplored('amber_museum');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'midnight_cinema' ? (
        <ErrorBoundary
          label="午夜加映 · 胶片第 13 排"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('market')}
        >
          <Suspense fallback={<LazyModalFallback label="检票步入午夜胶片第 13 排..." />}>
            <MidnightCinemaGame
              key={`midnight-cinema-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('market')}
              onCleared={() => {
                handleMarkExplored('midnight_cinema');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'honey_mill' ? (
        <ErrorBoundary
          label="百年蜜酵失窃案 · 风车蜜坊谷"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('farm')}
        >
          <Suspense fallback={<LazyModalFallback label="漫步金麦风车蜜坊谷中..." />}>
            <HoneyMillGame
              key={`honey-mill-${saveSlotEpoch}`}
              character={character}
              onExit={() => navigateToZone('farm')}
              onCleared={() => {
                handleMarkExplored('honey_mill');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'aurora' ? (
        <ErrorBoundary
          label="极光雪松镇"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="北方雪松列车正驶入极光雪松镇..." />}>
            <PixelAuroraTown
              key={`aurora-${saveSlotEpoch}`}
              character={character}
              pet={pet}
              skyMode={skyMode}
              spawnFromZone={lastZoneRef.current}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnStation={() => navigateToZone('station')}
              onOpenSnowstormManor={() => navigateToZone('snowstorm_manor')}
              onOpenCloudObservatory={() => navigateToZone('cloud_observatory')}
              onOpenArcade={openArcadeHub}
              onTakePhoto={openPhotoStudio}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'barn' ||
        zone === 'windmill' ||
        zone === 'school_interior' ||
        zone === 'zhaosheng_interior' ||
        zone === 'seaside_cafe' ||
        zone === 'lighthouse_interior' ||
        zone === 'fortress_interior' ||
        zone === 'ramen_interior' ||
        zone === 'magic_shop_interior' ||
        zone === 'tavern_interior' ? (
        <ErrorBoundary
          label="可漫步建筑内部"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="推门进入室内场景中..." />}>
            <PixelBuildingInterior
              key={`building-${zone}-${saveSlotEpoch}`}
              buildingId={zone}
              character={character}
              pet={pet}
              skyMode={skyMode}
              onExit={() => {
                if (zone === 'barn' || zone === 'windmill') navigateToZone('farm');
                else if (zone === 'school_interior') navigateToZone('school');
                else if (zone === 'zhaosheng_interior') navigateToZone('zhaosheng');
                else if (zone === 'fortress_interior') navigateToZone('fortress');
                else if (zone === 'ramen_interior' || zone === 'magic_shop_interior' || zone === 'tavern_interior') navigateToZone('market');
                else navigateToZone('seaside');
              }}
              onOpenMap={() => setMapOpen(true)}
              onTriggerSpecial={(specialId) => {
                if (specialId === 'school_story') navigateToZone('school');
                else if (specialId === 'zhaosheng_story') navigateToZone('zhaosheng');
                else if (specialId === 'fortress_story') navigateToZone('fortress');
                else if (specialId === 'lighthouse_mystery') navigateToZone('lighthouse_mystery');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'seaside' ? (
        <ErrorBoundary
          label="潮汐灯塔海滨镇"
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="观光专列正驶向潮汐灯塔海滨镇..." />}>
            <PixelSeasideTown
              key={`seaside-${saveSlotEpoch}`}
              skyMode={skyMode}
              character={character}
              pet={pet}
              playArrivalCutscene={
                lastZoneRef.current === 'station' || lastZoneRef.current === 'train'
              }
              spawnFromZone={lastZoneRef.current}
              onCycleSky={handleCycleSky}
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onOpenArcade={openArcadeHub}
              onOpenStudio={openStudio}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenTrophyHall={() => setTrophyOpen(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onTakePhoto={openPhotoStudio}
              equippedTitleLabel={equippedTitle.name}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'arcade' ? (
        <ErrorBoundary
          label={EDITION.isPureGame ? '福瑞像素游艺厅' : '东东像素游艺厅'}
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('loft')}
        >
          <Suspense fallback={<LazyModalFallback label={EDITION.isPureGame ? '加载福瑞像素游艺厅中...' : '加载东东像素游艺厅中...'} />}>
            <PixelArcadeHall
              key={`arcade-${saveSlotEpoch}`}
              skyMode={skyMode}
              character={character}
              pet={pet}
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onOpenArcade={openArcadeHub}
              onLaunchArcadeGame={handleLaunchArcadeGame}
              onOpenStudio={openStudio}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenTrophyHall={() => setTrophyOpen(true)}
              onOpenPetCare={() => setPetCareOpen(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onTakePhoto={openPhotoStudio}
              equippedTitleLabel={equippedTitle.name}
            />
          </Suspense>
        </ErrorBoundary>
      ) : isOutdoor ? (
        <ErrorBoundary
          label="户外小镇场景"
          overlay
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => {
            if (zone !== 'yard') {
              recoverToZone('yard');
            } else {
              recoverToZone('yard');
              setSaveSlotEpoch((n) => n + 1);
            }
          }}
        >
          <Suspense fallback={<LazyModalFallback label="加载户外小镇场景中..." />}>
            <PixelOutdoorWorld
              key={`outdoor-${saveSlotEpoch}`}
              zone={zone as OutdoorZone}
              spawnFromZone={lastZoneRef.current}
              siteTitle={EDITION.isPureGame ? EDITION.appTitle : settings?.site_title || EDITION.appTitle}
              stats={settings?.stats}
              skyMode={skyMode}
              character={character}
              pet={pet}
              onCycleSky={handleCycleSky}
              onChangeZone={navigateToZone}
              onOpenStudio={openStudio}
              onOpenMap={() => setMapOpen(true)}
              onOpenArcade={openArcadeHub}
              onOpenTrophyHall={() => setTrophyOpen(true)}
              onOpenTreasureHunt={() => setTreasureOpen(true)}
              onOpen3DViewer={open3DViewer}
              onOpenDailyFortune={() => setFortuneOpen(true)}
              onOpenPetCare={() => setPetCareOpen(true)}
              onOpenAquarium={() => setAquariumOpen(true)}
              onOpenMusicBox={() => setMusicBoxOpen(true)}
              onOpenKitchen={() => setKitchenOpen(true)}
              onOpenPassport={() => setPassportOpen(true)}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenGuestbook={() => setGuestbookOpen(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onOpenDailyQuests={() => setQuestsOpen(true)}
              onOpenCSQuiz={EDITION.hasStudyFeatures ? () => setCsQuizOpen(true) : undefined}
              onOpenPomodoro={EDITION.hasStudyFeatures ? () => setPomodoroOpen(true) : undefined}
              onOpenMuralStudio={() => setMuralOpen(true)}
              onOpenDailyNews={() => setDailyNewsOpen(true)}
              equippedTitleLabel={equippedTitle.name}
              onTakePhoto={openPhotoStudio}
              dailyFortuneReady={fortuneReady}
              unclaimedAchievements={unclaimedAch}
              menuBadgeDismissed={menuBadgeDismissed}
              onDismissMenuBadge={handleDismissMenuBadge}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <ErrorBoundary
          label="小屋室内场景"
          overlay
          resetKey={`${zone}-${saveSlotEpoch}`}
          onClose={() => recoverToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载小屋室内场景中..." />}>
            <PixelRoomInterior
              key={`indoor-${saveSlotEpoch}`}
              room={zone as IndoorRoom}
              spawnFromZone={lastZoneRef.current}
              siteTitle={EDITION.isPureGame ? EDITION.appTitle : settings?.site_title || EDITION.appTitle}
              stats={settings?.stats}
              skyMode={skyMode}
              character={character}
              pet={pet}
              decor={decor}
              explored={explored}
              onMarkExplored={handleMarkExplored}
              onCycleSky={handleCycleSky}
              onChangeZone={navigateToZone}
              onOpenStudio={openStudio}
              onOpenDecorator={() => setDecoratorOpen(true)}
              onOpenMap={() => setMapOpen(true)}
              onOpenArcade={openArcadeHub}
              onOpenTrophyHall={() => setTrophyOpen(true)}
              onOpenTreasureHunt={() => setTreasureOpen(true)}
              onOpen3DViewer={open3DViewer}
              onOpenDailyFortune={() => setFortuneOpen(true)}
              onOpenPetCare={() => setPetCareOpen(true)}
              onOpenAquarium={() => setAquariumOpen(true)}
              onOpenMusicBox={() => setMusicBoxOpen(true)}
              onOpenKitchen={() => setKitchenOpen(true)}
              onOpenPassport={() => setPassportOpen(true)}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenGuestbook={() => setGuestbookOpen(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onOpenDailyQuests={() => setQuestsOpen(true)}
              onOpenCSQuiz={EDITION.hasStudyFeatures ? () => setCsQuizOpen(true) : undefined}
              onOpenGaokaoAcademy={EDITION.hasStudyFeatures ? () => setGaokaoAcademyOpen(true) : undefined}
              onOpenPomodoro={EDITION.hasStudyFeatures ? () => setPomodoroOpen(true) : undefined}
              onOpenMuralStudio={() => setMuralOpen(true)}
              onOpenDailyNews={() => setDailyNewsOpen(true)}
              equippedTitleLabel={equippedTitle.name}
              onTakePhoto={openPhotoStudio}
              dailyFortuneReady={fortuneReady}
              unclaimedAchievements={unclaimedAch}
              menuBadgeDismissed={menuBadgeDismissed}
              onDismissMenuBadge={handleDismissMenuBadge}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Global Genshin-Style 6-Region Main Story Tracker HUD locked inside the 16:9 stage viewport */}
      <MainStoryTrackerHud
        key={`story-hud-${saveSlotEpoch}`}
        currentZone={zone}
        onOpenPassport={() => setPassportOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
        suppressed={showTitleScreen}
        compactIndoor={
          zone === 'living' ||
          zone === 'loft' ||
          zone === 'sunroom' ||
          zone === 'arcade' ||
          zone === 'barn' ||
          zone === 'windmill' ||
          zone === 'seaside_cafe' ||
          zone.endsWith('_interior')
        }
        hidden={
          storyTheaterState !== null ||
          sideQuestId !== null ||
          lorePickup !== null ||
          passportOpen ||
          mapOpen ||
          arcadeOpen ||
          studioOpen ||
          decoratorOpen ||
          kitchenOpen ||
          gaokaoAcademyOpen ||
          pauseOpen ||
          showGameSettings ||
          zone === 'dungeon' ||
          zone === 'dorm' ||
          zone === 'train' ||
          zone === 'lighthouse_mystery' ||
          zone === 'ghost_ship' ||
          zone === 'maple_parade' ||
          zone === 'snowstorm_manor' ||
          zone === 'midnight_zoo' ||
          zone === 'cloud_observatory' ||
          zone === 'amber_museum' ||
          zone === 'midnight_cinema' ||
          zone === 'honey_mill'
        }
      />

      <TownAtmosphereOverlay
        zone={zone}
        skyMode={effectiveAtmosphereSkyMode}
        active={!showTitleScreen && !FULLSCREEN_MINIGAME_ZONES.has(zone)}
      />

      {!showTitleScreen && !FULLSCREEN_MINIGAME_ZONES.has(zone) && storyTheaterState === null && sideQuestId === null && (() => {
        const hasMobileBottomLeftDock =
          zone === 'living' ||
          zone === 'loft' ||
          zone === 'sunroom' ||
          zone === 'arcade';
        return (
          <div
            className={`pointer-events-none fixed left-[max(0.5rem,var(--safe-left))] z-20 flex items-center md:bottom-[max(0.75rem,var(--safe-bottom))] md:left-[max(0.75rem,var(--safe-left))] ${
              hasMobileBottomLeftDock
                ? 'bottom-[calc(4.1rem+var(--safe-bottom))]'
                : 'bottom-[max(0.75rem,var(--safe-bottom))]'
            }`}
          >
            <div className="relative inline-flex">
              {autoSaveFlash && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-[calc(100%+4px)] left-0 inline-flex items-center gap-1 whitespace-nowrap border-2 border-[#facc15]/80 bg-[#1a1226]/90 px-2 py-0.5 text-[10px] font-black text-[#fef3c7] shadow-[2px_2px_0_#0b0712] ${
                    zone !== 'farm'
                      ? '[@media(max-height:460px)]:bottom-auto [@media(max-height:460px)]:top-1/2 [@media(max-height:460px)]:-translate-y-1/2 [@media(max-height:460px)]:left-[calc(100%+6px)]'
                      : ''
                  }`}
                >
                  <PixelUiIcon name="save" size={12} />
                  <span>已自动存档</span>
                </div>
              )}
              <div className="px-hud-bar pointer-events-auto inline-flex">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowGameSettings(true);
                  }}
                  title="打开游戏系统设置中心 (F1 / F2)"
                  aria-label="打开游戏系统设置中心"
                  className="px-btn"
                >
                  <PixelUiIcon name="settings" size={14} />
                  <span>系统设置</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {storyTheaterState !== null && (
        <ErrorBoundary
          label="大世界实机主线气泡"
          overlay
          resetKey={`${storyTheaterState.nodeId}-${saveSlotEpoch}`}
          onClose={() => setStoryTheaterState(null)}
        >
          <Suspense fallback={<LazyModalFallback label="加载主线剧情中..." />}>
            <MainStoryTheaterModal
              key={storyTheaterState.nodeId ?? 'none'}
              open={storyTheaterState !== null}
              nodeId={storyTheaterState.nodeId}
              anchor={storyTheaterState.anchor}
              playerName={character.nickname}
              onClose={() => setStoryTheaterState(null)}
              onNodeCompleted={() => {
                setEquippedTitle(getEquippedTitle());
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {sideQuestId !== null && (
        <ErrorBoundary
          label="支线传说剧场"
          overlay
          resetKey={`${sideQuestId}-${saveSlotEpoch}`}
          onClose={() => setSideQuestId(null)}
        >
          <Suspense fallback={<LazyModalFallback label="加载支线传说剧场中..." />}>
            <SideQuestTheaterModal
              key={sideQuestId}
              open={sideQuestId !== null}
              questId={sideQuestId}
              playerName={character.nickname}
              onClose={() => setSideQuestId(null)}
              onCompleted={() => {
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      <FpsCounterBadge />
      </div>

      {showTitleScreen && (
        <FurryTownTitleScreen
          character={character}
          pet={pet}
          skyMode={skyMode}
          suspended={backupOpen || showGameSettings || keybindsOpen}
          onCycleSky={handleCycleSky}
          onStartGame={(openStudioAfter) => {
            saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
            setShowTitleScreen(false);
            if (openStudioAfter) {
              openStudio('character');
            }
          }}
          onOpenBackup={() => setBackupOpen(true)}
          onSaveSlotChanged={() => handleSaveSlotChanged()}
        />
      )}

      {pauseOpen && (
        <GamePauseModal
          open={pauseOpen}
          zoneLabel={ZONE_PRESENCE_LABELS[zone] ?? ZONE_TRANSITION_LABELS[zone] ?? '福瑞小镇'}
          onResume={() => setPauseOpen(false)}
          onReturnToTitle={handleReturnToTitle}
          onOpenSaveBackup={() => {
            setPauseOpen(false);
            setBackupOpen(true);
          }}
          onOpenKeybinds={() => {
            setPauseOpen(false);
            setKeybindsOpen(true);
          }}
          onSaveSlotChanged={() => handleSaveSlotChanged({ preservePause: true })}
        />
      )}

      {showGameSettings && (
        <ErrorBoundary
          label="游戏系统设置中心"
          overlay
          resetKey={showGameSettings}
          onClose={() => setShowGameSettings(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载游戏系统设置中心中..." />}>
            <GameSettingsModal
              open={showGameSettings}
              onClose={() => setShowGameSettings(false)}
              onOpenKeybinds={() => {
                setShowGameSettings(false);
                setKeybindsOpen(true);
              }}
              onOpenSaveBackup={() => {
                setShowGameSettings(false);
                setBackupOpen(true);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {keybindsOpen && (
        <ErrorBoundary
          label="键位绑定设置"
          overlay
          resetKey={keybindsOpen}
          onClose={() => setKeybindsOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载键位绑定设置中..." />}>
            <KeybindSettingsModal
              keybinds={dungeonKeybinds}
              onChange={(next) => {
                setDungeonKeybinds(next);
                saveKeybinds(next);
              }}
              onClose={() => setKeybindsOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {studioOpen && (
        <ErrorBoundary
          label="角色与宠物工坊"
          overlay
          resetKey={`${studioOpen}-${studioTab}`}
          onClose={() => setStudioOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载角色与宠物工坊中..." />}>
            <CharacterStudioModal
              open={studioOpen}
              initialTab={studioTab}
              character={character}
              pet={pet}
              zoneLabel={ZONE_TRANSITION_LABELS[zone] ?? ZONE_PRESENCE_LABELS[zone]}
              onChangeCharacter={handleUpdateCharacter}
              onChangePet={handleUpdatePet}
              onClose={() => setStudioOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {decoratorOpen && (
        <ErrorBoundary
          label="小屋装扮工坊"
          overlay
          resetKey={decoratorOpen}
          onClose={() => setDecoratorOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载小屋装扮工坊中..." />}>
            <RoomDecoratorModal
              open={decoratorOpen}
              decor={decor}
              onChangeDecor={handleUpdateDecor}
              onClose={() => setDecoratorOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {mapOpen && (
        <ErrorBoundary
          label="世界交通地图"
          overlay
          resetKey={mapOpen}
          onClose={() => setMapOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载世界交通地图中..." />}>
            <WorldMapModal
              open={mapOpen}
              currentZone={zone}
              skyMode={skyMode}
              onSelectZone={navigateToZone}
              onOpenArcade={() => {
                setMapOpen(false);
                openArcadeHub();
              }}
              onClose={() => setMapOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {arcadeOpen && (
        <ErrorBoundary
          label="像素游艺厅"
          overlay
          resetKey={`${arcadeOpen}-${arcadeInitialGame ?? 'hub'}`}
          onClose={handleCloseArcadeHub}
        >
          <Suspense fallback={<LazyModalFallback label="加载像素游艺厅中..." />}>
            <FurryArcadeHubModal
              open={arcadeOpen}
              character={character}
              onClose={handleCloseArcadeHub}
              onLaunchZone={(z) => navigateToZone(z)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {trophyOpen && (
        <ErrorBoundary
          label="小镇荣誉陈列馆"
          overlay
          resetKey={trophyOpen}
          onClose={() => setTrophyOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载小镇荣誉陈列馆中..." />}>
            <TownTrophyHallModal
              open={trophyOpen}
              onOpenDailyQuests={() => {
                setTrophyOpen(false);
                setQuestsOpen(true);
              }}
              onClose={() => {
                setTrophyOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {treasureOpen && (
        <ErrorBoundary
          label="星尘寻宝图"
          overlay
          resetKey={treasureOpen}
          onClose={() => setTreasureOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载星尘寻宝图中..." />}>
            <TreasureHuntModal
              key={saveSlotEpoch}
              open={treasureOpen}
              onClose={() => {
                setTreasureOpen(false);
                refreshAchievements();
              }}
              onJumpToZone={(z) => navigateToZone(z)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {viewer3DOpen && (
        <ErrorBoundary
          label="3D 手办展柜"
          overlay
          resetKey={`${viewer3DOpen}-${viewer3DItem}`}
          onClose={() => setViewer3DOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载 3D 手办展柜中..." />}>
            <GachaViewer3DModal
              open={viewer3DOpen}
              character={character}
              initialItemId={viewer3DItem}
              onClose={() => setViewer3DOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {fortuneOpen && (
        <ErrorBoundary
          label="每日像素签筒"
          overlay
          resetKey={fortuneOpen}
          onClose={() => setFortuneOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载每日像素签筒中..." />}>
            <DailyFortuneModal
              open={fortuneOpen}
              onClose={() => {
                setFortuneOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {petCareOpen && (
        <ErrorBoundary
          label="萌宠互动小屋"
          overlay
          resetKey={petCareOpen}
          onClose={() => setPetCareOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载萌宠互动小屋中..." />}>
            <PetCareModal
              open={petCareOpen}
              pet={pet}
              onClose={() => {
                setPetCareOpen(false);
                refreshAchievements();
              }}
              onOpenPetStudio={() => {
                setPetCareOpen(false);
                openStudio('pet');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {aquariumOpen && (
        <ErrorBoundary
          label="像素生态水族馆"
          overlay
          resetKey={aquariumOpen}
          onClose={() => setAquariumOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载像素生态水族馆中..." />}>
            <AquariumModal
              open={aquariumOpen}
              onClose={() => {
                setAquariumOpen(false);
                refreshAchievements();
              }}
              onGoFishing={() => {
                setAquariumOpen(false);
                navigateToZone('pond');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {musicBoxOpen && (
        <ErrorBoundary
          label="八音盒编曲台"
          overlay
          resetKey={musicBoxOpen}
          onClose={() => setMusicBoxOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载八音盒编曲台中..." />}>
            <PixelMusicBoxModal
              open={musicBoxOpen}
              onClose={() => setMusicBoxOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {photoModal.open && (
        <ErrorBoundary
          label="像素拍立得暗房"
          overlay
          resetKey={photoModal.open}
          onClose={closePhotoStudio}
        >
          <Suspense fallback={<LazyModalFallback label="加载像素拍立得暗房中..." />}>
            <PixelPhotoStudioModal
              open={photoModal.open}
              snapshotDataUrl={photoModal.dataUrl}
              backdrop={photoModal.backdrop}
              zoneLabel={photoModal.zoneLabel}
              character={character}
              pet={pet}
              onClose={() => {
                closePhotoStudio();
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {kitchenOpen && (
        <ErrorBoundary
          label="暖暖像素厨房"
          overlay
          resetKey={kitchenOpen}
          onClose={() => setKitchenOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载暖暖像素厨房中..." />}>
            <PixelKitchenModal
              key={`kitchen-${saveSlotEpoch}`}
              open={kitchenOpen}
              onClose={() => {
                setKitchenOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {passportOpen && (
        <ErrorBoundary
          label="小镇居民护照"
          overlay
          resetKey={passportOpen}
          onClose={() => setPassportOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载小镇居民护照中..." />}>
            <TownPassportModal
              key={saveSlotEpoch}
              open={passportOpen}
              character={character}
              pet={pet}
              onOpenBackup={() => {
                setPassportOpen(false);
                setBackupOpen(true);
              }}
              onClose={() => {
                setPassportOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {lorePickup !== null && (
        <WorldLorePickupCard
          eggId={lorePickup.eggId}
          firstCollect={lorePickup.firstCollect}
          rewardCoinsGranted={lorePickup.rewardCoinsGranted}
          onClose={() => {
            setLorePickup(null);
            refreshAchievements();
          }}
        />
      )}

      {jukeboxOpen && (
        <ErrorBoundary
          label="小镇黑胶点唱机"
          overlay
          resetKey={jukeboxOpen}
          onClose={() => setJukeboxOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载小镇黑胶点唱机中..." />}>
            <TownJukeboxModal
              open={jukeboxOpen}
              currentSky={skyMode}
              externalBgmBlocked={FULLSCREEN_MINIGAME_ZONES.has(zone)}
              onClose={() => setJukeboxOpen(false)}
              onOpenMusicBox={() => {
                setJukeboxOpen(false);
                setMusicBoxOpen(true);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {guestbookOpen && (
        <ErrorBoundary
          label="小屋访客留言簿"
          overlay
          resetKey={guestbookOpen}
          onClose={() => setGuestbookOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载小屋访客留言簿中..." />}>
            <GuestbookModal
              open={guestbookOpen}
              character={character}
              onClose={() => setGuestbookOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {guideOpen && (
        <ErrorBoundary
          label="小镇漫游指南"
          overlay
          resetKey={guideOpen}
          onClose={() => setGuideOpen(false)}
        >
          <Suspense
            fallback={
              <LazyModalFallback
                label={EDITION.isPureGame ? '加载福瑞小镇漫游指南中...' : '加载东东小镇漫游指南中...'}
              />
            }
          >
            <TownGuideModal
              key={saveSlotEpoch}
              open={guideOpen}
              onClose={() => setGuideOpen(false)}
              onJumpZone={(z) => navigateToZone(z)}
              onOpenModal={handleOpenGuideModal}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {questsOpen && (
        <ErrorBoundary
          label="每日委托悬赏板"
          overlay
          resetKey={questsOpen}
          onClose={() => setQuestsOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载每日委托悬赏板中..." />}>
            <DailyQuestsModal
              open={questsOpen}
              onClose={() => {
                setQuestsOpen(false);
                refreshAchievements();
              }}
              onJumpZone={(z) => navigateToZone(z)}
              onOpenAction={(action) => {
                setQuestsOpen(false);
                if (action === 'pet') setPetCareOpen(true);
                else if (action === 'kitchen') setKitchenOpen(true);
                else if ((action as string) === 'flower') navigateToZone('farm');
                else if (action === 'gacha') navigateToZone('tavern_interior');
                else if (action === 'fishing') navigateToZone('pond');
                else if (action === 'arcade') openArcadeHub();
                else if (action === 'photo') openPhotoStudio(null, EDITION.isPureGame ? '福瑞小镇' : '东东小镇');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {csQuizOpen && (
        <ErrorBoundary
          label="CS 知识问答擂台"
          overlay
          resetKey={csQuizOpen}
          onClose={() => setCsQuizOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载 CS 知识问答擂台中..." />}>
            <FurryCSQuizModal
              key={saveSlotEpoch}
              open={csQuizOpen}
              character={character}
              onClose={() => {
                setCsQuizOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {gaokaoAcademyOpen && (
        <ErrorBoundary
          label="高考六科通关学院"
          overlay
          resetKey={gaokaoAcademyOpen}
          onClose={() => setGaokaoAcademyOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载高考六科通关学院中..." />}>
            <FurryGaokaoAcademyModal
              key={saveSlotEpoch}
              open={gaokaoAcademyOpen}
              character={character}
              onClose={() => {
                setGaokaoAcademyOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {pomodoroOpen && (
        <ErrorBoundary
          label="星穹番茄自习室"
          overlay
          resetKey={pomodoroOpen}
          onClose={() => setPomodoroOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载星穹番茄自习室中..." />}>
            <PomodoroStudyModal
              key={saveSlotEpoch}
              open={pomodoroOpen}
              character={character}
              pet={pet}
              onClose={() => {
                setPomodoroOpen(false);
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {paletteOpen && (
        <ErrorBoundary
          label="星穹快捷指令台"
          overlay
          resetKey={paletteOpen}
          onClose={() => setPaletteOpen(false)}
        >
          <Suspense fallback={null}>
            <CommandPaletteModal
              open={paletteOpen}
              onClose={() => setPaletteOpen(false)}
              onJumpZone={(z) => navigateToZone(z)}
              onExecuteAction={handleExecuteCommand}
              onReturnToTitle={handleReturnToTitle}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {muralOpen && (
        <ErrorBoundary
          label="像素画板工坊"
          overlay
          resetKey={muralOpen}
          onClose={() => setMuralOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载像素画板工坊中..." />}>
            <PixelCanvasStudioModal
              open={muralOpen}
              onClose={() => {
                setMuralOpen(false);
                refreshAchievements();
                saveActiveSlotSnapshot({ allowCreateIfEmpty: !showTitleScreenRef.current });
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {backupOpen && (
        <ErrorBoundary
          label="存档云端备份箱"
          overlay
          resetKey={backupOpen}
          onClose={() => setBackupOpen(false)}
        >
          <Suspense fallback={<LazyModalFallback label="加载存档云端备份箱中..." />}>
            <SaveBackupModal
              open={backupOpen}
              onClose={() => setBackupOpen(false)}
              onRestored={() => handleSaveSlotChanged({ preserveBackup: true })}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {dailyNewsOpen && (
        <ErrorBoundary
          label="小镇日报"
          overlay
          resetKey={dailyNewsOpen}
          onClose={() => setDailyNewsOpen(false)}
        >
          <Suspense
            fallback={
              <LazyModalFallback
                label={EDITION.isPureGame ? '加载福瑞小镇日报中...' : '加载东东小镇日报中...'}
              />
            }
          >
            <TownDailyNewsModal
              key={saveSlotEpoch}
              open={dailyNewsOpen}
              onClose={() => {
                setDailyNewsOpen(false);
                refreshAchievements();
              }}
              stats={settings?.stats}
              onOpenArcade={openArcadeHub}
              onOpenQuests={() => setQuestsOpen(true)}
              onOpenFortune={() => setFortuneOpen(true)}
              onOpenCSQuiz={EDITION.hasStudyFeatures ? () => setCsQuizOpen(true) : undefined}
              onOpenPomodoro={EDITION.hasStudyFeatures ? () => setPomodoroOpen(true) : undefined}
              onOpenTrophyHall={() => setTrophyOpen(true)}
              onJumpZone={(z) => navigateToZone(z)}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {zone === 'farm' && (
        <style>{`
          .world-viewport > [data-achievement-toast="true"] {
            top: auto !important;
            bottom: calc(max(0.75rem, var(--safe-bottom)) + 3.5rem) !important;
            left: auto !important;
            right: max(0.75rem, var(--safe-right)) !important;
            padding-top: 0 !important;
            transform: none !important;
            align-items: flex-end !important;
          }
        `}</style>
      )}
      {zoneLockToast && (
        <div
          key={zoneLockToast.id}
          role="status"
          aria-live="polite"
          data-zone-lock-toast={zoneLockToast.kind === 'wayfind' ? undefined : 'true'}
          data-wayfind-hint-toast={zoneLockToast.kind === 'wayfind' ? 'true' : undefined}
          className="pointer-events-none fixed bottom-[max(1rem,var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] left-1/2 z-[125] w-max max-w-[calc(100vw-16px)] -translate-x-1/2 select-none"
        >
          <div className="flex flex-col items-start gap-1 border-2 border-[#2a170b] bg-[#3a2212] px-3 py-2 text-[#fef3c7] shadow-[0_3px_0_#1a0d05,inset_0_2px_0_#6b3f20] sm:flex-row sm:items-center sm:gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-black tracking-wide text-[#fde68a]">
              <PixelUiIcon name={zoneLockToast.kind === 'wayfind' ? 'compass' : 'lock'} size={14} />
              <span>
                {zoneLockToast.kind === 'wayfind'
                  ? zoneLockToast.label
                  : `${zoneLockToast.label}暂未解锁`}
              </span>
            </span>
            <span className="hidden text-[#c9a477] sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="min-w-0 break-words text-xs font-bold leading-snug text-[#fef3c7]">
              {zoneLockToast.reason}
            </span>
          </div>
        </div>
      )}
      {gamepadToast && (
        <div
          key={gamepadToast.id}
          role="status"
          aria-live="polite"
          data-gamepad-toast={gamepadToast.connected ? 'connected' : 'disconnected'}
          className="pointer-events-none fixed bottom-[max(3.25rem,var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] left-1/2 z-[120] max-w-[calc(100vw-16px)] -translate-x-1/2 select-none"
        >
          <div className="flex max-w-full items-center gap-2 border-2 border-[#2a170b] bg-[#3a2212] px-3.5 py-2 text-[#fef3c7] shadow-[0_3px_0_#1a0d05,inset_0_2px_0_#6b3f20]">
            <PixelUiIcon name="gamepad" size={16} />
            <span
              className={`h-2 w-2 shrink-0 border border-[#1a0d05] ${
                gamepadToast.connected ? 'bg-[#4ade80]' : 'bg-[#f87171]'
              }`}
            />
            <span className="whitespace-nowrap text-xs font-black tracking-wide">
              {gamepadToast.connected ? '手柄已连接' : '手柄已断开'}
            </span>
            <span className="text-[#c9a477]">·</span>
            <span className="min-w-0 max-w-[120px] truncate text-xs font-bold text-[#fde68a] sm:max-w-[180px]">
              {formatGamepadToastLabel(gamepadToast.name)}
            </span>
            <span className="shrink-0 whitespace-nowrap border border-[#1a0d05] bg-[#5c351a] px-1.5 py-0.5 text-[10px] font-black text-[#fef3c7]">
              {GAMEPAD_LAYOUT_BADGES[gamepadToast.layout]}
            </span>
          </div>
        </div>
      )}
      <PixelSceneTransition
        phase={sceneTransition.phase}
        kind={sceneTransition.kind}
        label={sceneTransition.label}
        runId={sceneTransition.runId}
        coverMs={sceneTransition.coverMs}
        revealMs={sceneTransition.revealMs}
      />
    </div>
  );
}
