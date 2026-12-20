import { useEffect, useMemo, useRef, useState } from 'react';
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
  fungal: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'chest',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  volcano: 'sunset',
  alien: 'cube3d',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'keyboard',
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
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem(ENDLESS_BEST_FLOOR_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function readBossRushClears(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem(BOSS_RUSH_CLEARS_KEY);
    if (raw) {
      const asNum = parseInt(raw, 10);
      if (Number.isFinite(asNum) && asNum >= 0 && String(asNum) === raw.trim()) {
        return asNum;
      }
      const parsed = JSON.parse(raw) as { clears?: unknown } | null;
      if (parsed && typeof parsed === 'object' && typeof parsed.clears === 'number' && Number.isFinite(parsed.clears)) {
        return Math.max(0, Math.floor(parsed.clears));
      }
    }
    const hollowRaw = window.localStorage.getItem(HOLLOW_SAVE_KEY);
    if (hollowRaw) {
      const hollow = JSON.parse(hollowRaw) as { bossRushClears?: unknown } | null;
      if (
        hollow &&
        typeof hollow === 'object' &&
        typeof hollow.bossRushClears === 'number' &&
        Number.isFinite(hollow.bossRushClears)
      ) {
        return Math.max(0, Math.floor(hollow.bossRushClears));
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
}: FurryClassSelectModalProps) {
  const [selected, setSelected] = useState<FurryClassId>(initialClass);
  const [selectedBindings, setSelectedBindings] = useState<DungeonBindingId[]>(() =>
    loadSavedBindingPrefs()
  );
  const [bindingsExpanded, setBindingsExpanded] = useState<boolean>(
    () => loadSavedBindingPrefs().length > 0
  );
  const bindingRules = resolveBindingRules(selectedBindings);
  const telemetry = useMemo(() => computeDungeonLifetimeTelemetry(), []);
  const [careerStats, setCareerStats] = useState<AbyssCareerStats>(() => readAbyssCareerStats());
  const [townBonuses, setTownBonuses] = useState(() => readTownDungeonBonuses());

  const updateBindings = (next: DungeonBindingId[]) => {
    setSelectedBindings(next);
    saveBindingPrefs(next);
  };
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onExitRef = useRef(onExitToCabin);
  onExitRef.current = onExitToCabin;

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });
    const refreshStats = () => {
      setCareerStats(readAbyssCareerStats());
      setTownBonuses(readTownDungeonBonuses());
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playDoorOpen();
      onExitRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('storage', refreshStats);
    window.addEventListener('focus', refreshStats);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refreshStats);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refreshStats);
      window.removeEventListener('focus', refreshStats);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refreshStats);
    };
  }, []);

  const handleEquipMeal = (recipeId: string) => {
    const res = equipDungeonMealFromPantry(recipeId);
    if (res.ok) {
      soundEngine.playSecretUnlock();
      setTownBonuses(readTownDungeonBonuses());
    }
  };

  const handleRandomClass = () => {
    const pick = FURRY_CLASSES[Math.floor(Math.random() * FURRY_CLASSES.length)];
    soundEngine.playClick();
    setSelected(pick.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="福瑞的地牢冒险职业与模式选择"
      data-px-theme="dungeon"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07060d]/92 p-2 sm:p-4 [@media(max-height:540px)]:p-1.5"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal my-auto max-h-[calc(100dvh-0.75rem)] w-full max-w-5xl outline-none sm:max-h-[calc(100dvh-2rem)] [@media(max-height:540px)]:max-h-[calc(100dvh-0.5rem)]"
      >
        {/* Dungeon Tavern Stone Header */}
        <div className="px-modal-head flex-nowrap gap-2 px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <h1 className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg [@media(max-height:540px)]:text-sm">
              <PixelUiIcon name="paw" size={19} />
              <span>福瑞的地牢冒险</span>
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
                title="查看历次 3-6 通关证书（武器、用时、天赋、遗物）"
                className="px-btn px-btn-accent"
              >
                <PixelUiIcon name="trophy" size={15} />
                <span>通关殿堂</span>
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
              <span>返回小屋</span>
              <span className="hidden rounded-[2px] bg-black/30 px-1 py-0.5 font-mono text-[9px] opacity-80 sm:inline [@media(max-height:540px)]:hidden">
                ESC
              </span>
            </button>
          </div>
        </div>

        {/* Unified Scrollable Body: Saved Run Continue Card + 5 Furry Classes Grid + Live Career Record Bar */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {savedRunSummary && onContinueRun && (
            <div className="border-b-2 border-[var(--px-ink)] bg-[#132924]/90 px-3 py-2.5 sm:px-5 sm:py-3 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-plate inline-flex items-center gap-1 border-emerald-400/70 text-[10px] text-emerald-200">
                      <PixelUiIcon name="save" size={13} />
                      <span>冒险存档</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-black text-amber-200 sm:text-sm">
                      <span>第 {savedRunSummary.floorLabel} 层 ·</span>
                      <PixelUiIcon name={resolveBiomeIcon(savedRunSummary.biomeId)} size={14} />
                      <span>{savedRunSummary.biomeName}</span>
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold text-slate-200 sm:text-xs [@media(max-height:540px)]:text-[10px]">
                    <span className="inline-flex items-center gap-1 font-black text-white">
                      <PixelUiIcon name={CLASS_ICON_MAP[savedRunSummary.classId]} size={13} />
                      <span>{savedRunSummary.classLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-300">
                      <PixelUiIcon name="heart" size={13} />
                      <span>{savedRunSummary.hp}/{savedRunSummary.maxHp}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <PixelUiIcon name="coin" size={13} />
                      <span>{savedRunSummary.gold}G</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-300">
                      <PixelUiIcon name="sword" size={13} />
                      <span>{savedRunSummary.weaponCount}把</span>
                    </span>
                    {savedRunSummary.relicCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-fuchsia-300">
                        <PixelUiIcon name="treasure" size={13} />
                        <span>{savedRunSummary.relicCount}遗物</span>
                      </span>
                    )}
                    <span className="hidden text-[10px] font-normal text-slate-400 sm:inline [@media(max-height:540px)]:hidden">
                      （新游戏将覆盖进度）
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    onContinueRun();
                  }}
                  className="px-btn px-btn-accent px-4 py-2 text-xs sm:px-5 sm:text-sm [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5"
                >
                  <PixelUiIcon name="play" size={15} />
                  <span>继续上次冒险</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 lg:px-5 lg:py-3.5 [@media(max-height:540px)]:grid-cols-2 [@media(max-height:540px)]:gap-2 [@media(max-height:540px)]:p-2.5 md:[@media(max-height:540px)]:grid-cols-3">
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
                onClick={() => {
                  soundEngine.playClick();
                  setSelected(cls.id);
                }}
                style={
                  active
                    ? {
                        boxShadow: `inset 0 0 0 1px ${cls.badgeColor}, 0 0 18px ${cls.badgeColor}38, 0 3px 0 #09080f`,
                        borderColor: cls.badgeColor,
                      }
                    : undefined
                }
                className={`px-card group relative flex flex-col p-3 text-left transition-all sm:p-3.5 [@media(max-height:540px)]:p-2 ${
                  active
                    ? 'brightness-110'
                    : 'opacity-90 hover:opacity-100 hover:brightness-108'
                }`}
              >
                {active && (
                  <span
                    style={{ backgroundColor: cls.badgeColor }}
                    className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-[2px] border border-[var(--px-ink)] px-1.5 py-0.5 text-[10px] font-black text-slate-950 [@media(max-height:540px)]:top-1.5 [@media(max-height:540px)]:right-1.5 [@media(max-height:540px)]:px-1 [@media(max-height:540px)]:text-[9px]"
                  >
                    <PixelUiIcon name="check" size={11} />
                    <span>已选</span>
                  </span>
                )}

                <div className="flex items-center gap-2 [@media(max-height:540px)]:gap-1.5">
                  <div
                    style={{
                      borderColor: cls.badgeColor,
                      backgroundColor: `${cls.badgeColor}22`,
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border-2 shadow-[inset_0_2px_0_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(255,255,255,0.16)] sm:h-11 sm:w-11 [@media(max-height:540px)]:h-8 [@media(max-height:540px)]:w-8"
                  >
                    <PixelUiIcon name={CLASS_ICON_MAP[cls.id]} size={24} />
                  </div>
                  <div className="min-w-0 pr-10">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-sm font-black text-[var(--px-head-fg)] sm:text-base [@media(max-height:540px)]:text-xs">{cls.name}</span>
                      {cls.maxHpBonus && (
                        <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-rose-400/50 bg-rose-950/75 px-1.5 py-0.5 text-[10px] font-black text-rose-200 [@media(max-height:540px)]:px-1 [@media(max-height:540px)]:text-[9px]">
                          <span>+{cls.maxHpBonus}</span>
                          <PixelUiIcon name="heart" size={11} />
                        </span>
                      )}
                      {cls.id === 'summoner' && (
                        <span className="rounded-[2px] border border-emerald-400/45 bg-emerald-950/70 px-1.5 py-0.5 text-[10px] font-black text-emerald-200 [@media(max-height:540px)]:hidden">
                          鞭+杖 · 召唤上限{MAX_SUMMON_SLOTS}
                        </span>
                      )}
                      {cls.id === 'student' && (
                        <span className="rounded-[2px] border border-amber-400/45 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-black text-amber-200 [@media(max-height:540px)]:hidden">
                          铅笔+纸飞机 · 全学科流派
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] font-bold text-[var(--px-muted)] [@media(max-height:540px)]:text-[10px]">{cls.title}</div>
                  </div>
                </div>

                <p className="mt-1.5 text-xs leading-snug text-[var(--px-fg)]/85 [@media(max-height:540px)]:mt-1 [@media(max-height:540px)]:line-clamp-2 [@media(max-height:540px)]:text-[10px]">{cls.desc}</p>

                {/* Starter Weapon Box */}
                <div className="mt-2 rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1.5 [@media(max-height:540px)]:mt-1.5 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1">
                  <div className="flex items-center justify-between gap-1.5 text-[11px] [@media(max-height:540px)]:text-[10px]">
                    <span className="truncate font-bold text-[var(--px-muted)]">
                      武器库 {getClassWeaponCount(cls.id)} 把
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-black text-[var(--px-head-fg)]">
                      <PixelUiIcon name={resolveStarterWeaponIcon(cls.id)} size={13} />
                      <span>{starter.name}</span>
                      {secondaryStarter && (
                        <span
                          title={secondaryStarter.name}
                          className="inline-flex items-center gap-0.5 text-[var(--px-muted)]"
                        >
                          <span>+</span>
                          <PixelUiIcon
                            name={resolveStarterWeaponIcon(cls.id, true)}
                            size={13}
                          />
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 [@media(max-height:540px)]:hidden">
                    <span className="text-[10px] font-bold text-[var(--px-muted)]">代表武器：</span>
                    {cls.highlightWeapons.map((wName) => (
                      <span
                        key={wName}
                        className="rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-card-bg)] px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                      >
                        {wName}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Per-Class Mastery Telemetry Strip */}
                {classStat && classStat.clearCount > 0 ? (
                  <div
                    title={`最高连击 ${classStat.bestCombo} · 累计击败 ${classStat.totalEnemies} 名强敌`}
                    className="mt-1.5 flex items-center gap-1 rounded-[2px] border border-amber-400/35 bg-[#1a1326]/90 px-2 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums [@media(max-height:540px)]:mt-1 [@media(max-height:540px)]:text-[9px]"
                  >
                    <PixelUiIcon name="trophy" size={11} className="shrink-0" />
                    <span className="truncate">
                      通关 {classStat.clearCount} 次
                      {classStat.bestGrade && (
                        <>
                          {' · 最佳 '}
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
                  <div className="mt-1.5 flex items-center [@media(max-height:540px)]:mt-1">
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--px-card-border)]/70 bg-[var(--px-badge-bg)]/70 px-1.5 py-0.5 text-[10px] font-bold text-[var(--px-muted)] [@media(max-height:540px)]:text-[9px]">
                      <PixelUiIcon name="compass" size={10} />
                      <span>待首通</span>
                    </span>
                  </div>
                )}
              </button>
            );
          })}
          </div>

          {/* 深渊束缚契约 (Hollow Knight Godhome Self-Imposed Bindings) */}
          <div className="border-t-2 border-[var(--px-ink)] bg-[#140e1d] px-4 py-2 sm:px-5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setBindingsExpanded((v) => !v);
                }}
                className="flex items-center gap-1.5 text-left text-xs font-black text-amber-200 hover:text-amber-100"
              >
                <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/70 bg-amber-950/80 px-1.5 py-0.5 text-[10px]">
                  <PixelUiIcon name="lock" size={13} />
                  <span>深渊束缚契约</span>
                </span>
                <span className="text-[11px] font-bold text-[var(--px-muted)]">
                  {bindingRules.count > 0
                    ? `已启 ${bindingRules.count} 锁 · 蜜罐币 ×${bindingRules.honeyMult.toFixed(2)}`
                    : '自选 0~5 锁 · 叠加蜜罐币倍率'}
                </span>
                <span className="text-[10px] text-amber-300/80">
                  {bindingsExpanded ? '▲ 收起' : '▼ 展开自选'}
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
                      {preset.isRadiantPreset && <PixelUiIcon name="sparkle" size={11} />}
                      <span>{preset.name}</span>
                      <span className="font-mono text-[9px] opacity-80">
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
                  className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold transition-all ${
                    bindingRules.count > 0
                      ? 'border-slate-500/80 bg-slate-900/90 text-slate-200 hover:border-slate-300 hover:text-white'
                      : 'cursor-not-allowed border-slate-700/60 bg-slate-950/60 text-slate-500'
                  }`}
                >
                  清空束缚
                </button>
              </div>
            </div>

            {bindingsExpanded && (
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                {DUNGEON_BINDINGS.map((b) => {
                  const active = selectedBindings.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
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
                      className={`flex flex-col rounded-[2px] border-2 px-2 py-1.5 text-left transition-all ${
                        active
                          ? 'bg-[#261838] text-white'
                          : 'border-[var(--px-ink)] bg-[#1b1426] text-slate-300 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black">
                          <PixelUiIcon name={BINDING_ICON_MAP[b.id]} size={13} />
                          <span>{b.name}</span>
                        </span>
                        <span
                          className="rounded-[2px] px-1 text-[9px] font-mono font-black"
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

          {/* 行前料理便当 & 城镇增益 Compact Pre-Run Buff Strip */}
          <div className="border-t-2 border-[var(--px-ink)] bg-[#171224] px-4 py-2 sm:px-5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
            <div className="px-card flex flex-col gap-1.5 px-2.5 py-2 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200 sm:text-xs">
                  <PixelUiIcon name="honey" size={14} />
                  <span>行前料理便当 &amp; 城镇增益</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(townBonuses.dashCdPct > 0 || townBonuses.moveSpeedPct > 0) && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-sky-400/60 bg-sky-950/75 px-1.5 py-0.5 text-[10px] font-black text-sky-200">
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>
                        溟溯身法 · 冲刺CD -{townBonuses.dashCdPct}% / 移速 +{townBonuses.moveSpeedPct}%
                      </span>
                    </span>
                  )}
                  {townBonuses.hasMonument && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/70 bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                      <PixelUiIcon name="crown" size={12} />
                      <span>福瑞荣耀金像 · +1 生命上限 / +10% 金币</span>
                    </span>
                  )}
                </div>
              </div>

              {townBonuses.equippedMeal ? (
                <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[2px] border border-emerald-400/60 bg-emerald-950/60 px-2 py-1 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-black text-emerald-200">
                    <PixelUiIcon name="check" size={13} />
                    <span>
                      已装备：{townBonuses.equippedMeal.buff.name} ({townBonuses.equippedMeal.buff.shortLabel})
                    </span>
                    {townBonuses.equippedMeal.recipeName !== townBonuses.equippedMeal.buff.name && (
                      <span className="font-bold text-emerald-300/80">
                        · {townBonuses.equippedMeal.recipeName}
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200/90">
                    <PixelUiIcon name="star" size={11} />
                    <span>出征自动生效</span>
                  </span>
                </div>
              ) : townBonuses.pantry.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[var(--px-muted)]">点击携带便当：</span>
                  {townBonuses.pantry.map(({ recipe, count, buff }) => (
                    <button
                      key={recipe.id}
                      type="button"
                      title={`${recipe.name} -> ${buff.name}：${buff.desc}`}
                      onClick={() => handleEquipMeal(recipe.id)}
                      style={{ borderColor: buff.badgeColor }}
                      className="inline-flex items-center gap-1 rounded-[2px] border bg-[#221933] px-2 py-0.5 text-[10px] font-black text-[var(--px-head-fg)] transition-all hover:brightness-125"
                    >
                      <PixelUiIcon name="honey" size={11} />
                      <span>{recipe.name}</span>
                      <span className="font-mono text-[9px] text-amber-200">×{count}</span>
                      <span style={{ color: buff.badgeColor }} className="font-bold">
                        ({buff.shortLabel})
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--px-muted)]">
                  <PixelUiIcon name="guide" size={12} />
                  <span>去像素厨房烹饪料理，即可带进地牢触发强力属性 Buff！</span>
                </div>
              )}
            </div>
          </div>

          {/* 深渊荣耀战绩 Compact Live Record Bar */}
          <div className="border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2 sm:px-5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="px-plate inline-flex items-center gap-1 text-[10px] sm:text-[11px]">
                <PixelUiIcon name="trophy" size={14} />
                <span>深渊战绩</span>
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="px-plate inline-flex items-center gap-1 text-[10px] sm:text-[11px]">
                  <PixelUiIcon name="skull" size={13} />
                  <span className="text-violet-300">无尽</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.endlessBestFloor > 0 ? 'text-amber-300' : 'text-[var(--px-muted)]'
                    }`}
                  >
                    F{careerStats.endlessBestFloor}
                  </span>
                </div>

                <div className="px-plate inline-flex items-center gap-1 text-[10px] sm:text-[11px]">
                  <PixelUiIcon name="crown" size={13} />
                  <span className="text-amber-300">Boss连战</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.bossRushClears > 0 ? 'text-amber-200' : 'text-[var(--px-muted)]'
                    }`}
                  >
                    {careerStats.bossRushClears}次
                  </span>
                </div>

                <div className="px-plate inline-flex items-center gap-1 text-[10px] sm:text-[11px]">
                  <PixelUiIcon name="treasure" size={13} />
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

                <div className="px-plate inline-flex items-center gap-1 text-[10px] sm:text-[11px]">
                  <PixelUiIcon name="sword" size={13} />
                  <span className="font-mono font-black text-[var(--px-head-fg)]">
                    {TOTAL_WEAPON_COUNT}把 · {FURRY_CLASSES.length}职业
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Compact Bottom Mode Selector & Primary Start Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3 py-2 sm:px-5 sm:py-2.5 [@media(max-height:540px)]:flex-nowrap [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1.5">
          <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5">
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
                  <span className="rounded-[2px] bg-black/35 px-1 font-mono text-[9px] font-black text-amber-300">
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
                  <span className="rounded-[2px] bg-black/35 px-1 font-mono text-[9px] font-black text-amber-200">
                    F{careerStats.endlessBestFloor}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {savedRunSummary && onContinueRun && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onContinueRun();
                }}
                className="px-btn shrink-0 !text-emerald-200 sm:px-3.5 sm:text-xs"
              >
                <PixelUiIcon name="play" size={14} />
                <span>继续 ({savedRunSummary.floorLabel})</span>
              </button>
            )}
            <button
              type="button"
              title={savedRunSummary ? '开启新局将覆盖当前保存进度' : '以当前所选职业开启全新地牢冒险'}
              onClick={() => {
                soundEngine.playSecretUnlock();
                onStartRun(selected, selectedBindings);
              }}
              className="px-btn px-btn-accent shrink-0 px-3.5 py-2 text-xs sm:px-4 sm:text-sm [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5"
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
}
