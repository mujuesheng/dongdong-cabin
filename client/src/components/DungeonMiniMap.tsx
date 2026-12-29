import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, Maximize2, X } from 'lucide-react';
import type { FloorMap, RoguelikeRoomDef } from '../lib/roguelikeDungeon';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon } from './PixelUiIcons';

interface DungeonMiniMapProps {
  floorMap: FloorMap;
  currentRoomId: string;
  visitedIds: string[];
  openedChestIds: string[];
  usedEventIds: string[];
  roomsWithUnopenedChest?: string[];
  expanded: boolean;
  onToggleExpand: () => void;
  onFastTravel: (room: RoguelikeRoomDef) => void;
}

type SemanticRoomType =
  | 'start'
  | 'combat'
  | 'elite'
  | 'treasure'
  | 'relic'
  | 'shop'
  | 'rest'
  | 'event'
  | 'secret'
  | 'portal'
  | 'boss';

interface RoomStyleMeta {
  fill: string;
  unvisitedFill: string;
  stroke: string;
  unvisitedStroke: string;
  short: string;
  legendLabel: string;
  accentText: string;
}

const ROOM_STYLE: Record<SemanticRoomType, RoomStyleMeta> = {
  start: {
    fill: '#064e3b',
    unvisitedFill: '#052e25',
    stroke: '#34d399',
    unvisitedStroke: '#10b981',
    short: '起点',
    legendLabel: '起点营地',
    accentText: 'text-emerald-300',
  },
  combat: {
    fill: '#1e293b',
    unvisitedFill: '#0b1220',
    stroke: '#94a3b8',
    unvisitedStroke: '#64748b',
    short: '战斗',
    legendLabel: '普通战斗房',
    accentText: 'text-slate-300',
  },
  elite: {
    fill: '#4a1d6e',
    unvisitedFill: '#2b1044',
    stroke: '#fb923c',
    unvisitedStroke: '#ea580c',
    short: '精英',
    legendLabel: '精英房',
    accentText: 'text-orange-300',
  },
  treasure: {
    fill: '#713f12',
    unvisitedFill: '#422006',
    stroke: '#fde047',
    unvisitedStroke: '#eab308',
    short: '宝藏',
    legendLabel: '奖励宝库',
    accentText: 'text-amber-300',
  },
  relic: {
    fill: '#164e63',
    unvisitedFill: '#0d3142',
    stroke: '#fde047',
    unvisitedStroke: '#38bdf8',
    short: '圣物',
    legendLabel: '圣物秘藏',
    accentText: 'text-yellow-200',
  },
  shop: {
    fill: '#581c87',
    unvisitedFill: '#331052',
    stroke: '#e879f9',
    unvisitedStroke: '#c084fc',
    short: '商店',
    legendLabel: '商店/工坊',
    accentText: 'text-fuchsia-300',
  },
  rest: {
    fill: '#115e59',
    unvisitedFill: '#0a3836',
    stroke: '#2dd4bf',
    unvisitedStroke: '#14b8a6',
    short: '休整',
    legendLabel: '休整/泉水',
    accentText: 'text-teal-300',
  },
  event: {
    fill: '#4c1d95',
    unvisitedFill: '#2b1257',
    stroke: '#c084fc',
    unvisitedStroke: '#a855f7',
    short: '特殊',
    legendLabel: '特殊事件房',
    accentText: 'text-purple-300',
  },
  secret: {
    fill: '#701a3c',
    unvisitedFill: '#440e24',
    stroke: '#fb7185',
    unvisitedStroke: '#f43f5e',
    short: '秘境',
    legendLabel: '秘境试炼房',
    accentText: 'text-rose-300',
  },
  portal: {
    fill: '#0c4a6e',
    unvisitedFill: '#082c44',
    stroke: '#38bdf8',
    unvisitedStroke: '#0ea5e9',
    short: '传送',
    legendLabel: '传送门房',
    accentText: 'text-sky-300',
  },
  boss: {
    fill: '#500716',
    unvisitedFill: '#360610',
    stroke: '#f87171',
    unvisitedStroke: '#ef4444',
    short: 'Boss',
    legendLabel: 'Boss 房',
    accentText: 'text-rose-400',
  },
};

function getSemanticRoomType(rm: RoguelikeRoomDef): SemanticRoomType {
  if (rm.kind === 'boss') return 'boss';
  if (rm.kind === 'start') return 'start';
  if (rm.kind === 'portal') return 'portal';
  if (rm.kind === 'elite') return 'elite';
  if (rm.kind === 'parkour') return 'secret';
  if (rm.kind === 'treasure') return rm.relic ? 'relic' : 'treasure';
  if (rm.kind === 'event') {
    const shrineKind = rm.eventShrine?.kind;
    if (shrineKind === 'fountain' || shrineKind === 'tavern') return 'rest';
    if (
      shrineKind === 'blacksmith' ||
      shrineKind === 'gacha' ||
      shrineKind === 'mercenary' ||
      shrineKind === 'instructor'
    ) {
      return 'shop';
    }
    return 'event';
  }
  if (rm.relic) return 'relic';
  return 'combat';
}

/** Crisp 1px-grid pixel-art golden treasure chest centered at (0, 0) */
function ChestGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-6} y={-5} width={12} height={10} fill="#3b1502" />
      <rect x={-5} y={-4} width={10} height={3} fill="#f59e0b" />
      <rect x={-5} y={-4} width={10} height={1} fill="#fef08a" />
      <rect x={-5} y={-1} width={10} height={1} fill="#78350f" />
      <rect x={-5} y={0} width={10} height={4} fill="#b45309" />
      <rect x={-4} y={-4} width={1} height={8} fill="#fde047" />
      <rect x={3} y={-4} width={1} height={8} fill="#fde047" />
      <rect x={-1} y={-2} width={2} height={4} fill="#fef08a" />
      <rect x={-1} y={0} width={2} height={1} fill="#78350f" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Relic crystal diamond centered at (0, 0) */
function RelicGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Dark pixel outline */}
      <rect x={-1} y={-6} width={2} height={12} fill="#082f49" />
      <rect x={-3} y={-4} width={6} height={8} fill="#082f49" />
      <rect x={-5} y={-2} width={10} height={4} fill="#082f49" />
      {/* Faceted relic diamond body */}
      <rect x={-1} y={-5} width={2} height={10} fill="#38bdf8" />
      <rect x={-3} y={-3} width={6} height={6} fill="#7dd3fc" />
      <rect x={-4} y={-1} width={8} height={2} fill="#38bdf8" />
      {/* Golden relic core + sparkle */}
      <rect x={-1} y={-2} width={2} height={4} fill="#fde047" />
      <rect x={-2} y={-1} width={4} height={2} fill="#fef9c3" />
      <rect x={4} y={-5} width={1} height={1} fill="#fef08a" />
      <rect x={-5} y={4} width={1} height={1} fill="#fef08a" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Shop / Merchant coin purse emblem */
function ShopCoinGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Coin outline */}
      <rect x={-4} y={-5} width={8} height={10} fill="#2e1065" />
      <rect x={-5} y={-4} width={10} height={8} fill="#2e1065" />
      {/* Gold coin rim */}
      <rect x={-3} y={-4} width={6} height={8} fill="#f59e0b" />
      <rect x={-4} y={-3} width={8} height={6} fill="#facc15" />
      {/* Inner coin luster + pixel S/bar notch */}
      <rect x={-3} y={-3} width={3} height={1} fill="#fef9c3" />
      <rect x={-1} y={-2} width={2} height={4} fill="#92400e" />
      <rect x={0} y={-2} width={1} height={3} fill="#fef08a" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Rest / Fountain healing cross-chalice emblem */
function RestCampGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Dark pixel backing */}
      <rect x={-2} y={-5} width={4} height={10} fill="#042f2e" />
      <rect x={-5} y={-2} width={10} height={4} fill="#042f2e" />
      {/* Bright teal-mint healing cross */}
      <rect x={-1} y={-4} width={2} height={8} fill="#2dd4bf" />
      <rect x={-4} y={-1} width={8} height={2} fill="#2dd4bf" />
      {/* Warm center glow pixel */}
      <rect x={-1} y={-1} width={2} height={2} fill="#fef9c3" />
      <rect x={-1} y={-4} width={2} height={1} fill="#ccfbf1" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art exclamation mark for Special/Event rooms */
function EventExclamationGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-2} y={-6} width={4} height={8} fill="#2e1065" />
      <rect x={-2} y={3} width={4} height={4} fill="#2e1065" />
      <rect x={-1} y={-5} width={2} height={6} fill="#fde047" />
      <rect x={-1} y={-5} width={1} height={2} fill="#fef9c3" />
      <rect x={-1} y={4} width={2} height={2} fill="#fde047" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Elite horned crossed-blades crest */
function EliteEmblemGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Crossed pixel blades */}
      <rect x={-5} y={-5} width={2} height={2} fill="#fb923c" />
      <rect x={-3} y={-3} width={2} height={2} fill="#fb923c" />
      <rect x={1} y={1} width={2} height={2} fill="#fb923c" />
      <rect x={3} y={3} width={2} height={2} fill="#fb923c" />
      <rect x={3} y={-5} width={2} height={2} fill="#f43f5e" />
      <rect x={1} y={-3} width={2} height={2} fill="#f43f5e" />
      <rect x={-3} y={1} width={2} height={2} fill="#f43f5e" />
      <rect x={-5} y={3} width={2} height={2} fill="#f43f5e" />
      {/* Center diamond crest */}
      <rect x={-2} y={-3} width={4} height={6} fill="#4c0519" />
      <rect x={-3} y={-2} width={6} height={4} fill="#4c0519" />
      <rect x={-1} y={-2} width={2} height={4} fill="#fde047" />
      <rect x={-2} y={-1} width={4} height={2} fill="#fef08a" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Boss horned demon skull */
function BossSkullGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Sweeping pixel horns */}
      <rect x={-7} y={-6} width={2} height={2} fill="#fecaca" />
      <rect x={-6} y={-4} width={2} height={2} fill="#ef4444" />
      <rect x={5} y={-6} width={2} height={2} fill="#fecaca" />
      <rect x={4} y={-4} width={2} height={2} fill="#ef4444" />
      {/* Dark skull backing */}
      <rect x={-5} y={-4} width={10} height={7} fill="#2b040a" />
      <rect x={-4} y={3} width={8} height={3} fill="#2b040a" />
      {/* Crimson cranium */}
      <rect x={-4} y={-3} width={8} height={5} fill="#dc2626" />
      <rect x={-3} y={-4} width={6} height={1} fill="#f87171" />
      {/* Crown pixel */}
      <rect x={-1} y={-5} width={2} height={1} fill="#fde047" />
      {/* Glowing demonic pixel eyes */}
      <rect x={-3} y={-1} width={2} height={2} fill="#fef08a" />
      <rect x={1} y={-1} width={2} height={2} fill="#fef08a" />
      {/* Nasal cavity & fangs */}
      <rect x={-1} y={1} width={2} height={1} fill="#450a0a" />
      <rect x={-3} y={2} width={1} height={3} fill="#fca5a5" />
      <rect x={-1} y={2} width={2} height={3} fill="#dc2626" />
      <rect x={2} y={2} width={1} height={3} fill="#fca5a5" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Start sanctuary roof */
function StartCampGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-1} y={-5} width={2} height={1} fill="#a7f3d0" />
      <rect x={-3} y={-4} width={6} height={1} fill="#34d399" />
      <rect x={-5} y={-3} width={10} height={2} fill="#34d399" />
      <rect x={-4} y={-1} width={8} height={6} fill="#10b981" />
      <rect x={-1} y={1} width={2} height={4} fill="#022c22" />
      <rect x={-1} y={-2} width={2} height={1} fill="#d1fae5" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Portal vortex ring */
function PortalGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      {/* Outer pixel octagon ring */}
      <rect x={-3} y={-5} width={6} height={1} fill="#38bdf8" />
      <rect x={-3} y={4} width={6} height={1} fill="#38bdf8" />
      <rect x={-5} y={-3} width={1} height={6} fill="#38bdf8" />
      <rect x={4} y={-3} width={1} height={6} fill="#38bdf8" />
      <rect x={-4} y={-4} width={1} height={1} fill="#7dd3fc" />
      <rect x={3} y={-4} width={1} height={1} fill="#7dd3fc" />
      <rect x={-4} y={3} width={1} height={1} fill="#7dd3fc" />
      <rect x={3} y={3} width={1} height={1} fill="#7dd3fc" />
      {/* Inner core */}
      <rect x={-2} y={-2} width={4} height={4} fill="#0284c7" />
      <rect x={-1} y={-1} width={2} height={2} fill="#e0f2fe" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art Secret / Trial star-flame badge */
function SecretTrialGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-1} y={-6} width={2} height={12} fill="#4c0519" />
      <rect x={-5} y={-1} width={10} height={2} fill="#4c0519" />
      <rect x={-1} y={-5} width={2} height={10} fill="#fb7185" />
      <rect x={-4} y={-1} width={8} height={2} fill="#fb7185" />
      <rect x={-2} y={-2} width={4} height={4} fill="#fda4af" />
      <rect x={-1} y={-1} width={2} height={2} fill="#fef08a" />
    </g>
  );
}

/** Crisp 1px-grid pixel-art cleared checkmark */
function DoneCheckGlyph({ scale = 1, color = '#6ee7b7' }: { scale?: number; color?: string }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-4} y={0} width={2} height={2} fill={color} />
      <rect x={-2} y={2} width={2} height={2} fill={color} />
      <rect x={0} y={0} width={2} height={2} fill={color} />
      <rect x={2} y={-2} width={2} height={2} fill={color} />
      <rect x={4} y={-4} width={1} height={2} fill={color} />
    </g>
  );
}

