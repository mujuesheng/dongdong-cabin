import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Shuffle } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  FURRY_CLASSES,
  MAX_SUMMON_SLOTS,
  TOTAL_WEAPON_COUNT,
  getClassWeaponCount,
  getFurryWeaponDef,
  type FurryClassId,
} from '../lib/furryWeapons';
import { TOTAL_BIOME_COUNT } from '../lib/dungeonBiomes';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { DUNGEON_RELICS, loadDiscoveredRelics } from '../lib/dungeonRelics';
import {
  DUNGEON_BINDINGS,
  DUNGEON_BINDING_PRESETS,
  loadSavedBindingPrefs,
  matchesBindingPreset,
  resolveBindingRules,
  saveBindingPrefs,
  toggleDungeonBinding,
  type DungeonBindingId,
} from '../lib/dungeonBindings';
import {
  computeDungeonLifetimeTelemetry,
  type DungeonRunGradeTier,
} from '../lib/dungeonClearRecords';
import { getHallOfGodsSummary } from '../lib/hallOfGods';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  equipDungeonMealFromPantry,
  getActiveFriendPerks,
  getEquippedDungeonMealBuff,
  getPantryDishList,
  loadGameplayLoopState,
} from '../lib/townGameplayLoop';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';

export interface SavedRoguelikeRunSummary {
  savedAt: number;
  classId: FurryClassId;
  classLabel: string;
  classEmoji: string;
  biomeId: string;
  biomeName: string;
  biomeEmoji: string;
  stage: number;
  subFloor: number;
  floorLabel: string;
  hp: number;
  maxHp: number;
  gold: number;
  weaponCount: number;
  relicCount: number;
  clearedRoomsCount: number;
  bindings?: DungeonBindingId[];
}

interface FurryClassSelectModalProps {
  initialClass?: FurryClassId;
  savedRunSummary?: SavedRoguelikeRunSummary | null;
  onContinueRun?: () => void;
  onStartRun: (classId: FurryClassId, bindings?: DungeonBindingId[]) => void;
  onStartParkour: (classId: FurryClassId) => void;
  onStartBossRush?: (classId: FurryClassId, bindings?: DungeonBindingId[]) => void;
  onOpenHallOfGods?: (classId: FurryClassId, bindings?: DungeonBindingId[]) => void;
  onStartTraining?: (classId: FurryClassId) => void;
  onStartEndless?: (classId: FurryClassId, bindings?: DungeonBindingId[]) => void;
  clearRecordCount?: number;
  onOpenClearRecords?: () => void;
  onExitToCabin: () => void;
  suspended?: boolean;
}

const CLASS_ICON_MAP: Record<FurryClassId, PixelUiIconName> = {
  warrior: 'sword',
  ranger: 'bow',
  mage: 'wand',
  summoner: 'paw',
  student: 'book',
};

const BINDING_ICON_MAP: Record<DungeonBindingId, PixelUiIconName> = {
  nail: 'sword',
  shell: 'shield',
  noHeal: 'heart',
  soul: 'wand',
  noRelics: 'lock',
  radiant: 'skull',
};

const BIOME_ICON_MAP: Readonly<Record<string, PixelUiIconName>> = {
  forest: 'spring',
  temple: 'hall',
  snow: 'winter',
  snowfield: 'winter',
  fungal: 'sparkle',
  mushroom: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'chest',
  secret_toybox: 'chest',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  secret_library: 'book',
  volcano: 'sunset',
  alien: 'cube3d',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'keyboard',
  secret_matrix: 'keyboard',
};

function resolveBiomeIcon(biomeId: string): PixelUiIconName {
  return BIOME_ICON_MAP[biomeId] ?? 'map';
}

function resolveStarterWeaponIcon(
  classId: FurryClassId,
  isSecondary = false
): PixelUiIconName {
  if (isSecondary) {
    if (classId === 'summoner') return 'wand';
    if (classId === 'student') return 'sparkle';
  }
  return CLASS_ICON_MAP[classId];
}

const MASTERY_GRADE_COLOR: Record<DungeonRunGradeTier, string> = {
  'S+': '#fde047',
  S: '#38bdf8',
  A: '#34d399',
  B: '#cbd5e1',
};

