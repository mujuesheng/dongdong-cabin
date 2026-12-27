import React from 'react';

export interface MapEmblemProps {
  x?: number;
  y?: number;
  scale?: number;
  reducedMotion?: boolean;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/* ============================================================================
 * 16-BIT INTEGER-GRID PIXEL CREST SHELL (shapeRendering="crispEdges")
 * Compact 36x36 stepped octagonal brass/walnut pixel shield so our HD pixel
 * cartography maps shine unobstructed around every node!
 * ========================================================================== */

interface PixelCrestShellProps {
  rimColor: string;
  rimHighlight?: string;
  bgTop: string;
  bgBottom: string;
  pinTail?: boolean;
  children: React.ReactNode;
}

function PixelCrestShell({
  rimColor,
  rimHighlight = '#fef3c7',
  bgTop,
  bgBottom,
  pinTail = true,
  children,
}: PixelCrestShellProps) {
  return (
    <g shapeRendering="crispEdges">
      {/* Ground pixel shadow */}
      <rect x="-12" y="18" width="24" height="4" fill="#140a04" opacity="0.45" />
      <rect x="-8" y="21" width="16" height="2" fill="#140a04" opacity="0.3" />

      {/* Stepped map-pin pointer tail */}
      {pinTail && (
        <>
          <rect x="-4" y="16" width="8" height="3" fill="#1f1108" />
          <rect x="-2" y="19" width="4" height="3" fill="#1f1108" />
          <rect x="-2" y="16" width="4" height="3" fill={rimColor} />
        </>
      )}

      {/* Outer dark pixel ink silhouette (36x36 stepped octagon) */}
      <rect x="-14" y="-18" width="28" height="36" fill="#1f1108" />
      <rect x="-18" y="-14" width="36" height="28" fill="#1f1108" />
      <rect x="-16" y="-16" width="32" height="32" fill="#1f1108" />

      {/* Brass / biome metallic bevel frame */}
      <rect x="-12" y="-16" width="24" height="32" fill={rimColor} />
      <rect x="-16" y="-12" width="32" height="24" fill={rimColor} />
      <rect x="-14" y="-14" width="28" height="28" fill={rimColor} />
      {/* Top-left bright bevel glint */}
      <rect x="-12" y="-16" width="24" height="2" fill={rimHighlight} opacity="0.72" />
      <rect x="-16" y="-12" width="2" height="20" fill={rimHighlight} opacity="0.52" />

      {/* Inner dark inset border */}
      <rect x="-12" y="-12" width="24" height="24" fill="#1f1108" />

      {/* Inner 20x20 sky/ground canvas */}
      <rect x="-10" y="-10" width="20" height="12" fill={bgTop} />
      <rect x="-10" y="2" width="20" height="8" fill={bgBottom} />

      {/* Corner pixel brass rivets */}
      <rect x="-14" y="-14" width="2" height="2" fill={rimHighlight} />
      <rect x="12" y="-14" width="2" height="2" fill={rimHighlight} />
      <rect x="-14" y="12" width="2" height="2" fill={rimHighlight} />
      <rect x="12" y="12" width="2" height="2" fill={rimHighlight} />

      {/* 20x20 pixel biome emblem art */}
      {children}
    </g>
  );
}

/** Compact floating 16-bit diamond pin for Lv.0-B Seaside landmarks (never blocks painted HD art!) */
function PixelDiamondMarker({
  accent,
  highlight = '#fef9c3',
  children,
}: {
  accent: string;
  highlight?: string;
  children?: React.ReactNode;
}) {
  return (
    <g shapeRendering="crispEdges">
      {/* Soft ground shadow */}
      <rect x="-8" y="14" width="16" height="4" fill="#0f172a" opacity="0.4" />
      <rect x="-5" y="17" width="10" height="2" fill="#0f172a" opacity="0.25" />

      {/* Pointer tip */}
      <rect x="-3" y="11" width="6" height="3" fill="#1f1108" />
      <rect x="-1.5" y="14" width="3" height="3" fill="#1f1108" />
      <rect x="-1.5" y="11" width="3" height="3" fill={accent} />

      {/* Compact 26x26 stepped pixel jewel */}
      <rect x="-11" y="-13" width="22" height="26" fill="#1f1108" />
      <rect x="-13" y="-11" width="26" height="22" fill="#1f1108" />
      <rect x="-9" y="-11" width="18" height="22" fill={accent} />
      <rect x="-11" y="-9" width="22" height="18" fill={accent} />
      <rect x="-9" y="-11" width="18" height="2" fill={highlight} opacity="0.7" />
      <rect x="-9" y="-9" width="18" height="18" fill="#1f1108" />
      <rect x="-7" y="-7" width="14" height="14" fill="#fef9e7" />
      {children}
    </g>
  );
}

/* ============================================================================
 * CARTOGRAPHER ORNAMENTS & BEACONS (16-BIT PIXEL ART)
 * ========================================================================== */

/** Ornate 16-bit Pixel Gilded Cartographer's Compass Rose */
export function CompassRoseEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} shapeRendering="crispEdges">
      {/* Stepped octagonal dark-oak & brass compass medallion */}
      <rect x="-18" y="-22" width="36" height="44" fill="#241308" />
      <rect x="-22" y="-18" width="44" height="36" fill="#241308" />
      <rect x="-16" y="-20" width="32" height="40" fill="#d9a05b" />
      <rect x="-20" y="-16" width="40" height="32" fill="#d9a05b" />
      <rect x="-16" y="-20" width="32" height="2" fill="#fef3c7" opacity="0.7" />
      <rect x="-14" y="-18" width="28" height="36" fill="#5e3519" />
      <rect x="-18" y="-14" width="36" height="28" fill="#5e3519" />
      <rect x="-12" y="-16" width="24" height="32" fill="#fcf3dc" />
      <rect x="-16" y="-12" width="32" height="24" fill="#fcf3dc" />

      {/* Diagonal bronze pointers */}
      <rect x="-10" y="-10" width="4" height="4" fill="#b45309" />
      <rect x="-6" y="-6" width="4" height="4" fill="#d97706" />
      <rect x="6" y="-10" width="4" height="4" fill="#b45309" />
      <rect x="2" y="-6" width="4" height="4" fill="#d97706" />
      <rect x="-10" y="6" width="4" height="4" fill="#b45309" />
      <rect x="-6" y="2" width="4" height="4" fill="#d97706" />
      <rect x="6" y="6" width="4" height="4" fill="#b45309" />
      <rect x="2" y="2" width="4" height="4" fill="#d97706" />

      {/* North crimson pixel needle */}
      <rect x="-2" y="-14" width="4" height="12" fill="#dc2626" />
      <rect x="-1" y="-16" width="2" height="4" fill="#ef4444" />
      <rect x="0" y="-14" width="2" height="12" fill="#991b1b" />
      {/* South dark walnut needle */}
      <rect x="-2" y="2" width="4" height="12" fill="#7c4a21" />
      <rect x="-1" y="12" width="2" height="4" fill="#451a03" />
      <rect x="0" y="2" width="2" height="12" fill="#451a03" />
      {/* West & East needles */}
      <rect x="-14" y="-2" width="12" height="4" fill="#7c4a21" />
      <rect x="-16" y="-1" width="4" height="2" fill="#451a03" />
      <rect x="2" y="-2" width="12" height="4" fill="#7c4a21" />
      <rect x="12" y="-1" width="4" height="2" fill="#451a03" />

      {/* Gold center rivet */}
      <rect x="-3" y="-3" width="6" height="6" fill="#241308" />
      <rect x="-2" y="-2" width="4" height="4" fill="#facc15" />
      <rect x="-2" y="-2" width="2" height="2" fill="#fef9c3" />

      {/* Crisp pixel N badge */}
      <rect x="-6" y="-30" width="12" height="9" fill="#7f1d1d" stroke="#fef08a" strokeWidth="1" />
      <text x="0" y="-23" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#fef3c7">
        N
      </text>
    </g>
  );
}