/** Crisp 1px-grid pixel-art question mark for Unvisited combat rooms */
function UnvisitedQuestionGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`} shapeRendering="crispEdges">
      <rect x={-2} y={-4} width={4} height={1} fill="#94a3b8" />
      <rect x={-3} y={-3} width={1} height={1} fill="#94a3b8" />
      <rect x={2} y={-3} width={1} height={2} fill="#94a3b8" />
      <rect x={0} y={-1} width={2} height={1} fill="#94a3b8" />
      <rect x={0} y={0} width={1} height={2} fill="#94a3b8" />
      <rect x={0} y={3} width={1} height={1} fill="#cbd5e1" />
    </g>
  );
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

export function DungeonMiniMap({
  floorMap,
  currentRoomId,
  visitedIds,
  openedChestIds,
  usedEventIds,
  roomsWithUnopenedChest,
  expanded,
  onToggleExpand,
  onFastTravel,
}: DungeonMiniMapProps) {
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [touchOpaque, setTouchOpaque] = useState(false);
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const isCompactMinimapViewport = () =>
    typeof window !== 'undefined' &&
    ((typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 639px) and (orientation: portrait)').matches) ||
      (window.innerWidth < 640 && window.innerHeight <= 520));
  const [collapsed, setCollapsed] = useState(isCompactMinimapViewport);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const portrait = window.matchMedia('(max-width: 639px) and (orientation: portrait)');
    const narrowShort = window.matchMedia('(max-width: 639px) and (max-height: 520px)');
    let lastCompact = isCompactMinimapViewport();
    const syncCompact = () => {
      const nextCompact = isCompactMinimapViewport();
      if (nextCompact !== lastCompact) {
        lastCompact = nextCompact;
        setCollapsed(nextCompact);
      }
    };
    portrait.addEventListener('change', syncCompact);
    narrowShort.addEventListener('change', syncCompact);
    window.addEventListener('resize', syncCompact);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(motionQuery.matches);
    motionQuery.addEventListener('change', syncMotion);

    return () => {
      portrait.removeEventListener('change', syncCompact);
      narrowShort.removeEventListener('change', syncCompact);
      window.removeEventListener('resize', syncCompact);
      motionQuery.removeEventListener('change', syncMotion);
    };
  }, []);

  // Fullscreen-first & IME-safe capture-phase Escape handling when expanded
  useEffect(() => {
    if (!expanded) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (document.fullscreenElement) return;
      if (!isTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      soundEngine.playClick();
      onToggleExpand();
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [expanded, onToggleExpand]);

  const visitedSet = new Set(visitedIds);
  const dynamicChestSet = new Set(roomsWithUnopenedChest ?? []);
  const currentRoom = floorMap.rooms[currentRoomId] ?? floorMap.rooms[floorMap.startRoomId];

  const totalRooms = floorMap.roomList.length;
  const exploredCount = floorMap.roomList.reduce(
    (acc, rm) => acc + (visitedSet.has(rm.id) ? 1 : 0),
    0,
  );
  const exploredPct = totalRooms > 0 ? Math.round((exploredCount / totalRooms) * 100) : 0;
  const isFloorFullyExplored = totalRooms > 0 && exploredCount >= totalRooms;
  const hasSecretRoomOnFloor = floorMap.roomList.some((rm) => rm.kind === 'parkour');

  // Entering any room reveals ALL directly adjacent rooms WITH their semantic room badges
  const revealedSet = new Set<string>(visitedIds);
  for (const vid of visitedIds) {
    const rm = floorMap.rooms[vid];
    if (!rm) continue;
    const c = rm.connections;
    if (c.left) revealedSet.add(c.left);
    if (c.right) revealedSet.add(c.right);
    if (c.up) revealedSet.add(c.up);
    if (c.down) revealedSet.add(c.down);
  }

  // Tight bounding box of the floor's rooms
  let minGx = 99;
  let maxGx = -1;
  let minGy = 99;
  let maxGy = -1;
  for (const rm of floorMap.roomList) {
    if (rm.gridX < minGx) minGx = rm.gridX;
    if (rm.gridX > maxGx) maxGx = rm.gridX;
    if (rm.gridY < minGy) minGy = rm.gridY;
    if (rm.gridY > maxGy) maxGy = rm.gridY;
  }
  const cols = Math.max(1, maxGx - minGx + 1);
  const rows = Math.max(1, maxGy - minGy + 1);

  // Even integer grid dimensions ensure razor-sharp 1px pixel alignment
  const cellW = expanded ? 86 : 38;
  const cellH = expanded ? 62 : 26;
  const padX = expanded ? 28 : 8;
  const padY = expanded ? 24 : 7;
  const nodeW = expanded ? 62 : 28;
  const nodeH = expanded ? 40 : 18;
  const svgW = cols * cellW + padX * 2;
  const svgH = rows * cellH + padY * 2;

  const centerOf = (rm: RoguelikeRoomDef) => ({
    cx: padX + (rm.gridX - minGx) * cellW + cellW / 2,
    cy: padY + (rm.gridY - minGy) * cellH + cellH / 2,
  });

  // Collect unique corridor edges between visible rooms
  const edges: { a: RoguelikeRoomDef; b: RoguelikeRoomDef; bothVisited: boolean; visible: boolean }[] =
    [];
  const seenEdges = new Set<string>();
  for (const rm of floorMap.roomList) {
    for (const neighborId of [
      rm.connections.right,
      rm.connections.down,
      rm.connections.left,
      rm.connections.up,
    ]) {
      if (!neighborId) continue;
      const key = rm.id < neighborId ? `${rm.id}__${neighborId}` : `${neighborId}__${rm.id}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      const nb = floorMap.rooms[neighborId];
      if (!nb) continue;
      const visible = expanded || (revealedSet.has(rm.id) && revealedSet.has(nb.id));
      const bothVisited = visitedSet.has(rm.id) && visitedSet.has(nb.id);
      edges.push({ a: rm, b: nb, bothVisited, visible });
    }
  }

  const getRoomTooltipInfo = (rm: RoguelikeRoomDef) => {
    const semanticType = getSemanticRoomType(rm);
    const st = ROOM_STYLE[semanticType];
    const isCurrent = rm.id === currentRoomId;
    const isVisited = visitedSet.has(rm.id);
    const hasUnopenedChest =
      rm.chests.some((c) => !openedChestIds.includes(c.id)) || dynamicChestSet.has(rm.id);
    const hasUnusedEvent = Boolean(rm.eventShrine && !usedEventIds.includes(rm.eventShrine.id));
    const isCombatWithLoot = isVisited && rm.kind === 'combat' && hasUnopenedChest;
    const isCleared =
      isVisited &&
      !isCurrent &&
      ((rm.kind === 'combat' && !hasUnopenedChest) ||
        (rm.kind === 'treasure' && !hasUnopenedChest) ||
        (rm.kind === 'event' && !hasUnusedEvent));

    const statusTag = isCurrent
      ? '当前所在'
      : !isVisited
        ? '相邻未探'
        : isCombatWithLoot
          ? '有未开宝箱 · 点此传送'
          : isCleared
            ? '已清 · 点此传送'
            : '已探 · 点此传送';

    return {
      semanticType,
      st,
      title: isVisited ? rm.name : st.legendLabel,
      statusTag,
      fullTitle: isVisited
        ? `${rm.name}（${st.legendLabel} · ${statusTag}）`
        : `${st.legendLabel}（${statusTag}）`,
    };
  };

  const hoveredRoom = hoveredRoomId ? floorMap.rooms[hoveredRoomId] ?? null : null;
  const hoveredInfo = hoveredRoom ? getRoomTooltipInfo(hoveredRoom) : null;

  const renderSvgMap = () => (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      preserveAspectRatio="xMidYMid meet"
      className={
        expanded
          ? 'min-h-0 flex-1 h-full max-h-full w-full select-none'
          : 'block h-auto max-h-[96px] w-full max-w-[180px] sm:max-h-[112px] sm:max-w-[184px] [@media(max-height:480px)]:!max-h-[68px] [@media(max-height:480px)]:!max-w-[124px] select-none'
      }
      onMouseLeave={() => setHoveredRoomId(null)}
    >
      {/* Crisp Pixel Blueprint Frame */}
      <rect
        x={0}
        y={0}
        width={svgW}
        height={svgH}
        rx={0}
        shapeRendering="crispEdges"
        fill={expanded ? '#060a14' : 'rgba(6, 10, 20, 0.68)'}
        stroke={expanded ? '#334155' : 'rgba(56, 189, 248, 0.36)'}
        strokeWidth={1}
      />

      {/* Connecting Corridors & Vertical Shafts */}
      {edges.map(({ a, b, bothVisited, visible }) => {
        if (!visible) return null;
        const pa = centerOf(a);
        const pb = centerOf(b);
        const isVertical = a.gridX === b.gridX;
        return (
          <g key={`${a.id}-${b.id}`} shapeRendering="crispEdges">
            <line
              x1={pa.cx}
              y1={pa.cy}
              x2={pb.cx}
              y2={pb.cy}
              stroke="#020617"
              strokeWidth={expanded ? 6 : 4}
            />
            <line
              x1={pa.cx}
              y1={pa.cy}
              x2={pb.cx}
              y2={pb.cy}
              stroke={bothVisited ? (isVertical ? '#38bdf8' : '#94a3b8') : '#475569'}
              strokeWidth={expanded ? 3 : 2}
              strokeDasharray={bothVisited ? undefined : '3 3'}
            />
          </g>
        );
      })}

      {/* Room Nodes */}
      {floorMap.roomList.map((rm) => {
        const isCurrent = rm.id === currentRoomId;
        const isVisited = visitedSet.has(rm.id);
        const isRevealed = expanded || revealedSet.has(rm.id);
        if (!isRevealed) return null;

        const { cx, cy } = centerOf(rm);
        const semanticType = getSemanticRoomType(rm);
        const st = ROOM_STYLE[semanticType];
        const hasUnopenedChest =
          rm.chests.some((c) => !openedChestIds.includes(c.id)) || dynamicChestSet.has(rm.id);
        const hasUnusedEvent = Boolean(rm.eventShrine && !usedEventIds.includes(rm.eventShrine.id));

        const isTreasureCleared =
          isVisited && (rm.kind === 'treasure' || semanticType === 'relic') && !hasUnopenedChest;
        const isEventCleared = isVisited && rm.kind === 'event' && !hasUnusedEvent;
        const isCombatWithLoot = isVisited && rm.kind === 'combat' && hasUnopenedChest;
        const isCombatCleared = isVisited && rm.kind === 'combat' && !hasUnopenedChest;
        const isBoss = rm.kind === 'boss';
        const isHovered = hoveredRoomId === rm.id;
        const canFastTravel = isVisited && !isCurrent;

        let fill = isVisited ? st.fill : st.unvisitedFill;
        let stroke = isVisited ? st.stroke : st.unvisitedStroke;

        if (isCombatWithLoot) {
          fill = '#422006';
          stroke = '#fde047';
        } else if (isTreasureCleared || isEventCleared) {
          fill = '#182234';
          stroke = '#64748b';
        }

        if (isCurrent && !isBoss) {
          stroke = '#38bdf8';
        }

        const glyphScale = expanded ? 1.2 : 0.84;
        const glyphY = expanded ? -5 : 0;

        let glyph: ReactNode = null;
        if (rm.kind === 'combat') {
          if (isCombatWithLoot) {
            glyph = <ChestGlyph scale={glyphScale * 0.92} />;
          } else if (!isVisited) {
            glyph = <UnvisitedQuestionGlyph scale={glyphScale} />;
          } else if (!isCurrent) {
            glyph = <DoneCheckGlyph scale={glyphScale * 0.9} color="#6ee7b7" />;
          }
        } else if (semanticType === 'relic') {
          glyph = isTreasureCleared ? (
            <DoneCheckGlyph scale={glyphScale} color="#94a3b8" />
          ) : (
            <RelicGlyph scale={glyphScale} />
          );
        } else if (semanticType === 'treasure') {
          glyph = isTreasureCleared ? (
            <DoneCheckGlyph scale={glyphScale} color="#94a3b8" />
          ) : (
            <ChestGlyph scale={glyphScale} />
          );
        } else if (semanticType === 'shop') {
          glyph = isEventCleared ? (
            <DoneCheckGlyph scale={glyphScale} color="#94a3b8" />
          ) : (
            <ShopCoinGlyph scale={glyphScale} />
          );
        } else if (semanticType === 'rest') {
          glyph = isEventCleared ? (
            <DoneCheckGlyph scale={glyphScale} color="#94a3b8" />
          ) : (
            <RestCampGlyph scale={glyphScale} />
          );
        } else if (semanticType === 'event') {
          glyph = isEventCleared ? (
            <DoneCheckGlyph scale={glyphScale} color="#94a3b8" />
          ) : (
            <EventExclamationGlyph scale={glyphScale} />
          );
        } else if (semanticType === 'secret') {
          glyph = <SecretTrialGlyph scale={glyphScale} />;
        } else if (semanticType === 'elite') {
          glyph = <EliteEmblemGlyph scale={glyphScale} />;
        } else if (semanticType === 'boss') {
          glyph = <BossSkullGlyph scale={glyphScale} />;
        } else if (semanticType === 'start') {
          glyph = <StartCampGlyph scale={glyphScale} />;
        } else if (semanticType === 'portal') {
          glyph = <PortalGlyph scale={glyphScale} />;
        }

        const tooltipInfo = getRoomTooltipInfo(rm);
        const halfW = nodeW / 2;
        const halfH = nodeH / 2;
        const expandedNodeLabel = isCombatWithLoot
          ? '宝箱'
          : !isVisited && rm.kind === 'combat'
            ? '未探'
            : isCombatCleared && !isCurrent
              ? '已清'
              : isCurrent && rm.kind === 'combat'
                ? '当前'
                : st.short;

        const handleActivate = () => {
          if (canFastTravel) {
            soundEngine.playClick();
            onFastTravel(rm);
          }
        };

        return (
          <g
            key={rm.id}
            transform={`translate(${cx}, ${cy})`}
            opacity={isVisited || isBoss ? 1 : 0.9}
            role={canFastTravel ? 'button' : undefined}
            tabIndex={canFastTravel ? 0 : undefined}
            aria-label={tooltipInfo.fullTitle}
            onMouseEnter={() => setHoveredRoomId(rm.id)}
            onMouseLeave={() => setHoveredRoomId((prev) => (prev === rm.id ? null : prev))}
            onFocus={() => setHoveredRoomId(rm.id)}
            onBlur={() => setHoveredRoomId((prev) => (prev === rm.id ? null : prev))}
            onClick={handleActivate}
            onKeyDown={(e) => {
              if (canFastTravel && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                handleActivate();
              }
            }}
            className={canFastTravel ? 'cursor-pointer focus:outline-none' : 'focus:outline-none'}
          >
            <title>{tooltipInfo.fullTitle}</title>

            {/* High-contrast 1px crimson danger frame for Boss room (motion-safe) */}
            {isBoss && (
              <g shapeRendering="crispEdges">
                <rect
                  x={-halfW - 3}
                  y={-halfH - 3}
                  width={nodeW + 6}
                  height={nodeH + 6}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth={1}
                  opacity={prefersReducedMotion ? 0.9 : 0.85}
                >
                  {!prefersReducedMotion && (
                    <animate
                      attributeName="opacity"
                      values="0.95;0.25;0.95"
                      dur="1.2s"
                      repeatCount="indefinite"
                    />
                  )}
                </rect>
                {/* Crisp 1px Boss corner ticks */}
                <rect x={-halfW - 4} y={-halfH - 4} width={3} height={1} fill="#fca5a5" />
                <rect x={-halfW - 4} y={-halfH - 4} width={1} height={3} fill="#fca5a5" />
                <rect x={halfW + 1} y={-halfH - 4} width={3} height={1} fill="#fca5a5" />
                <rect x={halfW + 3} y={-halfH - 4} width={1} height={3} fill="#fca5a5" />
                <rect x={-halfW - 4} y={halfH + 3} width={3} height={1} fill="#fca5a5" />
                <rect x={-halfW - 4} y={halfH + 1} width={1} height={3} fill="#fca5a5" />
                <rect x={halfW + 1} y={halfH + 3} width={3} height={1} fill="#fca5a5" />
                <rect x={halfW + 3} y={halfH + 1} width={1} height={3} fill="#fca5a5" />
              </g>
            )}

            {/* Current-room high-contrast 1px cyan pixel halo (strictly respects prefers-reduced-motion) */}
            {isCurrent && (
              <g shapeRendering="crispEdges">
                <rect
                  x={-halfW - (isBoss ? 5 : 3)}
                  y={-halfH - (isBoss ? 5 : 3)}
                  width={nodeW + (isBoss ? 10 : 6)}
                  height={nodeH + (isBoss ? 10 : 6)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={expanded ? 2 : 1}
                  opacity={prefersReducedMotion ? 0.95 : 1}
                >
                  {!prefersReducedMotion && (
                    <animate
                      attributeName="opacity"
                      values="1;0.32;1"
                      dur="1.35s"
                      repeatCount="indefinite"
                    />
                  )}
                </rect>
                {/* Static bright cyan corner pixels so reduced-motion stays unmistakable */}
                <rect
                  x={-halfW - (isBoss ? 5 : 3)}
                  y={-halfH - (isBoss ? 5 : 3)}
                  width={2}
                  height={2}
                  fill="#e0f2fe"
                />
                <rect
                  x={halfW + (isBoss ? 3 : 1)}
                  y={-halfH - (isBoss ? 5 : 3)}
                  width={2}
                  height={2}
                  fill="#e0f2fe"
                />
                <rect
                  x={-halfW - (isBoss ? 5 : 3)}
                  y={halfH + (isBoss ? 3 : 1)}
                  width={2}
                  height={2}
                  fill="#e0f2fe"
                />
                <rect
                  x={halfW + (isBoss ? 3 : 1)}
                  y={halfH + (isBoss ? 3 : 1)}
                  width={2}
                  height={2}
                  fill="#e0f2fe"
                />
              </g>
            )}

            {/* Hover focus 1px crisp pixel frame */}
            {isHovered && !isCurrent && (
              <rect
                x={-halfW - 2}
                y={-halfH - 2}
                width={nodeW + 4}
                height={nodeH + 4}
                fill="none"
                stroke="#f8fafc"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
            )}

            {/* Hard 1px pixel drop shadow (zero blur) */}
            <rect
              x={-halfW + 1}
              y={-halfH + 1}
              width={nodeW}
              height={nodeH}
              fill="#020617"
              opacity={0.78}
              shapeRendering="crispEdges"
            />

            {/* Crisp 1px Pixel Dungeon Room Box */}
            <rect
              x={-halfW}
              y={-halfH}
              width={nodeW}
              height={nodeH}
              fill={fill}
              stroke={stroke}
              strokeWidth={isCurrent || isBoss ? (expanded ? 2 : 1.5) : 1}
              strokeDasharray={isVisited ? undefined : expanded ? '4 3' : '3 2'}
              shapeRendering="crispEdges"
            />

            {/* 1px inner top pixel bevel highlight on visited rooms */}
            {isVisited && (
              <rect
                x={-halfW + 1}
                y={-halfH + 1}
                width={Math.max(2, nodeW - 2)}
                height={1}
                fill="#ffffff"
                opacity={0.22}
                shapeRendering="crispEdges"
              />
            )}

            {/* Room Semantic Pixel Glyph */}
            {glyph && <g transform={`translate(0, ${glyphY})`}>{glyph}</g>}

            {/* Expanded Map Room Label */}
            {expanded && (
              <text
                x={0}
                y={13}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={800}
                fill={
                  isBoss
                    ? '#fecaca'
                    : isCurrent
                      ? '#bae6fd'
                      : isCombatWithLoot
                        ? '#fde047'
                        : !isVisited
                          ? '#94a3b8'
                          : isCombatCleared
                            ? '#a7f3d0'
                            : '#f1f5f9'
                }
                style={{ userSelect: 'none' }}
              >
                {expandedNodeLabel}
              </text>
            )}

            {/* Unvisited corner pip on special revealed rooms so state is instant */}
            {!isVisited && rm.kind !== 'combat' && (
              <rect
                x={halfW - 4}
                y={-halfH + 1}
                width={3}
                height={3}
                fill="#0f172a"
                stroke="#cbd5e1"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
            )}

            {/* Unopened loot corner gold pip on non-treasure rooms with chest */}
            {isCombatWithLoot && !isCurrent && (
              <rect
                x={halfW - 4}
                y={-halfH + 1}
                width={3}
                height={3}
                fill="#fef08a"
                stroke="#451a03"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
            )}

            {/* Live crisp 1px-bordered pixel player marker on current room */}
            {isCurrent && (
              <g shapeRendering="crispEdges">
                <rect
                  x={halfW - (expanded ? 7 : 6)}
                  y={-halfH + 1}
                  width={expanded ? 6 : 5}
                  height={expanded ? 6 : 5}
                  fill="#090d16"
                />
                <rect
                  x={halfW - (expanded ? 6 : 5)}
                  y={-halfH + 2}
                  width={expanded ? 4 : 3}
                  height={expanded ? 4 : 3}
                  fill="#fef08a"
                />
                <rect
                  x={halfW - (expanded ? 6 : 5)}
                  y={-halfH + 2}
                  width={1}
                  height={1}
                  fill="#ffffff"
                />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );

  const explorationBadge = (
    <span
      title={`本层房间探索进度：${exploredCount}/${totalRooms}（${exploredPct}%）`}
      className={`inline-flex shrink-0 items-center gap-0.5 border px-1 py-0.5 font-mono text-[8.5px] font-black leading-none tabular-nums ${
        isFloorFullyExplored
          ? 'border-emerald-400/80 bg-emerald-950/90 text-emerald-200'
          : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-sky-200'
      }`}
    >
      <span>
        {exploredCount}/{totalRooms}
      </span>
    </span>
  );

  if (expanded) {
    return (
      <div
        ref={dialogRootRef}
        role="dialog"
        aria-modal="true"
        aria-label="地牢全图"
        data-px-theme="dungeon"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-4"
        onMouseDown={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) {
            soundEngine.playClick();
            onToggleExpand();
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          ref={modalRef}
          className="px-modal flex max-h-full w-full max-w-3xl flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head shrink-0 flex-nowrap px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--px-head-fg)]">
                  <PixelUiIcon name="map" size={16} />
                  <span>
                    第 {floorMap.floorCode} 层 · {floorMap.stageName}（本层总览）
                  </span>
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${
                    isFloorFullyExplored
                      ? 'border-emerald-400/80 bg-emerald-950/85 text-emerald-200'
                      : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-sky-200'
                  }`}
                >
                  <span>
                    探索 {exploredCount}/{totalRooms}
                  </span>
                  <span className="opacity-75">{exploredPct}%</span>
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--px-muted)]">
                当前：{currentRoom.name} · 实框已探、虚框未探 · 点击已探房可快速传送
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleExpand}
              className="px-close"
              aria-label="关闭地图"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-2">{renderSvgMap()}</div>

          {/* Live single-line hover readout in expanded mode (fixed height, zero layout shift) */}
          <div className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--px-card-border)] bg-[var(--px-card-bg)] px-4 text-[11px] font-bold">
            {hoveredInfo ? (
              <div className="flex min-w-0 items-center gap-2 truncate">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 border"
                  style={{
                    backgroundColor: hoveredInfo.st.fill,
                    borderColor: hoveredInfo.st.stroke,
                  }}
                />
                <span className={`truncate ${hoveredInfo.st.accentText}`}>
                  {hoveredInfo.title}
                </span>
                <span className="shrink-0 text-[var(--px-muted)]">· {hoveredInfo.statusTag}</span>
              </div>
            ) : (
              <span className="text-[var(--px-muted)]">悬停房间查看详情，点击任意已探索房间快速传送</span>
            )}
            <span className="hidden shrink-0 font-mono text-[10px] text-[var(--px-muted)] tabular-nums sm:inline">
              M / ESC 关闭
            </span>
          </div>

          {/* Full Semantic Pixel-Art Legend matching exact map badges */}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3.5 gap-y-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2.5 text-[11px] font-bold text-[var(--px-muted)]">
            <span className="inline-flex items-center gap-1.5 text-sky-200">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#1e293b" stroke="#38bdf8" strokeWidth={1.5} />
                <rect x={5} y={-5} width={3} height={3} fill="#fef08a" />
              </svg>
              <span>当前</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-emerald-200">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#1e293b" stroke="#94a3b8" strokeWidth={1} />
                <DoneCheckGlyph scale={0.76} color="#6ee7b7" />
              </svg>
              <span>已清</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[var(--px-muted)]">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect
                  x={-9}
                  y={-6}
                  width={18}
                  height={12}
                  fill="#0b1220"
                  stroke="#64748b"
                  strokeWidth={1}
                  strokeDasharray="3 2"
                />
                <UnvisitedQuestionGlyph scale={0.78} />
              </svg>
              <span>未探</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#713f12" stroke="#fde047" strokeWidth={1} />
                <ChestGlyph scale={0.78} />
              </svg>
              <span>宝藏</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-yellow-200">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#164e63" stroke="#fde047" strokeWidth={1} />
                <RelicGlyph scale={0.76} />
              </svg>
              <span>圣物</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-fuchsia-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#581c87" stroke="#e879f9" strokeWidth={1} />
                <ShopCoinGlyph scale={0.76} />
              </svg>
              <span>商店</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-teal-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#115e59" stroke="#2dd4bf" strokeWidth={1} />
                <RestCampGlyph scale={0.76} />
              </svg>
              <span>休整</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-purple-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#4c1d95" stroke="#c084fc" strokeWidth={1} />
                <EventExclamationGlyph scale={0.76} />
              </svg>
              <span>特殊</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-rose-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#701a3c" stroke="#fb7185" strokeWidth={1} />
                <SecretTrialGlyph scale={0.76} />
              </svg>
              <span>秘境</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-orange-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#4a1d6e" stroke="#fb923c" strokeWidth={1} />
                <EliteEmblemGlyph scale={0.76} />
              </svg>
              <span>精英</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-rose-400">
              <svg width="22" height="16" viewBox="-11 -8 22 16" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#500716" stroke="#f87171" strokeWidth={1.5} />
                <BossSkullGlyph scale={0.76} />
              </svg>
              <span>Boss</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#064e3b" stroke="#34d399" strokeWidth={1} />
                <StartCampGlyph scale={0.76} />
              </svg>
              <span>起点</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14" shapeRendering="crispEdges">
                <rect x={-9} y={-6} width={18} height={12} fill="#0c4a6e" stroke="#38bdf8" strokeWidth={1} />
                <PortalGlyph scale={0.76} />
              </svg>
              <span>传送门</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group px-float-drawer w-fit max-w-[244px] overflow-hidden p-1.5 transition-opacity duration-150 motion-reduce:transition-none [@media(max-height:480px)]:max-w-[144px] [@media(max-height:480px)]:p-1 ${
        touchOpaque
          ? 'opacity-100'
          : 'opacity-65 hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      {/* Top Bar: Floor Code + Current Room + Exploration Counter + Controls */}
      <div className={`${collapsed ? '' : 'mb-1'} flex items-center justify-between gap-1.5`}>
        <div className="flex min-w-0 items-center gap-1">
          <div
            title={`${floorMap.floorCode} · ${currentRoom.name}`}
            className={`${collapsed ? 'max-sm:hidden ' : ''}flex min-w-0 items-center gap-1 text-[10.5px] font-black text-sky-300 [@media(max-width:420px)_and_(orientation:portrait)]:hidden`}
          >
            <span className="shrink-0 border border-sky-400/50 bg-sky-500/20 px-1 py-0.5 font-mono text-[10px] leading-none text-sky-100 [@media(max-height:480px)]:hidden">
              {floorMap.floorCode}
            </span>
            <span className="max-w-[104px] truncate text-[var(--px-fg)] [@media(max-height:480px)]:max-w-[64px]">
              {currentRoom.name}
            </span>
          </div>
          {explorationBadge}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title={collapsed ? '展开小地图' : '折叠小地图（放大按键时可收起防遮挡）'}
            onClick={() => {
              soundEngine.playClick();
              setCollapsed((prev) => !prev);
            }}
            className="flex items-center justify-center border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[9px] font-bold text-[var(--px-muted)] hover:border-sky-400 hover:text-[var(--px-fg)]"
          >
            {collapsed ? <ChevronDown className="h-2.5 w-2.5" /> : <ChevronUp className="h-2.5 w-2.5" />}
          </button>
          <button
            type="button"
            title={touchOpaque ? '恢复默认半透明（不挡视线）' : '锁定不透明显示'}
            onClick={() => {
              soundEngine.playClick();
              setTouchOpaque((prev) => !prev);
            }}
            className={`flex items-center justify-center border px-1 py-0.5 text-[9px] font-bold transition-colors motion-reduce:transition-none ${
              touchOpaque
                ? 'border-sky-400/90 bg-sky-500/25 text-sky-100'
                : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-[var(--px-muted)] hover:border-sky-400 hover:text-[var(--px-fg)]'
            }`}
          >
            <Eye className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            title="放大本层地图与完整图例 (M)"
            onClick={() => {
              soundEngine.playClick();
              onToggleExpand();
            }}
            className="flex shrink-0 items-center gap-0.5 border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[8.5px] font-bold text-[var(--px-fg)] hover:border-sky-400 hover:text-white"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            <span className="hidden md:inline [@media(pointer:coarse)]:!hidden">M</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="flex items-center justify-center overflow-hidden">{renderSvgMap()}</div>

          {/* Crisp Exploration Progress Bar */}
          <div
            className="px-bar mt-1 h-[5px] w-full"
            aria-hidden="true"
          >
            <div
              className={`h-full transition-all duration-200 motion-reduce:transition-none ${
                isFloorFullyExplored ? 'bg-emerald-400' : 'bg-sky-400'
              }`}
              style={{ width: `${exploredPct}%` }}
            />
          </div>

          {/* Compact Inline Legend Pill / Live Hover Tooltip (zero viewport clutter) */}
          <div className="mt-1 hidden h-3.5 items-center justify-between gap-1 text-[8px] font-bold sm:flex [@media(max-height:480px)]:hidden">
            {hoveredInfo ? (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-1 border border-[var(--px-card-border)] bg-[var(--px-card-bg)] px-1 py-0.5 leading-none">
                <span className="flex min-w-0 items-center gap-1 truncate">
                  <span
                    className="inline-block h-1.5 w-1.5 shrink-0 border"
                    style={{
                      backgroundColor: hoveredInfo.st.fill,
                      borderColor: hoveredInfo.st.stroke,
                    }}
                  />
                  <span className={`truncate ${hoveredInfo.st.accentText}`}>
                    {hoveredInfo.title}
                  </span>
                </span>
                <span className="shrink-0 text-[var(--px-muted)]">{hoveredInfo.statusTag}</span>
              </div>
            ) : (
              <div
                title="图例：蓝框=当前 · 红框=Boss · 金框=宝藏/圣物 · 紫/青=商店/休整 · 虚框=未探（悬停房间查看详情，按 M 看全图）"
                className="flex w-full items-center justify-between gap-1 border border-[var(--px-card-border)] bg-[var(--px-card-bg)] px-1 py-0.5 leading-none text-[var(--px-muted)]"
              >
                <span className="inline-flex items-center gap-0.5 text-sky-200">
                  <span className="inline-block h-1.5 w-1.5 border border-sky-400 bg-yellow-200" />
                  <span>当前</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-rose-300">
                  <span className="inline-block h-1.5 w-1.5 border border-red-400 bg-red-950" />
                  <span>Boss</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-amber-200">
                  <span className="inline-block h-1.5 w-1.5 border border-yellow-300 bg-amber-900" />
                  <span>宝</span>
                </span>
                {hasSecretRoomOnFloor && (
                  <span className="inline-flex items-center gap-0.5 text-rose-200">
                    <span className="inline-block h-1.5 w-1.5 border border-rose-400 bg-rose-950" />
                    <span>秘</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-0.5 text-[var(--px-muted)]">
                  <span className="inline-block h-1.5 w-1.5 border border-dashed border-[var(--px-card-border)] bg-[var(--px-badge-bg)]" />
                  <span>未探</span>
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
