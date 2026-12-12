import { useMemo, useState } from 'react';
import { Award, Clock, Coins, Crown, Flame, Home, Shield, Sparkles, Swords, Trophy, X } from 'lucide-react';
import { RARITY_META } from '../lib/furryWeapons';
import { getRelicDef } from '../lib/dungeonRelics';
import type { TalentKey } from './InstructorUpgradeModal';
import {
  formatClearDate,
  formatRunDuration,
  type DungeonClearRecord,
} from '../lib/dungeonClearRecords';
import { soundEngine } from '../lib/sound';

const TALENT_META: Array<{ id: TalentKey; emoji: string; name: string }> = [
  { id: 'summonMastery', emoji: '🌟', name: '职业专精' },
  { id: 'weaponPower', emoji: '⚔️', name: '武器强化' },
  { id: 'critFocus', emoji: '🎯', name: '致命专注' },
  { id: 'vitality', emoji: '❤️', name: '强韧体魄' },
  { id: 'agility', emoji: '💨', name: '疾风身法' },
];

export interface DungeonVictoryCertificateModalProps {
  /** Primary record to showcase (e.g. just cleared 3-6!) */
  currentRecord: DungeonClearRecord;
  /** Full saved clear history list (newest first) */
  allRecords: DungeonClearRecord[];
  /** True when opened right after lifting the 3-6 trophy; false when browsing Hall of Fame */
  isFreshVictory?: boolean;
  /** Returns straight to the Cabin interior after celebration */
  onReturnToCabin?: () => void;
  /** Optional close handler when browsing historical clear certificates */
  onClose?: () => void;
}

