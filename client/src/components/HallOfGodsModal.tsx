import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { DUNGEON_BIOMES, type BiomeBackdropStyle, type BiomeDef } from '../lib/dungeonBiomes';
import { BOSS_AI_CATALOG_24 } from '../lib/dungeonBossCatalog24';
import {
  DUNGEON_BINDINGS,
  normalizeBindings,
  resolveBindingRules,
  saveBindingPrefs,
  toggleDungeonBinding,
  type DungeonBindingId,
} from '../lib/dungeonBindings';
import { FURRY_CLASSES, type FurryClassId } from '../lib/furryWeapons';
import {
  BOSS_COUNTERPLAY_TIPS,
  getHallOfGodsSummary,
  getHighestMedal,
  loadHallOfGodsRecords,
  type HallOfGodsBossRecord,
  type HallOfGodsSummary,
} from '../lib/hallOfGods';
import { soundEngine } from '../lib/sound';

export interface HallOfGodsModalProps {
  initialClass: FurryClassId;
  initialBindings: DungeonBindingId[];
  onChallengeBoss: (classId: FurryClassId, biomeId: string, bindings: DungeonBindingId[]) => void;
  onClose: () => void;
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

const BIOME_ICON_MAP: Record<BiomeBackdropStyle, PixelUiIconName> = {
  forest: 'spring',
  temple: 'hall',
  snow: 'winter',
  fungal: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'cube3d',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  volcano: 'firework',
  alien: 'wand',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'gamepad',
};

type StageFilter = 'all' | 'stage1' | 'stage2' | 'stage3' | 'secret';

function formatBestTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--';
  const totalTenths = Math.max(0, Math.round(ms / 100));
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function HallOfGodsModal({
  initialClass,
  initialBindings,
  onChallengeBoss,
  onClose,
}: HallOfGodsModalProps) {
  const [selectedClass, setSelectedClass] = useState<FurryClassId>(initialClass);
  const [selectedBindings, setSelectedBindings] = useState<DungeonBindingId[]>(() =>
    normalizeBindings(initialBindings)
  );
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [records, setRecords] = useState<Record<string, HallOfGodsBossRecord>>(() =>
    loadHallOfGodsRecords()
  );
  const [summary, setSummary] = useState<HallOfGodsSummary>(() => getHallOfGodsSummary());

  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const bindingRules = resolveBindingRules(selectedBindings);

  const updateBindings = (next: DungeonBindingId[]) => {
    const normalized = normalizeBindings(next);
    setSelectedBindings(normalized);
    saveBindingPrefs(normalized);
  };

  const handleToggleRadiantQuick = () => {
    if (bindingRules.isRadiant) {
      soundEngine.playClick();
      updateBindings(toggleDungeonBinding(selectedBindings, 'radiant'));
    } else {
      soundEngine.playSecretUnlock();
      updateBindings(toggleDungeonBinding(selectedBindings, 'radiant'));
    }
  };

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });
    const refresh = () => {
      setRecords(loadHallOfGodsRecords());
      setSummary(getHallOfGodsSummary());
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const filteredBiomes: BiomeDef[] = useMemo(() => {
    switch (stageFilter) {
      case 'stage1':
        return DUNGEON_BIOMES.filter((b) => b.stage === 1);
      case 'stage2':
        return DUNGEON_BIOMES.filter((b) => b.stage === 2);
      case 'stage3':
        return DUNGEON_BIOMES.filter((b) => b.stage === 3);
      case 'secret':
        return DUNGEON_BIOMES.filter((b) => Boolean(b.isSecret));
      case 'all':
      default:
        return DUNGEON_BIOMES;
    }
  }, [stageFilter]);

  const stageTabs: Array<{ id: StageFilter; label: string; count: number }> = useMemo(
    () => [
      { id: 'all', label: '全部 24', count: DUNGEON_BIOMES.length },
      { id: 'stage1', label: '第一大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 1).length },
      { id: 'stage2', label: '第二大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 2).length },
      { id: 'stage3', label: '第三大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 3).length },
      { id: 'secret', label: '隐藏生态', count: DUNGEON_BIOMES.filter((b) => Boolean(b.isSecret)).length },
    ],
    []
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="众神殿堂 24 Boss 雕像单挑"
      data-px-theme="dungeon"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07060d]/92 p-2 sm:p-4 [@media(max-height:660px)]:p-1.5"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal my-auto flex max-h-[96dvh] w-full max-w-6xl flex-col outline-none"
      >
        {/* Top Stone Header: Title + 3-Tier Medal Summary + Close */}
        <div className="px-modal-head flex-wrap gap-2 px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:660px)]:px-3 [@media(max-height:660px)]:!py-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-1.5 text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg [@media(max-height:660px)]:text-sm">
              <PixelUiIcon name="crown" size={19} />
              <span>众神殿堂</span>
            </h1>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-plate inline-flex items-center gap-1 border-amber-400/70 text-xs font-black text-amber-200">
                <PixelUiIcon name="shield" size={13} />
                <span>普通 {summary.attunedCount}/{summary.total}</span>
              </span>
              <span className="px-plate inline-flex items-center gap-1 border-violet-400/70 text-xs font-black text-violet-200">
                <PixelUiIcon name="star" size={13} />
                <span>进阶 {summary.ascendedCount}/{summary.total}</span>
              </span>
              <span className="px-plate inline-flex items-center gap-1 border-cyan-300/80 text-xs font-black text-cyan-200">
                <PixelUiIcon name="sparkle" size={13} />
                <span>辐辉 {summary.radiantCount}/{summary.total}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        </div>

        {/* Sticky Control Strip: 5 Class Pills + 6-Binding Compact Strip + Quick Radiant + Stage Filter Tabs */}
        <div className="shrink-0 space-y-2 border-b-2 border-[var(--px-ink)] bg-[#140e1d] px-3 py-2 sm:px-5 sm:py-2.5 [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:px-3 [@media(max-height:660px)]:py-1.5">
          {/* Row 1: Class Selector Pills + Quick Radiant Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                出战职业:
              </span>
              {FURRY_CLASSES.map((cls) => {
                const active = selectedClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedClass(cls.id);
                    }}
                    style={
                      active
                        ? {
                            borderColor: cls.badgeColor,
                            backgroundColor: `${cls.badgeColor}28`,
                            boxShadow: `inset 0 0 0 1px ${cls.badgeColor}`,
                          }
                        : undefined
                    }
                    className={`flex items-center gap-1 rounded-[2px] border-2 px-2 py-1 text-[11px] font-black transition-all ${
                      active
                        ? 'text-white'
                        : 'border-[var(--px-ink)] bg-[#1b1426] text-slate-300 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <PixelUiIcon name={CLASS_ICON_MAP[cls.id]} size={14} />
                    <span>{cls.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleRadiantQuick}
                className={`px-btn text-[11px] font-black ${
                  bindingRules.isRadiant
                    ? '!border-yellow-300 !bg-amber-950/90 !text-yellow-200'
                    : '!border-cyan-400/70 !text-cyan-200'
                }`}
              >
                <PixelUiIcon name="sparkle" size={14} />
                <span className="inline-flex items-center gap-0.5">
                  <span>一键辐辉无伤(1</span>
                  <PixelUiIcon name="heart" size={11} />
                  <span>)</span>
                </span>
              </button>
              {bindingRules.count > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    updateBindings([]);
                  }}
                  className="rounded-[2px] border border-slate-600 bg-slate-900/80 px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white"
                >
                  清空锁
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Compact 6-Binding Toggle Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-200/90">
              <PixelUiIcon name="lock" size={13} />
              <span>束缚({bindingRules.count}):</span>
            </span>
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
                          backgroundColor: `${b.accentHex}24`,
                          boxShadow: `inset 0 0 0 1px ${b.accentHex}`,
                        }
                      : undefined
                  }
                  className={`flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black transition-all ${
                    active
                      ? 'text-white'
                      : 'border-[var(--px-ink)] bg-[#1d152a] text-slate-300 opacity-80 hover:opacity-100'
                  }`}
                >
                  <PixelUiIcon name={BINDING_ICON_MAP[b.id]} size={12} />
                  <span>{b.name}</span>
                  <span className="font-mono text-[9px] opacity-80">({b.shortName})</span>
                </button>
              );
            })}
            {bindingRules.count > 0 && (
              <span className="ml-auto rounded-[2px] border border-amber-400/50 bg-amber-950/70 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
                蜜罐币 ×{bindingRules.honeyMult.toFixed(2)}
                {bindingRules.isRadiant
                  ? ' · 辐辉认证'
                  : bindingRules.count >= 2
                  ? ' · 进阶认证'
                  : ' · 普通认证'}
              </span>
            )}
          </div>

          {/* Row 3: Stage Filter Tabs */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5">
            {stageTabs.map((tab) => {
              const active = stageFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setStageFilter(tab.id);
                  }}
                  className={`shrink-0 rounded-[2px] border-2 px-2.5 py-1 text-[11px] font-black transition-all ${
                    active
                      ? 'border-amber-300 bg-amber-950/85 text-amber-100 shadow-[0_2px_0_#09080f]'
                      : 'border-[var(--px-ink)] bg-[#1c1528] text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id !== 'all' && (
                    <span className="ml-1 font-mono text-[10px] opacity-75">({tab.count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable 24 Boss Statue Cards Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 [@media(max-height:660px)]:p-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBiomes.map((biome) => {
              const repBoss = biome.bossPool[0];
              const aiScript = BOSS_AI_CATALOG_24[biome.backdropStyle];
              const rec = records[biome.id];
              const highest = getHighestMedal(rec);
              const tip =
                BOSS_COUNTERPLAY_TIPS[biome.id] ??
                BOSS_COUNTERPLAY_TIPS[biome.backdropStyle] ??
                '观察Boss红色预警线与技能前摇，利用冲刺无敌帧与空中下劈弹刀反击。';

              const medalFrameStyle =
                highest === 'radiant'
                  ? {
                      borderColor: '#22d3ee',
                      boxShadow: 'inset 0 0 0 1px #fde047, 0 0 16px rgba(34,211,238,0.28), 0 3px 0 #09080f',
                    }
                  : highest === 'ascended'
                  ? {
                      borderColor: '#c084fc',
                      boxShadow: 'inset 0 0 0 1px #a855f7, 0 3px 0 #09080f',
                    }
                  : highest === 'attuned'
                  ? {
                      borderColor: '#f59e0b',
                      boxShadow: 'inset 0 0 0 1px #d97706, 0 3px 0 #09080f',
                    }
                  : undefined;

              return (
                <div
                  key={biome.id}
                  style={medalFrameStyle}
                  className="px-card flex flex-col justify-between gap-2 p-3 transition-all hover:brightness-105"
                >
                  {/* Card Top: Biome Tag + 3-Tier Medal Slots */}
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center gap-1 text-sm font-black text-[var(--px-head-fg)]">
                            <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle] ?? 'dungeon'} size={14} />
                            <span>{biome.name}</span>
                          </span>
                          <span
                            className={`rounded-[2px] border px-1 py-0.5 font-mono text-[9px] font-black ${
                              biome.isSecret
                                ? 'border-yellow-300/70 bg-amber-950/85 text-yellow-200'
                                : 'border-slate-600/80 bg-slate-900/80 text-slate-300'
                            }`}
                          >
                            {biome.isSecret ? `隐藏·S${biome.stage}` : `S${biome.stage}`}
                          </span>
                        </div>

                        {repBoss && (
                          <div className="mt-1">
                            <div className="truncate text-xs font-black text-amber-200">
                              {repBoss.name}
                              {biome.bossPool.length > 1 && (
                                <span className="ml-1 font-normal text-[10px] text-[var(--px-muted)]">
                                  (共{biome.bossPool.length}王)
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[10px] font-bold text-[var(--px-muted)]">
                              {repBoss.subtitle}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 3-Tier Statue Medals (Gold / Violet / Cyan) */}
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          title={rec?.attuned ? '普通勋章：已击破' : '普通勋章：任意配置通关解锁'}
                          className={`flex h-6 w-6 items-center justify-center rounded-[2px] border text-xs ${
                            rec?.attuned
                              ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow-[inset_0_0_0_1px_#f59e0b]'
                              : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
                          }`}
                        >
                          <PixelUiIcon name="shield" size={14} />
                        </span>
                        <span
                          title={
                            rec?.ascended ? '进阶勋章：已击破' : '进阶勋章：开启 ≥2 个束缚通关解锁'
                          }
                          className={`flex h-6 w-6 items-center justify-center rounded-[2px] border text-xs ${
                            rec?.ascended
                              ? 'border-violet-300 bg-violet-500/30 text-violet-200 shadow-[inset_0_0_0_1px_#c084fc]'
                              : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
                          }`}
                        >
                          <PixelUiIcon name="star" size={14} />
                        </span>
                        <span
                          title={
                            rec?.radiant
                              ? '辐辉无伤勋章：已击破'
                              : '辐辉无伤勋章：开启「辐辉之锁 1」无伤通关解锁'
                          }
                          className={`flex h-6 w-6 items-center justify-center rounded-[2px] border text-xs ${
                            rec?.radiant
                              ? 'border-cyan-300 bg-cyan-500/30 text-cyan-100 shadow-[inset_0_0_0_1px_#22d3ee]'
                              : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
                          }`}
                        >
                          <PixelUiIcon name="sparkle" size={14} />
                        </span>
                      </div>
                    </div>

                    {/* Combat Badge + Best Clear Time Row */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        style={{
                          borderColor: `${biome.palette.midAccent}99`,
                          backgroundColor: `${biome.palette.skyMid}`,
                        }}
                        className="inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black text-white"
                      >
                        <PixelUiIcon name="skull" size={12} />
                        <span>{aiScript.combatBadge}</span>
                      </span>

                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold">
                        <span
                          className={`flex items-center gap-1 ${
                            rec?.bestTimeMs !== null && rec?.bestTimeMs !== undefined
                              ? 'text-emerald-300'
                              : 'text-[var(--px-muted)]'
                          }`}
                          title="最佳单挑通关用时"
                        >
                          <PixelUiIcon name="clock" size={13} />
                          <span>{formatBestTime(rec?.bestTimeMs)}</span>
                        </span>
                        {rec && rec.attempts > 0 && (
                          <span className="text-[var(--px-muted)]">
                            {rec.clears}胜/{rec.attempts}战
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Counterplay Guide Box */}
                    <div className="rounded-[2px] border border-[var(--px-ink)] bg-[#100b18]/90 px-2 py-1.5 text-[11px] leading-snug text-slate-200">
                      <span className="mr-1 font-black text-amber-300">破招提示:</span>
                      <span>{tip}</span>
                    </div>
                  </div>

                  {/* Challenge Action Button */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      onChallengeBoss(selectedClass, biome.id, selectedBindings);
                    }}
                    className={`px-btn w-full justify-center py-1.5 text-xs font-black ${
                      bindingRules.isRadiant ? '!border-cyan-300 !bg-cyan-950/80 !text-cyan-100' : 'px-btn-accent'
                    }`}
                  >
                    <PixelUiIcon name="sword" size={15} />
                    <span className="inline-flex items-center gap-1">
                      <span>立即单挑</span>
                      {bindingRules.isRadiant ? (
                        <span className="inline-flex items-center gap-0.5">
                          <span>· 辐辉 1</span>
                          <PixelUiIcon name="heart" size={11} />
                        </span>
                      ) : bindingRules.count > 0 ? (
                        <span>· {bindingRules.count}锁</span>
                      ) : null}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
