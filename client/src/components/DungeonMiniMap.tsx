import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, Maximize2, X } from 'lucide-react';
import type { FloorMap, RoguelikeRoomDef, RoomKind } from '../lib/roguelikeDungeon';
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

const ROOM_STYLE: Record<
  RoomKind,
  { fill: string; stroke: string; short: string; legendLabel: string }
> = {
  start: { fill: '#064e3b', stroke: '#34d399', short: '起点', legendLabel: '起点房' },
  combat: { fill: '#1e293b', stroke: '#64748b', short: '战斗', legendLabel: '普通战斗房' },
  elite: { fill: '#581c87', stroke: '#fb923c', short: '精英', legendLabel: '精英房' },
  treasure: { fill: '#713f12', stroke: '#facc15', short: '奖励', legendLabel: '奖励房' },
  event: { fill: '#4c1d95', stroke: '#c084fc', short: '特殊', legendLabel: '特殊房' },
  parkour: { fill: '#881337', stroke: '#fb7185', short: '苦痛', legendLabel: '绒锋试炼' },
  portal: { fill: '#0c4a6e', stroke: '#38bdf8', short: '传送', legendLabel: '传送门房' },
  boss: { fill: '#450a0a', stroke: '#ef4444', short: 'Boss', legendLabel: 'Boss 房' },
};

/** Crisp mini pixel-art golden treasure chest SVG centered at (0, 0) */
function ChestGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <rect x={-6.5} y={-4.8} width={13} height={9.6} rx={1.4} fill="#451a03" />
      <rect x={-5.5} y={-0.6} width={11} height={4.4} fill="#b45309" />
      <rect x={-5.5} y={-3.8} width={11} height={3.2} rx={0.6} fill="#f59e0b" />
      <rect x={-4.5} y={-3.6} width={9} height={1.1} fill="#fef08a" />
      <rect x={-3.8} y={-3.8} width={1.4} height={7.6} fill="#facc15" />
      <rect x={2.4} y={-3.8} width={1.4} height={7.6} fill="#facc15" />
      <rect x={-5.5} y={-0.8} width={11} height={1} fill="#78350f" />
      <rect
        x={-1.5}
        y={-1.8}
        width={3}
        height={3.2}
        rx={0.5}
        fill="#fef08a"
        stroke="#78350f"
        strokeWidth={0.6}
      />
      <rect x={-0.5} y={-0.6} width={1} height={1.2} fill="#78350f" />
    </g>
  );
}

/** Crisp bold amber-gold exclamation mark for Special/Event rooms */
function EventExclamationGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <text
        x={0}
        y={4.4}
        textAnchor="middle"
        fontSize={13}
        fontWeight={900}
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fill="#facc15"
        stroke="#2e1065"
        strokeWidth={1.6}
        paintOrder="stroke"
        style={{ userSelect: 'none' }}
      >
        !
      </text>
    </g>
  );
}

/** Sharp purple-orange/crimson horned crossed-swords elite emblem */
function EliteEmblemGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      {/* Crossed blades */}
      <path
        d="M-6.2,-5.4 L-4.5,-6.2 L5.8,4.1 L4.1,5.8 Z"
        fill="#fb923c"
        stroke="#431407"
        strokeWidth={0.5}
      />
      <path
        d="M6.2,-5.4 L4.5,-6.2 L-5.8,4.1 L-4.1,5.8 Z"
        fill="#f43f5e"
        stroke="#4c0519"
        strokeWidth={0.5}
      />
      {/* Horned crest diamond center */}
      <path
        d="M-4.6,-2.6 L-6.2,-5.6 L-2.4,-3.8 L0,-6.2 L2.4,-3.8 L6.2,-5.6 L4.6,-2.6 L0,4.8 Z"
        fill="#f43f5e"
        stroke="#fde047"
        strokeWidth={0.7}
      />
      <polygon points="0,-2.6 2.1,0 0,2.5 -2.1,0" fill="#fef08a" />
    </g>
  );
}