/** Kept exported for backwards compatibility */
export function SeaWhaleEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} shapeRendering="crispEdges">
      <rect x="-10" y="-2" width="20" height="8" fill="#1e4e79" />
      <rect x="-8" y="4" width="14" height="3" fill="#93c5fd" />
      <rect x="10" y="-4" width="4" height="4" fill="#1e4e79" />
    </g>
  );
}

/** Kept exported for backwards compatibility */
export function SailingClipperEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} shapeRendering="crispEdges">
      <rect x="-8" y="2" width="16" height="4" fill="#8b4513" />
      <rect x="-1" y="-10" width="2" height="12" fill="#451a03" />
      <rect x="1" y="-9" width="7" height="8" fill="#fffbeb" />
    </g>
  );
}

/** Stepped 16-bit Pixel Radar Beacon for Current Player Location */
export function CurrentLocationBeacon({
  x = 0,
  y = 0,
  color = '#ef4444',
  ringRadius = 30,
  reducedMotion,
}: {
  x?: number;
  y?: number;
  color?: string;
  ringRadius?: number;
  reducedMotion?: boolean;
}) {
  const isReducedMotion = reducedMotion ?? prefersReducedMotion();
  const s1 = Math.round(ringRadius * 1.15);
  const s2 = Math.round(ringRadius * 1.55);
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" shapeRendering="crispEdges">
      <rect
        x={-s1 / 2}
        y={-s1 / 2}
        width={s1}
        height={s1}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        opacity="0.88"
      >
        {!isReducedMotion && (
          <>
            <animate attributeName="x" values={`${-s1 / 2};${-s2 / 2};${-s1 / 2}`} dur="2s" repeatCount="indefinite" />
            <animate attributeName="y" values={`${-s1 / 2};${-s2 / 2};${-s1 / 2}`} dur="2s" repeatCount="indefinite" />
            <animate attributeName="width" values={`${s1};${s2};${s1}`} dur="2s" repeatCount="indefinite" />
            <animate attributeName="height" values={`${s1};${s2};${s1}`} dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0.1;0.9" dur="2s" repeatCount="indefinite" />
          </>
        )}
      </rect>
      <rect
        x={-s1 / 2 + 4}
        y={-s1 / 2 + 4}
        width={s1 - 8}
        height={s1 - 8}
        fill="#fde047"
        opacity="0.22"
      >
        {!isReducedMotion && (
          <animate attributeName="opacity" values="0.32;0.08;0.32" dur="1.6s" repeatCount="indefinite" />
        )}
      </rect>
    </g>
  );
}

