import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { SkyMode } from '../components/PixelCabinExterior';
import { PixelOutdoorWorld, type OutdoorZone } from '../components/PixelOutdoorWorld';
import { PixelRoomInterior, type IndoorRoom } from '../components/PixelRoomInterior';
import { WorldMapModal } from '../components/WorldMapModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { TownGuideModalKey } from '../components/TownGuideModal';
import { CommandPaletteModal, type CommandActionId } from '../components/CommandPaletteModal';
import { getEquippedTitle } from '../lib/townPassport';
import { getAchievementSummary } from '../lib/townAchievements';
import { tickAutoFarm } from '../lib/farmState';
import { loadTownSeason, type TownSeason } from '../lib/townSeason';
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

const HollowDungeonGame = lazy(() =>
  import('../components/HollowDungeonGame').then((m) => ({ default: m.HollowDungeonGame })),
);
const LyingFlatGame = lazy(() =>
  import('../components/LyingFlatGame').then((m) => ({ default: m.LyingFlatGame })),
);
const MidnightTrainGame = lazy(() =>
  import('../components/MidnightTrainGame').then((m) => ({ default: m.MidnightTrainGame })),
);
const PixelSeasideTown = lazy(() =>
  import('../components/PixelSeasideTown').then((m) => ({ default: m.PixelSeasideTown })),
);
const PixelStoryLandmarkHub = lazy(() =>
  import('../components/PixelStoryLandmarkHub').then((m) => ({ default: m.PixelStoryLandmarkHub })),
);
const PixelBuildingInterior = lazy(() =>
  import('../components/PixelBuildingInterior').then((m) => ({ default: m.PixelBuildingInterior })),
);
const PixelAuroraTown = lazy(() =>
  import('../components/PixelAuroraTown').then((m) => ({ default: m.PixelAuroraTown })),
);
const SnowstormManorGame = lazy(() =>
  import('../components/SnowstormManorGame').then((m) => ({ default: m.SnowstormManorGame })),
);
const LighthouseMysteryGame = lazy(() =>
  import('../components/LighthouseMysteryGame').then((m) => ({ default: m.LighthouseMysteryGame })),
);
const PixelMapleTown = lazy(() =>
  import('../components/PixelMapleTown').then((m) => ({ default: m.PixelMapleTown })),
);
const PixelValleyIsoMap = lazy(() =>
  import('../components/PixelValleyIsoMap').then((m) => ({ default: m.PixelValleyIsoMap })),
);
const FishingMiniGameModal = lazy(() =>
  import('../components/FishingMiniGameModal').then((m) => ({ default: m.FishingMiniGameModal })),
);
const GachaponModal = lazy(() =>
  import('../components/GachaponModal').then((m) => ({ default: m.GachaponModal })),
);
const PixelZooPlaza = lazy(() =>
  import('../components/PixelZooPlaza').then((m) => ({ default: m.PixelZooPlaza })),
);
const MapleNightParadeGame = lazy(() =>
  import('../components/MapleNightParadeGame').then((m) => ({ default: m.MapleNightParadeGame })),
);
const MidnightZooGame = lazy(() =>
  import('../components/MidnightZooGame').then((m) => ({ default: m.MidnightZooGame })),
);
const PixelCoralIsland = lazy(() =>
  import('../components/PixelCoralIsland').then((m) => ({ default: m.PixelCoralIsland })),
);
const GhostShipMysteryGame = lazy(() =>
  import('../components/GhostShipMysteryGame').then((m) => ({ default: m.GhostShipMysteryGame })),
);
const FurryArcadeHubModal = lazy(() =>
  import('../components/FurryArcadeHubModal').then((m) => ({ default: m.FurryArcadeHubModal })),
);
const PixelArcadeHall = lazy(() =>
  import('../components/PixelArcadeHall').then((m) => ({ default: m.PixelArcadeHall })),
);
const GachaViewer3DModal = lazy(() =>
  import('../components/GachaViewer3DModal').then((m) => ({ default: m.GachaViewer3DModal })),
);
const CharacterStudioModal = lazy(() =>
  import('../components/CharacterStudioModal').then((m) => ({ default: m.CharacterStudioModal })),
);
const RoomDecoratorModal = lazy(() =>
  import('../components/RoomDecoratorModal').then((m) => ({ default: m.RoomDecoratorModal })),
);
const TownTrophyHallModal = lazy(() =>
  import('../components/TownTrophyHallModal').then((m) => ({ default: m.TownTrophyHallModal })),
);
const TreasureHuntModal = lazy(() =>
  import('../components/TreasureHuntModal').then((m) => ({ default: m.TreasureHuntModal })),
);
const DailyFortuneModal = lazy(() =>
  import('../components/DailyFortuneModal').then((m) => ({ default: m.DailyFortuneModal })),
);
const PetCareModal = lazy(() =>
  import('../components/PetCareModal').then((m) => ({ default: m.PetCareModal })),
);
const AquariumModal = lazy(() =>
  import('../components/AquariumModal').then((m) => ({ default: m.AquariumModal })),
);
const PixelMusicBoxModal = lazy(() =>
  import('../components/PixelMusicBoxModal').then((m) => ({ default: m.PixelMusicBoxModal })),
);
const FlowerGardenModal = lazy(() =>
  import('../components/FlowerGardenModal').then((m) => ({ default: m.FlowerGardenModal })),
);
const PixelPhotoStudioModal = lazy(() =>
  import('../components/PixelPhotoStudioModal').then((m) => ({ default: m.PixelPhotoStudioModal })),
);
const PixelKitchenModal = lazy(() =>
  import('../components/PixelKitchenModal').then((m) => ({ default: m.PixelKitchenModal })),
);
const TownPassportModal = lazy(() =>
  import('../components/TownPassportModal').then((m) => ({ default: m.TownPassportModal })),
);
const TownJukeboxModal = lazy(() =>
  import('../components/TownJukeboxModal').then((m) => ({ default: m.TownJukeboxModal })),
);
const GuestbookModal = lazy(() =>
  import('../components/GuestbookModal').then((m) => ({ default: m.GuestbookModal })),
);
const TownGuideModal = lazy(() =>
  import('../components/TownGuideModal').then((m) => ({ default: m.TownGuideModal })),
);
const DailyQuestsModal = lazy(() =>
  import('../components/DailyQuestsModal').then((m) => ({ default: m.DailyQuestsModal })),
);
const FurryCSQuizModal = lazy(() =>
  import('../components/FurryCSQuizModal').then((m) => ({ default: m.FurryCSQuizModal })),
);
const PomodoroStudyModal = lazy(() =>
  import('../components/PomodoroStudyModal').then((m) => ({ default: m.PomodoroStudyModal })),
);
const PixelCanvasStudioModal = lazy(() =>
  import('../components/PixelCanvasStudioModal').then((m) => ({ default: m.PixelCanvasStudioModal })),
);
const SaveBackupModal = lazy(() =>
  import('../components/SaveBackupModal').then((m) => ({ default: m.SaveBackupModal })),
);
const TownDailyNewsModal = lazy(() =>
  import('../components/TownDailyNewsModal').then((m) => ({ default: m.TownDailyNewsModal })),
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
    return lastFreeDate !== today || lastFreeSpinDate !== today;
  } catch {
    return true;
  }
}

