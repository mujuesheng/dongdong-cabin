import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  RARITY_META,
  getFurryWeaponDef,
  type FurryClassId,
  type FurryWeaponId,
} from '../lib/furryWeapons';
import { computeActiveRelicSynergies, getRelicDef } from '../lib/dungeonRelics';
import {
  BINDING_MAP,
  resolveBindingRules,
  type DungeonBindingId,
} from '../lib/dungeonBindings';
import type { TalentKey } from './InstructorUpgradeModal';
import {
  compareRunWithHistory,
  computeDungeonRunGrade,
  formatClearDate,
  formatRunDuration,
  getDungeonBestRunStats,
  type DungeonClearRecord,
  type DungeonRunGradeTier,
} from '../lib/dungeonClearRecords';
import { soundEngine } from '../lib/sound';

const OS_EMOJI_RE = /[\p{Extended_Pictographic}\u2600-\u27BF\uFE0E\uFE0F\u200D]/gu;

function stripOsEmojis(text: string): string {
  return text.replace(OS_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

function getClassPixelIcon(classId: FurryClassId): PixelUiIconName {
  switch (classId) {
    case 'ranger':
      return 'bow';
    case 'mage':
      return 'wand';
    case 'summoner':
      return 'paw';
    case 'student':
      return 'book';
    case 'warrior':
    default:
      return 'sword';
  }
}

function getWeaponPixelIcon(
  weaponId: FurryWeaponId,
  fallbackClassId: FurryClassId
): PixelUiIconName {
  const def = getFurryWeaponDef(weaponId);
  if (def.weaponShape === 'bow') return 'bow';
  if (def.weaponShape === 'staff' || def.weaponShape === 'tome') return 'wand';
  return getClassPixelIcon(def.classId ?? fallbackClassId);
}

function getBindingPixelIcon(bindingId: DungeonBindingId): PixelUiIconName {
  switch (bindingId) {
    case 'nail':
      return 'sword';
    case 'shell':
      return 'heart';
    case 'noHeal':
      return 'warning';
    case 'soul':
      return 'sparkle';
    case 'noRelics':
      return 'lock';
    case 'radiant':
      return 'skull';
  }
}

const TALENT_META: Array<{ id: TalentKey; icon: PixelUiIconName; name: string }> = [
  { id: 'summonMastery', icon: 'star', name: '职业专精' },
  { id: 'weaponPower', icon: 'sword', name: '武器强化' },
  { id: 'critFocus', icon: 'bow', name: '致命专注' },
  { id: 'vitality', icon: 'heart', name: '强韧体魄' },
  { id: 'agility', icon: 'sparkle', name: '疾风身法' },
];

interface CertificateGradeBadge {
  grade: DungeonRunGradeTier;
  title: string;
  sublabel: string;
  accentHex: string;
  borderHex: string;
  bgHex: string;
  rimHex: string;
}

const GRADE_PALETTE: Record<
  DungeonRunGradeTier,
  { title: string; accentHex: string; borderHex: string; bgHex: string; rimHex: string }
> = {
  'S+': {
    title: '传奇无双',
    accentHex: '#fef08a',
    borderHex: '#f59e0b',
    bgHex: '#2f1910',
    rimHex: '#fbbf24',
  },
  S: {
    title: '疾风精锐',
    accentHex: '#7dd3fc',
    borderHex: '#0284c7',
    bgHex: '#0d2236',
    rimHex: '#38bdf8',
  },
  A: {
    title: '勇者凯旋',
    accentHex: '#6ee7b7',
    borderHex: '#10b981',
    bgHex: '#0c261f',
    rimHex: '#34d399',
  },
  B: {
    title: '秘境试炼',
    accentHex: '#e2e8f0',
    borderHex: '#64748b',
    bgHex: '#182130',
    rimHex: '#94a3b8',
  },
};

function formatCompactDuration(ms: number): string {
  return formatRunDuration(ms).replace(/\s+/g, '');
}

/**
 * Resolves the certificate wax seal styling from the canonical `computeDungeonRunGrade`
 * helper so the seal, history switcher, and Personal-Best comparison never diverge.
 */
function resolveCertificateGrade(record: DungeonClearRecord): CertificateGradeBadge {
  const computed = computeDungeonRunGrade(record);
  const palette = GRADE_PALETTE[computed.grade];
  return {
    grade: computed.grade,
    title: palette.title,
    sublabel: computed.reason,
    accentHex: palette.accentHex,
    borderHex: palette.borderHex,
    bgHex: palette.bgHex,
    rimHex: palette.rimHex,
  };
}

interface GradeCriteriaAxis {
  id: 'speed' | 'combo' | 'enemies' | 'rooms';
  label: string;
  icon: PixelUiIconName;
  valueText: string;
  targetHint: string;
  tier: DungeonRunGradeTier;
  pips: 1 | 2 | 3 | 4;
}

const GRADE_TIER_ORDER: Record<DungeonRunGradeTier, number> = {
  B: 1,
  A: 2,
  S: 3,
  'S+': 4,
};

/**
 * Breaks a cleared run down along the 4 core grading axes aligned with `computeDungeonRunGrade`
 * thresholds so players can immediately inspect how `S+ / S / A / B` was earned.
 */
function computeGradeCriteriaBreakdown(record: DungeonClearRecord): GradeCriteriaAxis[] {
  const elapsedMs =
    typeof record.elapsedMs === 'number' &&
    Number.isFinite(record.elapsedMs) &&
    record.elapsedMs > 0
      ? record.elapsedMs
      : Number.POSITIVE_INFINITY;
  const maxCombo =
    typeof record.maxCombo === 'number' && Number.isFinite(record.maxCombo)
      ? Math.max(0, Math.floor(record.maxCombo))
      : 0;
  const enemiesDefeated =
    typeof record.enemiesDefeated === 'number' && Number.isFinite(record.enemiesDefeated)
      ? Math.max(0, Math.floor(record.enemiesDefeated))
      : 0;
  const roomsCleared =
    typeof record.roomsCleared === 'number' && Number.isFinite(record.roomsCleared)
      ? Math.max(0, Math.floor(record.roomsCleared))
      : 0;

  const isUltraSpeed = elapsedMs <= 6 * 60 * 1000;

  let speedTier: DungeonRunGradeTier = 'B';
  let speedPips: 1 | 2 | 3 | 4 = 1;
  let speedHint = '>12分';
  if (isUltraSpeed && maxCombo >= 30) {
    speedTier = 'S+';
    speedPips = 4;
    speedHint = '<=6分+30连';
  } else if (elapsedMs <= 8 * 60 * 1000) {
    speedTier = 'S';
    speedPips = 3;
    speedHint = isUltraSpeed ? '<=6分(差30连)' : '<=8分';
  } else if (elapsedMs <= 12 * 60 * 1000) {
    speedTier = 'A';
    speedPips = 2;
    speedHint = '<=12分';
  }

  let comboTier: DungeonRunGradeTier = 'B';
  let comboPips: 1 | 2 | 3 | 4 = 1;
  let comboHint = '<15连';
  if (isUltraSpeed && maxCombo >= 30) {
    comboTier = 'S+';
    comboPips = 4;
    comboHint = '>=30连+<=6分';
  } else if (maxCombo >= 25 && enemiesDefeated >= 35) {
    comboTier = 'S';
    comboPips = 3;
    comboHint = '>=25连+35敌';
  } else if (maxCombo >= 15) {
    comboTier = 'A';
    comboPips = 2;
    comboHint = maxCombo >= 25 ? '>=25连(差35敌)' : '>=15连';
  }

  let enemiesTier: DungeonRunGradeTier = 'B';
  let enemiesPips: 1 | 2 | 3 | 4 = 1;
  let enemiesHint = '<40敌';
  if (enemiesDefeated >= 35 && maxCombo >= 25) {
    enemiesTier = 'S';
    enemiesPips = 3;
    enemiesHint = '>=35敌+25连';
  } else if (enemiesDefeated >= 40) {
    enemiesTier = 'A';
    enemiesPips = 2;
    enemiesHint = '>=40敌';
  }

  let roomsTier: DungeonRunGradeTier = 'B';
  let roomsPips: 1 | 2 | 3 | 4 = 1;
  let roomsHint = '<18房';
  if (roomsCleared >= 18) {
    roomsTier = 'A';
    roomsPips = 2;
    roomsHint = '>=18房';
  }

  return [
    {
      id: 'speed',
      label: '速通效率',
      icon: 'clock',
      valueText: Number.isFinite(elapsedMs) ? formatCompactDuration(elapsedMs) : '--',
      targetHint: speedHint,
      tier: speedTier,
      pips: speedPips,
    },
    {
      id: 'combo',
      label: '连击峰值',
      icon: 'star',
      valueText: `${maxCombo}连`,
      targetHint: comboHint,
      tier: comboTier,
      pips: comboPips,
    },
    {
      id: 'enemies',
      label: '讨伐敌数',
      icon: 'sword',
      valueText: `${enemiesDefeated}敌`,
      targetHint: enemiesHint,
      tier: enemiesTier,
      pips: enemiesPips,
    },
    {
      id: 'rooms',
      label: '房间探索',
      icon: 'compass',
      valueText: `${roomsCleared}房`,
      targetHint: roomsHint,
      tier: roomsTier,
      pips: roomsPips,
    },
  ];
}

function PixelHonorGradeStampSvg({
  badge,
  size = 24,
}: {
  badge: CertificateGradeBadge;
  size?: number;
}) {
  const renderLetter = (ox: number, oy: number, fill: string) => {
    switch (badge.grade) {
      case 'S+':
        return (
          <>
            <rect x={8 + ox} y={9 + oy} width="6" height="2" fill={fill} />
            <rect x={7 + ox} y={10 + oy} width="2" height="3" fill={fill} />
            <rect x={8 + ox} y={13 + oy} width="5" height="2" fill={fill} />
            <rect x={12 + ox} y={15 + oy} width="2" height="3" fill={fill} />
            <rect x={7 + ox} y={17 + oy} width="6" height="2" fill={fill} />
            <rect x={18 + ox} y={11 + oy} width="2" height="6" fill={fill} />
            <rect x={16 + ox} y={13 + oy} width="6" height="2" fill={fill} />
          </>
        );
      case 'S':
        return (
          <>
            <rect x={11 + ox} y={9 + oy} width="6" height="2" fill={fill} />
            <rect x={10 + ox} y={10 + oy} width="2" height="3" fill={fill} />
            <rect x={11 + ox} y={13 + oy} width="6" height="2" fill={fill} />
            <rect x={16 + ox} y={15 + oy} width="2" height="3" fill={fill} />
            <rect x={10 + ox} y={17 + oy} width="7" height="2" fill={fill} />
          </>
        );
      case 'A':
        return (
          <>
            <rect x={12 + ox} y={9 + oy} width="4" height="2" fill={fill} />
            <rect x={10 + ox} y={11 + oy} width="2" height="8" fill={fill} />
            <rect x={16 + ox} y={11 + oy} width="2" height="8" fill={fill} />
            <rect x={12 + ox} y={14 + oy} width="4" height="2" fill={fill} />
          </>
        );
      case 'B':
      default:
        return (
          <>
            <rect x={10 + ox} y={9 + oy} width="2" height="10" fill={fill} />
            <rect x={12 + ox} y={9 + oy} width="5" height="2" fill={fill} />
            <rect x={12 + ox} y={13 + oy} width="5" height="2" fill={fill} />
            <rect x={12 + ox} y={17 + oy} width="5" height="2" fill={fill} />
            <rect x={16 + ox} y={10 + oy} width="2" height="3" fill={fill} />
            <rect x={16 + ox} y={15 + oy} width="2" height="3" fill={fill} />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none inline-block shrink-0"
    >
      {/* Stepped octagonal dark ink silhouette */}
      <rect x="6" y="1" width="16" height="26" fill="#140c1c" />
      <rect x="3" y="3" width="22" height="22" fill="#140c1c" />
      <rect x="1" y="6" width="26" height="16" fill="#140c1c" />
      {/* Metallic enamel seal rim */}
      <rect x="7" y="2" width="14" height="24" fill={badge.borderHex} />
      <rect x="4" y="4" width="20" height="20" fill={badge.borderHex} />
      <rect x="2" y="7" width="24" height="14" fill={badge.borderHex} />
      {/* Top-left pixel bevel highlight */}
      <rect x="7" y="3" width="14" height="1" fill={badge.accentHex} />
      <rect x="4" y="5" width="3" height="1" fill={badge.accentHex} />
      <rect x="3" y="7" width="1" height="12" fill={badge.accentHex} />
      {/* Dark inner wax/enamel face */}
      <rect x="7" y="5" width="14" height="18" fill={badge.bgHex} />
      <rect x="5" y="7" width="18" height="14" fill={badge.bgHex} />
      {/* 4 corner pixel rivets */}
      <rect x="6" y="6" width="2" height="2" fill={badge.rimHex} />
      <rect x="20" y="6" width="2" height="2" fill={badge.rimHex} />
      <rect x="6" y="20" width="2" height="2" fill={badge.rimHex} />
      <rect x="20" y="20" width="2" height="2" fill={badge.rimHex} />
      {/* Top crest glint for S+ */}
      {badge.grade === 'S+' && (
        <>
          <rect x="11" y="3" width="1" height="2" fill="#fef08a" />
          <rect x="13" y="2" width="2" height="3" fill="#ffffff" />
          <rect x="16" y="3" width="1" height="2" fill="#fef08a" />
        </>
      )}
      {/* 1px dark drop shadow + crisp pixel-grid grade monogram */}
      {renderLetter(1, 1, '#140c1c')}
      {renderLetter(0, 0, badge.accentHex)}
    </svg>
  );
}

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

const SEMANTIC_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal';

function getEffectiveDialogZIndex(el: HTMLElement): number {
  let maxZ = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const zStr = window.getComputedStyle(cur).zIndex;
    if (zStr && zStr !== 'auto') {
      const parsed = Number.parseInt(zStr, 10);
      if (Number.isFinite(parsed) && parsed > maxZ) {
        maxZ = parsed;
      }
    }
    cur = cur.parentElement;
  }
  return maxZ;
}

function isTopmostDialog(rootEl: HTMLElement | null): boolean {
  if (!rootEl || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const selfDialog = rootEl.closest<HTMLElement>(SEMANTIC_DIALOG_SELECTOR) ?? rootEl;
  const rawDialogs = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR));
  const seen = new Set<HTMLElement>();
  const dialogs: HTMLElement[] = [];
  for (const el of rawDialogs) {
    const canonical = el.closest<HTMLElement>(SEMANTIC_DIALOG_SELECTOR) ?? el;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      dialogs.push(canonical);
    }
  }
  if (dialogs.length <= 1) return true;
  let topDialog: HTMLElement | null = null;
  let topZ = -Infinity;
  for (const dlg of dialogs) {
    if (
      !dlg.isConnected ||
      dlg.hidden ||
      dlg.getAttribute('aria-hidden') === 'true' ||
      Boolean(dlg.closest('[aria-hidden="true"], [hidden], [inert]')) ||
      dlg.getClientRects().length === 0
    ) {
      continue;
    }
    const style = window.getComputedStyle(dlg);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse' ||
      Number.parseFloat(style.opacity || '1') <= 0.01
    ) {
      continue;
    }
    const rect = dlg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const z = getEffectiveDialogZIndex(dlg);
    if (z >= topZ) {
      topZ = z;
      topDialog = dlg;
    }
  }
  return !topDialog || topDialog === selfDialog;
}

