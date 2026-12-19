import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { RARITY_META } from '../lib/furryWeapons';
import { computeActiveRelicSynergies, getRelicDef } from '../lib/dungeonRelics';
import { BINDING_MAP, resolveBindingRules } from '../lib/dungeonBindings';
import type { TalentKey } from './InstructorUpgradeModal';
import {
  formatClearDate,
  formatRunDuration,
  type DungeonClearRecord,
} from '../lib/dungeonClearRecords';
import { soundEngine } from '../lib/sound';

const TALENT_META: Array<{ id: TalentKey; icon: PixelUiIconName; name: string }> = [
  { id: 'summonMastery', icon: 'star', name: '职业专精' },
  { id: 'weaponPower', icon: 'sword', name: '武器强化' },
  { id: 'critFocus', icon: 'bow', name: '致命专注' },
  { id: 'vitality', icon: 'heart', name: '强韧体魄' },
  { id: 'agility', icon: 'sparkle', name: '疾风身法' },
];

export interface DungeonVictoryCertificateModalProps {
  /** Primary record to showcase (e.g. just cleared 3-6!) */
  currentRecord: DungeonClearRecord;
  /** Full saved clear history list (newest first) */
  allRecords: DungeonClearRecord[];
  /** True when opened right after lifting the 3-6 trophy; false when browsing Hall of Fame */
  isFreshVictory?: boolean;
  /** Instantly starts another run with the same class & bindings */
  onQuickReplay?: () => void;
  /** Returns straight to the Cabin interior after celebration */
  onReturnToCabin?: () => void;
  /** Optional close handler when browsing historical clear certificates */
  onClose?: () => void;
}