function LazyModalFallback({ label = '加载星穹场景中...' }: { label?: string }) {
  return (
    <div className="safe-pt safe-pb fixed inset-0 z-50 flex items-center justify-center bg-[#0b1022]/85 p-4 backdrop-blur-xs">
      <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-2xl border-2 border-amber-300/80 bg-[#171229] px-6 py-5 text-center shadow-[0_0_40px_rgba(251,191,36,0.22)]">
        <div className="flex items-center gap-2 text-2xl animate-pulse">
          <span>✨</span>
          <span>🐾</span>
          <span>✨</span>
        </div>
        <div className="text-sm font-black tracking-wide text-amber-200">{label}</div>
        <div className="h-2 w-40 max-w-full overflow-hidden rounded-full border border-amber-400/40 bg-slate-900">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-amber-400 via-fuchsia-400 to-sky-400" />
        </div>
      </div>
    </div>
  );
}

const SKY_ORDER: SkyMode[] = ['day', 'sunset', 'night'];
const OUTDOOR_SET = new Set<WorldZone>(['pond', 'farm', 'yard', 'station', 'hotspring', 'market']);

export function CabinPage() {
  const navigate = useNavigate();
  const { settings } = useApp();
  const [zone, setZone] = useState<WorldZone>('yard');
  const previousZoneRef = useRef<WorldZone>('yard');
  const lastZoneRef = useRef<WorldZone>('yard');
  const [skyMode, setSkyMode] = useState<SkyMode>('day');
  const [sceneFadeOpacity, setSceneFadeOpacity] = useState(0);
  const sceneFadeTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of sceneFadeTimersRef.current) {
        window.clearTimeout(id);
      }
    };
  }, []);

  const navigateToZone = (next: WorldZone) => {
    // Smooth cinema fade-to-black -> scene swap -> fade-in transition!
    for (const id of sceneFadeTimersRef.current) {
      window.clearTimeout(id);
    }
    sceneFadeTimersRef.current = [];
    setSceneFadeOpacity(1);

    const swapTimer = window.setTimeout(() => {
      setZone((cur) => {
        if (cur !== next) {
          lastZoneRef.current = cur;
          if (cur !== 'dorm' && cur !== 'dungeon' && cur !== 'train') {
            previousZoneRef.current = cur;
          }
        }
        return next;
      });
      const revealTimer = window.setTimeout(() => {
        setSceneFadeOpacity(0);
      }, 45);
      sceneFadeTimersRef.current.push(revealTimer);
    }, 155);
    sceneFadeTimersRef.current.push(swapTimer);
  };

  const [character, setCharacter] = useState<CharacterConfig>(() => loadOrCreateCharacter());
  const [pet, setPet] = useState<PetConfig>(() => loadOrCreatePet());
  const [decor, setDecor] = useState<RoomDecorConfig>(() => loadRoomDecor());
  const [explored, setExplored] = useState<string[]>(() => loadExplorationProgress());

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
  const [flowerGardenOpen, setFlowerGardenOpen] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [csQuizOpen, setCsQuizOpen] = useState(false);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [muralOpen, setMuralOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [dailyNewsOpen, setDailyNewsOpen] = useState(false);
  const [valleyFishingOpen, setValleyFishingOpen] = useState(false);
  const [valleyGachaOpen, setValleyGachaOpen] = useState(false);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => !worldBgmEngine.getStatus().muted);
  const [equippedTitle, setEquippedTitle] = useState(() => getEquippedTitle());

  useEffect(() => {
    const syncSeason = () => setSeason(loadTownSeason());
    window.addEventListener('dongdong:season-changed', syncSeason);
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmEnabled(!st.muted));
    return () => {
      window.removeEventListener('dongdong:season-changed', syncSeason);
      unsubBgm();
    };
  }, []);

  const handleToggleBgm = () => {
    worldBgmEngine.unlock();
    worldBgmEngine.toggleMute();
  };

  // Global background Auto-Farm Manager idle earnings ticker (earns coins even indoors or in mini-games!)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (zone !== 'farm') {
        tickAutoFarm(Date.now());
      }
    }, 3500);
    return () => window.clearInterval(id);
  }, [zone]);

  // Global Ctrl+K / Cmd+K (or '/' outside inputs) Starlight Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === '/' && !isTyping && zone !== 'dungeon' && zone !== 'dorm' && zone !== 'train') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zone]);

  const handleExecuteCommand = (actionId: CommandActionId) => {
    switch (actionId) {
      case 'arcade': openArcadeHub(); break;
      case 'trophy': setTrophyOpen(true); break;
      case 'passport': setPassportOpen(true); break;
      case 'treasure': setTreasureOpen(true); break;
      case 'fortune': setFortuneOpen(true); break;
      case 'quests': setQuestsOpen(true); break;
      case 'pet': setPetCareOpen(true); handleMarkExplored('pet'); break;
      case 'aquarium': setAquariumOpen(true); break;
      case 'flower': navigateToZone('sunroom'); setFlowerGardenOpen(true); break;
      case 'kitchen': setKitchenOpen(true); break;
      case 'musicbox': setMusicBoxOpen(true); break;
      case 'jukebox': setJukeboxOpen(true); break;
      case 'guestbook': setGuestbookOpen(true); break;
      case 'guide': setGuideOpen(true); break;
      case 'photo': openPhotoStudio(null, '东东小镇'); break;
      case 'mural': setMuralOpen(true); break;
      case 'backup': setBackupOpen(true); break;
      case 'dailynews': setDailyNewsOpen(true); break;
      case 'pomodoro': setPomodoroOpen(true); break;
      case 'csquiz': setCsQuizOpen(true); break;
      case '3dview': open3DViewer('avatar'); break;
      case 'studio': openStudio('character'); break;
      case 'decorator': setDecoratorOpen(true); break;
      case 'map': setMapOpen(true); break;
      case 'route_resources': navigate('/resources'); break;
      case 'route_notes': navigate('/notes'); break;
      case 'route_games': navigate('/games'); break;
      case 'route_admin': navigate('/admin'); break;
    }
  };

  const handleOpenGuideModal = (modal: TownGuideModalKey) => {
    switch (modal) {
      case 'arcade': openArcadeHub(); break;
      case 'trophy': setTrophyOpen(true); break;
      case 'passport': setPassportOpen(true); break;
      case 'treasure': setTreasureOpen(true); break;
      case 'fortune': setFortuneOpen(true); break;
      case 'pet': setPetCareOpen(true); handleMarkExplored('pet'); break;
      case 'aquarium': setAquariumOpen(true); break;
      case 'musicbox': setMusicBoxOpen(true); break;
      case 'jukebox': setJukeboxOpen(true); break;
      case 'guestbook': setGuestbookOpen(true); break;
      case '3dview': open3DViewer('avatar'); break;
    }
  };
  const [photoModal, setPhotoModal] = useState<{ open: boolean; dataUrl: string | null; zoneLabel: string }>({
    open: false,
    dataUrl: null,
    zoneLabel: '小屋庭院',
  });
  const [fortuneReady, setFortuneReady] = useState<boolean>(() => hasDailyFortuneAvailable());

  const openPhotoStudio = (dataUrl: string | null, zoneLabel: string) => {
    setPhotoModal({ open: true, dataUrl, zoneLabel });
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
  };

  const handleDismissMenuBadge = () => {
    saveMenuBadgeDismissedToday(unclaimedAch);
    setMenuBadgeDismissed(true);
  };

  useEffect(() => {
    refreshAchievements();
  }, [zone, explored, arcadeOpen, studioOpen, trophyOpen, treasureOpen, fortuneOpen, petCareOpen, aquariumOpen, flowerGardenOpen, kitchenOpen, passportOpen]);

  const handleUpdateCharacter = (next: CharacterConfig) => {
    setCharacter(next);
    saveCharacter(next);
    setExplored(markExplorationDone('dressup'));
  };

  const handleUpdatePet = (next: PetConfig) => {
    setPet(next);
    savePet(next);
    setExplored(markExplorationDone('pet'));
  };

  const handleUpdateDecor = (next: RoomDecorConfig) => {
    setDecor(next);
    saveRoomDecor(next);
  };

  const handleMarkExplored = (key: string) => {
    setExplored(markExplorationDone(key));
  };

  const openStudio = (tab: 'character' | 'pet' = 'character') => {
    setStudioTab(tab);
    setStudioOpen(true);
    handleMarkExplored('dressup');
  };

  const handleCycleSky = () => {
    setSkyMode((prev) => SKY_ORDER[(SKY_ORDER.indexOf(prev) + 1) % SKY_ORDER.length]);
  };

  // Drive seamless Scene BGM (auto-stops inside Dungeon, Lying Flat, K404 Midnight Train & Arcade Minigames!)
  // Complete 8/8 matching furniture set in the living cabin unlocks its theme soundtrack; mix-and-match plays initial cabin BGM.
  const completeDecorSet = getCompleteFurnitureSet(decor);
  useEffect(() => {
    if (
      zone === 'dungeon' ||
      zone === 'dorm' ||
      zone === 'train' ||
      zone === 'snowstorm_manor' ||
      zone === 'lighthouse_mystery' ||
      zone === 'maple_parade' ||
      zone === 'midnight_zoo' ||
      zone === 'ghost_ship' ||
      arcadeOpen
    ) {
      worldBgmEngine.stop(0.35);
    } else if (zone === 'school' || zone === 'school_interior' || zone === 'valley_iso') {
      worldBgmEngine.playZone('yard', skyMode);
    } else if (zone === 'zhaosheng' || zone === 'zhaosheng_interior' || zone === 'ramen_interior' || zone === 'zoo_plaza') {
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
  }, [zone, skyMode, arcadeOpen, completeDecorSet]);

  useEffect(() => {
    return () => {
      worldBgmEngine.stop(0.35);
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

  return (
    <>
      {zone === 'dungeon' ? (
        <ErrorBoundary
          label="福瑞地牢冒险"
          resetKey={zone}
          onReset={() => setZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载福瑞地牢冒险中..." />}>
            <HollowDungeonGame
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
          resetKey={zone}
          onReset={() => navigateToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载猛鬼宿舍战局中..." />}>
            <LyingFlatGame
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
          resetKey={zone}
          onReset={() => navigateToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="K404 次午夜列车进站中..." />}>
            <MidnightTrainGame
              character={character}
              returnZone={previousZoneRef.current}
              onExitToWorld={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onRailwayUnlocked={() => handleMarkExplored('train')}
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
          resetKey={zone}
          onReset={() => setZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="加载剧情副本广场中..." />}>
            <PixelStoryLandmarkHub
              landmark={zone}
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
              equippedTitleLabel={`${equippedTitle.emoji} ${equippedTitle.name}`}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'ghost_ship' ? (
        <ErrorBoundary
          label="星潮幽灵船 · 珍珠罗盘航海录"
          resetKey={zone}
          onReset={() => navigateToZone('coral_island')}
        >
          <Suspense fallback={<LazyModalFallback label="登上星潮幽灵古帆船中..." />}>
            <GhostShipMysteryGame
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
          resetKey={zone}
          onReset={() => navigateToZone('seaside')}
        >
          <Suspense fallback={<LazyModalFallback label="远洋帆船正驶入珊瑚珍珠岛..." />}>
            <PixelCoralIsland
              character={character}
              pet={pet}
              skyMode={skyMode}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnSeaside={() => navigateToZone('seaside')}
              onOpenGhostShip={() => navigateToZone('ghost_ship')}
              onOpenArcade={openArcadeHub}
              onOpenPhoto={() => openPhotoStudio(null, '🏝️ 珊瑚珍珠岛')}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'zoo_plaza' ? (
        <ErrorBoundary
          label="404 午夜动物园 · 正门广场"
          resetKey={zone}
          onReset={() => navigateToZone('market')}
        >
          <Suspense fallback={<LazyModalFallback label="步入 404 午夜动物园正门广场..." />}>
            <PixelZooPlaza
              character={character}
              pet={pet}
              skyMode={skyMode}
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'midnight_zoo' ? (
        <ErrorBoundary
          label="404 午夜动物园 · 守则怪谈漫游"
          resetKey={zone}
          onReset={() => navigateToZone('zoo_plaza')}
        >
          <Suspense fallback={<LazyModalFallback label="推开 404 午夜动物园铁门中..." />}>
            <MidnightZooGame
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
          resetKey={zone}
          onReset={() => navigateToZone('maple_town')}
        >
          <Suspense fallback={<LazyModalFallback label="步入赤枫红灯笼鸟居巷中..." />}>
            <MapleNightParadeGame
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
          resetKey={zone}
          onReset={() => navigateToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="红叶专列正驶入赤枫古镇..." />}>
            <PixelMapleTown
              character={character}
              pet={pet}
              skyMode={skyMode}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnStation={() => navigateToZone('station')}
              onOpenMapleParade={() => navigateToZone('maple_parade')}
              onOpenArcade={openArcadeHub}
              onOpenPhoto={() => openPhotoStudio(null, '🍁 赤枫古镇')}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'lighthouse_mystery' ? (
        <ErrorBoundary
          label="雾海灯塔 · 守夜人回声"
          resetKey={zone}
          onReset={() => navigateToZone('lighthouse_interior')}
        >
          <Suspense fallback={<LazyModalFallback label="登临雾海古灯塔中..." />}>
            <LighthouseMysteryGame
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
          resetKey={zone}
          onReset={() => navigateToZone('aurora')}
        >
          <Suspense fallback={<LazyModalFallback label="踏入暴风雪山庄古堡中..." />}>
            <SnowstormManorGame
              character={character}
              onExit={() => navigateToZone('aurora')}
              onCleared={() => {
                handleMarkExplored('snowstorm_manor');
                refreshAchievements();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'aurora' ? (
        <ErrorBoundary
          label="极光雪松镇"
          resetKey={zone}
          onReset={() => navigateToZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="北方雪松列车正驶入极光雪松镇..." />}>
            <PixelAuroraTown
              character={character}
              pet={pet}
              skyMode={skyMode}
              onCycleSky={handleCycleSky}
              onOpenMap={() => setMapOpen(true)}
              onReturnStation={() => navigateToZone('station')}
              onOpenSnowstormManor={() => navigateToZone('snowstorm_manor')}
              onOpenArcade={openArcadeHub}
              onOpenPhoto={() => openPhotoStudio(null, '❄️ 极光雪松镇')}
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
        zone === 'ramen_interior' ? (
        <ErrorBoundary
          label="可漫步建筑内部"
          resetKey={zone}
          onReset={() => navigateToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="推门进入室内场景中..." />}>
            <PixelBuildingInterior
              buildingId={zone}
              character={character}
              pet={pet}
              skyMode={skyMode}
              onExit={() => {
                if (zone === 'barn' || zone === 'windmill') navigateToZone('farm');
                else if (zone === 'school_interior') navigateToZone('school');
                else if (zone === 'zhaosheng_interior') navigateToZone('zhaosheng');
                else if (zone === 'fortress_interior') navigateToZone('fortress');
                else if (zone === 'ramen_interior') navigateToZone('market');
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
          resetKey={zone}
          onReset={() => setZone('station')}
        >
          <Suspense fallback={<LazyModalFallback label="观光专列正驶向潮汐灯塔海滨镇..." />}>
            <PixelSeasideTown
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
              equippedTitleLabel={`${equippedTitle.emoji} ${equippedTitle.name}`}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'arcade' ? (
        <ErrorBoundary
          label="东东像素游艺厅"
          resetKey={zone}
          onReset={() => setZone('loft')}
        >
          <Suspense fallback={<LazyModalFallback label="加载东东像素游艺厅中..." />}>
            <PixelArcadeHall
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
              onOpenPetCare={() => {
                setPetCareOpen(true);
                handleMarkExplored('pet');
              }}
              onOpenGuide={() => setGuideOpen(true)}
              onTakePhoto={openPhotoStudio}
              equippedTitleLabel={`${equippedTitle.emoji} ${equippedTitle.name}`}
            />
          </Suspense>
        </ErrorBoundary>
      ) : zone === 'valley_iso' ? (
        <ErrorBoundary
          label="东东绒谷·2.5D全景"
          resetKey={zone}
          onReset={() => navigateToZone('yard')}
        >
          <Suspense fallback={<LazyModalFallback label="展开东东绒谷 2.5D 全景大镇中..." />}>
            <PixelValleyIsoMap
              onChangeZone={navigateToZone}
              onOpenMap={() => setMapOpen(true)}
              onOpenFishing={() => setValleyFishingOpen(true)}
              onOpenGacha={() => setValleyGachaOpen(true)}
              onOpenMenu={() => setPaletteOpen(true)}
              onCycleSky={handleCycleSky}
              skyMode={skyMode}
              season={season}
              character={character}
              pet={pet}
              bgmEnabled={bgmEnabled}
              onToggleBgm={handleToggleBgm}
            />
          </Suspense>
        </ErrorBoundary>
      ) : isOutdoor ? (
        <PixelOutdoorWorld
          zone={zone as OutdoorZone}
          siteTitle={settings?.site_title || '东东的小屋'}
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
          onOpenPetCare={() => {
            setPetCareOpen(true);
            handleMarkExplored('pet');
          }}
          onOpenAquarium={() => setAquariumOpen(true)}
          onOpenMusicBox={() => setMusicBoxOpen(true)}
          onOpenKitchen={() => setKitchenOpen(true)}
          onOpenPassport={() => setPassportOpen(true)}
          onOpenJukebox={() => setJukeboxOpen(true)}
          onOpenGuestbook={() => setGuestbookOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenDailyQuests={() => setQuestsOpen(true)}
          onOpenCSQuiz={() => setCsQuizOpen(true)}
          onOpenPomodoro={() => setPomodoroOpen(true)}
          onOpenMuralStudio={() => setMuralOpen(true)}
          onOpenDailyNews={() => setDailyNewsOpen(true)}
          equippedTitleLabel={`${equippedTitle.emoji} ${equippedTitle.name}`}
          onTakePhoto={openPhotoStudio}
          dailyFortuneReady={fortuneReady}
          unclaimedAchievements={unclaimedAch}
          menuBadgeDismissed={menuBadgeDismissed}
          onDismissMenuBadge={handleDismissMenuBadge}
        />
      ) : (
        <PixelRoomInterior
          room={zone as IndoorRoom}
          siteTitle={settings?.site_title || '东东的小屋'}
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
          onOpenPetCare={() => {
            setPetCareOpen(true);
            handleMarkExplored('pet');
          }}
          onOpenAquarium={() => setAquariumOpen(true)}
          onOpenMusicBox={() => setMusicBoxOpen(true)}
          onOpenFlowerGarden={() => setFlowerGardenOpen(true)}
          onOpenKitchen={() => setKitchenOpen(true)}
          onOpenPassport={() => setPassportOpen(true)}
          onOpenJukebox={() => setJukeboxOpen(true)}
          onOpenGuestbook={() => setGuestbookOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenDailyQuests={() => setQuestsOpen(true)}
          onOpenCSQuiz={() => setCsQuizOpen(true)}
          onOpenPomodoro={() => setPomodoroOpen(true)}
          onOpenMuralStudio={() => setMuralOpen(true)}
          onOpenDailyNews={() => setDailyNewsOpen(true)}
          equippedTitleLabel={`${equippedTitle.emoji} ${equippedTitle.name}`}
          onTakePhoto={openPhotoStudio}
          dailyFortuneReady={fortuneReady}
          unclaimedAchievements={unclaimedAch}
          menuBadgeDismissed={menuBadgeDismissed}
          onDismissMenuBadge={handleDismissMenuBadge}
        />
      )}

      {studioOpen && (
        <Suspense fallback={<LazyModalFallback label="加载角色与宠物工坊中..." />}>
          <CharacterStudioModal
            open={studioOpen}
            initialTab={studioTab}
            character={character}
            pet={pet}
            onChangeCharacter={handleUpdateCharacter}
            onChangePet={handleUpdatePet}
            onClose={() => setStudioOpen(false)}
          />
        </Suspense>
      )}

      {decoratorOpen && (
        <Suspense fallback={<LazyModalFallback label="加载小屋装扮工坊中..." />}>
          <RoomDecoratorModal
            open={decoratorOpen}
            decor={decor}
            onChangeDecor={handleUpdateDecor}
            onClose={() => setDecoratorOpen(false)}
          />
        </Suspense>
      )}

      <WorldMapModal
        open={mapOpen}
        currentZone={zone}
        onSelectZone={navigateToZone}
        onOpenArcade={() => {
          setMapOpen(false);
          openArcadeHub();
        }}
        onClose={() => setMapOpen(false)}
      />

      {arcadeOpen && (
        <ErrorBoundary
          label="像素游艺厅"
          overlay
          resetKey={`${arcadeOpen}-${arcadeInitialGame ?? 'hub'}`}
          onReset={handleCloseArcadeHub}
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
      )}

      {treasureOpen && (
        <Suspense fallback={<LazyModalFallback label="加载星尘寻宝图中..." />}>
          <TreasureHuntModal
            open={treasureOpen}
            onClose={() => {
              setTreasureOpen(false);
              refreshAchievements();
            }}
            onJumpToZone={(z) => navigateToZone(z)}
          />
        </Suspense>
      )}

      {viewer3DOpen && (
        <ErrorBoundary
          label="3D 手办展柜"
          overlay
          resetKey={`${viewer3DOpen}-${viewer3DItem}`}
          onReset={() => setViewer3DOpen(false)}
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
        <Suspense fallback={<LazyModalFallback label="加载每日像素签筒中..." />}>
          <DailyFortuneModal
            open={fortuneOpen}
            onClose={() => {
              setFortuneOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      {petCareOpen && (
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
      )}

      {aquariumOpen && (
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
      )}

      {musicBoxOpen && (
        <Suspense fallback={<LazyModalFallback label="加载八音盒编曲台中..." />}>
          <PixelMusicBoxModal
            open={musicBoxOpen}
            onClose={() => setMusicBoxOpen(false)}
          />
        </Suspense>
      )}

      {flowerGardenOpen && (
        <Suspense fallback={<LazyModalFallback label="加载阳光像素花房中..." />}>
          <FlowerGardenModal
            open={flowerGardenOpen}
            onClose={() => {
              setFlowerGardenOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      {photoModal.open && (
        <Suspense fallback={<LazyModalFallback label="加载像素拍立得暗房中..." />}>
          <PixelPhotoStudioModal
            open={photoModal.open}
            snapshotDataUrl={photoModal.dataUrl}
            zoneLabel={photoModal.zoneLabel}
            character={character}
            pet={pet}
            onClose={() => setPhotoModal((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {kitchenOpen && (
        <Suspense fallback={<LazyModalFallback label="加载暖暖像素厨房中..." />}>
          <PixelKitchenModal
            open={kitchenOpen}
            onClose={() => {
              setKitchenOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      {passportOpen && (
        <Suspense fallback={<LazyModalFallback label="加载小镇居民护照中..." />}>
          <TownPassportModal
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
      )}

      {jukeboxOpen && (
        <Suspense fallback={<LazyModalFallback label="加载小镇黑胶点唱机中..." />}>
          <TownJukeboxModal
            open={jukeboxOpen}
            currentSky={skyMode}
            onClose={() => setJukeboxOpen(false)}
            onOpenMusicBox={() => {
              setJukeboxOpen(false);
              setMusicBoxOpen(true);
            }}
          />
        </Suspense>
      )}

      {guestbookOpen && (
        <Suspense fallback={<LazyModalFallback label="加载小屋访客留言簿中..." />}>
          <GuestbookModal
            open={guestbookOpen}
            character={character}
            onClose={() => setGuestbookOpen(false)}
          />
        </Suspense>
      )}

      {guideOpen && (
        <Suspense fallback={<LazyModalFallback label="加载东东小镇漫游指南中..." />}>
          <TownGuideModal
            open={guideOpen}
            onClose={() => setGuideOpen(false)}
            onJumpZone={(z) => navigateToZone(z)}
            onOpenModal={handleOpenGuideModal}
          />
        </Suspense>
      )}

      {questsOpen && (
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
              else if (action === 'flower') {
                navigateToZone('sunroom');
                setFlowerGardenOpen(true);
              } else if (action === 'gacha') navigateToZone('market');
              else if (action === 'fishing') navigateToZone('pond');
              else if (action === 'arcade') openArcadeHub();
              else if (action === 'photo') openPhotoStudio(null, '东东小镇');
            }}
          />
        </Suspense>
      )}

      {csQuizOpen && (
        <Suspense fallback={<LazyModalFallback label="加载 CS 知识问答擂台中..." />}>
          <FurryCSQuizModal
            open={csQuizOpen}
            character={character}
            onClose={() => {
              setCsQuizOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      {pomodoroOpen && (
        <Suspense fallback={<LazyModalFallback label="加载星穹番茄自习室中..." />}>
          <PomodoroStudyModal
            open={pomodoroOpen}
            character={character}
            pet={pet}
            onClose={() => {
              setPomodoroOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onJumpZone={(z) => navigateToZone(z)}
        onExecuteAction={handleExecuteCommand}
      />

      {muralOpen && (
        <Suspense fallback={<LazyModalFallback label="加载像素画板工坊中..." />}>
          <PixelCanvasStudioModal
            open={muralOpen}
            onClose={() => {
              setMuralOpen(false);
              refreshAchievements();
            }}
          />
        </Suspense>
      )}

      {backupOpen && (
        <Suspense fallback={<LazyModalFallback label="加载存档云端备份箱中..." />}>
          <SaveBackupModal
            open={backupOpen}
            onClose={() => setBackupOpen(false)}
          />
        </Suspense>
      )}

      {dailyNewsOpen && (
        <Suspense fallback={<LazyModalFallback label="加载东东小镇日报中..." />}>
          <TownDailyNewsModal
            open={dailyNewsOpen}
            onClose={() => {
              setDailyNewsOpen(false);
              refreshAchievements();
            }}
            stats={settings?.stats}
            onOpenArcade={openArcadeHub}
            onOpenQuests={() => setQuestsOpen(true)}
            onOpenFortune={() => setFortuneOpen(true)}
            onOpenCSQuiz={() => setCsQuizOpen(true)}
            onOpenPomodoro={() => setPomodoroOpen(true)}
            onOpenTrophyHall={() => setTrophyOpen(true)}
            onJumpZone={(z) => navigateToZone(z)}
          />
        </Suspense>
      )}
      {valleyFishingOpen && (
        <Suspense fallback={<LazyModalFallback label="展开绒溪垂钓钓具中..." />}>
          <FishingMiniGameModal
            open={valleyFishingOpen}
            onClose={() => {
              setValleyFishingOpen(false);
              refreshAchievements();
            }}
            onOpenAquarium={() => {
              setValleyFishingOpen(false);
              setAquariumOpen(true);
            }}
          />
        </Suspense>
      )}

      {valleyGachaOpen && (
        <Suspense fallback={<LazyModalFallback label="启动星光扭蛋机中..." />}>
          <GachaponModal
            open={valleyGachaOpen}
            onClose={() => {
              setValleyGachaOpen(false);
              refreshAchievements();
            }}
            onOpen3DViewer={(itemId) => {
              setValleyGachaOpen(false);
              open3DViewer(itemId);
            }}
          />
        </Suspense>
      )}

      {/* Smooth Cinema Fade-to-Black Scene Transition Curtain */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[9990] bg-[#05070e] transition-opacity duration-200 ease-out ${
          sceneFadeOpacity > 0 ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  );
}