function formatCompactClearClock(ms: number): string {
  const totalSec = Math.max(1, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

const ENDLESS_BEST_FLOOR_KEY = 'dongdong_endless_tower_best_v1';
const BOSS_RUSH_CLEARS_KEY = 'dongdong_boss_rush_clears_v1';
const HOLLOW_SAVE_KEY = 'dongdong_hollow_save_v1';

interface AbyssCareerStats {
  endlessBestFloor: number;
  bossRushClears: number;
  discoveredRelics: number;
  totalRelics: number;
}

function readEndlessBestFloor(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(ENDLESS_BEST_FLOOR_KEY);
    if (!raw) return 0;
    const asNum = parseInt(raw, 10);
    if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === raw.trim()) {
      return asNum;
    }
    const parsed = JSON.parse(raw) as { bestFloor?: unknown; floor?: unknown } | number | null;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
    if (parsed && typeof parsed === 'object') {
      const candidate = typeof parsed.bestFloor === 'number' ? parsed.bestFloor : parsed.floor;
      if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
        return Math.floor(candidate);
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function readBossRushClears(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(BOSS_RUSH_CLEARS_KEY);
    if (raw) {
      const asNum = parseInt(raw, 10);
      if (Number.isFinite(asNum) && asNum >= 0 && String(asNum) === raw.trim()) {
        return asNum;
      }
      try {
        const parsed = JSON.parse(raw) as { clears?: unknown } | null;
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          typeof parsed.clears === 'number' &&
          Number.isFinite(parsed.clears)
        ) {
          return Math.max(0, Math.floor(parsed.clears));
        }
      } catch {
        // Ignore corrupted boss rush clears JSON so fallback save can still be read
      }
    }
    const hollowRaw = storage.getItem(HOLLOW_SAVE_KEY);
    if (hollowRaw) {
      try {
        const hollow = JSON.parse(hollowRaw) as { bossRushClears?: unknown } | null;
        if (
          hollow &&
          typeof hollow === 'object' &&
          !Array.isArray(hollow) &&
          typeof hollow.bossRushClears === 'number' &&
          Number.isFinite(hollow.bossRushClears)
        ) {
          return Math.max(0, Math.floor(hollow.bossRushClears));
        }
      } catch {
        // Ignore corrupted hollow save JSON
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function readAbyssCareerStats(): AbyssCareerStats {
  return {
    endlessBestFloor: readEndlessBestFloor(),
    bossRushClears: readBossRushClears(),
    discoveredRelics: loadDiscoveredRelics().length,
    totalRelics: DUNGEON_RELICS.length,
  };
}

function readTownDungeonBonuses() {
  const loopState = loadGameplayLoopState();
  const perks = getActiveFriendPerks();
  return {
    pantry: getPantryDishList(),
    equippedMeal: getEquippedDungeonMealBuff(),
    dashCdPct: Math.round((1 - perks.dungeonDashCdMult) * 100),
    moveSpeedPct: Math.round((perks.dungeonMoveSpeedMult - 1) * 100),
    hasMonument: loopState.builtProjects.includes('furry_golden_monument'),
  };
}

export function FurryClassSelectModal({
  initialClass = 'summoner',
  savedRunSummary = null,
  onContinueRun,
  onStartRun,
  onStartParkour,
  onStartBossRush,
  onOpenHallOfGods,
  onStartTraining,
  onStartEndless,
  clearRecordCount = 0,
  onOpenClearRecords,
  onExitToCabin,
  suspended = false,
}: FurryClassSelectModalProps) {
  const [selected, setSelected] = useState<FurryClassId>(initialClass);
  const [selectedBindings, setSelectedBindings] = useState<DungeonBindingId[]>(() =>
    loadSavedBindingPrefs()
  );
  const [bindingsExpanded, setBindingsExpanded] = useState<boolean>(
    () => loadSavedBindingPrefs().length > 0
  );
  const bindingRules = resolveBindingRules(selectedBindings);
  const [statsRev, setStatsRev] = useState(0);
  const telemetry = useMemo(() => {
    void statsRev;
    return computeDungeonLifetimeTelemetry();
  }, [statsRev]);
  const [careerStats, setCareerStats] = useState<AbyssCareerStats>(() => readAbyssCareerStats());
  const [townBonuses, setTownBonuses] = useState(() => readTownDungeonBonuses());
  const [mealError, setMealError] = useState<string | null>(null);

  const updateBindings = (next: DungeonBindingId[]) => {
    setSelectedBindings(next);
    saveBindingPrefs(next);
  };
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const startRunBtnRef = useRef<HTMLButtonElement | null>(null);
  const onExitRef = useRef(onExitToCabin);
  onExitRef.current = onExitToCabin;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const prevSuspendedRef = useRef(suspended);

  useEffect(() => {
    const wasSuspended = prevSuspendedRef.current;
    prevSuspendedRef.current = suspended;
    if (wasSuspended && !suspended) {
      setSelectedBindings(loadSavedBindingPrefs());
      setCareerStats(readAbyssCareerStats());
      setTownBonuses(readTownDungeonBonuses());
      setStatsRev((v) => v + 1);
      modalRef.current?.focus({ preventScroll: true });
    }
  }, [suspended]);

  useEffect(() => {
    if (!mealError) return;
    const t = window.setTimeout(() => setMealError(null), 3500);
    return () => window.clearTimeout(t);
  }, [mealError]);

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });
    const refreshStats = () => {
      setSelectedBindings(loadSavedBindingPrefs());
      setCareerStats(readAbyssCareerStats());
      setTownBonuses(readTownDungeonBonuses());
      setMealError(null);
      setStatsRev((v) => v + 1);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (suspendedRef.current) return;
      if (e.repeat) return;
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playDoorOpen();
      onExitRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('storage', refreshStats);
    window.addEventListener('focus', refreshStats);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refreshStats);
    window.addEventListener('furrytown:save-slot-changed', refreshStats);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refreshStats);
      window.removeEventListener('focus', refreshStats);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refreshStats);
      window.removeEventListener('furrytown:save-slot-changed', refreshStats);
    };
  }, []);

  const handleEquipMeal = (recipeId: string) => {
    const res = equipDungeonMealFromPantry(recipeId);
    const nextBonuses = readTownDungeonBonuses();
    if (res.ok) {
      setMealError(null);
      soundEngine.playSecretUnlock();
      setTownBonuses(nextBonuses);
      window.requestAnimationFrame(() => {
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
        const target = startRunBtnRef.current ?? modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
      return;
    }
    soundEngine.playHurt();
    setTownBonuses(nextBonuses);
    setMealError('料理装配失败（库存不足或本地存储受限），已刷新食橱');
    if (nextBonuses.equippedMeal || nextBonuses.pantry.length === 0) {
      window.requestAnimationFrame(() => {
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
        const target = startRunBtnRef.current ?? modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    }
  };

  const handleRandomClass = () => {
    const pick = FURRY_CLASSES[Math.floor(Math.random() * FURRY_CLASSES.length)];
    soundEngine.playClick();
    setSelected(pick.id);
  };

  if (suspended) return null;

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-dungeon-internal-dialog="true"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞的地牢冒险职业与模式选择"
      data-px-theme="dungeon"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#07060d]/92 max-md:items-start [@media(max-height:540px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:540px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:540px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:540px)]:pl-[max(0.25rem,var(--safe-left))]"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal my-auto flex max-h-full w-full max-w-6xl flex-col overflow-hidden outline-none max-md:my-0"
      >
        {/* Dungeon Tavern Stone Header */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-4 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <h1 className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg [@media(max-height:540px)]:text-sm">
              <PixelUiIcon name="paw" size={19} />
              <span className="truncate">福瑞的地牢冒险</span>
            </h1>

            {telemetry.totalClears > 0 && (
              <div
                title={`冒险履历：累计通关 ${telemetry.totalClears} 次 · 累计击败 ${telemetry.totalEnemiesDefeated} 名强敌${
                  telemetry.fastestOverallMs !== null
                    ? ` · 最快 ${formatCompactClearClock(telemetry.fastestOverallMs)}`
                    : ''
                }`}
                className="hidden min-w-0 items-center gap-1.5 overflow-hidden rounded-[2px] border border-amber-400/45 bg-[#1b1429]/90 px-2 py-0.5 text-[11px] font-bold text-slate-200 tabular-nums md:inline-flex [@media(max-height:540px)]:text-[10px]"
              >
                <span className="inline-flex shrink-0 items-center gap-1 font-black text-amber-300">
                  <PixelUiIcon name="passport" size={12} />
                  <span>冒险履历</span>
                </span>
                <span className="truncate whitespace-nowrap">
                  累计通关 {telemetry.totalClears} 次
                  {telemetry.favoriteClassName && ` · 常用: ${telemetry.favoriteClassName}`}
                  {telemetry.bestOverallGrade && (
                    <>
                      {' · 最佳 '}
                      <span
                        style={{ color: MASTERY_GRADE_COLOR[telemetry.bestOverallGrade] }}
                        className="font-black"
                      >
                        {telemetry.bestOverallGrade}
                      </span>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {clearRecordCount > 0 && onOpenClearRecords && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenClearRecords();
                }}
                aria-label="通关殿堂"
                title="查看历次 3-6 通关证书（武器、用时、天赋、遗物）"
                className="px-btn px-btn-accent"
              >
                <PixelUiIcon name="trophy" size={15} />
                <span className="hidden sm:inline">通关殿堂</span>
                <span className="rounded-[2px] bg-black/25 px-1 font-mono text-[10px]">
                  {clearRecordCount}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playDoorOpen();
                onExitToCabin();
              }}
              className="px-btn"
            >
              <PixelUiIcon name="door" size={15} />
              <span className="sm:hidden">返回</span>
              <span className="hidden sm:inline">
                {EDITION.isPureGame ? '返回福瑞小镇' : '返回小屋'}
              </span>
              <span className="hidden rounded-[2px] bg-black/30 px-1 py-0.5 font-mono text-[10px] opacity-80 sm:inline [@media(max-height:540px)]:hidden">
                ESC
              </span>
            </button>
          </div>
        </div>

        {/* Unified Scrollable Body: Saved Run Continue Card + 5-Column Compact Furry Classes Grid + Slim Bindings & Telemetry Strip */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          {savedRunSummary && onContinueRun && (
            <div className="border-b-2 border-[var(--px-ink)] bg-[#132924]/90 px-3 py-1.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-slate-200">
                  <span className="px-plate inline-flex items-center gap-1 border-emerald-400/70 text-[10px] text-emerald-200">
                    <PixelUiIcon name="save" size={12} />
                    <span>冒险存档</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-black text-amber-200">
                    <span>第 {savedRunSummary.floorLabel} 层 ·</span>
                    <PixelUiIcon name={resolveBiomeIcon(savedRunSummary.biomeId)} size={13} />
                    <span>{savedRunSummary.biomeName}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-black text-white">
                    <PixelUiIcon name={CLASS_ICON_MAP[savedRunSummary.classId]} size={12} />
                    <span>{savedRunSummary.classLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-rose-300">
                    <PixelUiIcon name="heart" size={12} />
                    <span>{savedRunSummary.hp}/{savedRunSummary.maxHp}</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    <PixelUiIcon name="coin" size={12} />
                    <span>{savedRunSummary.gold}G</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-sky-300">
                    <PixelUiIcon name="sword" size={12} />
                    <span>{savedRunSummary.weaponCount}把</span>
                  </span>
                  {savedRunSummary.relicCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-fuchsia-300">
                      <PixelUiIcon name="treasure" size={12} />
                      <span>{savedRunSummary.relicCount}遗物</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    onContinueRun();
                  }}
                  className="px-btn px-btn-accent shrink-0 px-3 py-1 text-xs"
                >
                  <PixelUiIcon name="play" size={14} />
                  <span>继续上次冒险</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-2 lg:px-3.5 lg:py-2.5">
          {FURRY_CLASSES.map((cls) => {
            const starter = getFurryWeaponDef(cls.starterWeaponId);
            const secondaryStarter = cls.secondaryStarterWeaponId
              ? getFurryWeaponDef(cls.secondaryStarterWeaponId)
              : null;
            const active = selected === cls.id;
            const classStat = telemetry.byClass[cls.id];
            return (
              <button
                key={cls.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  soundEngine.playClick();
                  setSelected(cls.id);
                }}
                style={
                  active
                    ? {
                        boxShadow: `inset 0 0 0 1px ${cls.badgeColor}, 0 0 14px ${cls.badgeColor}38, 0 3px 0 #09080f`,
                        borderColor: cls.badgeColor,
                      }
                    : undefined
                }
                className={`px-card group relative flex flex-col p-2 text-left transition-all sm:p-2.5 ${
                  active
                    ? 'brightness-110'
                    : 'opacity-90 hover:opacity-100 hover:brightness-108'
                }`}
              >
                {active && (
                  <span
                    style={{ backgroundColor: cls.badgeColor }}
                    className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-[2px] border border-[var(--px-ink)] px-1 py-0.5 text-[10px] font-black leading-none text-slate-950"
                  >
                    <PixelUiIcon name="check" size={10} />
                    <span>已选</span>
                  </span>
                )}

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div
                    style={{
                      borderColor: cls.badgeColor,
                      backgroundColor: `${cls.badgeColor}22`,
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 shadow-[inset_0_2px_0_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(255,255,255,0.16)] sm:h-8 sm:w-8"
                  >
                    <PixelUiIcon name={CLASS_ICON_MAP[cls.id]} size={18} />
                  </div>
                  <div className={`min-w-0 ${active ? 'pr-9' : ''}`}>
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[13px] font-black text-[var(--px-head-fg)] xl:text-sm">{cls.name}</span>
                      {cls.maxHpBonus && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[2px] border border-rose-400/50 bg-rose-950/75 px-1 py-0.5 text-[10px] font-black leading-none text-rose-200">
                          <span>+{cls.maxHpBonus}</span>
                          <PixelUiIcon name="heart" size={10} />
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] font-bold text-[var(--px-muted)]">{cls.title}</div>
                  </div>
                </div>

                <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-[var(--px-fg)]/85">{cls.desc}</p>

                {/* Starter Weapon Box */}
                <div className="mt-1.5 rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1">
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate font-black text-[var(--px-head-fg)]">
                      <PixelUiIcon name={resolveStarterWeaponIcon(cls.id)} size={12} className="shrink-0" />
                      <span className="truncate">{starter.name}</span>
                      {secondaryStarter && (
                        <span
                          title={secondaryStarter.name}
                          className="inline-flex shrink-0 items-center gap-0.5 text-[var(--px-muted)]"
                        >
                          <span>+</span>
                          <PixelUiIcon
                            name={resolveStarterWeaponIcon(cls.id, true)}
                            size={12}
                          />
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--px-muted)]">
                      {getClassWeaponCount(cls.id)}把
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {cls.highlightWeapons.slice(0, 2).map((wName) => (
                      <span
                        key={wName}
                        className="truncate rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-card-bg)] px-1 py-0.5 text-[10px] font-bold leading-none text-amber-200"
                      >
                        {wName}
                      </span>
                    ))}
                    {cls.id === 'summoner' && (
                      <span className="rounded-[2px] border border-emerald-400/45 bg-emerald-950/70 px-1 py-0.5 text-[10px] font-black leading-none text-emerald-200">
                        召唤×{MAX_SUMMON_SLOTS}
                      </span>
                    )}
                    {cls.id === 'student' && (
                      <span className="rounded-[2px] border border-amber-400/45 bg-amber-950/70 px-1 py-0.5 text-[10px] font-black leading-none text-amber-200">
                        全学科
                      </span>
                    )}
                  </div>
                </div>

                {/* Per-Class Mastery Telemetry Strip */}
                <div className="mt-auto pt-1.5">
                  {classStat && classStat.clearCount > 0 ? (
                    <div
                      title={`最高连击 ${classStat.bestCombo} · 累计击败 ${classStat.totalEnemies} 名强敌`}
                      className="flex items-center gap-1 rounded-[2px] border border-amber-400/35 bg-[#1a1326]/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums"
                    >
                      <PixelUiIcon name="trophy" size={10} className="shrink-0" />
                      <span className="truncate">
                        通关{classStat.clearCount}次
                        {classStat.bestGrade && (
                          <>
                            {' · '}
                            <span
                              style={{ color: MASTERY_GRADE_COLOR[classStat.bestGrade] }}
                              className="font-black"
                            >
                              {classStat.bestGrade}
                            </span>
                          </>
                        )}
                        {classStat.fastestMs !== null && (
                          <>
                            {' · '}
                            <span className="font-mono text-slate-200">
                              {formatCompactClearClock(classStat.fastestMs)}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--px-card-border)]/70 bg-[var(--px-badge-bg)]/70 px-1.5 py-0.5 text-[10px] font-bold text-[var(--px-muted)]">
                      <PixelUiIcon name="compass" size={10} />
                      <span>待首通</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
          </div>

          {/* 深渊束缚契约 Slim Strip */}
          <div className="border-t-2 border-[var(--px-ink)] bg-[#140e1d] px-3.5 py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <button
                type="button"
                aria-expanded={bindingsExpanded}
                aria-controls={bindingsExpanded ? 'furry-class-bindings-grid' : undefined}
                onClick={() => {
                  soundEngine.playClick();
                  setBindingsExpanded((v) => !v);
                }}
                className="flex items-center gap-1.5 text-left text-[11px] font-black text-amber-200 hover:text-amber-100"
              >
                <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/70 bg-amber-950/80 px-1.5 py-0.5 text-[10px]">
                  <PixelUiIcon name="lock" size={12} />
                  <span>深渊束缚契约</span>
                </span>
                <span className="text-[10.5px] font-bold text-[var(--px-muted)]">
                  {bindingRules.count > 0
                    ? `已启 ${bindingRules.count} 锁 · 蜜罐币 ×${bindingRules.honeyMult.toFixed(2)}`
                    : '0~5 锁叠加蜜罐币倍率'}
                </span>
                <span className="text-[10px] text-amber-300/80">
                  {bindingsExpanded ? '▲ 收起' : '▼ 自选'}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="束缚一键预设">
                {DUNGEON_BINDING_PRESETS.map((preset) => {
                  const isActive = matchesBindingPreset(selectedBindings, preset.bindings);
                  const presetRules = resolveBindingRules(preset.bindings);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isActive}
                      title={`${preset.name}：${preset.tagline}（蜜罐币 ×${presetRules.honeyMult.toFixed(2)}）`}
                      onClick={() => {
                        if (preset.isRadiantPreset && !isActive) {
                          soundEngine.playSecretUnlock();
                        } else {
                          soundEngine.playClick();
                        }
                        updateBindings([...preset.bindings]);
                      }}
                      style={
                        isActive
                          ? {
                              borderColor: preset.accentHex,
                              backgroundColor: `${preset.accentHex}29`,
                              color: preset.isRadiantPreset ? '#fef08a' : '#ffffff',
                              boxShadow: `inset 0 0 0 1px ${preset.accentHex}, 0 0 8px ${preset.accentHex}44`,
                            }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black transition-all ${
                        isActive
                          ? 'brightness-110'
                          : preset.isRadiantPreset
                            ? 'border-yellow-400/60 bg-rose-950/75 text-yellow-200/90 hover:border-yellow-300 hover:brightness-125'
                            : 'border-[var(--px-ink)] bg-[#1e152c] text-slate-300 hover:border-amber-400/70 hover:text-amber-100'
                      }`}
                    >
                      {preset.isRadiantPreset && <PixelUiIcon name="sparkle" size={10} />}
                      <span>{preset.name}</span>
                      <span className="font-mono text-[10px] opacity-80">
                        {preset.bindings.length}锁
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={bindingRules.count === 0}
                  title={bindingRules.count > 0 ? '清空全部已选束缚契约' : '当前未启用任何束缚'}
                  onClick={() => {
                    soundEngine.playClick();
                    updateBindings([]);
                  }}
                  className="px-btn !min-h-0 !px-2 !py-0.5 text-[10px] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  清空
                </button>
              </div>
            </div>

            {bindingsExpanded && (
              <div
                id="furry-class-bindings-grid"
                className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6"
              >
                {DUNGEON_BINDINGS.map((b) => {
                  const active = selectedBindings.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={active}
                      title={`${b.name}（+${b.rewardBonusPct}% 蜜罐币）：${b.detail}`}
                      onClick={() => {
                        soundEngine.playClick();
                        updateBindings(toggleDungeonBinding(selectedBindings, b.id));
                      }}
                      style={
                        active
                          ? {
                              borderColor: b.accentHex,
                              boxShadow: `inset 0 0 0 1px ${b.accentHex}, 0 0 10px ${b.accentHex}33`,
                            }
                          : undefined
                      }
                      className={`flex flex-col rounded-[2px] border-2 px-2 py-1 text-left transition-all ${
                        active
                          ? 'bg-[#261838] text-white'
                          : 'border-[var(--px-ink)] bg-[#1b1426] text-slate-300 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-black">
                          <PixelUiIcon name={BINDING_ICON_MAP[b.id]} size={12} />
                          <span>{b.name}</span>
                        </span>
                        <span
                          className="rounded-[2px] px-1 text-[10px] font-mono font-black"
                          style={{
                            color: active ? '#09080f' : b.accentHex,
                            backgroundColor: active ? b.accentHex : 'rgba(9,8,15,0.6)',
                          }}
                        >
                          +{b.rewardBonusPct}%
                        </span>
                      </div>
                      <span className="mt-0.5 text-[10px] leading-tight text-[var(--px-muted)]">
                        {b.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Combined Slim Pre-Run Meal / Town Bonuses & Abyss Career Record Bar */}
          <div className="border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              {/* Left: Meal Buff / Pantry & Town Perks */}
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-black text-amber-200">
                  <PixelUiIcon name="honey" size={13} />
                  <span>行前增益</span>
                </span>
                {townBonuses.equippedMeal ? (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/60 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                    <PixelUiIcon name="check" size={11} />
                    <span>
                      {townBonuses.equippedMeal.buff.name} ({townBonuses.equippedMeal.buff.shortLabel})
                    </span>
                  </span>
                ) : townBonuses.pantry.length > 0 ? (
                  townBonuses.pantry.slice(0, 3).map(({ recipe, count, buff }) => (
                    <button
                      key={recipe.id}
                      type="button"
                      title={`${recipe.name} -> ${buff.name}：${buff.desc}`}
                      onClick={() => handleEquipMeal(recipe.id)}
                      style={{ borderColor: buff.badgeColor }}
                      className="inline-flex items-center gap-1 rounded-[2px] border bg-[#221933] px-1.5 py-0.5 text-[10px] font-black text-[var(--px-head-fg)] transition-all hover:brightness-125"
                    >
                      <PixelUiIcon name="honey" size={10} />
                      <span>{recipe.name}</span>
                      <span className="font-mono text-[10px] text-amber-200">×{count}</span>
                    </button>
                  ))
                ) : (
                  <span className="text-[10px] font-bold text-[var(--px-muted)]">
                    像素厨房烹饪可带料理便当出征
                  </span>
                )}
                {(townBonuses.dashCdPct > 0 || townBonuses.moveSpeedPct > 0) && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-sky-400/60 bg-sky-950/75 px-1.5 py-0.5 text-[10px] font-black text-sky-200">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>
                      冲刺-{townBonuses.dashCdPct}%/移速+{townBonuses.moveSpeedPct}%
                    </span>
                  </span>
                )}
                {townBonuses.hasMonument && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/70 bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    <PixelUiIcon name="crown" size={11} />
                    <span>金像+1心/+10%金</span>
                  </span>
                )}
                {mealError && (
                  <span
                    role="alert"
                    className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400/75 bg-rose-950/85 px-1.5 py-0.5 text-[10px] font-black text-rose-200"
                  >
                    <span>{mealError}</span>
                  </span>
                )}
              </div>

              {/* Right: Compact Abyss Career Telemetry */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                <div className="px-plate inline-flex items-center gap-1 text-[10px]">
                  <PixelUiIcon name="skull" size={12} />
                  <span className="text-violet-300">无尽</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.endlessBestFloor > 0 ? 'text-amber-300' : 'text-[var(--px-muted)]'
                    }`}
                  >
                    F{careerStats.endlessBestFloor}
                  </span>
                </div>

                <div className="px-plate inline-flex items-center gap-1 text-[10px]">
                  <PixelUiIcon name="crown" size={12} />
                  <span className="text-amber-300">连战</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.bossRushClears > 0 ? 'text-amber-200' : 'text-[var(--px-muted)]'
                    }`}
                  >
                    {careerStats.bossRushClears}次
                  </span>
                </div>

                <div className="px-plate inline-flex items-center gap-1 text-[10px]">
                  <PixelUiIcon name="treasure" size={12} />
                  <span className="text-fuchsia-300">遗物</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.discoveredRelics >= careerStats.totalRelics
                        ? 'text-amber-200'
                        : careerStats.discoveredRelics > 0
                        ? 'text-fuchsia-200'
                        : 'text-[var(--px-muted)]'
                    }`}
                  >
                    {careerStats.discoveredRelics}/{careerStats.totalRelics}
                  </span>
                </div>

                <div className="px-plate inline-flex items-center gap-1 text-[10px]">
                  <PixelUiIcon name="sword" size={12} />
                  <span className="font-mono font-black text-[var(--px-head-fg)]">
                    {TOTAL_WEAPON_COUNT}把·{FURRY_CLASSES.length}职业
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Compact Bottom Mode Selector & Primary Start Bar */}
        <div className="flex shrink-0 flex-col items-stretch gap-1.5 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3.5 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 [@media(max-height:540px)_and_(min-width:640px)]:flex-nowrap">
          <div className="no-scrollbar flex min-w-0 flex-1 flex-wrap items-center gap-1 py-0.5 sm:gap-1.5 max-sm:[&>.px-btn]:!px-1.5 max-sm:[&>.px-btn]:!text-[10.5px] [@media(max-height:540px)]:gap-1 [@media(max-height:540px)]:[&>.px-btn]:!px-1.5 [@media(max-height:540px)]:[&>.px-btn]:!text-[10px] [@media(max-height:540px)_and_(min-width:640px)]:flex-nowrap [@media(max-height:540px)_and_(min-width:640px)]:overflow-x-auto">
            <button
              type="button"
              onClick={handleRandomClass}
              className="px-btn shrink-0"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>随机</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playDash();
                onStartParkour(selected);
              }}
              className="px-btn shrink-0 !border-rose-950 !text-rose-200"
            >
              <PixelUiIcon name="firework" size={15} />
              <span>绒锋跑酷</span>
            </button>
            {onStartTraining && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onStartTraining(selected);
                }}
                className="px-btn shrink-0 !text-emerald-200"
              >
                <PixelUiIcon name="bow" size={15} />
                <span>武器靶场</span>
              </button>
            )}
            {onStartBossRush && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onStartBossRush(selected, selectedBindings);
                }}
                title="连战 5 位首领！初始满配 1 金武 + 2 紫武 + 2 蓝武 + 1 白武，前 4 轮每胜一场触发天赋+武器双三选一，第 5 胜直接通关结算。"
                className="px-btn shrink-0 !text-amber-200"
              >
                <PixelUiIcon name="crown" size={15} />
                <span>Boss 车轮战</span>
              </button>
            )}
            {onOpenHallOfGods && (() => {
              const hog = getHallOfGodsSummary();
              return (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    onOpenHallOfGods(selected, selectedBindings);
                  }}
                  title="空洞骑士同款：任选 24 生态 Boss 雕像单挑，记录普通/进阶/辐辉无伤勋章！"
                  className="px-btn shrink-0 !text-yellow-200"
                >
                  <PixelUiIcon name="hall" size={15} />
                  <span>众神殿堂</span>
                  <span className="rounded-[2px] bg-black/35 px-1 font-mono text-[10px] font-black text-amber-300">
                    {hog.attunedCount}/{hog.total}
                  </span>
                </button>
              );
            })()}
            {onStartEndless && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onStartEndless(selected, selectedBindings);
                }}
                className="px-btn shrink-0 !text-violet-200"
              >
                <PixelUiIcon name="skull" size={15} />
                <span>无尽爬塔</span>
                {careerStats.endlessBestFloor > 0 && (
                  <span className="rounded-[2px] bg-black/35 px-1 font-mono text-[10px] font-black text-amber-200">
                    F{careerStats.endlessBestFloor}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="flex w-full shrink-0 items-center gap-1.5 border-t border-[var(--px-ink)]/50 pt-1.5 sm:ml-auto sm:w-auto sm:gap-2 sm:border-t-0 sm:pt-0 [@media(max-height:540px)]:gap-1">
            {savedRunSummary && onContinueRun && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onContinueRun();
                }}
                className="px-btn shrink-0 !text-emerald-200 sm:px-3.5 sm:text-xs [@media(max-height:540px)]:!px-2 [@media(max-height:540px)]:!text-[10.5px]"
              >
                <PixelUiIcon name="play" size={14} />
                <span>继续 ({savedRunSummary.floorLabel})</span>
              </button>
            )}
            <button
              ref={startRunBtnRef}
              type="button"
              title={savedRunSummary ? '开启新局将覆盖当前保存进度' : '以当前所选职业开启全新地牢冒险'}
              onClick={() => {
                soundEngine.playSecretUnlock();
                onStartRun(selected, selectedBindings);
              }}
              className="px-btn px-btn-accent shrink-0 px-3.5 py-2 text-xs max-sm:flex-1 sm:px-4 sm:text-sm [@media(max-height:540px)]:!px-2.5 [@media(max-height:540px)]:!py-1 [@media(max-height:540px)]:!text-[11px]"
            >
              <PixelUiIcon name="sword" size={16} />
              <span>
                {bindingRules.count > 0 ? `带 ${bindingRules.count} 锁出发` : '开始新冒险'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}
