import { useEffect, type JSX } from 'react';
import { X } from 'lucide-react';
import type { FurryClassId } from '../lib/furryWeapons';
import { resolveBindingRules, type DungeonBindingId } from '../lib/dungeonBindings';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

function resolveTalentPixelIcon(key: TalentKey, classId: FurryClassId): PixelUiIconName {
  if (key === 'summonMastery') {
    if (classId === 'ranger') return 'bow';
    if (classId === 'warrior') return 'sword';
    if (classId === 'mage') return 'wand';
    if (classId === 'student') return 'book';
    return 'paw';
  }
  if (key === 'weaponPower') return 'sword';
  if (key === 'critFocus') return 'star';
  if (key === 'vitality') return 'heart';
  return 'sparkle';
}

export interface RunTalents {
  summonMastery: number; // Class-Exclusive Mastery (max 3): Summoner slots/range | Ranger fire rate/proj speed | Warrior cleave/HP/dmg | Mage cast speed/soul/crit dmg
  weaponPower: number; // each lv: +15% all weapon damage (max 3)
  critFocus: number; // each lv: +10% crit chance & +0.15x crit mult (max 3)
  vitality: number; // each lv: +1 max HP & heal 2 HP (max 3)
  agility: number; // each lv: -15% dash cooldown & +8% move speed (max 3)
}

export const INITIAL_RUN_TALENTS: RunTalents = {
  summonMastery: 0,
  weaponPower: 0,
  critFocus: 0,
  vitality: 0,
  agility: 0,
};

export type TalentKey = keyof RunTalents;

export const SUMMON_SLOT_STEPS = [2, 4, 7, 10, 12, 14] as const;

const TALENT_MAX_LEVELS: Record<TalentKey, number> = {
  summonMastery: 3,
  weaponPower: 3,
  critFocus: 3,
  vitality: 3,
  agility: 3,
};

const TALENT_COST_CURVES: Record<TalentKey, number[]> = {
  summonMastery: [40, 80, 130],
  weaponPower: [35, 70, 115],
  critFocus: [35, 70, 115],
  vitality: [40, 80, 125],
  agility: [35, 70, 115],
};

export function getTalentMaxLevel(key: TalentKey): number {
  return TALENT_MAX_LEVELS[key];
}

export function getTalentCost(key: TalentKey, currentLevel: number): number {
  const curve = TALENT_COST_CURVES[key];
  if (currentLevel < 0) return curve[0];
  if (currentLevel < curve.length) return curve[currentLevel];
  return curve[curve.length - 1] + (currentLevel - curve.length + 1) * 60;
}

export interface TalentDisplayMeta {
  key: TalentKey;
  emoji: string;
  name: string;
  subtitle: string;
  accentHex: string;
  pillClass: string;
  pipActiveClass: string;
  getStatPreview: (lv: number, maxLv: number) => string;
  getNextDelta: (lv: number) => string;
}

