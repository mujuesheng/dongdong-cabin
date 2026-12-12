import { useEffect, useRef, useState } from 'react';
import { Flame, Home, Play, Shuffle, Sparkles, Swords, Trophy } from 'lucide-react';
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
}

interface FurryClassSelectModalProps {
  initialClass?: FurryClassId;
  savedRunSummary?: SavedRoguelikeRunSummary | null;
  onContinueRun?: () => void;
  onStartRun: (classId: FurryClassId) => void;
  onStartParkour: (classId: FurryClassId) => void;
  onStartBossRush?: (classId: FurryClassId) => void;
  onStartTraining?: (classId: FurryClassId) => void;
  onStartEndless?: (classId: FurryClassId) => void;
  clearRecordCount?: number;
  onOpenClearRecords?: () => void;
  onExitToCabin: () => void;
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

export function FurryClassSelectModal({
  initialClass = 'summoner',
  savedRunSummary = null,
  onContinueRun,
  onStartRun,
  onStartParkour,
  onStartBossRush,
  onStartTraining,
  onStartEndless,
  clearRecordCount = 0,
  onOpenClearRecords,
  onExitToCabin,
}: FurryClassSelectModalProps) {
  const [selected, setSelected] = useState<FurryClassId>(initialClass);
  const [careerStats, setCareerStats] = useState<AbyssCareerStats>(() => readAbyssCareerStats());
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onExitRef = useRef(onExitToCabin);
  onExitRef.current = onExitToCabin;

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });
    const refreshStats = () => setCareerStats(readAbyssCareerStats());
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
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refreshStats);
      window.removeEventListener('focus', refreshStats);
    };
  }, []);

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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-[#070b18]/95 via-[#10122c]/95 to-[#060712]/95 p-2 backdrop-blur-sm sm:p-4 [@media(max-height:540px)]:p-1.5"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="my-auto flex max-h-[calc(100dvh-0.75rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-indigo-400/50 bg-slate-950/92 text-slate-100 shadow-[0_0_60px_rgba(99,102,241,0.3)] outline-none sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl [@media(max-height:540px)]:max-h-[calc(100dvh-0.5rem)] [@media(max-height:540px)]:rounded-xl"
      >
        {/* Title Hero Header (auto-compacts to a slim 1-row bar on mobile landscape phones!) */}
        <div className="relative shrink-0 overflow-hidden border-b border-slate-800 bg-gradient-to-r from-indigo-950/90 via-purple-950/85 to-slate-900/90 px-4 py-2.5 sm:px-6 sm:py-3.5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-200 sm:text-[11px] [@media(max-height:540px)]:hidden">
                <Sparkles className="h-3 w-3" />
                东东的小屋 · {TOTAL_BIOME_COUNT}种随机大层风格 · {TOTAL_WEAPON_COUNT}把福瑞武器库
              </div>
              <h1 className="mt-0.5 flex items-center gap-1.5 text-lg font-black tracking-wide text-white sm:text-2xl [@media(max-height:540px)]:mt-0 [@media(max-height:540px)]:text-sm">
                <span>🐾</span>
                <span className="truncate">福瑞的地牢冒险</span>
                <span className="hidden rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 [@media(max-height:540px)]:inline-flex">
                  5 职业 · {TOTAL_WEAPON_COUNT} 武器
                </span>
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-300 sm:text-xs [@media(max-height:540px)]:hidden">
                每次开局从三大层 {TOTAL_BIOME_COUNT} 种奇幻/校园/写字楼/外星/隐藏风格中随机抽取主题与专属首领！原生二段跳+冲刺+S+跳下平台，6格武器满后替换掉落可随时拾取！
              </p>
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
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-yellow-400/75 bg-yellow-950/75 px-2.5 py-1.5 text-xs font-black text-yellow-100 transition hover:bg-yellow-900/80 [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 [@media(max-height:540px)]:text-[11px]"
                >
                  <Trophy className="h-3.5 w-3.5 text-yellow-300" />
                  <span>通关殿堂</span>
                  <span className="rounded bg-yellow-400/25 px-1 font-mono text-[10px] text-yellow-200">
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
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-950/75 px-2.5 py-1.5 text-xs font-black text-amber-200 transition hover:bg-amber-900/80 [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1 [@media(max-height:540px)]:text-[11px]"
              >
                <Home className="h-3.5 w-3.5" />
                <span>返回小屋</span>
                <span className="hidden rounded border border-amber-400/35 bg-amber-900/60 px-1 py-0.5 font-mono text-[9px] text-amber-300/90 sm:inline [@media(max-height:540px)]:hidden">
                  ESC
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Unified Scrollable Body: Saved Run Continue Card + 5 Furry Classes Grid + Live Career Record Bar */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {savedRunSummary && onContinueRun && (
            <div className="border-b border-emerald-400/35 bg-gradient-to-r from-emerald-950/90 via-teal-950/80 to-amber-950/70 px-3 py-2.5 sm:px-5 sm:py-3 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black text-emerald-100">
                      💾 检测到未完成冒险存档
                    </span>
                    <span className="text-xs font-black text-amber-200 sm:text-sm">
                      第 {savedRunSummary.floorLabel} 层 · {savedRunSummary.biomeEmoji} {savedRunSummary.biomeName}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold text-slate-200 sm:text-xs [@media(max-height:540px)]:text-[10px]">
                    <span className="font-black text-white">
                      {savedRunSummary.classEmoji} {savedRunSummary.classLabel}
                    </span>
                    <span className="text-rose-300">
                      ❤️ {savedRunSummary.hp}/{savedRunSummary.maxHp}
                    </span>
                    <span className="text-amber-300">💰 {savedRunSummary.gold}G</span>
                    <span className="text-sky-300">🗡️ {savedRunSummary.weaponCount}把武器</span>
                    {savedRunSummary.relicCount > 0 && (
                      <span className="text-fuchsia-300">💎 {savedRunSummary.relicCount}遗物</span>
                    )}
                    <span className="hidden text-[10px] font-normal text-slate-400 sm:inline [@media(max-height:540px)]:hidden">
                      （开启新游戏将覆盖当前进度）
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    onContinueRun();
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.5)] transition hover:brightness-110 sm:px-5 sm:text-sm [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5"
                >
                  <Play className="h-4 w-4 fill-current" />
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
                        boxShadow: `0 0 24px ${cls.badgeColor}44`,
                        borderColor: cls.badgeColor,
                      }
                    : undefined
                }
                className={`group relative flex flex-col rounded-2xl border-2 p-3 text-left transition-all sm:p-3.5 [@media(max-height:540px)]:rounded-xl [@media(max-height:540px)]:p-2 ${
                  active
                    ? 'scale-[1.01] bg-slate-900/95'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-600 hover:bg-slate-900/85'
                }`}
              >
                {active && (
                  <span
                    style={{ backgroundColor: cls.badgeColor }}
                    className="absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-black text-slate-950 [@media(max-height:540px)]:top-1.5 [@media(max-height:540px)]:right-1.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:text-[9px]"
                  >
                    已选 ✓
                  </span>
                )}

                <div className="flex items-center gap-2 [@media(max-height:540px)]:gap-1.5">
                  <div
                    style={{
                      borderColor: `${cls.badgeColor}88`,
                      backgroundColor: `${cls.badgeColor}20`,
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-xl sm:h-11 sm:w-11 sm:rounded-2xl sm:text-2xl [@media(max-height:540px)]:h-8 [@media(max-height:540px)]:w-8 [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:text-lg"
                  >
                    {cls.emoji}
                  </div>
                  <div className="min-w-0 pr-10">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-sm font-black text-white sm:text-base [@media(max-height:540px)]:text-xs">{cls.name}</span>
                      {cls.maxHpBonus && (
                        <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-black text-rose-200 [@media(max-height:540px)]:px-1 [@media(max-height:540px)]:text-[9px]">
                          +{cls.maxHpBonus}♥
                        </span>
                      )}
                      {cls.id === 'summoner' && (
                        <>
                          <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-200 [@media(max-height:540px)]:hidden">
                            长鞭 + 召唤杖双持
                          </span>
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-200 [@media(max-height:540px)]:hidden">
                            初始2栏位，找柯基教官升级（上限{MAX_SUMMON_SLOTS}）
                          </span>
                        </>
                      )}
                      {cls.id === 'student' && (
                        <>
                          <span className="rounded bg-yellow-500/25 px-1.5 py-0.5 text-[10px] font-black text-yellow-200 [@media(max-height:540px)]:hidden">
                            文具/纸模/学科魔法/粉笔召唤
                          </span>
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-black text-sky-200 [@media(max-height:540px)]:hidden">
                            铅笔+纸飞机双持开局
                          </span>
                        </>
                      )}
                    </div>
                    <div className="truncate text-[11px] font-bold text-slate-400 [@media(max-height:540px)]:text-[10px]">{cls.title}</div>
                  </div>
                </div>

                <p className="mt-1.5 text-xs leading-snug text-slate-300 [@media(max-height:540px)]:mt-1 [@media(max-height:540px)]:line-clamp-2 [@media(max-height:540px)]:text-[10px]">{cls.desc}</p>

                {/* Starter Weapon Box */}
                <div className="mt-2 rounded-xl border border-slate-700/80 bg-slate-950/80 px-2 py-1.5 [@media(max-height:540px)]:mt-1.5 [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1">
                  <div className="flex items-center justify-between gap-1.5 text-[11px] [@media(max-height:540px)]:text-[10px]">
                    <span className="truncate font-bold text-slate-400">
                      武器库 {getClassWeaponCount(cls.id)} 把
                    </span>
                    <span className="shrink-0 font-black text-slate-100">
                      {starter.emoji} {starter.name}
                      {secondaryStarter ? ` + ${secondaryStarter.emoji}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 [@media(max-height:540px)]:hidden">
                    <span className="text-[10px] font-bold text-slate-500">宝箱可开出：</span>
                    {cls.highlightWeapons.map((wName) => (
                      <span
                        key={wName}
                        className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-sky-200"
                      >
                        {wName}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
          </div>

          {/* 🏆 深渊荣耀战绩 Compact Live Record Bar (flows cleanly inside scrollable body on short landscape screens) */}
          <div className="border-t border-indigo-500/25 bg-gradient-to-r from-slate-950/95 via-indigo-950/55 to-slate-950/95 px-4 py-2 sm:px-6 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-amber-200 sm:text-[11px]">
                <span>🏆</span>
                <span>深渊荣耀战绩</span>
              </span>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-950/55 px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-[11px]">
                  <span className="font-bold text-violet-200/90">🗼 无尽最高</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.endlessBestFloor > 0 ? 'text-amber-200' : 'text-slate-400'
                    }`}
                  >
                    F{careerStats.endlessBestFloor}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-950/50 px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-[11px]">
                  <span className="font-bold text-amber-200/90">👑 Boss 车轮战</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.bossRushClears > 0 ? 'text-amber-200' : 'text-slate-400'
                    }`}
                  >
                    {careerStats.bossRushClears} 次
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/35 bg-fuchsia-950/45 px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-[11px]">
                  <span className="font-bold text-fuchsia-200/90">💎 遗物图鉴</span>
                  <span
                    className={`font-mono font-black ${
                      careerStats.discoveredRelics >= careerStats.totalRelics
                        ? 'text-amber-200'
                        : careerStats.discoveredRelics > 0
                        ? 'text-fuchsia-200'
                        : 'text-slate-400'
                    }`}
                  >
                    {careerStats.discoveredRelics} / {careerStats.totalRelics}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-950/45 px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-[11px]">
                  <span className="font-bold text-sky-200/90">⚔️ 武器库</span>
                  <span className="font-mono font-black text-sky-100">
                    {TOTAL_WEAPON_COUNT} 把 · {FURRY_CLASSES.length} 职业
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Compact Bottom Mode Selector & Primary Start Bar (ALWAYS visible & tappable on landscape phones!) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/95 px-3 py-2 sm:px-5 sm:py-3 [@media(max-height:540px)]:flex-nowrap [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1.5">
          <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5">
            <button
              type="button"
              onClick={handleRandomClass}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-black text-slate-200 transition hover:border-slate-400 hover:text-white sm:px-3 sm:py-2 sm:text-xs"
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
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-rose-400/80 bg-rose-950/80 px-2.5 py-1.5 text-[11px] font-black text-rose-100 transition hover:border-rose-300 hover:bg-rose-900/90 sm:px-3 sm:py-2 sm:text-xs"
            >
              <Flame className="h-3.5 w-3.5 text-rose-300" />
              <span>绒锋跑酷</span>
            </button>
            {onStartTraining && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onStartTraining(selected);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-emerald-300/90 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 px-2.5 py-1.5 text-[11px] font-black text-emerald-50 shadow-[0_0_16px_rgba(16,185,129,0.3)] transition hover:border-emerald-200 hover:brightness-110 sm:px-3 sm:py-2 sm:text-xs"
              >
                <span>🎯</span>
                <span>武器靶场</span>
              </button>
            )}
            {onStartBossRush && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onStartBossRush(selected);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-300/90 bg-gradient-to-r from-amber-600 via-rose-600 to-red-700 px-2.5 py-1.5 text-[11px] font-black text-amber-50 shadow-[0_0_16px_rgba(245,158,11,0.3)] transition hover:border-amber-200 hover:brightness-110 sm:px-3 sm:py-2 sm:text-xs"
              >
                <span>👑</span>
                <span>Boss 车轮战</span>
              </button>
            )}
            {onStartEndless && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onStartEndless(selected);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-violet-300/90 bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-700 px-2.5 py-1.5 text-[11px] font-black text-violet-50 shadow-[0_0_18px_rgba(139,92,246,0.35)] transition hover:border-violet-200 hover:brightness-110 sm:px-3 sm:py-2 sm:text-xs"
              >
                <span>🗼</span>
                <span>无尽爬塔</span>
                {careerStats.endlessBestFloor > 0 && (
                  <span className="rounded-full border border-violet-200/60 bg-violet-950/75 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200">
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
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 px-3.5 py-2 text-xs font-black text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.45)] transition hover:brightness-110 sm:px-4 sm:text-sm [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>继续游戏 ({savedRunSummary.floorLabel})</span>
              </button>
            )}
            <button
              type="button"
              title={savedRunSummary ? '开启新局将覆盖当前保存进度' : '以当前所选职业开启全新地牢冒险'}
              onClick={() => {
                soundEngine.playSecretUnlock();
                onStartRun(selected);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-sky-300 bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-500 px-3.5 py-2 text-xs font-black text-white shadow-[0_0_22px_rgba(56,189,248,0.45)] transition hover:brightness-110 sm:px-4 sm:text-sm [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5"
            >
              <Swords className="h-4 w-4" />
              <span>🆕 开始新游戏</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