/* ============================================================================
 * LEVEL 3 — COUNTRY LEVEL 16-BIT PIXEL CRESTS (绒星联邦 · 国家全图)
 * ========================================================================== */

/** 1. 星绒海湾省 — Cozy Cabin + Emerald Hills + Bay Waves */
export function CountryEmeraldBayIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#d97706" rimHighlight="#fef08a" bgTop="#7dd3fc" bgBottom="#0284c7">
        {/* Emerald rolling hills */}
        <rect x="-10" y="0" width="20" height="4" fill="#22c55e" />
        <rect x="-10" y="2" width="12" height="4" fill="#15803d" />
        {/* Tiny pixel red-roof cabin */}
        <rect x="-7" y="-5" width="10" height="3" fill="#dc2626" />
        <rect x="-5" y="-7" width="6" height="2" fill="#ef4444" />
        <rect x="-6" y="-2" width="8" height="6" fill="#d99a5b" />
        <rect x="-3" y="0" width="2" height="4" fill="#7c2d12" />
        <rect x="-5" y="-1" width="2" height="2" fill="#fde047" />
        {/* Mini pixel striped lighthouse right */}
        <rect x="5" y="-7" width="3" height="11" fill="#ffffff" />
        <rect x="5" y="-5" width="3" height="2" fill="#dc2626" />
        <rect x="5" y="-1" width="3" height="2" fill="#dc2626" />
        <rect x="5" y="-9" width="3" height="2" fill="#fde047" />
        {/* Sparkling wave line */}
        <rect x="-8" y="6" width="6" height="2" fill="#bae6fd" />
        <rect x="1" y="7" width="7" height="2" fill="#bae6fd" />
      </PixelCrestShell>
    </g>
  );
}

/** 2. 极光雪峰省 — Northern Lights + Twin Snow Peaks + Ice Spire */
export function CountryAuroraPeaksIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#0284c7" rimHighlight="#bae6fd" bgTop="#0f172a" bgBottom="#cbd5e1">
        {/* Shimmering green-violet pixel aurora */}
        <rect x="-8" y="-8" width="6" height="2" fill="#34d399" />
        <rect x="-3" y="-9" width="7" height="2" fill="#6ee7b7" />
        <rect x="2" y="-7" width="6" height="2" fill="#a78bfa" />
        {/* Snow mountain peaks */}
        <rect x="-9" y="0" width="10" height="4" fill="#475569" />
        <rect x="-7" y="-3" width="6" height="3" fill="#94a3b8" />
        <rect x="-6" y="-5" width="4" height="2" fill="#ffffff" />
        <rect x="0" y="-1" width="9" height="5" fill="#64748b" />
        <rect x="2" y="-4" width="5" height="3" fill="#e2e8f0" />
        <rect x="3" y="-6" width="3" height="2" fill="#ffffff" />
        {/* Ice crystal center */}
        <rect x="-1" y="-2" width="2" height="8" fill="#38bdf8" />
        <rect x="-3" y="2" width="6" height="4" fill="#7dd3fc" />
      </PixelCrestShell>
    </g>
  );
}