export function getClassMasteryMeta(classId: FurryClassId): TalentDisplayMeta {
  if (classId === 'ranger') {
    return {
      key: 'summonMastery',
      emoji: '🏹',
      name: '疾风连射（游侠专属）',
      subtitle: '大幅提升射击攻速与子弹飞行速度，倾泻狂风骤雨般的弹幕',
      accentHex: '#38bdf8',
      pillClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
      pipActiveClass: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curSpd = lv * 18;
        const curProj = lv * 12;
        if (lv >= maxLv) return `攻速 +${curSpd}% · 弹速 +${curProj}%（已满 3 层）`;
        return `攻速 +${curSpd}% → +${curSpd + 18}% · 弹速 +${curProj}% → +${curProj + 12}%`;
      },
      getNextDelta: () => '+18% 攻击速度 · +12% 弹道速度',
    };
  }
  if (classId === 'warrior') {
    return {
      key: 'summonMastery',
      emoji: '🗡️',
      name: '狂刃横扫（战士专属）',
      subtitle: '扩大近战斩击范围、提升剑技伤害并强化战士血脉上限',
      accentHex: '#f97316',
      pillClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      pipActiveClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,146,60,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curRng = lv * 18;
        const curDmg = lv * 12;
        if (lv >= maxLv) return `斩击范围 +${curRng}% · 剑伤 +${curDmg}% · 最大生命 +${lv}（已满 3 层）`;
        return `斩击范围 +${curRng}% → +${curRng + 18}% · 剑伤 +${curDmg}% → +${curDmg + 12}% · +1 ♥上限`;
      },
      getNextDelta: () => '+18% 斩击范围 · +12% 伤害 · +1 ♥',
    };
  }
  if (classId === 'student') {
    return {
      key: 'summonMastery',
      emoji: '🎓',
      name: '全科状元精通（学生专属）',
      subtitle: '融汇文理体艺全能天赋：同时强化攻击速度、粉笔/召唤栏位与学科暴击伤害',
      accentHex: '#fbbf24',
      pillClass: 'border-yellow-400/50 bg-yellow-500/15 text-yellow-200',
      pipActiveClass: 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curSpd = lv * 12;
        const curSlots = 2 + lv * 2;
        const curRange = lv * 60;
        if (lv >= maxLv) {
          return `全武攻速 +${curSpd}% · 召唤栏 ${curSlots} · 追踪 +${curRange}px（已满 3 层）`;
        }
        return `全武攻速 +${curSpd}% → +${curSpd + 12}% · 召唤栏 ${curSlots} → ${curSlots + 2} · 追踪 +60px`;
      },
      getNextDelta: () => '+12% 全武攻速 · +2 召唤栏 · +60px 追踪 · +12% 斩距',
    };
  }
  if (classId === 'mage') {
    return {
      key: 'summonMastery',
      emoji: '🔮',
      name: '奥术洪流（法师专属）',
      subtitle: '加快法杖施法频率、提升灵魂吸取效率并强化法术暴击伤害',
      accentHex: '#c084fc',
      pillClass: 'border-purple-400/50 bg-purple-500/15 text-purple-200',
      pipActiveClass: 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curSpd = lv * 15;
        const curSoul = lv * 35;
        const curCdmg = (lv * 0.2).toFixed(1);
        if (lv >= maxLv) return `施法攻速 +${curSpd}% · 吸魂 +${curSoul}% · 暴伤 +${curCdmg}x（已满 3 层）`;
        return `施法攻速 +${curSpd}% → +${curSpd + 15}% · 吸魂 +${curSoul}% → +${curSoul + 35}% · 暴伤 +0.2x`;
      },
      getNextDelta: () => '+15% 施法攻速 · +35% 吸魂 · +0.2x 暴伤',
    };
  }
  return {
    key: 'summonMastery',
    emoji: '🐾',
    name: '灵契扩容（召唤师专属）',
    subtitle: '扩充召唤位上限并扩大召唤物索敌追踪距离（最高叠满 3 层至 10 栏）',
    accentHex: '#34d399',
    pillClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    pipActiveClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]',
    getStatPreview: (lv, maxLv) => {
      const curSlots = SUMMON_SLOT_STEPS[Math.min(SUMMON_SLOT_STEPS.length - 1, lv)];
      const curRange = 210 + lv * 100;
      if (lv >= maxLv) {
        return `召唤上限 ${curSlots} 栏（已满） · 追踪距离 ${curRange}px`;
      }
      const nextSlots = SUMMON_SLOT_STEPS[Math.min(SUMMON_SLOT_STEPS.length - 1, lv + 1)];
      return `召唤上限 ${curSlots} → ${nextSlots} · 追踪距离 ${curRange} → ${curRange + 100}px`;
    },
    getNextDelta: (lv) => {
      const nextIdx = Math.min(SUMMON_SLOT_STEPS.length - 1, lv + 1);
      const curIdx = Math.min(SUMMON_SLOT_STEPS.length - 1, lv);
      const add = Math.max(2, SUMMON_SLOT_STEPS[nextIdx] - SUMMON_SLOT_STEPS[curIdx]);
      return `+${add} 召唤上限 · +100px 索敌范围`;
    },
  };
}

