import { useEffect, useMemo, useRef, type JSX } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { FURRY_CLASSES, MAX_SUMMON_SLOTS, type FurryClassId } from '../lib/furryWeapons';
import { resolveBindingRules, type DungeonBindingId } from '../lib/dungeonBindings';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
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
  return Object.prototype.hasOwnProperty.call(TALENT_MAX_LEVELS, key)
    ? TALENT_MAX_LEVELS[key]
    : 0;
}

export function getTalentCost(key: TalentKey, currentLevel: number): number {
  const curve = Object.prototype.hasOwnProperty.call(TALENT_COST_CURVES, key)
    ? TALENT_COST_CURVES[key]
    : null;
  if (!curve || curve.length === 0) return 0;
  const safeLvl =
    typeof currentLevel === 'number' && Number.isFinite(currentLevel)
      ? Math.min(10000, Math.max(0, Math.floor(currentLevel)))
      : 0;
  if (safeLvl < curve.length) return curve[safeLvl];
  return curve[curve.length - 1] + (safeLvl - curve.length + 1) * 60;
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

export type TalentBindingRules = Pick<
  ReturnType<typeof resolveBindingRules>,
  'maxHpCap' | 'noHeal' | 'isRadiant'
>;

export function getClassMasteryMeta(
  classId: FurryClassId,
  bindingRules?: TalentBindingRules
): TalentDisplayMeta {
  const maxHpLocked = Boolean(
    bindingRules && (bindingRules.isRadiant || bindingRules.maxHpCap !== null)
  );
  if (classId === 'ranger') {
    return {
      key: 'summonMastery',
      emoji: '◆',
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
      emoji: '◆',
      name: '狂刃横扫（战士专属）',
      subtitle: maxHpLocked
        ? '扩大近战斩击范围并提升剑技伤害（当前束缚已锁定血量上限）'
        : '扩大近战斩击范围、提升剑技伤害并强化战士血脉上限',
      accentHex: '#f97316',
      pillClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      pipActiveClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,146,60,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curRng = lv * 18;
        const curDmg = lv * 12;
        if (maxHpLocked) {
          if (lv >= maxLv) return `斩击范围 +${curRng}% · 剑伤 +${curDmg}%（已满 3 层）`;
          return `斩击范围 +${curRng}% → +${curRng + 18}% · 剑伤 +${curDmg}% → +${curDmg + 12}%`;
        }
        if (lv >= maxLv) return `斩击范围 +${curRng}% · 剑伤 +${curDmg}% · 最大生命 +${lv}（已满 3 层）`;
        return `斩击范围 +${curRng}% → +${curRng + 18}% · 剑伤 +${curDmg}% → +${curDmg + 12}% · 最大生命 +${lv} → +${lv + 1}`;
      },
      getNextDelta: () =>
        maxHpLocked
          ? '+18% 斩击范围 · +12% 伤害'
          : '+18% 斩击范围 · +12% 伤害 · +1 最大生命',
    };
  }
  if (classId === 'student') {
    return {
      key: 'summonMastery',
      emoji: '◆',
      name: '全科状元精通（学生专属）',
      subtitle: '融汇文理体艺全能天赋：同时强化攻击速度、粉笔/召唤栏位与学科暴击伤害',
      accentHex: '#fbbf24',
      pillClass: 'border-yellow-400/50 bg-yellow-500/15 text-yellow-200',
      pipActiveClass: 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curSpd = lv * 12;
        const curSlots = 2 + lv * 2;
        const curRange = lv * 60;
        const curSlash = lv * 12;
        const curCdmg = (lv * 0.12).toFixed(2);
        const nextCdmg = ((lv + 1) * 0.12).toFixed(2);
        if (lv >= maxLv) {
          return `全武攻速 +${curSpd}% · 召唤栏 ${curSlots} · 追踪 +${curRange}px · 斩距 +${curSlash}% · 暴伤 +${curCdmg}x（已满 3 层）`;
        }
        return `全武攻速 +${curSpd}% → +${curSpd + 12}% · 召唤栏 ${curSlots} → ${curSlots + 2} · 追踪 +${curRange}px → +${curRange + 60}px · 斩距 +${curSlash}% → +${curSlash + 12}% · 暴伤 +${curCdmg}x → +${nextCdmg}x`;
      },
      getNextDelta: () => '+12% 全武攻速 · +2 召唤栏 · +60px 追踪 · +12% 斩距 · +0.12x 暴伤',
    };
  }
  if (classId === 'mage') {
    return {
      key: 'summonMastery',
      emoji: '◆',
      name: '奥术洪流（法师专属）',
      subtitle: '加快法杖施法频率、提升灵魂吸取效率并强化法术暴击伤害',
      accentHex: '#c084fc',
      pillClass: 'border-purple-400/50 bg-purple-500/15 text-purple-200',
      pipActiveClass: 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.75)]',
      getStatPreview: (lv, maxLv) => {
        const curSpd = lv * 15;
        const curSoul = lv * 35;
        const curCdmg = (lv * 0.2).toFixed(1);
        const nextCdmg = ((lv + 1) * 0.2).toFixed(1);
        if (lv >= maxLv) return `施法攻速 +${curSpd}% · 吸魂 +${curSoul}% · 暴伤 +${curCdmg}x（已满 3 层）`;
        return `施法攻速 +${curSpd}% → +${curSpd + 15}% · 吸魂 +${curSoul}% → +${curSoul + 35}% · 暴伤 +${curCdmg}x → +${nextCdmg}x`;
      },
      getNextDelta: () => '+15% 施法攻速 · +35% 吸魂 · +0.2x 暴伤',
    };
  }
  return {
    key: 'summonMastery',
    emoji: '◆',
    name: '灵契扩容（召唤师专属）',
    subtitle: `扩充召唤位上限并扩大召唤物索敌追踪距离（教官最高升至 10 栏，搭配圣物/羁绊可达 ${MAX_SUMMON_SLOTS} 栏）`,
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
    emoji: '◆',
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
    emoji: '◆',
    name: '致命专注',
    subtitle: '磨砺弱点直觉，同时提升暴击率与暴击倍率',
    accentHex: '#e879f9',
    pillClass: 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200',
    pipActiveClass: 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.75)]',
    getStatPreview: (lv, maxLv) => {
      const curChance = lv * 10;
      const curMult = (1.6 + lv * 0.15).toFixed(2);
      if (lv >= maxLv) {
        return `暴击率 +${curChance}% · 暴击倍率 ${curMult}x（已满）`;
      }
      const nextMult = (1.6 + (lv + 1) * 0.15).toFixed(2);
      return `暴击率 +${curChance}% → +${curChance + 10}% · 暴击倍率 ${curMult}x → ${nextMult}x`;
    },
    getNextDelta: () => '+10% 暴击率 · +0.15x 暴击倍率',
  },
  {
    key: 'vitality',
    emoji: '◆',
    name: '铁血体魄',
    subtitle: '强化毛茸体格，永久提升血量上限并立刻回血',
    accentHex: '#fb7185',
    pillClass: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
    pipActiveClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]',
    getStatPreview: (lv, maxLv) => {
      if (lv >= maxLv) {
        return `最大生命 +${lv}（已满）`;
      }
      return `最大生命 +${lv} → +${lv + 1} · 升级立即回复 2 生命`;
    },
    getNextDelta: () => '+1 最大生命 · 立即回复 2 生命',
  },
  {
    key: 'agility',
    emoji: '◆',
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

export function getTalentDisplayMeta(
  classId: FurryClassId,
  key: TalentKey,
  bindingRules?: TalentBindingRules,
  currentMaxHp?: number
): TalentDisplayMeta {
  if (key === 'summonMastery') return getClassMasteryMeta(classId, bindingRules);
  const base = UNIVERSAL_TALENT_LIST.find((t) => t.key === key) ?? UNIVERSAL_TALENT_LIST[0];
  if (key === 'vitality' && bindingRules) {
    const isShellOnly =
      !bindingRules.isRadiant &&
      bindingRules.maxHpCap !== null &&
      !bindingRules.noHeal &&
      (typeof currentMaxHp !== 'number' || currentMaxHp >= bindingRules.maxHpCap);
    const isNoHealOnly = !bindingRules.isRadiant && bindingRules.maxHpCap === null && bindingRules.noHeal;
    if (isShellOnly) {
      return {
        ...base,
        subtitle: `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`,
        getStatPreview: (_lv, _maxLv) =>
          `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`,
        getNextDelta: () => `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`,
      };
    }
    if (isNoHealOnly) {
      return {
        ...base,
        subtitle: '强化毛茸体格，永久提升血量上限（断泉之锁禁回血）',
        getStatPreview: (lv, maxLv) => {
          if (lv >= maxLv) return `最大生命 +${lv}（已满 · 断泉之锁禁回血）`;
          return `最大生命 +${lv} → +${lv + 1} · 断泉之锁禁回血`;
        },
        getNextDelta: () => '最大生命 +1 · 断泉之锁禁回血',
      };
    }
  }
  return base;
}

function getInvestedGoldForTalent(key: TalentKey, level: number): number {
  let sum = 0;
  for (let i = 0; i < level; i += 1) {
    sum += getTalentCost(key, i);
  }
  return sum;
}

/**
 * Renders a talent's stat preview string with crisp visual highlighting on every
 * `current -> next` upgrade delta so players immediately spot the next-rank gain.
 */
function renderHighlightedStatPreview(preview: string, isMaxed: boolean): JSX.Element {
  const segments = preview.split(' · ');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
      {segments.map((seg, idx) => {
        const arrowIdx = seg.indexOf(' → ');
        return (
          <span key={idx} className="inline-flex flex-wrap items-center gap-1">
            {idx > 0 && <span className="text-[var(--px-muted)]">·</span>}
            {arrowIdx >= 0 && !isMaxed ? (
              <>
                <span className="text-[var(--px-fg)]">{seg.slice(0, arrowIdx)}</span>
                <span className="font-mono font-black text-[#b45309]">→</span>
                <span className="border border-[#15803d]/45 bg-[#dcfce7] px-1 py-0 font-mono text-[10px] font-black text-[#14532d]">
                  {seg.slice(arrowIdx + 3)}
                </span>
              </>
            ) : (
              <span className={isMaxed ? 'text-[#14532d]' : 'text-[var(--px-fg)]'}>{seg}</span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function InstructorUpgradeModal({
  gold,
  classId,
  talents,
  activeBindings = [],
  currentHp,
  maxHp,
  onUpgrade,
  onClose,
}: {
  gold: number;
  classId: FurryClassId;
  talents: RunTalents;
  activeBindings?: DungeonBindingId[];
  currentHp?: number;
  maxHp?: number;
  onUpgrade: (key: TalentKey, cost: number) => void;
  onClose: () => void;
}): JSX.Element {
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const bindingRules = resolveBindingRules(activeBindings);
  const vitalitySealed =
    bindingRules.isRadiant || (bindingRules.maxHpCap !== null && bindingRules.noHeal);
  const isShellVitalityMode =
    !bindingRules.isRadiant && bindingRules.maxHpCap !== null && !bindingRules.noHeal;
  const isShellAtHpCap =
    isShellVitalityMode &&
    bindingRules.maxHpCap !== null &&
    typeof maxHp === 'number' &&
    maxHp >= bindingRules.maxHpCap;
  const isNoHealOnly = bindingRules.noHeal && !isShellVitalityMode && !vitalitySealed;
  const vitalityBlockedByFullHp =
    isShellAtHpCap &&
    typeof currentHp === 'number' &&
    maxHp > 0 &&
    currentHp >= maxHp;

  const classMastery = useMemo(
    () => getClassMasteryMeta(classId, bindingRules),
    [classId, bindingRules.isRadiant, bindingRules.maxHpCap, bindingRules.noHeal]
  );
  const allTalents = useMemo(
    () => [classMastery, ...UNIVERSAL_TALENT_LIST],
    [classMastery],
  );
  const activeClassDef = useMemo(
    () => FURRY_CLASSES.find((c) => c.id === classId),
    [classId],
  );

  const masterySummary = useMemo(() => {
    let totalLevel = 0;
    let totalMaxLevel = 0;
    let totalInvestedGold = 0;
    let affordableCount = 0;
    let minAffordableCost = Infinity;
    let minRemainingCost = Infinity;
    let remainingOpenCount = 0;

    for (const item of allTalents) {
      const lv = talents[item.key];
      const maxLv = getTalentMaxLevel(item.key);
      totalLevel += lv;
      totalMaxLevel += maxLv;
      totalInvestedGold += getInvestedGoldForTalent(item.key, lv);

      const sealed = item.key === 'vitality' && vitalitySealed;
      const blockedByFullHp = item.key === 'vitality' && vitalityBlockedByFullHp;
      if (!sealed && !blockedByFullHp && lv < maxLv) {
        remainingOpenCount += 1;
        const cost = getTalentCost(item.key, lv);
        if (cost < minRemainingCost) minRemainingCost = cost;
        if (gold >= cost) {
          affordableCount += 1;
          if (cost < minAffordableCost) minAffordableCost = cost;
        }
      }
    }

    const masteryPct =
      totalMaxLevel > 0 ? Math.round((totalLevel / totalMaxLevel) * 100) : 0;
    const minShortfall =
      Number.isFinite(minRemainingCost) && gold < minRemainingCost
        ? minRemainingCost - gold
        : 0;
    const vitalityBlockedAtFullHp =
      vitalityBlockedByFullHp && talents.vitality < getTalentMaxLevel('vitality');

    return {
      totalLevel,
      totalMaxLevel,
      totalInvestedGold,
      affordableCount,
      minAffordableCost: Number.isFinite(minAffordableCost) ? minAffordableCost : 0,
      remainingOpenCount,
      masteryPct,
      minShortfall,
      vitalityBlockedAtFullHp,
    };
  }, [allTalents, talents, gold, vitalitySealed, vitalityBlockedByFullHp]);

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const modalEl = modalRef.current;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalEl.removeAttribute('data-px-fullscreen');
        modalEl
          .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
          ?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      const modalEl = modalRef.current;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        modalEl.removeAttribute('data-px-fullscreen');
        modalEl
          .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
          ?.setAttribute('aria-pressed', 'false');
      }
      onCloseRef.current();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

  const handleClose = () => {
    soundEngine.playClick();
    onCloseRef.current();
  };

  const recoverFocusAfterUpgrade = () => {
    window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      if (!modalEl) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        !active ||
        active === document.body ||
        !modalEl.contains(active) ||
        (active instanceof HTMLButtonElement && active.disabled)
      ) {
        const nextBtn = modalEl.querySelector<HTMLButtonElement>(
          'button[data-talent-upgrade-btn="true"]:not([disabled])',
        );
        (nextBtn ?? modalEl).focus({ preventScroll: true });
      }
    });
  };

  const renderTalentCard = (item: TalentDisplayMeta, featured: boolean) => {
    const lv = talents[item.key];
    const maxLv = getTalentMaxLevel(item.key);
    const isMaxed = lv >= maxLv;
    const cost = getTalentCost(item.key, lv);
    const sealed = item.key === 'vitality' && vitalitySealed;
    const isShellVitality = item.key === 'vitality' && isShellAtHpCap;
    const isNoHealOnlyVitality = item.key === 'vitality' && isNoHealOnly;
    const blockedByFullHp = item.key === 'vitality' && vitalityBlockedByFullHp;
    const canAfford = !sealed && !blockedByFullHp && !isMaxed && gold >= cost;
    const shortfall = Math.max(0, cost - gold);
    const previewStr = isShellVitality
      ? isMaxed
        ? `脆壳之锁：血限锁 ${bindingRules.maxHpCap}（已满）`
        : `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`
      : isNoHealOnlyVitality
        ? isMaxed
          ? `最大生命 +${lv}（已满 · 断泉之锁禁回血）`
          : `最大生命 +${lv} → +${lv + 1} · 断泉之锁禁回血`
        : item.getStatPreview(lv, maxLv);
    const nextDeltaText = isShellVitality
      ? `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`
      : isNoHealOnlyVitality
        ? '最大生命 +1 · 断泉之锁禁回血'
        : item.getNextDelta(lv);
    const subtitleText = isShellVitality
      ? `脆壳之锁：血限锁 ${bindingRules.maxHpCap}，仅回复 2 生命`
      : isNoHealOnlyVitality
        ? '强化毛茸体格，永久提升血量上限（断泉之锁禁回血）'
        : item.subtitle;

    return (
      <div
        key={item.key}
        style={
          featured
            ? {
                borderColor: '#7a4511',
                backgroundColor: '#fff0c7',
                boxShadow:
                  'inset 0 0 0 1px rgba(245,158,11,0.45), 3px 3px 0 0 rgba(42,23,11,0.28)',
              }
            : canAfford
              ? {
                  borderColor: '#7a4511',
                }
              : undefined
        }
        className={`px-card relative flex flex-col justify-between gap-2 transition ${
          featured
            ? 'px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-3 [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-3.5'
            : 'px-3 py-2.5 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-3'
        } ${isMaxed ? 'opacity-95' : ''}`}
      >
        {featured ? (
          <>
            {/* Featured Class-Exclusive Mastery: Horizontal Layout */}
            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
              <div
                style={{ borderColor: item.accentHex }}
                className="flex h-11 w-11 shrink-0 items-center justify-center border-2 bg-[var(--px-bg-2)] shadow-[inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-2px_0_rgba(42,23,11,0.22)] [[data-px-fullscreen=true]_&]:h-12 [[data-px-fullscreen=true]_&]:w-12"
              >
                <PixelUiIcon name={resolveTalentPixelIcon(item.key, classId)} size={24} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-black text-[var(--px-fg)] [[data-px-fullscreen=true]_&]:text-base">
                    {item.name}
                  </span>
                  <span className="px-badge font-mono text-[10px]">
                    Lv.{lv}/{maxLv}
                  </span>
                  <span className="px-badge border-[#7a4511] bg-[#e5a93c] text-[10px] text-[#2a170b]">
                    <PixelUiIcon name="star" size={11} />
                    <span>职业专属</span>
                  </span>
                </div>

                <div className="mt-0.5 truncate text-[11px] font-bold text-[var(--px-muted)]">
                  {item.subtitle}
                </div>

                {/* Highlighted Current -> Next Stat Delta Strip */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 text-[11px] font-black">
                  <span className="text-[#8f4d14]">▸</span>
                  {renderHighlightedStatPreview(previewStr, isMaxed)}
                </div>

                {/* Level Progress Pips + Next-Rank Delta Chip */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: maxLv }).map((_, idx) => {
                      const filled = idx < lv;
                      const isNext = idx === lv && !isMaxed;
                      return (
                        <span
                          key={idx}
                          style={filled ? { backgroundColor: item.accentHex } : undefined}
                          className={`h-2.5 w-7 border-2 border-[var(--px-ink)] transition-all ${
                            filled
                              ? 'shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]'
                              : isNext
                                ? 'bg-[#f5cd6e]/70'
                                : 'bg-[#d8bc8b]'
                          }`}
                        />
                      );
                    })}
                  </div>
                  {!isMaxed ? (
                    <span className="inline-flex items-center gap-1 border border-[#9a5718]/40 bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black text-[#7c3e0b]">
                      <span>下级增益:</span>
                      <span>{item.getNextDelta(lv)}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#166534]">
                      <PixelUiIcon name="check" size={11} />
                      <span>职业精通已全部解锁</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Upgrade CTA */}
            <div className="flex shrink-0 items-center justify-end sm:w-36">
              {isMaxed ? (
                <button
                  type="button"
                  disabled
                  aria-label={`${item.name} 已满级`}
                  className="inline-flex w-full cursor-default items-center justify-center gap-1.5 border-2 border-[var(--px-ink)] bg-[#1f633d] px-3 py-2.5 text-xs font-black text-[#ecfdf5]"
                >
                  <PixelUiIcon name="check" size={14} />
                  <span>已满级</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-talent-upgrade-btn="true"
                  disabled={!canAfford}
                  onClick={() => {
                    if (!canAfford) return;
                    soundEngine.playSecretUnlock();
                    onUpgrade(item.key, cost);
                    recoverFocusAfterUpgrade();
                  }}
                  className={`px-btn w-full flex-col py-2 text-xs ${
                    canAfford ? 'px-btn-accent' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 font-mono text-sm font-black">
                    <PixelUiIcon name={canAfford ? 'coin' : 'lock'} size={14} />
                    <span>{cost} 金币</span>
                  </span>
                  <span className="text-[10px] font-bold opacity-90">
                    {canAfford ? `升至 Lv.${lv + 1}` : `还差 ${shortfall} 金币`}
                  </span>
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Compact 2x2 Universal Talent Card */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <div
                  style={{ borderColor: item.accentHex }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center border-2 bg-[var(--px-bg-2)] shadow-[inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-2px_0_rgba(42,23,11,0.22)]"
                >
                  <PixelUiIcon name={resolveTalentPixelIcon(item.key, classId)} size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-black text-[var(--px-fg)]">{item.name}</span>
                    <span className="px-badge font-mono text-[10px]">
                      Lv.{lv}/{maxLv}
                    </span>
                  </div>
                  <div
                    className="mt-0.5 truncate text-[10px] font-bold text-[var(--px-muted)]"
                    title={subtitleText}
                  >
                    {subtitleText}
                  </div>
                </div>
              </div>

              {/* Compact Right CTA */}
              <div className="w-[108px] shrink-0">
                {sealed ? (
                  <div
                    title={
                      bindingRules.isRadiant
                        ? '辐光一击必杀契约生效时，铁血体魄被封印'
                        : '锁血与禁回血契约生效时，铁血体魄被封印'
                    }
                    className="inline-flex w-full flex-col items-center justify-center border-2 border-[var(--px-ink)] bg-[#5e1b22] px-1.5 py-1 text-center text-[10px] font-black text-[#ffe4e6]"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="lock" size={11} />
                      <span>契约封印</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-85">
                      {bindingRules.isRadiant ? '一击必杀' : '锁血禁回血'}
                    </span>
                  </div>
                ) : isMaxed ? (
                  <button
                    type="button"
                    disabled
                    aria-label={`${item.name} 已满级`}
                    className="inline-flex w-full cursor-default items-center justify-center gap-1 border-2 border-[var(--px-ink)] bg-[#1f633d] px-2 py-2 text-[11px] font-black text-[#ecfdf5]"
                  >
                    <PixelUiIcon name="check" size={13} />
                    <span>已满级</span>
                  </button>
                ) : blockedByFullHp ? (
                  <button
                    type="button"
                    disabled
                    title={`脆壳之锁生效：生命上限已锁 ${bindingRules.maxHpCap} 且当前已满血，无需购买回血`}
                    className="px-btn w-full flex-col !px-2 !py-1.5 text-[11px] leading-tight cursor-not-allowed opacity-60"
                  >
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-black">
                      <PixelUiIcon name="lock" size={12} />
                      <span>已满血</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-90">无需回血</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-talent-upgrade-btn="true"
                    disabled={!canAfford}
                    onClick={() => {
                      if (!canAfford) return;
                      soundEngine.playSecretUnlock();
                      onUpgrade(item.key, cost);
                      recoverFocusAfterUpgrade();
                    }}
                    className={`px-btn w-full flex-col !px-2 !py-1.5 text-[11px] leading-tight ${
                      canAfford ? 'px-btn-accent' : 'cursor-not-allowed opacity-60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-black">
                      <PixelUiIcon name={canAfford ? 'coin' : 'lock'} size={12} />
                      <span>{cost} 金币</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-90">
                      {canAfford ? (isShellVitality ? '回复 2 生命' : `升至 Lv.${lv + 1}`) : `差 ${shortfall} 金币`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Highlighted Current -> Next Stat Delta Strip */}
            <div className="flex flex-wrap items-center gap-1 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 text-[11px] font-black">
              <span className="text-[#8f4d14]">▸</span>
              {renderHighlightedStatPreview(previewStr, isMaxed)}
            </div>

            {/* Pips + Next-Rank Delta Chip */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {Array.from({ length: maxLv }).map((_, idx) => {
                  const filled = idx < lv;
                  const isNext = idx === lv && !isMaxed && !sealed;
                  return (
                    <span
                      key={idx}
                      style={filled ? { backgroundColor: item.accentHex } : undefined}
                      className={`h-2 w-6 border-2 border-[var(--px-ink)] transition-all ${
                        filled
                          ? 'shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]'
                          : isNext
                            ? 'bg-[#f5cd6e]/70'
                            : 'bg-[#d8bc8b]'
                      }`}
                    />
                  );
                })}
              </div>

              {sealed ? (
                <span className="text-[10px] font-black text-[#9f1239]">本局封印</span>
              ) : !isMaxed ? (
                <span className="truncate border border-[#9a5718]/35 bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black text-[#7c3e0b]">
                  {nextDeltaText}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#166534]">
                  <PixelUiIcon name="check" size={11} />
                  <span>满级精通</span>
                </span>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-dungeon-internal-dialog="true"
      role="dialog"
      aria-modal="true"
      aria-label="柯基教官 天赋特训营"
      data-px-theme="cabin"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0c0806]/78"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') return;
        if (shouldClose && e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal my-auto max-h-full w-full max-w-4xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Strictly Single-Line Header (zero <p> subtitle, auto-injected fullscreen btn sits before .px-close) */}
        <div className="px-modal-head flex-nowrap gap-2 px-3.5 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_0_0_1px_var(--px-accent)]">
              <PixelUiIcon name="paw" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              柯基教官 · 天赋特训营
            </h2>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[10px] sm:inline-flex">
              本局生效 · 每项满 3 层
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Current Gold Balance */}
            <div
              title="当前持有金币"
              className="px-plate gap-1.5 px-2.5 py-0.5 text-xs"
            >
              <PixelUiIcon name="coin" size={14} />
              <span className="font-mono text-sm font-black text-[#fde59c]">{gold}</span>
            </div>

            <button
              type="button"
              title="关闭特训营 (ESC)"
              aria-label="关闭特训营"
              onClick={handleClose}
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Total Investment & Mastery Summary Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-8 [[data-px-fullscreen=true]_&]:py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Active Class Pill */}
            <span className="inline-flex items-center gap-1 border-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2 py-0.5 text-[11px] font-black text-[var(--px-fg)]">
              <PixelUiIcon name={resolveTalentPixelIcon('summonMastery', classId)} size={13} />
              <span>{activeClassDef?.name ?? classId}</span>
            </span>

            {/* Total Talent Mastery Progress */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-black text-[var(--px-fg)]">
                天赋总等级{' '}
                <span className="font-mono text-[#9a3412]">
                  {masterySummary.totalLevel} / {masterySummary.totalMaxLevel}
                </span>
              </span>
              <div
                aria-label={`天赋总进度 ${masterySummary.masteryPct}%`}
                className="relative h-2.5 w-24 overflow-hidden border-2 border-[var(--px-ink)] bg-[#d8bc8b] sm:w-28"
              >
                <div
                  style={{ width: `${masterySummary.masteryPct}%` }}
                  className="h-full bg-[#d97706] shadow-[inset_0_2px_0_#fde68a] transition-all"
                />
              </div>
              <span className="font-mono text-[10px] font-black text-[var(--px-muted)]">
                {masterySummary.masteryPct}%
              </span>
            </div>

            {/* Total Invested Gold */}
            <span className="hidden items-center gap-1 border border-[var(--px-ink)]/40 bg-[var(--px-bg)] px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--px-muted)] md:inline-flex">
              <PixelUiIcon name="coin" size={11} />
              <span>已投入 {masterySummary.totalInvestedGold} 金币</span>
            </span>
          </div>

          {/* Currency Affordability Status Badge */}
          <div className="flex items-center gap-1.5">
            {masterySummary.remainingOpenCount === 0 ? (
              <span className="inline-flex items-center gap-1 border-2 border-[var(--px-ink)] bg-[#1f633d] px-2 py-0.5 text-[10px] font-black text-[#ecfdf5]">
                <PixelUiIcon name="crown" size={12} />
                <span>
                  {masterySummary.totalLevel >= masterySummary.totalMaxLevel
                    ? '全天赋满级精通'
                    : masterySummary.vitalityBlockedAtFullHp
                      ? '其余天赋已满 · 满血暂免回血'
                      : '可升天赋已全部满级'}
                </span>
              </span>
            ) : masterySummary.affordableCount > 0 ? (
              <span className="inline-flex items-center gap-1 border-2 border-[var(--px-ink)] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-black text-[#14532d]">
                <PixelUiIcon name="coin" size={12} />
                <span>
                  可升级 {masterySummary.affordableCount} 项 · 最低{' '}
                  {masterySummary.minAffordableCost} 金币
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 border-2 border-[var(--px-ink)] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#92400e]">
                <PixelUiIcon name="lock" size={12} />
                <span>距下次升级还差 {masterySummary.minShortfall} 金币</span>
              </span>
            )}
          </div>
        </div>

        {/* Zero-Scroll 1280x610 Body: 1 Featured Class Mastery + 2x2 Universal Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--px-bg)] px-3.5 py-2.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-8 [[data-px-fullscreen=true]_&]:py-5">
          <div className="space-y-2 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:flex [[data-px-fullscreen=true]_&]:min-h-full [[data-px-fullscreen=true]_&]:max-w-5xl [[data-px-fullscreen=true]_&]:flex-col [[data-px-fullscreen=true]_&]:justify-center [[data-px-fullscreen=true]_&]:space-y-3.5">
            {/* Featured Class-Exclusive Mastery */}
            {renderTalentCard(classMastery, true)}

            {/* 4 Universal Talents in a Crisp 2x2 Grid */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 [[data-px-fullscreen=true]_&]:gap-3">
              {UNIVERSAL_TALENT_LIST.map((item) => renderTalentCard(item, false))}
            </div>
          </div>
        </div>

        {/* Compact Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3.5 py-2 sm:px-4">
          <div className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#f7dca8]">
            <PixelUiIcon name="sparkle" size={13} />
            <span className="truncate">
              击杀小怪、Boss 与开宝箱均可得金币，起点房随时可回来特训
            </span>
            <span className="hidden font-mono text-[10px] text-[#e5c070] lg:inline">
              · Alt+Enter 全屏
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-btn shrink-0 !py-1 text-xs"
          >
            返回地牢 (ESC)
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