/** 3. 珊瑚群岛省 — Golden Atoll + Palm Tree + Pink Coral Reef */
export function CountryCoralIslesIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#0891b2" rimHighlight="#a5f3fc" bgTop="#38bdf8" bgBottom="#0369a1">
        {/* Sun */}
        <rect x="5" y="-8" width="3" height="3" fill="#fde047" />
        {/* Sandy islet */}
        <rect x="-8" y="1" width="16" height="3" fill="#fde68a" />
        <rect x="-5" y="-1" width="10" height="2" fill="#f59e0b" />
        {/* Pixel palm tree */}
        <rect x="-4" y="-6" width="2" height="7" fill="#92400e" />
        <rect x="-8" y="-8" width="5" height="2" fill="#16a34a" />
        <rect x="-3" y="-9" width="5" height="2" fill="#22c55e" />
        <rect x="0" y="-7" width="3" height="2" fill="#4ade80" />
        {/* Pearl & coral */}
        <rect x="4" y="-4" width="3" height="5" fill="#fff1f2" />
        <rect x="-7" y="5" width="4" height="3" fill="#fb7185" />
        <rect x="3" y="5" width="4" height="3" fill="#fb923c" />
      </PixelCrestShell>
    </g>
  );
}

/** 4. 赤枫高原省 — Vermilion Torii + Crimson Maple Foliage */
export function CountryCrimsonHighlandIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#b91c1c" rimHighlight="#fed7aa" bgTop="#fdba74" bgBottom="#7c2d12">
        {/* Autumn maple sun */}
        <rect x="4" y="-8" width="4" height="4" fill="#fef08a" />
        {/* Maple foliage */}
        <rect x="-9" y="-6" width="5" height="5" fill="#dc2626" />
        <rect x="-8" y="-8" width="3" height="2" fill="#f97316" />
        {/* Vermilion Pixel Torii Gate */}
        <rect x="-7" y="-5" width="14" height="2" fill="#dc2626" />
        <rect x="-5" y="-2" width="10" height="2" fill="#b91c1c" />
        <rect x="-4" y="-4" width="2" height="10" fill="#991b1b" />
        <rect x="2" y="-4" width="2" height="10" fill="#991b1b" />
        {/* Glowing lanterns */}
        <rect x="-7" y="-2" width="2" height="3" fill="#fde047" />
        <rect x="5" y="-2" width="2" height="3" fill="#fde047" />
      </PixelCrestShell>
    </g>
  );
}

/* ============================================================================
 * LEVEL 2 — CITY LEVEL 16-BIT PIXEL CRESTS (星绒海湾省 · 城市群图)
 * ========================================================================== */

/** 1. 绒海市 — Harbour Clocktower + Express Bridge */
export function CityFluffbayIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#d97706" rimHighlight="#fef08a" bgTop="#bae6fd" bgBottom="#0284c7">
        {/* Green valley hill */}
        <rect x="-10" y="-1" width="14" height="5" fill="#22c55e" />
        {/* Stone bridge & mini train */}
        <rect x="-9" y="2" width="12" height="4" fill="#a8a29e" />
        <rect x="-7" y="0" width="8" height="2" fill="#059669" />
        <rect x="-5" y="0" width="2" height="1" fill="#fde047" />
        {/* Harbour clocktower */}
        <rect x="3" y="-6" width="6" height="12" fill="#e2b887" />
        <rect x="2" y="-8" width="8" height="2" fill="#dc2626" />
        <rect x="4" y="-10" width="4" height="2" fill="#ef4444" />
        <rect x="5" y="-4" width="2" height="2" fill="#ffffff" />
      </PixelCrestShell>
    </g>
  );
}