const UNIVERSAL_TALENT_LIST: TalentDisplayMeta[] = [
  {
    key: 'weaponPower',
    emoji: '⚔️',
    name: '武器强攻',
    subtitle: '全面强化近战、远程、法术、长鞭与召唤伤害',
    accentHex: '#f97316',
    pillClass: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
    pipActiveClass: 'bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.75)]',
    getStatPreview: (lv, maxLv) => {
      const curPct = lv * 15;
      if (lv >= maxLv) {
        return `全武器伤害 +${curPct}%（已满）`;
      }
      return `全武器伤害 +${curPct}% → +${curPct + 15}%`;
    },
    getNextDelta: () => '+15% 全武器伤害',
  },
  {
    key: 'critFocus',
    emoji: '🎯',
    name: '致命专注',
    subtitle: '磨砺弱点直觉，同时提升暴击率与暴击倍率',
    accentHex: '#e879f9',
    pillClass: 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200',
    pipActiveClass: 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.75)]',
    getStatPreview: (lv, maxLv) => {
      const curChance = lv * 10;
      const curMult = (1.5 + lv * 0.15).toFixed(2);
      if (lv >= maxLv) {
        return `暴击率 +${curChance}% · 暴击倍率 ${curMult}x（已满）`;
      }
      const nextMult = (1.5 + (lv + 1) * 0.15).toFixed(2);
      return `暴击率 +${curChance}% → +${curChance + 10}% · 暴击倍率 ${curMult}x → ${nextMult}x`;
    },
    getNextDelta: () => '+10% 暴击率 · +0.15x 暴击倍率',
  },
  {
    key: 'vitality',
    emoji: '❤️',
    name: '铁血体魄',
    subtitle: '强化毛茸体格，永久提升血量上限并立刻回血',
    accentHex: '#fb7185',
    pillClass: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
    pipActiveClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]',
    getStatPreview: (lv, maxLv) => {
      if (lv >= maxLv) {
        return `最大生命 +${lv} ♥（已满）`;
      }
      return `最大生命 +${lv} → +${lv + 1} ♥ · 升级立即回复 2 ♥`;
    },
    getNextDelta: () => '+1 最大生命 · 立即回复 2 ♥',
  },
  {
    key: 'agility',
    emoji: '💨',
    name: '疾风身法',
    subtitle: '缩短冲刺冷却并提高全局移动速度，走位更丝滑',
    accentHex: '#38bdf8',
    pillClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
    pipActiveClass: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]',
    getStatPreview: (lv, maxLv) => {
      const curDash = lv * 15;
      const curSpd = lv * 8;
      if (lv >= maxLv) {
        return `冲刺冷却 -${curDash}% · 移速 +${curSpd}%（已满）`;
      }
      return `冲刺冷却 -${curDash}% → -${curDash + 15}% · 移速 +${curSpd}% → +${curSpd + 8}%`;
    },
    getNextDelta: () => '-15% 冲刺冷却 · +8% 移动速度',
  },
];

export const UNIVERSAL_TALENT_KEYS: readonly TalentKey[] = [
  'weaponPower',
  'critFocus',
  'vitality',
  'agility',
];

export function getTalentDisplayMeta(classId: FurryClassId, key: TalentKey): TalentDisplayMeta {
  if (key === 'summonMastery') return getClassMasteryMeta(classId);
  return UNIVERSAL_TALENT_LIST.find((t) => t.key === key) ?? UNIVERSAL_TALENT_LIST[0];
}