/** Menacing horned red demon-beast skull / Boss sigil */
function BossSkullGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      {/* Sweeping curved demon horns */}
      <path
        d="M-4.2,-2.2 C-7.8,-3.5 -9.8,-6.2 -8.2,-8.6 C-6.4,-6.4 -5.2,-5.2 -2.6,-4.4 Z"
        fill="#ef4444"
        stroke="#fecaca"
        strokeWidth={0.45}
      />
      <path
        d="M4.2,-2.2 C7.8,-3.5 9.8,-6.2 8.2,-8.6 C6.4,-6.4 5.2,-5.2 2.6,-4.4 Z"
        fill="#ef4444"
        stroke="#fecaca"
        strokeWidth={0.45}
      />
      {/* Demon beast skull cranium & fanged jaw */}
      <path
        d="M-5.6,-2.6 C-5.6,-6.2 5.6,-6.2 5.6,-2.6 L5.2,1.6 L3.6,3.4 L2.6,5.6 L1.3,3.6 L0,5.8 L-1.3,3.6 L-2.6,5.6 L-3.6,3.4 L-5.2,1.6 Z"
        fill="#dc2626"
        stroke="#fca5a5"
        strokeWidth={0.65}
      />
      {/* Forehead boss crown ridge */}
      <path d="M-3.2,-4.2 L0,-5.4 L3.2,-4.2" fill="none" stroke="#fef08a" strokeWidth={0.85} />
      {/* Glowing demonic slit eyes */}
      <polygon points="-4.2,-1.5 -1.1,-0.2 -3.4,1.2" fill="#fef08a" />
      <polygon points="4.2,-1.5 1.1,-0.2 3.4,1.2" fill="#fef08a" />
      {/* Nasal void */}
      <polygon points="0,0.4 0.9,2.1 -0.9,2.1" fill="#450a0a" />
    </g>
  );
}

/** Subtle emerald camp/home emblem for Start room */
function StartCampGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M0,-5.4 L6.2,0.2 L4.4,0.2 L4.4,5 L-4.4,5 L-4.4,0.2 L-6.2,0.2 Z"
        fill="#34d399"
        stroke="#022c22"
        strokeWidth={0.6}
      />
      <rect x={-1.4} y={1.2} width={2.8} height={3.8} rx={0.5} fill="#064e3b" />
      <circle cx={0} cy={-1.4} r={1.1} fill="#a7f3d0" />
    </g>
  );
}

/** Bright cyan portal vortex ring for Portal room */
function PortalGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <circle
        cx={0}
        cy={0}
        r={5.2}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={1.6}
        strokeDasharray="6 2.5"
      />
      <circle cx={0} cy={0} r={3} fill="none" stroke="#7dd3fc" strokeWidth={1.2} />
      <circle cx={0} cy={0} r={1.3} fill="#e0f2fe" />
    </g>
  );
}

/** Crisp flame badge for legacy Parkour room */
function ParkourFlameGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M0,-5.6 C2.8,-2.8 4.4,-0.2 3.6,3 C2.8,5.2 -2.8,5.2 -3.6,3 C-4.4,-0.2 -2.2,-2.2 -1,-3.2 C-0.8,-1.8 0.2,-2.4 0,-5.6 Z"
        fill="#fb7185"
        stroke="#4c0519"
        strokeWidth={0.5}
      />
      <path d="M0,-1.4 C1.6,0.4 1.8,2.6 0,3.6 C-1.8,2.6 -1.6,0.4 0,-1.4 Z" fill="#fef08a" />
    </g>
  );
}