/** 2. 霜冠雪原市 — Snow Chalet + Alpine Peak */
export function CityFrostcrownIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#2563eb" rimHighlight="#dbeafe" bgTop="#dbeafe" bgBottom="#f8fafc">
        {/* Snowy mountain */}
        <rect x="-9" y="-2" width="12" height="6" fill="#60a5fa" />
        <rect x="-6" y="-6" width="6" height="4" fill="#93c5fd" />
        <rect x="-5" y="-8" width="4" height="2" fill="#ffffff" />
        {/* Warm snow chalet */}
        <rect x="0" y="0" width="8" height="6" fill="#92400e" />
        <rect x="-1" y="-2" width="10" height="2" fill="#ffffff" />
        <rect x="2" y="2" width="2" height="2" fill="#fde047" />
        <rect x="5" y="2" width="2" height="2" fill="#fde047" />
        {/* Ice spring */}
        <rect x="-8" y="5" width="7" height="3" fill="#22d3ee" />
      </PixelCrestShell>
    </g>
  );
}

/** 3. 苍穹星港城 — Brass Observatory Dome + Floating Airship */
export function CitySkyportIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#7c3aed" rimHighlight="#e9d5ff" bgTop="#1e1b4b" bgBottom="#e0e7ff">
        {/* Airship */}
        <rect x="-8" y="-7" width="8" height="4" fill="#f59e0b" />
        <rect x="-8" y="-5" width="8" height="1" fill="#fef3c7" />
        <rect x="-6" y="-3" width="4" height="2" fill="#7c2d12" />
        {/* Brass dome citadel */}
        <rect x="0" y="-2" width="8" height="4" fill="#eab308" />
        <rect x="2" y="-4" width="4" height="2" fill="#facc15" />
        <rect x="3" y="-7" width="2" height="3" fill="#38bdf8" />
        <rect x="-1" y="2" width="10" height="5" fill="#94a3b8" />
        <rect x="3" y="3" width="2" height="4" fill="#fde047" />
      </PixelCrestShell>
    </g>
  );
}

/** 4. 琥珀砂海城 — Sandstone Spire + Oasis Palm */
export function CityAmberOasisIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#d97706" rimHighlight="#fef3c7" bgTop="#fde68a" bgBottom="#d97706">
        {/* Oasis pool */}
        <rect x="-8" y="4" width="9" height="4" fill="#06b6d4" />
        {/* Palm */}
        <rect x="-6" y="-2" width="2" height="6" fill="#78350f" />
        <rect x="-9" y="-4" width="4" height="2" fill="#15803d" />
        <rect x="-5" y="-5" width="4" height="2" fill="#22c55e" />
        {/* Sandstone tower */}
        <rect x="2" y="-5" width="6" height="11" fill="#f5d0a9" />
        <rect x="1" y="-7" width="8" height="2" fill="#b45309" />
        <rect x="3" y="-9" width="4" height="2" fill="#d97706" />
        <rect x="4" y="1" width="2" height="5" fill="#451a03" />
      </PixelCrestShell>
    </g>
  );
}

/* ============================================================================
 * LEVEL 1 — TOWN LEVEL 16-BIT PIXEL CRESTS (绒海市辖区 · 各个小镇)
 * ========================================================================== */

/** 1. 东东绒谷小镇 — Timber Cabin + Koi Pond */
export function TownDongdongIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#15803d" rimHighlight="#bbf7d0" bgTop="#bae6fd" bgBottom="#4ade80">
        {/* Cabin */}
        <rect x="-8" y="-4" width="12" height="3" fill="#c2410c" />
        <rect x="-6" y="-7" width="8" height="3" fill="#dc2626" />
        <rect x="1" y="-9" width="2" height="4" fill="#7c2d12" />
        <rect x="-7" y="-1" width="10" height="7" fill="#d99a5b" />
        <rect x="-3" y="2" width="3" height="4" fill="#7c2d12" />
        <rect x="-6" y="0" width="2" height="2" fill="#fde047" />
        <rect x="0" y="0" width="2" height="2" fill="#fde047" />
        {/* Sakura tree right */}
        <rect x="6" y="2" width="2" height="4" fill="#6b3e1f" />
        <rect x="4" y="-3" width="6" height="5" fill="#f472b6" />
        {/* Mini pond */}
        <rect x="-8" y="6" width="8" height="3" fill="#0ea5e9" />
      </PixelCrestShell>
    </g>
  );
}