export function InstructorUpgradeModal({
  gold,
  classId,
  talents,
  activeBindings = [],
  onUpgrade,
  onClose,
}: {
  gold: number;
  classId: FurryClassId;
  talents: RunTalents;
  activeBindings?: DungeonBindingId[];
  onUpgrade: (key: TalentKey, cost: number) => void;
  onClose: () => void;
}): JSX.Element {
  const bindingRules = resolveBindingRules(activeBindings);
  const vitalitySealed = bindingRules.maxHpCap !== null && bindingRules.noHeal;
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0c0806]/78 p-3 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="px-modal my-auto max-h-[92dvh] w-full max-w-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-modal-head flex-wrap gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="px-plate mb-1.5 inline-flex items-center gap-1.5 text-[10px]">
              <PixelUiIcon name="sparkle" size={12} />
              <span>本局永久生效 · 消耗击败怪物掉落金币特训</span>
            </div>
            <h2 className="flex items-center gap-2 text-lg font-black tracking-wide text-[var(--px-head-fg)] sm:text-xl">
              <PixelUiIcon name="paw" size={20} />
              <span>柯基教官 · 天赋特训营</span>
            </h2>
            <p className="mt-1 text-xs font-bold text-[#f7dca8]">
              {classId === 'summoner'
                ? '「汪！新兵召唤师！每项特训最多可叠加 3 层，先扩充灵契上限再挥长鞭指挥军团！」'
                : classId === 'ranger'
                ? '「汪！神射手！每项特训最多可叠加 3 层，叠满『疾风连射』体验狂风弹幕吧！」'
                : classId === 'warrior'
                ? '「汪！铁血战士！每项特训最多可叠加 3 层，叠满『狂刃横扫』一刀横扫半屏！」'
                : classId === 'student'
                ? '「汪！优等生同学！每项特训最多可叠加 3 层，德智体美劳全面冲刺满分！」'
                : '「汪！秘法学者！每项特训最多可叠加 3 层，叠满『奥术洪流』化身无限魔能炮台！」'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Current Gold Balance */}
            <div className="px-plate gap-1.5 px-3 py-1.5 text-sm">
              <PixelUiIcon name="coin" size={15} />
              <span className="font-mono text-sm font-black text-[#fde59c]">{gold}</span>
              <span className="text-xs font-black text-[#f7cc6a]">金币</span>
            </div>

            <button
              type="button"
              title="关闭特训营 (ESC)"
              aria-label="关闭特训营"
              onClick={handleClose}
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 5 Talent Upgrade Cards (1 Class-Exclusive Mastery + 4 Universal, Max 3 Stacks Each!) */}
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-[var(--px-bg)] p-4 sm:p-5">
          {[getClassMasteryMeta(classId), ...UNIVERSAL_TALENT_LIST].map((item) => {
            const lv = talents[item.key];
            const maxLv = getTalentMaxLevel(item.key);
            const isMaxed = lv >= maxLv;
            const cost = getTalentCost(item.key, lv);
            const canAfford = !isMaxed && gold >= cost;
            const isClassExclusive = item.key === 'summonMastery';

            return (
              <div
                key={item.key}
                style={
                  isClassExclusive
                    ? {
                        borderColor: '#7a4511',
                        backgroundColor: '#fff0c7',
                      }
                    : undefined
                }
                className={`px-card relative flex flex-col justify-between gap-3 px-4 py-3.5 transition sm:flex-row sm:items-center ${
                  isMaxed ? 'opacity-90' : ''
                }`}
              >
                {/* Left: Icon + Info + Level Pips */}
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div
                    style={{ borderColor: item.accentHex }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center border-2 bg-[var(--px-bg-2)] shadow-[inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-2px_0_rgba(42,23,11,0.22)]"
                  >
                    <PixelUiIcon name={resolveTalentPixelIcon(item.key, classId)} size={24} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-[var(--px-fg)] sm:text-base">
                        {item.name}
                      </span>
                      <span className="px-badge font-mono text-[10px]">
                        Lv.{lv}/{maxLv}
                      </span>
                      {isClassExclusive && (
                        <span className="px-badge border-[#7a4511] bg-[#e5a93c] text-[10px] text-[#2a170b]">
                          <PixelUiIcon name="star" size={11} />
                          职业专属 · 最多叠3层
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 text-[11px] font-bold text-[var(--px-muted)]">{item.subtitle}</div>

                    {/* Exact Stat Preview */}
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 text-[11px] font-black text-[var(--px-fg)]">
                      <span className="text-[#8f4d14]">▸</span>
                      <span>{item.getStatPreview(lv, maxLv)}</span>
                    </div>

                    {/* Level Progress Pips */}
                    <div className="mt-2 flex items-center gap-1.5">
                      {Array.from({ length: maxLv }).map((_, idx) => {
                        const filled = idx < lv;
                        const isNext = idx === lv && !isMaxed;
                        return (
                          <span
                            key={idx}
                            style={filled ? { backgroundColor: item.accentHex } : undefined}
                            className={`h-2.5 flex-1 max-w-[36px] border-2 border-[var(--px-ink)] transition-all ${
                              filled
                                ? 'shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]'
                                : isNext
                                  ? 'bg-[#f5cd6e]/55'
                                  : 'bg-[#d8bc8b]'
                            }`}
                          />
                        );
                      })}
                      {!isMaxed && (
                        <span className="ml-1 text-[10px] font-bold text-[var(--px-muted)]">
                          {item.getNextDelta(lv)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Upgrade CTA */}
                <div className="flex shrink-0 items-center justify-end sm:w-36">
                  {item.key === 'vitality' && vitalitySealed ? (
                    <div className="inline-flex w-full flex-col items-center justify-center border-2 border-[var(--px-ink)] bg-[#5e1b22] px-3 py-2 text-center text-[11px] font-black text-[#ffe4e6]">
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="lock" size={12} />
                        契约封印
                      </span>
                      <span className="text-[9px] font-bold opacity-85">锁血 + 禁回血生效</span>
                    </div>
                  ) : isMaxed ? (
                    <div className="inline-flex w-full items-center justify-center gap-1.5 border-2 border-[var(--px-ink)] bg-[#1f633d] px-3 py-2.5 text-xs font-black text-[#ecfdf5]">
                      <PixelUiIcon name="check" size={14} />
                      已满级
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        if (!canAfford) return;
                        soundEngine.playSecretUnlock();
                        onUpgrade(item.key, cost);
                      }}
                      className={`px-btn w-full flex-col py-2 text-xs ${
                        canAfford
                          ? 'px-btn-accent'
                          : 'cursor-not-allowed opacity-55'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-black">
                        <PixelUiIcon name={canAfford ? 'coin' : 'lock'} size={14} />
                        {cost} 金币
                      </span>
                      <span className="text-[10px] font-bold opacity-90">
                        {canAfford ? '点击升级' : '金币不足'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-4 py-2.5 sm:px-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f7dca8]">
            <PixelUiIcon name="sparkle" size={13} />
            <span>提示：击杀小怪、精英、Boss 与开启宝箱均可获得金币，起点房随时可回来找柯基教官特训！</span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-btn"
          >
            返回地牢 (ESC)
          </button>
        </div>
      </div>
    </div>
  );
}