/** Subtle completed checkmark */
function DoneCheckGlyph({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M-3.8,0.2 L-1.1,3 L4.2,-2.8"
        fill="none"
        stroke="#94a3b8"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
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
  const [touchOpaque, setTouchOpaque] = useState(false);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 639px) and (orientation: portrait)').matches);
  useEffect(() => {
    const portrait = window.matchMedia('(max-width: 639px) and (orientation: portrait)');
    const sync = () => setCollapsed(portrait.matches);
    portrait.addEventListener('change', sync);
    return () => portrait.removeEventListener('change', sync);
  }, []);
  const visitedSet = new Set(visitedIds);
  const dynamicChestSet = new Set(roomsWithUnopenedChest ?? []);
  const currentRoom = floorMap.rooms[currentRoomId] ?? floorMap.rooms[floorMap.startRoomId];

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

  const cellW = expanded ? 86 : 48;
  const cellH = expanded ? 62 : 35;
  const padX = expanded ? 30 : 16;
  const padY = expanded ? 26 : 14;
  const nodeW = expanded ? 62 : 36;
  const nodeH = expanded ? 40 : 25;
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

  const renderSvgMap = () => (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      preserveAspectRatio="xMidYMid meet"
      className={
        expanded
          ? 'h-auto max-h-[66vh] w-full select-none'
          : 'block h-auto max-h-[128px] w-full max-w-[146px] sm:max-h-[168px] sm:max-w-[238px] [@media(max-height:480px)]:max-h-[76px] [@media(max-height:480px)]:max-w-[144px] select-none'
      }
    >
      {/* Subtle Translucent Blueprint Grid Background */}
      <rect
        x={0}
        y={0}
        width={svgW}
        height={svgH}
        rx={8}
        fill={expanded ? '#070c18' : 'rgba(7, 12, 24, 0.56)'}
        stroke={expanded ? '#1e293b' : 'rgba(56, 189, 248, 0.24)'}
        strokeWidth={1}
      />

      {/* Connecting Corridors & Vertical Shafts */}
      {edges.map(({ a, b, bothVisited, visible }) => {
        if (!visible) return null;
        const pa = centerOf(a);
        const pb = centerOf(b);
        const isVertical = a.gridX === b.gridX;
        return (
          <g key={`${a.id}-${b.id}`}>
            <line
              x1={pa.cx}
              y1={pa.cy}
              x2={pb.cx}
              y2={pb.cy}
              stroke={bothVisited ? (isVertical ? '#38bdf8' : '#94a3b8') : '#334155'}
              strokeWidth={expanded ? 5 : 3}
              strokeDasharray={bothVisited ? undefined : '4 3'}
              strokeLinecap="round"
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
        const st = ROOM_STYLE[rm.kind];
        const hasUnopenedChest =
          rm.chests.some((c) => !openedChestIds.includes(c.id)) || dynamicChestSet.has(rm.id);
        const hasUnusedEvent = Boolean(rm.eventShrine && !usedEventIds.includes(rm.eventShrine.id));

        const isTreasureCleared = isVisited && rm.kind === 'treasure' && !hasUnopenedChest;
        const isEventCleared = isVisited && rm.kind === 'event' && !hasUnusedEvent;
        const isCombatWithLoot = isVisited && rm.kind === 'combat' && hasUnopenedChest;
        const isBoss = rm.kind === 'boss';

        let fill = st.fill;
        let stroke = st.stroke;

        if (rm.kind === 'combat') {
          fill = isVisited ? '#1e293b' : '#0f172a';
          stroke = isCombatWithLoot ? '#facc15' : isVisited ? '#64748b' : '#475569';
        } else if (isTreasureCleared || isEventCleared) {
          fill = '#1e293b';
          stroke = '#64748b';
        }

        if (isCurrent && !isBoss) {
          stroke = '#38bdf8';
        }

        const glyphScale = expanded ? 1.18 : 1.02;
        const glyphY = expanded ? (rm.kind === 'combat' && !isCombatWithLoot ? 0 : -5) : 0;

        let glyph: ReactNode = null;
        if (rm.kind === 'combat') {
          // Normal combat room: completely clean/blank unless visited with an unopened chest!
          glyph = isCombatWithLoot ? <ChestGlyph scale={glyphScale * 0.92} /> : null;
        } else if (rm.kind === 'event') {
          glyph = isEventCleared ? (
            <DoneCheckGlyph scale={glyphScale} />
          ) : (
            <EventExclamationGlyph scale={glyphScale} />
          );
        } else if (rm.kind === 'treasure') {
          glyph = isTreasureCleared ? (
            <DoneCheckGlyph scale={glyphScale} />
          ) : (
            <ChestGlyph scale={glyphScale} />
          );
        } else if (rm.kind === 'elite') {
          glyph = <EliteEmblemGlyph scale={glyphScale} />;
        } else if (rm.kind === 'boss') {
          glyph = <BossSkullGlyph scale={glyphScale * 1.04} />;
        } else if (rm.kind === 'start') {
          glyph = <StartCampGlyph scale={glyphScale * 0.9} />;
        } else if (rm.kind === 'portal') {
          glyph = <PortalGlyph scale={glyphScale * 0.95} />;
        } else if (rm.kind === 'parkour') {
          glyph = <ParkourFlameGlyph scale={glyphScale * 0.95} />;
        }

        return (
          <g
            key={rm.id}
            transform={`translate(${cx}, ${cy})`}
            opacity={isVisited ? 1 : 0.84}
            onClick={() => {
              if (isVisited && !isCurrent) {
                soundEngine.playClick();
                onFastTravel(rm);
              }
            }}
            className={isVisited && !isCurrent ? 'cursor-pointer' : undefined}
          >
            <title>
              {isVisited
                ? `${rm.name}（${st.legendLabel}${isCombatWithLoot ? ' · 有未开宝箱' : ''} · 点击快速传送）`
                : `${st.legendLabel}（相邻未探索）`}
            </title>

            {/* Menacing pulsing crimson danger aura ring for Boss room */}
            {isBoss && (
              <>
                <rect
                  x={-nodeW / 2 - 4}
                  y={-nodeH / 2 - 4}
                  width={nodeW + 8}
                  height={nodeH + 8}
                  rx={0}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth={expanded ? 2.4 : 1.6}
                >
                  <animate
                    attributeName="opacity"
                    values="0.85;0.18;0.85"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                </rect>
                <rect
                  x={-nodeW / 2 - 2}
                  y={-nodeH / 2 - 2}
                  width={nodeW + 4}
                  height={nodeH + 4}
                  rx={0}
                  fill="#ef4444"
                  fillOpacity={0.14}
                  stroke="#ef4444"
                  strokeWidth={1.2}
                >
                  <animate
                    attributeName="opacity"
                    values="0.95;0.35;0.95"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                </rect>
              </>
            )}

            {/* Pulsing current-room halo */}
            {isCurrent && (
              <rect
                x={-nodeW / 2 - (isBoss ? 6 : 3)}
                y={-nodeH / 2 - (isBoss ? 6 : 3)}
                width={nodeW + (isBoss ? 12 : 6)}
                height={nodeH + (isBoss ? 12 : 6)}
                rx={0}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
              >
                <animate
                  attributeName="opacity"
                  values="1;0.3;1"
                  dur="1.4s"
                  repeatCount="indefinite"
                />
              </rect>
            )}

            {/* Crisp 16-bit Pixel Dungeon Room Box */}
            <rect
              x={-nodeW / 2 + 1.5}
              y={-nodeH / 2 + 1.5}
              width={nodeW}
              height={nodeH}
              rx={0}
              fill="#05040a"
              opacity={0.65}
            />
            <rect
              x={-nodeW / 2}
              y={-nodeH / 2}
              width={nodeW}
              height={nodeH}
              rx={0}
              fill={fill}
              stroke={stroke}
              strokeWidth={isBoss ? (expanded ? 2.6 : 2.1) : isCurrent ? 2.4 : 1.6}
              strokeDasharray={isVisited ? undefined : '3 2'}
            />
            <rect
              x={-nodeW / 2 + 1}
              y={-nodeH / 2 + 1}
              width={Math.max(2, nodeW - 2)}
              height={1.4}
              fill="#ffffff"
              opacity={0.18}
            />

            {/* Room Semantic Glyph */}
            {glyph && <g transform={`translate(0, ${glyphY})`}>{glyph}</g>}

            {/* Expanded Map Room Label (omit on clean empty combat rooms so they stay uncluttered) */}
            {expanded && (rm.kind !== 'combat' || isCombatWithLoot) && (
              <text
                x={0}
                y={13.5}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={800}
                fill={
                  isBoss
                    ? '#fca5a5'
                    : isCurrent
                      ? '#7dd3fc'
                      : isCombatWithLoot
                        ? '#fde047'
                        : isVisited
                          ? '#e2e8f0'
                          : '#cbd5e1'
                }
                style={{ userSelect: 'none' }}
              >
                {isCombatWithLoot ? '未开宝箱' : st.short}
              </text>
            )}

            {/* Live square pixel player blip on current room */}
            {isCurrent && (
              <rect
                x={nodeW / 2 - (expanded ? 6.5 : 5)}
                y={-nodeH / 2 + 1}
                width={expanded ? 6 : 4.5}
                height={expanded ? 6 : 4.5}
                fill="#fef08a"
                stroke="#0f172a"
                strokeWidth={1.2}
              />
            )}
          </g>
        );
      })}
    </svg>
  );

  if (expanded) {
    return (
      <div
        data-px-theme="dungeon"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-4"
        onClick={onToggleExpand}
      >
        <div
          className="px-modal flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head px-4 py-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--px-head-fg)]">
                <PixelUiIcon name="map" size={16} />
                <span>第 {floorMap.floorCode} 层 · {floorMap.stageName}（本层总览）</span>
              </h3>
              <div className="text-[11px] text-[var(--px-muted)]">
                当前：{currentRoom.name} · 已探索 {visitedIds.length}/{floorMap.roomList.length} 房 ·
                实框为已探、虚框为相邻可见 · 点击已探房可传送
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

          <div className="p-4">{renderSvgMap()}</div>

          {/* Semantic Legend matching the exact pixel mini-map room badges */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2.5 text-[11px] font-bold text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#1e293b" stroke="#64748b" strokeWidth={1.4} />
              </svg>
              <span>普通战斗房</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#4c1d95" stroke="#c084fc" strokeWidth={1.4} />
                <EventExclamationGlyph scale={0.76} />
              </svg>
              <span>特殊房</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#713f12" stroke="#facc15" strokeWidth={1.4} />
                <ChestGlyph scale={0.78} />
              </svg>
              <span>奖励房</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-orange-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#581c87" stroke="#fb923c" strokeWidth={1.4} />
                <EliteEmblemGlyph scale={0.78} />
              </svg>
              <span>精英房</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-rose-400">
              <svg width="22" height="16" viewBox="-11 -8 22 16">
                <rect x={-9.5} y={-6.5} width={19} height={13} rx={0} fill="#450a0a" stroke="#ef4444" strokeWidth={1.6} />
                <BossSkullGlyph scale={0.78} />
              </svg>
              <span>Boss 房</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#064e3b" stroke="#34d399" strokeWidth={1.4} />
                <StartCampGlyph scale={0.76} />
              </svg>
              <span>起点</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <svg width="20" height="14" viewBox="-10 -7 20 14">
                <rect x={-9} y={-6} width={18} height={12} rx={0} fill="#0c4a6e" stroke="#38bdf8" strokeWidth={1.4} />
                <PortalGlyph scale={0.78} />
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
      className={`group px-float-drawer p-2 transition-opacity duration-150 [@media(max-height:480px)]:p-1.5 ${
        touchOpaque
          ? 'opacity-100'
          : 'opacity-55 hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="min-w-0 [@media(max-width:420px)_and_(orientation:portrait)]:hidden">
          <div className="flex items-center gap-1.5 text-[10px] font-black text-sky-300">
            <span className="rounded bg-sky-500/25 px-1.5 py-0.5 font-mono text-sky-100">
              {floorMap.floorCode}
            </span>
            <span className="max-w-[54px] sm:max-w-[140px] truncate text-slate-100">
              {currentRoom.name}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={collapsed ? '展开小地图' : '折叠小地图（放大按键时可收起防遮挡）'}
            onClick={() => {
              soundEngine.playClick();
              setCollapsed((prev) => !prev);
            }}
            className="flex items-center justify-center rounded border border-slate-700/80 bg-slate-900/75 px-1 py-0.5 text-[9px] font-bold text-slate-300 hover:border-sky-400 hover:text-white"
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
            className={`flex items-center justify-center rounded border px-1 py-0.5 text-[9px] font-bold transition-colors ${
              touchOpaque
                ? 'border-sky-400/80 bg-sky-500/25 text-sky-100'
                : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-sky-400 hover:text-white'
            }`}
          >
            <Eye className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            title="放大本层地图 (M)"
            onClick={() => {
              soundEngine.playClick();
              onToggleExpand();
            }}
            className="flex shrink-0 items-center gap-0.5 rounded border border-slate-700/80 bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-bold text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            M
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="flex items-center justify-center">
            {renderSvgMap()}
          </div>

          <div className="mt-1 hidden items-center justify-between text-[9px] font-bold text-slate-300/90 sm:flex [@media(max-height:480px)]:hidden">
            <span>
              已探 {visitedIds.length}/{floorMap.roomList.length} 房
            </span>
            <span className="text-sky-300/90">
              {touchOpaque ? '已锁定显色 · 点房传送' : '悬停显色 · 点房传送'}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