/** 2. 潮汐灯塔海滨镇 — Striped Lighthouse + Sea Waves */
export function TownSeasideIcon({ x = 0, y = 0, scale = 1, reducedMotion }: MapEmblemProps) {
  const isReducedMotion = reducedMotion ?? prefersReducedMotion();
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#0284c7" rimHighlight="#bae6fd" bgTop="#7dd3fc" bgBottom="#0284c7">
        {/* Golden beach */}
        <rect x="-10" y="2" width="10" height="6" fill="#fde68a" />
        {/* Beacon glow */}
        <rect x="0" y="-8" width="9" height="3" fill="#fef08a" opacity="0.78">
          {!isReducedMotion && (
            <animate attributeName="opacity" values="0.25;0.88;0.25" dur="2.1s" repeatCount="indefinite" />
          )}
        </rect>
        {/* Pixel red-white lighthouse */}
        <rect x="-5" y="-5" width="6" height="11" fill="#ffffff" />
        <rect x="-5" y="-3" width="6" height="2" fill="#dc2626" />
        <rect x="-5" y="1" width="6" height="2" fill="#dc2626" />
        <rect x="-4" y="-8" width="4" height="3" fill="#fde047" />
        <rect x="-5" y="-10" width="6" height="2" fill="#dc2626" />
        {/* Sailboat */}
        <rect x="4" y="3" width="5" height="2" fill="#9a3412" />
        <rect x="5" y="-1" width="3" height="4" fill="#ffffff" />
      </PixelCrestShell>
    </g>
  );
}

/** 3. K404 午夜迷雾铁道 — Purple-Gold Locomotive + Signal Lamp */
export function TownK404TrainIcon({
  x = 0,
  y = 0,
  scale = 1,
  purified = false,
}: MapEmblemProps & { purified?: boolean }) {
  const rim = purified ? '#9333ea' : '#be123c';
  const hi = purified ? '#fde047' : '#fda4af';
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor={rim} rimHighlight={hi} bgTop="#140b29" bgBottom="#312e81">
        {/* Stars */}
        <rect x="-7" y="-8" width="2" height="2" fill="#fef08a" />
        <rect x="5" y="-7" width="2" height="2" fill="#38bdf8" />
        {/* Viaduct rail */}
        <rect x="-10" y="4" width="20" height="2" fill="#6366f1" />
        {/* K404 pixel train */}
        <rect x="-8" y="-2" width="15" height="6" fill="#581c87" />
        <rect x="-8" y="-5" width="5" height="3" fill="#6d28d9" />
        <rect x="2" y="-5" width="3" height="3" fill="#fbbf24" />
        <rect x="-6" y="-1" width="3" height="2" fill="#fde047" />
        <rect x="-1" y="-1" width="3" height="2" fill="#fde047" />
        <rect x="4" y="-1" width="2" height="2" fill={purified ? '#38bdf8' : '#fb7185'} />
        {/* Signal lamp */}
        <rect x="7" y="-2" width="3" height="4" fill="#fde047" opacity="0.7" />
      </PixelCrestShell>
    </g>
  );
}

/** 4. 云杉雪岭 · 雾岭老宅堡垒 — Snow Spruce Pines + Fortress Manor */
export function TownSpruceOnsenIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#0f766e" rimHighlight="#99f6e4" bgTop="#cbd5e1" bgBottom="#334155">
        {/* Spruce pines */}
        <rect x="-8" y="-3" width="4" height="7" fill="#134e4a" />
        <rect x="-7" y="-6" width="2" height="3" fill="#0f766e" />
        <rect x="5" y="-2" width="4" height="6" fill="#134e4a" />
        {/* 3-Story Stone Fortress Homestead */}
        <rect x="-3" y="-5" width="7" height="11" fill="#64748b" />
        <rect x="-4" y="-7" width="9" height="2" fill="#1e293b" />
        <rect x="-1" y="-3" width="2" height="2" fill="#fde047" />
        <rect x="2" y="-3" width="2" height="2" fill="#fde047" />
        <rect x="0" y="2" width="3" height="4" fill="#7c2d12" />
      </PixelCrestShell>
    </g>
  );
}