export function DungeonVictoryCertificateModal({
  currentRecord,
  allRecords,
  isFreshVictory = false,
  onQuickReplay,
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

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        if (!isFreshVictory && onClose) onClose();
        else if (onReturnToCabin) onReturnToCabin();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFreshVictory, onClose, onReturnToCabin]);

  return (
    <div
      data-px-theme="dungeon"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#06050c]/86 p-2.5 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="px-modal max-h-[94dvh] w-full max-w-2xl">
        {/* Golden Triumph Header */}
        <div className="px-modal-head px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_0_0_1px_var(--px-accent)]">
              <PixelUiIcon name="trophy" size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg">
                  {isFreshVictory && activeRecord.id === currentRecord.id
                    ? '星穹荣耀登顶 · 通关证书'
                    : '地牢荣耀殿堂 · 通关记录'}
                </h2>
                <span className="px-plate font-mono text-[10px]">
                  第 {activeRecord.runNumber} 次通关
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-[var(--px-muted)] sm:text-[11px]">
                <span className="text-[var(--px-fg)]">
                  {activeRecord.classEmoji} {activeRecord.className}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <PixelUiIcon name="clock" size={12} />
                  {formatRunDuration(activeRecord.elapsedMs)}
                </span>
                {activeRecord.clearedAt > 0 && (
                  <>
                    <span>·</span>
                    <span>{formatClearDate(activeRecord.clearedAt)}</span>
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
              className="px-close"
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
              <span className="shrink-0 text-[10px] font-black text-[var(--px-muted)]">历史通关：</span>
              {records.slice(0, 12).map((rec) => {
                const active = rec.id === activeRecord.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    data-active={active ? 'true' : undefined}
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedId(rec.id);
                    }}
                    className={`px-btn shrink-0 ${active ? 'px-btn-accent' : ''}`}
                  >
                    <span>#{rec.runNumber}</span>
                    <span>{rec.classEmoji}</span>
                    <span className="font-mono text-[9px] opacity-85">
                      {formatRunDuration(rec.elapsedMs)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Godhome Bindings Honor Seal Strip */}
          {activeRecord.bindings && activeRecord.bindings.length > 0 && (() => {
            const bRules = resolveBindingRules(activeRecord.bindings);
            return (
              <div
                className={`px-card px-3 py-2 ${
                  bRules.isMasteryGlow
                    ? '!border-amber-300 bg-[#2d1a1c]'
                    : '!border-amber-500/70 bg-[#1a1226]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-200">
                    <PixelUiIcon name={bRules.isMasteryGlow ? 'sparkle' : 'lock'} size={13} />
                    <span>{bRules.isMasteryGlow ? '辐辉神居全锁印记' : '深渊束缚通关印记'}</span>
                    <span className="ml-1 font-mono text-[10px] text-amber-300">
                      ({bRules.count} 锁 · 蜂蜜币 ×{bRules.honeyMult.toFixed(2)})
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {bRules.active.map((bid) => {
                      const def = BINDING_MAP[bid];
                      return (
                        <span
                          key={bid}
                          style={{ borderColor: def.accentHex }}
                          className="border-2 bg-[#0e0a16] px-1.5 py-0.5 text-[10px] font-black text-white"
                        >
                          {def.emoji} {def.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Core Run Stats Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="px-card px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-sky-300">
                <PixelUiIcon name="clock" size={12} />
                通关用时
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-[var(--px-head-fg)]">
                {formatRunDuration(activeRecord.elapsedMs)}
              </div>
            </div>
            <div className="px-card px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-rose-300">
                <PixelUiIcon name="sword" size={12} />
                击败敌人
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-[var(--px-head-fg)]">
                {activeRecord.enemiesDefeated}
              </div>
            </div>
            <div className="px-card px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300">
                <PixelUiIcon name="coin" size={12} />
                结余金币
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                {activeRecord.goldCollected}G
              </div>
            </div>
            <div className="px-card px-2.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-300">
                <PixelUiIcon name="chest" size={12} />
                开启宝箱
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-[var(--px-head-fg)]">
                {activeRecord.chestsOpened}
              </div>
            </div>
            <div className="px-card col-span-2 px-2.5 py-2 text-center sm:col-span-1">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-fuchsia-300">
                <PixelUiIcon name="star" size={12} />
                最高连击
              </div>
              <div className="mt-0.5 font-mono text-sm font-black text-[var(--px-head-fg)]">
                {activeRecord.maxCombo}
              </div>
            </div>
          </div>

          {/* Conquered Biome Journey */}
          {activeRecord.biomes && activeRecord.biomes.length > 0 && (
            <div className="px-card flex flex-wrap items-center gap-1.5 px-3 py-2 text-[11px] font-bold">
              <PixelUiIcon name="crown" size={14} />
              <span className="text-[var(--px-muted)]">征服路线：</span>
              {activeRecord.biomes.map((b, i) => (
                <span key={`${b}-${i}`} className="inline-flex items-center gap-1">
                  <span className="px-plate text-[10px]">
                    {i + 1}阶 · {b}
                  </span>
                  {i < activeRecord.biomes.length - 1 && <span className="text-[var(--px-muted)]">→</span>}
                </span>
              ))}
              <span className="text-[var(--px-muted)]">→</span>
              <span className="px-plate border-amber-400 text-[10px] text-amber-200">
                <PixelUiIcon name="trophy" size={12} />
                3-6 星穹荣耀殿堂
              </span>
            </div>
          )}

          {/* Carried Weapons Showcase (Soul Knight Style!) */}
          <div className="px-card p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-black text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <PixelUiIcon name="sword" size={14} />
                通关携带武器 ({activeRecord.weapons.length})
              </span>
              <span className="text-[10px] font-bold text-[var(--px-muted)]">已载入编年史</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {activeRecord.weapons.map((w, idx) => {
                const rMeta = RARITY_META[w.rarity] ?? RARITY_META.common;
                return (
                  <div
                    key={`${w.id}-${idx}`}
                    style={{ borderColor: rMeta.hex }}
                    className="flex items-center gap-2 border-2 bg-[var(--px-badge-bg)] px-2.5 py-1.5"
                  >
                    <span className="text-lg leading-none">{w.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-black text-[var(--px-head-fg)]">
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
            <div className="px-card p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-sky-200">
                <PixelUiIcon name="shield" size={14} />
                教官天赋 ({activeTalentEntries.length})
              </div>
              {activeTalentEntries.length === 0 ? (
                <div className="text-[11px] text-[var(--px-muted)]">本局未强化额外天赋（硬核纯操作通关！）</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeTalentEntries.map(({ def, level }) => (
                    <span
                      key={def.id}
                      className="px-plate text-[10px] text-sky-200"
                    >
                      <PixelUiIcon name={def.icon} size={11} />
                      <span>{def.name}</span>
                      <span className="font-mono text-amber-300">Lv.{level}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Relics */}
            <div className="px-card p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-violet-200">
                <PixelUiIcon name="sparkle" size={14} />
                羁绊圣物 ({activeRecord.relicIds.length})
              </div>
              {activeRecord.relicIds.length === 0 ? (
                <div className="text-xs text-[var(--px-muted)]">本局未拾取圣物</div>
              ) : (
                <div className="space-y-2">
                  {computeActiveRelicSynergies(activeRecord.relicIds).some((s) => s.activeTier > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {computeActiveRelicSynergies(activeRecord.relicIds)
                        .filter((s) => s.activeTier > 0)
                        .map((syn) => (
                          <span
                            key={syn.id}
                            title={syn.activeDesc}
                            style={{
                              backgroundColor: syn.meta.badgeBg,
                              borderColor: syn.meta.badgeBorder,
                              color: syn.meta.badgeText,
                            }}
                            className="inline-flex items-center gap-1 border px-2 py-0.5 text-xs font-black"
                          >
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>
                              {syn.meta.name} {syn.activeTier}件
                            </span>
                          </span>
                        ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {activeRecord.relicIds.map((rid) => {
                      const r = getRelicDef(rid);
                      return (
                        <span
                          key={rid}
                          title={r.desc}
                          className="px-plate text-xs text-violet-200"
                        >
                          <span>{r.name}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-4 py-2.5 sm:px-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-200/90">
            <PixelUiIcon name="trophy" size={14} />
            <span>累计通关 {records.length} 次 · 已永久刻碑</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onQuickReplay && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onQuickReplay();
                }}
                className="px-btn px-btn-accent px-4 py-2 text-xs"
              >
                <PixelUiIcon name="play" size={14} />
                <span>同职业再来一局</span>
              </button>
            )}
            {!isFreshVictory && onClose && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="px-btn"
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
                className={`px-btn px-4 py-2 text-xs ${onQuickReplay ? '' : 'px-btn-accent'}`}
              >
                <PixelUiIcon name="door" size={15} />
                <span>
                  {EDITION.isPureGame ? '返回福瑞小镇' : '返回东东的小屋'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