export function DungeonVictoryCertificateModal({
  currentRecord,
  allRecords,
  isFreshVictory = false,
  onReturnToCabin,
  onClose,
}: DungeonVictoryCertificateModalProps) {
  const [selectedId, setSelectedId] = useState<string>(currentRecord.id);

  const records = useMemo(() => {
    const exists = allRecords.some((r) => r.id === currentRecord.id);
    return exists ? allRecords : [currentRecord, ...allRecords];
  }, [allRecords, currentRecord]);

  const activeRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? currentRecord,
    [records, selectedId, currentRecord]
  );

  const activeTalentEntries = useMemo(() => {
    return TALENT_META.map((def) => ({
      def,
      level: activeRecord.talents?.[def.id] ?? 0,
    })).filter((entry) => entry.level > 0);
  }, [activeRecord]);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/84 p-2.5 backdrop-blur-sm sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-amber-300/85 bg-gradient-to-b from-[#1a1530] via-[#111428] to-[#0a0d1a] text-slate-100 shadow-[0_0_65px_rgba(250,204,21,0.35)]">
        {/* Golden Triumph Header */}
        <div className="relative flex items-center justify-between gap-2 border-b border-amber-400/35 bg-gradient-to-r from-amber-500/20 via-yellow-400/15 to-amber-500/20 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-400/35 to-yellow-600/35 text-2xl shadow-[0_0_20px_rgba(250,204,21,0.4)]">
              🏆
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base font-black tracking-wide text-amber-100 sm:text-lg">
                  {isFreshVictory && activeRecord.id === currentRecord.id
                    ? '星穹荣耀登顶 · 通关证书'
                    : '地牢荣耀殿堂 · 通关记录'}
                </h2>
                <span className="rounded-full border border-amber-300/70 bg-amber-400/20 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200">
                  第 {activeRecord.runNumber} 次通关
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-300 sm:text-[11px]">
                <span>
                  {activeRecord.classEmoji} {activeRecord.className}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-sky-200">
                  <Clock className="h-3 w-3" />
                  用时 {formatRunDuration(activeRecord.elapsedMs)}
                </span>
                {activeRecord.clearedAt > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-slate-400">{formatClearDate(activeRecord.clearedAt)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {!isFreshVictory && onClose && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭通关证书"
              className="rounded-xl border border-slate-700 bg-slate-900/90 p-1.5 text-slate-300 hover:border-amber-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Scrollable Certificate Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          {/* History Record Switcher (if multiple clears exist) */}
          {records.length > 1 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="shrink-0 text-[10px] font-black text-slate-400">历史通关：</span>
              {records.slice(0, 12).map((rec) => {
                const active = rec.id === activeRecord.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedId(rec.id);
                    }}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black transition ${
                      active
                        ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                        : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span>#{rec.runNumber}</span>
                    <span>{rec.classEmoji}</span>
                    <span className="font-mono text-[9px] opacity-80">
                      {formatRunDuration(rec.elapsedMs)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Core Run Stats Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/35 px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-sky-300">
                <Clock className="h-3 w-3" />
                通关用时
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-white">
                {formatRunDuration(activeRecord.elapsedMs)}
              </div>
            </div>
            <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-rose-300">
                <Swords className="h-3 w-3" />
                击败敌人
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-white">
                {activeRecord.enemiesDefeated}
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300">
                <Coins className="h-3 w-3" />
                结余金币
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                {activeRecord.goldCollected}G
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-300">
                <Award className="h-3 w-3" />
                开启宝箱
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-white">
                {activeRecord.chestsOpened}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/35 px-2.5 py-2 text-center sm:col-span-1">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-fuchsia-300">
                <Flame className="h-3 w-3" />
                最高连击
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-white">
                {activeRecord.maxCombo}
              </div>
            </div>
          </div>

          {/* Conquered Biome Journey */}
          {activeRecord.biomes && activeRecord.biomes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/65 px-3 py-2 text-[11px] font-bold text-slate-300">
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              <span className="text-slate-400">征服路线：</span>
              {activeRecord.biomes.map((b, i) => (
                <span key={`${b}-${i}`} className="inline-flex items-center gap-1">
                  <span className="rounded-md border border-amber-400/30 bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-black text-amber-100">
                    {i + 1}阶 · {b}
                  </span>
                  {i < activeRecord.biomes.length - 1 && <span className="text-slate-500">→</span>}
                </span>
              ))}
              <span className="text-slate-500">→</span>
              <span className="rounded-md border border-yellow-300/60 bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-black text-yellow-100">
                3-6 🏆 星穹荣耀殿堂
              </span>
            </div>
          )}

          {/* Carried Weapons Showcase (Soul Knight Style!) */}
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/75 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-black text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <Swords className="h-3.5 w-3.5 text-amber-300" />
                通关携带武器 ({activeRecord.weapons.length})
              </span>
              <span className="text-[10px] font-bold text-slate-400">已永久载入冒险编年史</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {activeRecord.weapons.map((w, idx) => {
                const rMeta = RARITY_META[w.rarity] ?? RARITY_META.common;
                return (
                  <div
                    key={`${w.id}-${idx}`}
                    style={{ borderColor: `${rMeta.hex}88` }}
                    className="flex items-center gap-2 rounded-xl border bg-slate-950/85 px-2.5 py-1.5"
                  >
                    <span className="text-lg leading-none">{w.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-black text-white">
                        {w.name}
                        {w.upgradeLv > 0 && (
                          <span className="ml-1 text-amber-300">+{w.upgradeLv}</span>
                        )}
                      </div>
                      <div
                        className="text-[9px] font-black"
                        style={{ color: rMeta.hex }}
                      >
                        {rMeta.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Talents & Relics Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* Talents */}
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/75 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-sky-200">
                <Shield className="h-3.5 w-3.5 text-sky-300" />
                已学教官天赋 ({activeTalentEntries.length})
              </div>
              {activeTalentEntries.length === 0 ? (
                <div className="text-[11px] text-slate-500">本局未强化额外天赋（硬核纯操作通关！）</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeTalentEntries.map(({ def, level }) => (
                    <span
                      key={def.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-950/55 px-2 py-0.5 text-[10px] font-black text-sky-100"
                    >
                      <span>{def.emoji}</span>
                      <span>{def.name}</span>
                      <span className="font-mono text-amber-300">Lv.{level}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Relics */}
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/75 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-violet-200">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                持有羁绊遗物 ({activeRecord.relicIds.length})
              </div>
              {activeRecord.relicIds.length === 0 ? (
                <div className="text-[11px] text-slate-500">本局未拾取遗物</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeRecord.relicIds.map((rid) => {
                    const r = getRelicDef(rid);
                    return (
                      <span
                        key={rid}
                        title={r.desc}
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-950/55 px-2 py-0.5 text-[10px] font-black text-violet-100"
                      >
                        <span>{r.emoji}</span>
                        <span>{r.name}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/30 bg-slate-950/90 px-4 py-3 sm:px-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-200/90">
            <Trophy className="h-3.5 w-3.5 text-amber-300" />
            <span>累计已通关 {records.length} 次 · 通关记录已永久保存</span>
          </div>
          <div className="flex items-center gap-2">
            {!isFreshVictory && onClose && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-black text-slate-200 hover:border-slate-500 hover:text-white"
              >
                关闭
              </button>
            )}
            {onReturnToCabin && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onReturnToCabin();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-200 bg-gradient-to-r from-amber-500 via-yellow-500 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.5)] transition hover:brightness-110 active:scale-95"
              >
                <Home className="h-4 w-4" />
                <span>举杯凯旋 · 返回东东的小屋</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