/** 5. 枫影古巷 · 绒谷第一学园 — Crimson Maple + Campus Clocktower */
export function TownMapleAcademyIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#2563eb" rimHighlight="#bfdbfe" bgTop="#ffedd5" bgBottom="#c2410c">
        {/* Maple canopy */}
        <rect x="-9" y="-5" width="6" height="6" fill="#dc2626" />
        <rect x="-8" y="-7" width="4" height="2" fill="#f97316" />
        {/* Academy clocktower */}
        <rect x="-1" y="-5" width="8" height="11" fill="#9a3412" />
        <rect x="-2" y="-7" width="10" height="2" fill="#7c2d12" />
        <rect x="1" y="-9" width="4" height="2" fill="#b45309" />
        <rect x="2" y="-3" width="3" height="3" fill="#ffffff" />
        <rect x="2" y="2" width="3" height="4" fill="#fde047" />
      </PixelCrestShell>
    </g>
  );
}

/** 6. 绒海金融港 · 昭盛集团大楼 — Obsidian-Gold Skyscraper */
export function TownZhaoshengTowerIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelCrestShell rimColor="#7c3aed" rimHighlight="#fde047" bgTop="#171130" bgBottom="#312e81">
        {/* Side wings */}
        <rect x="-8" y="-2" width="4" height="8" fill="#4c1d95" />
        <rect x="4" y="-1" width="4" height="7" fill="#4c1d95" />
        {/* Central obsidian-gold tower */}
        <rect x="-3" y="-8" width="6" height="14" fill="#0f172a" />
        <rect x="-1" y="-10" width="2" height="2" fill="#fbbf24" />
        <rect x="-2" y="-6" width="2" height="2" fill="#fde047" />
        <rect x="1" y="-6" width="2" height="2" fill="#38bdf8" />
        <rect x="-2" y="-2" width="2" height="2" fill="#38bdf8" />
        <rect x="1" y="-2" width="2" height="2" fill="#fde047" />
        <rect x="-2" y="2" width="4" height="2" fill="#fbbf24" />
      </PixelCrestShell>
    </g>
  );
}

/* ============================================================================
 * LEVEL 0-B — SEASIDE TOWN INTERIOR 16-BIT PIXEL MARKERS (潮汐灯塔海滨镇)
 * Non-obstructive crisp pixel markers so 100% of ui_map_seaside_hd.webp shines!
 * ========================================================================== */

/** 1. 潮汐海滨车站 — Compact Pixel Train Marker (tunnel & tracks painted in HD backdrop!) */
export function SeasideStationIcon({
  x = 0,
  y = 0,
  scale = 1,
  isK404Skin = false,
}: MapEmblemProps & { isK404Skin?: boolean }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelDiamondMarker accent={isK404Skin ? '#7c3aed' : '#0284c7'} highlight={isK404Skin ? '#fde047' : '#bae6fd'}>
        <rect x="-5" y="-3" width="10" height="6" fill={isK404Skin ? '#4c1d95' : '#059669'} />
        <rect x="-4" y="-2" width="2" height="2" fill="#fde047" />
        <rect x="-1" y="-2" width="2" height="2" fill="#fde047" />
        <rect x="2" y="-2" width="2" height="2" fill="#38bdf8" />
        <rect x="-4" y="3" width="2" height="2" fill="#1e293b" />
        <rect x="2" y="3" width="2" height="2" fill="#1e293b" />
      </PixelDiamondMarker>
    </g>
  );
}

/** 2. 潮汐赶海滩 — Compact Pixel Shell/Crab Marker (3 tide pools painted in HD backdrop!) */
export function SeasideTidePoolIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelDiamondMarker accent="#0ea5e9" highlight="#bae6fd">
        {/* Crisp pixel coral crab/starfish */}
        <rect x="-4" y="-2" width="8" height="5" fill="#ef4444" />
        <rect x="-6" y="-4" width="2" height="3" fill="#dc2626" />
        <rect x="4" y="-4" width="2" height="3" fill="#dc2626" />
        <rect x="-3" y="-1" width="2" height="2" fill="#ffffff" />
        <rect x="1" y="-1" width="2" height="2" fill="#ffffff" />
        <rect x="-5" y="3" width="10" height="2" fill="#38bdf8" />
      </PixelDiamondMarker>
    </g>
  );
}

/** 3. 栈桥深海钓台 — Compact Pixel Fishing Marker (wooden pier painted in HD backdrop!) */
export function SeasideFishingPierIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelDiamondMarker accent="#2563eb" highlight="#bfdbfe">
        {/* Crisp pixel sea fish + bobber */}
        <rect x="-4" y="-2" width="7" height="4" fill="#0284c7" />
        <rect x="-6" y="-3" width="2" height="6" fill="#38bdf8" />
        <rect x="1" y="-1" width="1" height="1" fill="#ffffff" />
        <rect x="2" y="-5" width="3" height="2" fill="#ef4444" />
      </PixelDiamondMarker>
    </g>
  );
}