export function DungeonVictoryCertificateModal({
  currentRecord,
  allRecords,
  isFreshVictory = false,
  onQuickReplay,
  onReturnToCabin,
  onClose,
}: DungeonVictoryCertificateModalProps) {
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<string>(currentRecord.id);
  const [classFilter, setClassFilter] = useState<FurryClassId | 'all'>('all');

  useEffect(() => {
    setSelectedId(currentRecord.id);
    setClassFilter('all');
  }, [currentRecord.id]);

  const records = useMemo(() => {
    const exists = allRecords.some((r) => r.id === currentRecord.id);
    return exists ? allRecords : [currentRecord, ...allRecords];
  }, [allRecords, currentRecord]);

  const clearedClassOptions = useMemo(() => {
    const map = new Map<
      FurryClassId,
      {
        classId: FurryClassId;
        className: string;
        count: number;
        bestGrade: DungeonRunGradeTier;
      }
    >();
    for (const rec of records) {
      const cleanName = stripOsEmojis(rec.className) || rec.className;
      const recGrade = computeDungeonRunGrade(rec).grade;
      const existing = map.get(rec.classId);
      if (!existing) {
        map.set(rec.classId, {
          classId: rec.classId,
          className: cleanName,
          count: 1,
          bestGrade: recGrade,
        });
      } else {
        existing.count += 1;
        if (GRADE_TIER_ORDER[recGrade] > GRADE_TIER_ORDER[existing.bestGrade]) {
          existing.bestGrade = recGrade;
        }
      }
    }
    return Array.from(map.values());
  }, [records]);

  const effectiveClassFilter: FurryClassId | 'all' = useMemo(() => {
    if (classFilter === 'all') return 'all';
    return clearedClassOptions.some((opt) => opt.classId === classFilter)
      ? classFilter
      : 'all';
  }, [classFilter, clearedClassOptions]);

  const filteredRecords = useMemo(() => {
    if (effectiveClassFilter === 'all') return records;
    return records.filter((r) => r.classId === effectiveClassFilter);
  }, [records, effectiveClassFilter]);

  const fastestFilteredId = useMemo(() => {
    if (filteredRecords.length <= 1) return null;
    let bestId: string | null = null;
    let bestMs = Number.POSITIVE_INFINITY;
    for (const rec of filteredRecords) {
      if (
        typeof rec.elapsedMs === 'number' &&
        Number.isFinite(rec.elapsedMs) &&
        rec.elapsedMs > 0 &&
        rec.elapsedMs < bestMs
      ) {
        bestMs = rec.elapsedMs;
        bestId = rec.id;
      }
    }
    return bestId;
  }, [filteredRecords]);

  const handleSelectClassFilter = (nextFilter: FurryClassId | 'all') => {
    soundEngine.playClick();
    setClassFilter(nextFilter);
    if (nextFilter === 'all') return;
    const matching = records.filter((r) => r.classId === nextFilter);
    if (matching.length > 0 && !matching.some((r) => r.id === selectedId)) {
      setSelectedId(matching[0].id);
    }
  };

  const activeRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? currentRecord,
    [records, selectedId, currentRecord]
  );

  const classClearInfo = useMemo(() => {
    const sameClass = records
      .filter((r) => r.classId === activeRecord.classId)
      .slice()
      .sort((a, b) => {
        if (a.runNumber !== b.runNumber) return a.runNumber - b.runNumber;
        return a.clearedAt - b.clearedAt;
      });
    const idx = sameClass.findIndex((r) => r.id === activeRecord.id);
    const ordinal = idx >= 0 ? idx + 1 : Math.max(1, sameClass.length);
    return {
      ordinal,
      total: Math.max(1, sameClass.length),
    };
  }, [records, activeRecord]);

  const gradeCriteriaAxes = useMemo(
    () => computeGradeCriteriaBreakdown(activeRecord),
    [activeRecord]
  );

  const allTimeBest = useMemo(() => getDungeonBestRunStats(records), [records]);

  const runComparison = useMemo(
    () => compareRunWithHistory(activeRecord, records),
    [activeRecord, records]
  );

  const speedDeltaSec = useMemo(() => {
    if (
      !runComparison.isNewSpeedRecord ||
      runComparison.previousBestElapsedMs === null ||
      !(activeRecord.elapsedMs > 0)
    ) {
      return null;
    }
    const diffMs = runComparison.previousBestElapsedMs - activeRecord.elapsedMs;
    if (diffMs <= 0) return null;
    return Math.max(1, Math.round(diffMs / 1000));
  }, [runComparison, activeRecord.elapsedMs]);

  const hasNewHonorRecord =
    runComparison.isNewSpeedRecord ||
    runComparison.isNewBestGrade ||
    runComparison.isNewComboRecord;

  const activeTalentEntries = useMemo(() => {
    return TALENT_META.map((def) => ({
      def,
      level: activeRecord.talents?.[def.id] ?? 0,
    })).filter((entry) => entry.level > 0);
  }, [activeRecord]);

  const activeSynergies = useMemo(
    () => computeActiveRelicSynergies(activeRecord.relicIds).filter((s) => s.activeTier > 0),
    [activeRecord.relicIds]
  );

  const bindingRules = useMemo(
    () =>
      activeRecord.bindings && activeRecord.bindings.length > 0
        ? resolveBindingRules(activeRecord.bindings)
        : null,
    [activeRecord.bindings]
  );

  const activeGrade = useMemo(
    () => resolveCertificateGrade(activeRecord),
    [activeRecord]
  );

  // Fullscreen-first Escape handling: exits fullscreen before dismissing the certificate
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (e.key !== 'Escape') return;
      if (!isTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      soundEngine.playClick();
      if (!isFreshVictory && onClose) onClose();
      else if (onReturnToCabin) onReturnToCabin();
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isFreshVictory, onClose, onReturnToCabin]);

  const activeClassIcon = getClassPixelIcon(activeRecord.classId);
  const activeClassName = stripOsEmojis(activeRecord.className) || activeRecord.className;
  const isCurrentFresh = isFreshVictory && activeRecord.id === currentRecord.id;

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="dungeon"
      role="dialog"
      aria-modal="true"
      aria-label="地牢通关证书"
      className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center bg-[#06050c]/86"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div ref={modalRef} className="px-modal max-h-full w-full max-w-4xl">
        {/* Compact Single-Line Golden Triumph Header (zero <p> subtitle) */}
        <div className="px-modal-head flex-nowrap gap-2 px-3.5 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_0_0_1px_var(--px-accent)]">
              <PixelUiIcon name="trophy" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              {isCurrentFresh ? '星穹荣耀登顶 · 通关证书' : '地牢荣耀殿堂 · 通关记录'}
            </h2>
            <span className="px-plate hidden shrink-0 font-mono text-[10px] tabular-nums sm:inline-flex">
              第 {activeRecord.runNumber} 次
            </span>
            <span className="hidden shrink-0 items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--px-fg)] sm:inline-flex">
              <PixelUiIcon name={activeClassIcon} size={11} />
              <span>{activeClassName}</span>
            </span>
            <span className="hidden shrink-0 items-center gap-1 font-mono text-[10px] font-bold tabular-nums text-sky-300 md:inline-flex">
              <PixelUiIcon name="clock" size={11} />
              <span>{formatRunDuration(activeRecord.elapsedMs)}</span>
            </span>
            {activeRecord.clearedAt > 0 && (
              <span className="hidden shrink-0 font-mono text-[10px] font-bold tabular-nums text-[var(--px-muted)] lg:inline">
                {formatClearDate(activeRecord.clearedAt)}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Compact Handcrafted Pixel Honor Grade Stamp Seal in Header */}
            <div
              title={`本局荣誉评级：${activeGrade.grade} · ${activeGrade.title}（${activeGrade.sublabel}）`}
              style={{
                borderColor: activeGrade.borderHex,
                backgroundColor: activeGrade.bgHex,
                boxShadow: `inset 0 0 0 1px ${activeGrade.rimHex}`,
              }}
              className="inline-flex shrink-0 items-center gap-1.5 border-2 px-2 py-0.5"
            >
              <PixelHonorGradeStampSvg badge={activeGrade} size={20} />
              <div className="leading-none">
                <div
                  style={{ color: activeGrade.accentHex }}
                  className="font-mono text-[11px] font-black tracking-wider"
                >
                  {activeGrade.grade}
                  <span className="hidden sm:inline"> 印记</span>
                </div>
                <div className="hidden text-[11px] font-black text-[var(--px-fg)]/85 sm:block">
                  {activeGrade.title}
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
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Zero-Scroll 1280x610 Certificate Body & Celebratory Fullscreen Showcase */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2 sm:px-4 [[data-px-fullscreen=true]_&]:px-8 [[data-px-fullscreen=true]_&]:py-5">
          <div className="space-y-1.5 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:flex [[data-px-fullscreen=true]_&]:min-h-full [[data-px-fullscreen=true]_&]:max-w-5xl [[data-px-fullscreen=true]_&]:flex-col [[data-px-fullscreen=true]_&]:justify-center [[data-px-fullscreen=true]_&]:space-y-3">
            {/* Fullscreen-Only Royal Celebratory Crest Banner */}
            <div className="hidden flex-wrap items-center justify-between gap-2 border-2 border-amber-400/80 bg-[#1a1228] px-3 py-2 shadow-[inset_0_0_0_2px_rgba(251,191,36,0.22)] sm:px-5 sm:py-3 [[data-px-fullscreen=true]_&]:flex">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-amber-300 bg-[#2a1d3d]">
                  <PixelUiIcon name="trophy" size={28} />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-lg font-black tracking-wider text-amber-200">
                    <PixelUiIcon name="sparkle" size={16} />
                    <span>
                      {isCurrentFresh ? '星穹试炼全破 · 荣耀刻碑认证' : '深渊编年史 · 殿堂通关勋章'}
                    </span>
                    <PixelUiIcon name="sparkle" size={16} />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs font-bold text-[var(--px-muted)]">
                    <span className="inline-flex items-center gap-1 text-amber-100">
                      <PixelUiIcon name={activeClassIcon} size={13} />
                      {activeClassName}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums text-sky-300">
                      第 {activeRecord.runNumber} 次登顶 ({formatRunDuration(activeRecord.elapsedMs)})
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums text-amber-200">
                      本职业第 {classClearInfo.ordinal} 次通关
                    </span>
                    {activeRecord.clearedAt > 0 && (
                      <>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {formatClearDate(activeRecord.clearedAt)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {activeSynergies.length > 0 && (
                  <span className="px-plate border-violet-400/70 px-2.5 py-1 text-xs tabular-nums text-violet-200">
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>{activeSynergies.length} 组套装羁绊</span>
                  </span>
                )}
                <span className="px-plate border-amber-400 px-2.5 py-1 text-xs text-amber-200">
                  <PixelUiIcon name="crown" size={12} />
                  <span>3-6 星穹荣耀</span>
                </span>
                <div
                  style={{
                    borderColor: activeGrade.borderHex,
                    backgroundColor: activeGrade.bgHex,
                    boxShadow: `inset 0 0 0 2px ${activeGrade.rimHex}`,
                  }}
                  className="inline-flex items-center gap-2 border-2 px-3 py-1"
                >
                  <PixelHonorGradeStampSvg badge={activeGrade} size={32} />
                  <div className="leading-tight">
                    <div
                      style={{ color: activeGrade.accentHex }}
                      className="font-mono text-sm font-black tracking-wider"
                    >
                      评级 {activeGrade.grade}
                    </div>
                    <div className="text-[10px] font-black text-[var(--px-fg)]">
                      {activeGrade.title}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* History Class Filter Pills & Filtered Record Switcher */}
            {records.length > 1 && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="shrink-0 text-[10px] font-black text-[var(--px-muted)]">
                    职业筛选：
                  </span>
                  <button
                    type="button"
                    data-active={effectiveClassFilter === 'all' ? 'true' : undefined}
                    onClick={() => handleSelectClassFilter('all')}
                    className={`px-btn shrink-0 px-2 py-0.5 text-[10px] ${
                      effectiveClassFilter === 'all' ? 'px-btn-accent' : ''
                    }`}
                  >
                    <span>全部职业</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-85">
                      {records.length}
                    </span>
                  </button>
                  {clearedClassOptions.map((opt) => {
                    const active = effectiveClassFilter === opt.classId;
                    return (
                      <button
                        key={opt.classId}
                        type="button"
                        data-active={active ? 'true' : undefined}
                        title={`${opt.className} · 累计通关 ${opt.count} 次 · 最高评级 ${opt.bestGrade}`}
                        onClick={() => handleSelectClassFilter(opt.classId)}
                        className={`px-btn shrink-0 px-2 py-0.5 text-[10px] ${
                          active ? 'px-btn-accent' : ''
                        }`}
                      >
                        <PixelUiIcon name={getClassPixelIcon(opt.classId)} size={11} />
                        <span>{opt.className}</span>
                        <span className="font-mono text-[11px] tabular-nums opacity-85">
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <span className="shrink-0 text-[10px] font-black text-[var(--px-muted)]">
                    历史通关：
                  </span>
                  {filteredRecords.slice(0, 12).map((rec) => {
                    const active = rec.id === activeRecord.id;
                    const recGrade = resolveCertificateGrade(rec);
                    const isFastestInView = rec.id === fastestFilteredId;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        data-active={active ? 'true' : undefined}
                        title={
                          isFastestInView
                            ? `#${rec.runNumber} 当前筛选最快通关 · 评级 ${recGrade.grade}`
                            : `#${rec.runNumber} · 评级 ${recGrade.grade}`
                        }
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedId(rec.id);
                        }}
                        className={`px-btn shrink-0 px-2 py-0.5 text-[11px] ${
                          active ? 'px-btn-accent' : ''
                        }`}
                      >
                        {isFastestInView && <PixelUiIcon name="crown" size={10} />}
                        <span className="font-mono tabular-nums">#{rec.runNumber}</span>
                        <PixelUiIcon name={getClassPixelIcon(rec.classId)} size={12} />
                        <span
                          style={{ color: active ? undefined : recGrade.accentHex }}
                          className="font-mono text-[11px] font-black"
                        >
                          {recGrade.grade}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums opacity-85">
                          {formatRunDuration(rec.elapsedMs)}
                        </span>
                      </button>
                    );
                  })}
                  {filteredRecords.length > 12 && (
                    <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-[var(--px-muted)]">
                      +{filteredRecords.length - 12}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Compact Gleaming Personal-Best Comparison Strip (历史荣誉对比) */}
            <div
              className={`border-2 px-2.5 py-1.5 [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2 ${
                hasNewHonorRecord
                  ? 'border-amber-300 bg-gradient-to-r from-[#2c1c0f] via-[#241630] to-[#1a1228] shadow-[inset_0_0_0_1px_rgba(253,224,71,0.38)]'
                  : 'border-amber-500/60 bg-[#181124] shadow-[inset_0_0_0_1px_rgba(245,158,11,0.18)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-black tracking-wide text-amber-200 [[data-px-fullscreen=true]_&]:text-xs">
                    <PixelUiIcon name="crown" size={12} />
                    <span>历史荣誉对比</span>
                  </span>
                  <span
                    title={`${activeClassName} 累计通关 ${classClearInfo.total} 次`}
                    className="inline-flex shrink-0 items-center gap-1 border border-amber-400/75 bg-[#251836] px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums text-amber-100"
                  >
                    <PixelUiIcon name={activeClassIcon} size={11} />
                    <span>本职业第 {classClearInfo.ordinal} 次通关</span>
                  </span>
                  {runComparison.isNewSpeedRecord && (
                    <span className="inline-flex shrink-0 items-center gap-1 border-2 border-amber-300 bg-[#3a220d] px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums text-amber-200 shadow-[inset_0_0_0_1px_rgba(254,240,138,0.35)]">
                      <PixelUiIcon name="star" size={10} />
                      <span>新速通纪录!</span>
                      {speedDeltaSec !== null && (
                        <span className="text-emerald-300">-{speedDeltaSec}s</span>
                      )}
                    </span>
                  )}
                  {runComparison.isNewBestGrade && (
                    <span className="inline-flex shrink-0 items-center gap-1 border-2 border-sky-300 bg-[#0f2940] px-1.5 py-0.5 text-[10px] font-black text-sky-200 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.35)]">
                      <PixelUiIcon name="star" size={10} />
                      <span>历史最高评级!</span>
                    </span>
                  )}
                  {runComparison.isNewComboRecord && (
                    <span className="inline-flex shrink-0 items-center gap-1 border-2 border-fuchsia-300 bg-[#2e1238] px-1.5 py-0.5 text-[10px] font-black text-fuchsia-200">
                      <PixelUiIcon name="star" size={10} />
                      <span>新连击纪录!</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold tabular-nums text-[var(--px-fg)] [[data-px-fullscreen=true]_&]:text-[11px]">
                  <span>
                    累计通关{' '}
                    <strong className="font-black text-amber-200">{allTimeBest.totalClears}</strong>{' '}
                    次
                  </span>
                  <span className="text-[var(--px-muted)]">·</span>
                  <span>
                    历史最快{' '}
                    <strong className="font-black text-sky-300">
                      {allTimeBest.bestElapsedMs !== null
                        ? formatCompactDuration(allTimeBest.bestElapsedMs)
                        : '--'}
                    </strong>
                  </span>
                  <span className="text-[var(--px-muted)]">·</span>
                  <span>
                    最高评级{' '}
                    <strong
                      style={{
                        color: allTimeBest.bestGrade
                          ? GRADE_PALETTE[allTimeBest.bestGrade].accentHex
                          : undefined,
                      }}
                      className="font-black"
                    >
                      {allTimeBest.bestGrade ?? '--'}
                    </strong>
                  </span>
                  {allTimeBest.radiantClears > 0 && (
                    <>
                      <span className="text-[var(--px-muted)]">·</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-300">
                        <PixelUiIcon name="sparkle" size={10} />
                        <span>辐辉 {allTimeBest.radiantClears}次</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Godhome Bindings Honor Seal Strip */}
            {bindingRules && (
              <div
                className={`px-card px-2.5 py-1.5 ${
                  bindingRules.isMasteryGlow
                    ? '!border-amber-300 bg-[#2d1a1c]'
                    : '!border-amber-500/70 bg-[#1a1226]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-200">
                    <PixelUiIcon
                      name={bindingRules.isMasteryGlow ? 'sparkle' : 'lock'}
                      size={12}
                    />
                    <span>
                      {bindingRules.isMasteryGlow ? '辐辉神居全锁印记' : '深渊束缚通关印记'}
                    </span>
                    <span className="ml-1 font-mono text-[10px] tabular-nums text-amber-300">
                      ({bindingRules.count} 锁 · 蜜罐币 ×{bindingRules.honeyMult.toFixed(2)})
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {bindingRules.active.map((bid) => {
                      const def = BINDING_MAP[bid];
                      return (
                        <span
                          key={bid}
                          style={{ borderColor: def.accentHex }}
                          className="inline-flex items-center gap-1 border-2 bg-[#0e0a16] px-1.5 py-0.5 text-[10px] font-black text-white"
                        >
                          <PixelUiIcon name={getBindingPixelIcon(bid)} size={11} />
                          <span>{stripOsEmojis(def.name) || def.name}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Core Run Stats & Honor Grade Stamp Strip (6 Columns — Single Compact Zero-Scroll Row) */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-6 [[data-px-fullscreen=true]_&]:gap-2.5">
              <div
                style={{
                  borderColor: activeGrade.borderHex,
                  backgroundColor: activeGrade.bgHex,
                  boxShadow: `inset 0 0 0 1px ${activeGrade.rimHex}`,
                }}
                className="col-span-2 flex items-center justify-center gap-2 border-2 px-2 py-1 sm:col-span-1 [[data-px-fullscreen=true]_&]:py-2"
              >
                <PixelHonorGradeStampSvg badge={activeGrade} size={28} />
                <div className="min-w-0 text-left leading-tight">
                  <div className="text-[11px] font-bold text-[var(--px-muted)]">荣誉勋章</div>
                  <div
                    style={{ color: activeGrade.accentHex }}
                    className="font-mono text-sm font-black tracking-wide [[data-px-fullscreen=true]_&]:text-base"
                  >
                    {activeGrade.grade}
                  </div>
                  <div className="truncate text-[11px] font-black text-[var(--px-fg)]">
                    {activeGrade.title}
                  </div>
                </div>
              </div>
              <div className="px-card px-2 py-1.5 text-center [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-sky-300">
                  <PixelUiIcon name="clock" size={11} />
                  通关用时
                </div>
                <div className="mt-0.5 font-mono text-sm font-black tabular-nums text-[var(--px-head-fg)] [[data-px-fullscreen=true]_&]:text-base">
                  {formatRunDuration(activeRecord.elapsedMs)}
                </div>
              </div>
              <div className="px-card px-2 py-1.5 text-center [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-rose-300">
                  <PixelUiIcon name="sword" size={11} />
                  击败敌人
                </div>
                <div className="mt-0.5 font-mono text-sm font-black tabular-nums text-[var(--px-head-fg)] [[data-px-fullscreen=true]_&]:text-base">
                  {activeRecord.enemiesDefeated}
                </div>
              </div>
              <div className="px-card px-2 py-1.5 text-center [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300">
                  <PixelUiIcon name="coin" size={11} />
                  结余金币
                </div>
                <div className="mt-0.5 font-mono text-sm font-black tabular-nums text-amber-200 [[data-px-fullscreen=true]_&]:text-base">
                  {activeRecord.goldCollected}G
                </div>
              </div>
              <div className="px-card px-2 py-1.5 text-center [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-300">
                  <PixelUiIcon name="chest" size={11} />
                  开启宝箱
                </div>
                <div className="mt-0.5 font-mono text-sm font-black tabular-nums text-[var(--px-head-fg)] [[data-px-fullscreen=true]_&]:text-base">
                  {activeRecord.chestsOpened}
                </div>
              </div>
              <div className="px-card px-2 py-1.5 text-center [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-fuchsia-300">
                  <PixelUiIcon name="star" size={11} />
                  最高连击
                </div>
                <div className="mt-0.5 font-mono text-sm font-black tabular-nums text-[var(--px-head-fg)] [[data-px-fullscreen=true]_&]:text-base">
                  {activeRecord.maxCombo}
                </div>
              </div>
            </div>

            {/* Compact Grade Criteria Breakdown Bar (评级评分拆解条) */}
            <div className="px-card px-2.5 py-1.5 [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] [[data-px-fullscreen=true]_&]:text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="inline-flex shrink-0 items-center gap-1 font-black text-amber-200">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>评级评分拆解</span>
                  </span>
                  <span className="text-[var(--px-muted)]">·</span>
                  <span className="truncate font-bold text-[var(--px-fg)]/85">
                    {activeGrade.sublabel}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {bindingRules && (
                    <span className="inline-flex items-center gap-1 border border-amber-400/70 bg-[#2b1912] px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums text-amber-200">
                      <PixelUiIcon
                        name={bindingRules.isRadiant ? 'skull' : 'lock'}
                        size={10}
                      />
                      <span>
                        {bindingRules.isRadiant
                          ? '辐辉直达 S+'
                          : `束缚加权 +${bindingRules.count}锁`}
                      </span>
                    </span>
                  )}
                  <span
                    style={{
                      borderColor: activeGrade.borderHex,
                      backgroundColor: activeGrade.bgHex,
                      color: activeGrade.accentHex,
                    }}
                    className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[11px] font-black tracking-wide"
                  >
                    <span>总评 {activeGrade.grade}</span>
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-2">
                {gradeCriteriaAxes.map((axis) => {
                  const axisPalette = GRADE_PALETTE[axis.tier];
                  return (
                    <div
                      key={axis.id}
                      title={`${axis.label}：${axis.valueText}（档位 ${axis.tier} · ${axis.targetHint}）`}
                      className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1"
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="inline-flex min-w-0 items-center gap-1 font-bold text-[var(--px-fg)]">
                          <PixelUiIcon name={axis.icon} size={11} />
                          <span className="truncate">{axis.label}</span>
                        </span>
                        <span className="shrink-0 font-mono font-black tabular-nums text-[var(--px-head-fg)]">
                          {axis.valueText}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1.5">
                        <div
                          className="flex flex-1 items-center gap-0.5"
                          aria-label={`${axis.label} ${axis.pips}/4 格`}
                        >
                          {[1, 2, 3, 4].map((pip) => {
                            const filled = pip <= axis.pips;
                            return (
                              <span
                                key={pip}
                                style={
                                  filled
                                    ? {
                                        backgroundColor: axisPalette.rimHex,
                                        borderColor: axisPalette.accentHex,
                                      }
                                    : undefined
                                }
                                className={`h-1.5 flex-1 border ${
                                  filled
                                    ? ''
                                    : 'border-[#2f2546] bg-[#0e0a18]'
                                }`}
                              />
                            );
                          })}
                        </div>
                        <span
                          style={{
                            color: axisPalette.accentHex,
                            borderColor: axisPalette.borderHex,
                            backgroundColor: axisPalette.bgHex,
                          }}
                          className="shrink-0 border px-1 font-mono text-[11px] font-black leading-tight"
                        >
                          {axis.tier}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Conquered Biome Journey */}
            {activeRecord.biomes && activeRecord.biomes.length > 0 && (
              <div className="px-card flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2 [[data-px-fullscreen=true]_&]:text-xs">
                <PixelUiIcon name="crown" size={13} />
                <span className="text-[var(--px-muted)]">征服路线：</span>
                {activeRecord.biomes.map((b, i) => (
                  <span key={`${b}-${i}`} className="inline-flex items-center gap-1">
                    <span className="px-plate text-[10px] tabular-nums">
                      {i + 1}阶 · {stripOsEmojis(b) || b}
                    </span>
                    {i < activeRecord.biomes.length - 1 && (
                      <span className="text-[var(--px-muted)]">→</span>
                    )}
                  </span>
                ))}
                <span className="text-[var(--px-muted)]">→</span>
                <span className="px-plate border-amber-400 text-[10px] text-amber-200">
                  <PixelUiIcon name="trophy" size={11} />
                  <span>3-6 星穹荣耀殿堂</span>
                </span>
              </div>
            )}

            {/* Carried Weapons Showcase (Compact 4-Col Grid — Zero Emoji Leaks) */}
            <div className="px-card px-2.5 py-2 [[data-px-fullscreen=true]_&]:p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-black text-amber-200 [[data-px-fullscreen=true]_&]:text-xs">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <PixelUiIcon name="sword" size={13} />
                  通关携带武器 ({activeRecord.weapons.length})
                </span>
                <span className="text-[10px] font-bold text-[var(--px-muted)]">已载入编年史</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-2">
                {activeRecord.weapons.map((w, idx) => {
                  const rMeta = RARITY_META[w.rarity] ?? RARITY_META.common;
                  const cleanName = stripOsEmojis(w.name) || w.name;
                  return (
                    <div
                      key={`${w.id}-${idx}`}
                      style={{ borderColor: rMeta.hex }}
                      className="flex items-center gap-2 border-2 bg-[var(--px-badge-bg)] px-2 py-1 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5"
                    >
                      <div
                        style={{ borderColor: rMeta.hex }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center border bg-[#0e0a16]"
                      >
                        <PixelUiIcon
                          name={getWeaponPixelIcon(w.id, activeRecord.classId)}
                          size={14}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-black text-[var(--px-head-fg)]">
                          {cleanName}
                          {w.upgradeLv > 0 && (
                            <span className="ml-1 font-mono tabular-nums text-amber-300">
                              +{w.upgradeLv}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-black" style={{ color: rMeta.hex }}>
                          {rMeta.label}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Talents & Active Synergy + Relics Grid */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 [[data-px-fullscreen=true]_&]:gap-3">
              {/* Talents */}
              <div className="px-card px-2.5 py-2 sm:col-span-5 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black tabular-nums text-sky-200 [[data-px-fullscreen=true]_&]:text-xs">
                  <PixelUiIcon name="shield" size={13} />
                  教官天赋 ({activeTalentEntries.length})
                </div>
                {activeTalentEntries.length === 0 ? (
                  <div className="text-[11px] text-[var(--px-muted)]">
                    本局未强化额外天赋（硬核纯操作通关）
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {activeTalentEntries.map(({ def, level }) => (
                      <span key={def.id} className="px-plate text-[10px] text-sky-200">
                        <PixelUiIcon name={def.icon} size={11} />
                        <span>{def.name}</span>
                        <span className="font-mono tabular-nums text-amber-300">Lv.{level}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Synergy Badges & Relics */}
              <div className="px-card px-2.5 py-2 sm:col-span-7 [[data-px-fullscreen=true]_&]:p-3">
                <div className="mb-1.5 flex items-center justify-between gap-1.5 text-[11px] font-black text-violet-200 [[data-px-fullscreen=true]_&]:text-xs">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <PixelUiIcon name="sparkle" size={13} />
                    羁绊圣物 ({activeRecord.relicIds.length})
                  </span>
                  {activeSynergies.length > 0 && (
                    <span className="font-mono text-[10px] font-bold tabular-nums text-amber-300">
                      已激活 {activeSynergies.length} 组羁绊
                    </span>
                  )}
                </div>
                {activeRecord.relicIds.length === 0 ? (
                  <div className="text-[11px] text-[var(--px-muted)]">本局未拾取圣物</div>
                ) : (
                  <div className="space-y-1.5">
                    {activeSynergies.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {activeSynergies.map((syn) => (
                          <span
                            key={syn.id}
                            title={stripOsEmojis(syn.activeDesc) || syn.activeDesc}
                            style={{
                              backgroundColor: syn.meta.badgeBg,
                              borderColor: syn.meta.badgeBorder,
                              color: syn.meta.badgeText,
                            }}
                            className="inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black tabular-nums"
                          >
                            <PixelUiIcon name="sparkle" size={10} />
                            <span>
                              {stripOsEmojis(syn.meta.name) || syn.meta.name} {syn.activeTier}件
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {activeRecord.relicIds.map((rid, idx) => {
                        const r = getRelicDef(rid);
                        if (!r) return null;
                        return (
                          <span
                            key={`${rid}-${idx}`}
                            title={stripOsEmojis(r.desc) || r.desc}
                            className="px-plate text-[10px] text-violet-200"
                          >
                            <span>{stripOsEmojis(r.name) || r.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Primary CTA */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3.5 py-2 sm:px-4 [[data-px-fullscreen=true]_&]:px-8 [[data-px-fullscreen=true]_&]:py-3">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tabular-nums text-amber-200/90">
            <PixelUiIcon name="trophy" size={14} />
            <span>
              累计通关{' '}
              {Math.max(
                records.length,
                records.reduce((m, r) => Math.max(m, r.runNumber || 0), 0)
              )}{' '}
              次 · 已永久刻碑
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onQuickReplay && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSecretUnlock();
                  onQuickReplay();
                }}
                className="px-btn px-btn-accent px-3.5 py-1.5 text-xs [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-2"
              >
                <PixelUiIcon name="play" size={13} />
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
                className="px-btn px-3 py-1.5 text-xs"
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
                className={`px-btn px-3.5 py-1.5 text-xs [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-2 ${
                  onQuickReplay ? '' : 'px-btn-accent'
                }`}
              >
                <PixelUiIcon name="door" size={14} />
                <span>{EDITION.isPureGame ? '返回福瑞小镇' : '返回东东的小屋'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