/** 4. 星穹古灯塔 — Handcrafted 16-bit Pixel Striped Lighthouse on the Grassy Headland Summit! */
export function SeasideLighthouseIcon({ x = 0, y = 0, scale = 1, reducedMotion }: MapEmblemProps) {
  const isReducedMotion = reducedMotion ?? prefersReducedMotion();
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} shapeRendering="crispEdges">
      {/* Ground shadow on grassy cliff */}
      <rect x="-12" y="14" width="24" height="4" fill="#14532d" opacity="0.48" />

      {/* Pulsing Stepped Pixel Golden Lighthouse Beams */}
      <g opacity="0.55">
        <polygon points="-4,-24 -48,-36 -48,-12" fill="#fef08a">
          {!isReducedMotion && (
            <animate attributeName="opacity" values="0.22;0.75;0.22" dur="2.6s" repeatCount="indefinite" />
          )}
        </polygon>
        <polygon points="4,-24 44,-34 44,-14" fill="#fde047">
          {!isReducedMotion && (
            <animate attributeName="opacity" values="0.68;0.18;0.68" dur="2.6s" repeatCount="indefinite" />
          )}
        </polygon>
      </g>

      {/* Stone Pedestal */}
      <rect x="-11" y="10" width="22" height="5" fill="#1e293b" />
      <rect x="-9" y="11" width="18" height="3" fill="#64748b" />

      {/* Tower Dark Ink Outline */}
      <rect x="-9" y="-20" width="18" height="31" fill="#1e293b" />
      {/* White Masonry Body */}
      <rect x="-7" y="-18" width="14" height="28" fill="#f8fafc" />
      <rect x="3" y="-18" width="4" height="28" fill="#cbd5e1" />
      {/* Bold Red Pixel Stripes */}
      <rect x="-7" y="-13" width="14" height="5" fill="#dc2626" />
      <rect x="3" y="-13" width="4" height="5" fill="#991b1b" />
      <rect x="-7" y="-2" width="14" height="5" fill="#dc2626" />
      <rect x="3" y="-2" width="4" height="5" fill="#991b1b" />
      {/* Keeper Door & Porthole */}
      <rect x="-2" y="4" width="4" height="6" fill="#7c2d12" />
      <rect x="-1" y="-7" width="3" height="3" fill="#fde047" />

      {/* Gallery Balcony */}
      <rect x="-10" y="-22" width="20" height="3" fill="#1e293b" />
      <rect x="-8" y="-21" width="16" height="1" fill="#94a3b8" />

      {/* Glowing Pixel Lantern Room */}
      <rect x="-6" y="-29" width="12" height="7" fill="#1e293b" />
      <rect x="-4" y="-27" width="8" height="5" fill="#fef08a" />
      <rect x="-2" y="-26" width="4" height="3" fill="#ffffff">
        {!isReducedMotion && (
          <animate attributeName="opacity" values="1;0.45;1" dur="1.5s" repeatCount="indefinite" />
        )}
      </rect>

      {/* Red Stepped Pixel Cupola & Star Finial */}
      <rect x="-7" y="-31" width="14" height="2" fill="#991b1b" />
      <rect x="-5" y="-33" width="10" height="2" fill="#dc2626" />
      <rect x="-3" y="-35" width="6" height="2" fill="#ef4444" />
      <rect x="-1" y="-38" width="2" height="3" fill="#facc15" />
    </g>
  );
}

/** 5. 海獭阿浪小馆 — Compact Pixel Coffee/Soup Marker (wooden café deck painted in HD backdrop!) */
export function SeasideOtterCafeIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <PixelDiamondMarker accent="#d97706" highlight="#fde68a">
        {/* Warm steaming pixel teacup */}
        <rect x="-4" y="-1" width="7" height="5" fill="#b45309" />
        <rect x="3" y="0" width="2" height="3" fill="#92400e" />
        <rect x="-3" y="-1" width="5" height="2" fill="#fef3c7" />
        <rect x="-2" y="-5" width="1" height="3" fill="#94a3b8" />
        <rect x="1" y="-5" width="1" height="3" fill="#94a3b8" />
      </PixelDiamondMarker>
    </g>
  );
}
