import React from 'react';

export interface MapEmblemProps {
  x?: number;
  y?: number;
  scale?: number;
}

/* ============================================================================
 * CARTOGRAPHER ORNAMENTS & BEACONS
 * ========================================================================== */

/** Ornate 8-Point Gilded Cartographer's Compass Rose */
export function CompassRoseEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="0" r="26" fill="#fcf3dc" stroke="#8c5a2b" strokeWidth="2.2" />
      <circle cx="0" cy="0" r="22" fill="none" stroke="#d4a056" strokeWidth="1" strokeDasharray="2.5 2" />
      <circle cx="0" cy="0" r="14" fill="none" stroke="#c89454" strokeWidth="0.8" opacity="0.65" />
      {/* Minor diagonal points */}
      <polygon points="-12,-12 -2.5,-5.5 -5.5,-2.5" fill="#b45309" opacity="0.8" />
      <polygon points="12,-12 5.5,-2.5 2.5,-5.5" fill="#b45309" opacity="0.8" />
      <polygon points="-12,12 -5.5,2.5 -2.5,5.5" fill="#b45309" opacity="0.8" />
      <polygon points="12,12 2.5,5.5 5.5,2.5" fill="#b45309" opacity="0.8" />
      {/* Major N/S/E/W compass needles (split light/dark facets) */}
      <polygon points="0,-19 4.5,-3 0,-6.5" fill="#dc2626" />
      <polygon points="0,-19 -4.5,-3 0,-6.5" fill="#991b1b" />
      <polygon points="0,19 4.5,3 0,6.5" fill="#7c4a21" />
      <polygon points="0,19 -4.5,3 0,6.5" fill="#451a03" />
      <polygon points="-19,0 -3,-4.5 -6.5,0" fill="#7c4a21" />
      <polygon points="-19,0 -3,4.5 -6.5,0" fill="#451a03" />
      <polygon points="19,0 3,-4.5 6.5,0" fill="#7c4a21" />
      <polygon points="19,0 3,4.5 6.5,0" fill="#451a03" />
      <circle cx="0" cy="0" r="3.4" fill="#facc15" stroke="#593318" strokeWidth="1.1" />
      <circle cx="-0.8" cy="-0.8" r="1.1" fill="#fef9c3" />
      <text x="0" y="-28.5" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#7c2d12">N</text>
      <text x="0" y="35" textAnchor="middle" fontSize="7.2" fontWeight="800" fill="#7c4a21">S</text>
      <text x="-31" y="2.8" textAnchor="middle" fontSize="7.2" fontWeight="800" fill="#7c4a21">W</text>
      <text x="31" y="2.8" textAnchor="middle" fontSize="7.2" fontWeight="800" fill="#7c4a21">E</text>
    </g>
  );
}

/** Whimsical Illustrated Storybook Sea Whale spouting sparkling mist */
export function SeaWhaleEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Water foam ring */}
      <ellipse cx="0" cy="11" rx="28" ry="6" fill="#bae6fd" opacity="0.35" />
      <path d="M -24 11 Q -12 7 0 11 T 24 11" fill="none" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
      {/* Animated water spout */}
      <g opacity="0.85">
        <path d="M -4 -8 Q -6 -19 -14 -21" fill="none" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M -4 -8 Q -2 -20 6 -21" fill="none" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="-15" cy="-22" r="2.2" fill="#ffffff">
          <animate attributeName="opacity" values="0.9;0.2;0.9" dur="2.2s" repeatCount="indefinite" />
        </circle>
        <circle cx="7" cy="-22" r="2.2" fill="#ffffff">
          <animate attributeName="opacity" values="0.25;0.95;0.25" dur="2.2s" repeatCount="indefinite" />
        </circle>
      </g>
      {/* Whale body */}
      <path
        d="M -20 6 C -21 -8, -8 -13, 5 -9 C 14 -6, 17 2, 23 1 C 27 -5, 31 -7, 32 -3 C 29 1, 29 3, 33 5 C 28 8, 22 7, 17 6 C 8 10, -14 11, -20 6 Z"
        fill="#1e4e79"
        stroke="#0f2942"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Pale belly grooves */}
      <path d="M -18 5 C -10 10, 4 10, 12 6 C 4 5, -8 4, -18 5 Z" fill="#93c5fd" opacity="0.82" />
      {/* Dorsal highlight */}
      <path d="M -13 -6 C -6 -10, 2 -9, 8 -5" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
      {/* Friendly eye + rosy cheek */}
      <circle cx="-11" cy="0" r="1.8" fill="#0f172a" />
      <circle cx="-11.6" cy="-0.6" r="0.6" fill="#ffffff" />
      <ellipse cx="-8" cy="2.6" rx="2.4" ry="1.2" fill="#f472b6" opacity="0.55" />
    </g>
  );
}

/** Miniature Gilded Storybook Sailing Clipper */
export function SailingClipperEmblem({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <path d="M -15 9 Q 0 13 16 9" fill="none" stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      {/* Hull */}
      <path d="M -13 2 L 13 2 L 9 8 L -9 8 Z" fill="#8b4513" stroke="#3b1d08" strokeWidth="1.3" />
      <line x1="-10" y1="4.5" x2="10" y2="4.5" stroke="#f59e0b" strokeWidth="1" />
      {/* Mast */}
      <line x1="0" y1="2" x2="0" y2="-16" stroke="#451a03" strokeWidth="1.5" />
      {/* Billowing Sails */}
      <path d="M 0 -14 Q 11 -9 9 -1 L 0 -1 Z" fill="#fffbeb" stroke="#b45309" strokeWidth="1" />
      <path d="M -1 -12 Q -9 -7 -8 -1 L -1 -1 Z" fill="#fef3c7" stroke="#b45309" strokeWidth="1" />
      {/* Pennant */}
      <polygon points="0,-16 7,-14.5 0,-13" fill="#ef4444" />
    </g>
  );
}

/** Pulsing Current-Location Radar Beacon */
export function CurrentLocationBeacon({
  x = 0,
  y = 0,
  color = '#ef4444',
  ringRadius = 30,
}: {
  x?: number;
  y?: number;
  color?: string;
  ringRadius?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none">
      <circle cx="0" cy="0" r={ringRadius} fill="none" stroke={color} strokeWidth="2.4" opacity="0.8">
        <animate
          attributeName="r"
          values={`${ringRadius * 0.65};${ringRadius * 1.4};${ringRadius * 0.65}`}
          dur="2.2s"
          repeatCount="indefinite"
        />
        <animate attributeName="opacity" values="0.88;0.05;0.88" dur="2.2s" repeatCount="indefinite" />
      </circle>
      <circle cx="0" cy="0" r={ringRadius * 0.72} fill="#fde047" opacity="0.22">
        <animate
          attributeName="r"
          values={`${ringRadius * 0.55};${ringRadius * 0.92};${ringRadius * 0.55}`}
          dur="1.8s"
          repeatCount="indefinite"
        />
      </circle>
    </g>
  );
}

/* ============================================================================
 * LEVEL 3 — COUNTRY LEVEL EMBLEMS (绒星联邦 · 国家全图)
 * ========================================================================== */

/** 1. 星绒海湾省 — Emerald Valley & Coastal Bay (Cabin + Lighthouse + Hills) */
export function CountryEmeraldBayIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Ornate medallion shadow & backing */}
      <circle cx="0" cy="2" r="32" fill="#1e293b" opacity="0.28" />
      <circle cx="0" cy="0" r="31" fill="#ecfdf5" stroke="#b45309" strokeWidth="2.8" />
      <circle cx="0" cy="0" r="27.5" fill="#bae6fd" stroke="#f59e0b" strokeWidth="1" />
      {/* Sky sun & tiny cloud */}
      <circle cx="-13" cy="-14" r="5" fill="#fde047" />
      <rect x="4" y="-17" width="12" height="4" rx="2" fill="#ffffff" opacity="0.9" />
      {/* Rolling emerald valley hills */}
      <path d="M -27 6 Q -12 -9 4 4 T 27 2 L 27 14 L -27 14 Z" fill="#22c55e" />
      <path d="M -27 10 Q -8 0 12 10 L 27 10 L 27 18 L -27 18 Z" fill="#15803d" />
      {/* Turquoise bay waves at bottom */}
      <path d="M -23 14 Q -10 10 0 14 T 23 14 A 27.5 27.5 0 0 1 -23 14 Z" fill="#0284c7" />
      <path d="M -16 17 Q -8 14 0 17 T 16 17" fill="none" stroke="#bae6fd" strokeWidth="1.6" strokeLinecap="round" />
      {/* Cozy timber cabin on left hill */}
      <g transform="translate(-9, 1)">
        <rect x="4" y="-11" width="3" height="6" fill="#7c2d12" />
        <circle cx="5.5" cy="-14" r="2" fill="#ffffff" opacity="0.8">
          <animate attributeName="cy" values="-13;-18;-13" dur="2.8s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.85;0.1;0.85" dur="2.8s" repeatCount="indefinite" />
        </circle>
        <rect x="-8" y="-3" width="16" height="10" fill="#d99a5b" stroke="#451a03" strokeWidth="1.2" />
        <polygon points="-10,-3 0,-11 10,-3" fill="#dc2626" stroke="#451a03" strokeWidth="1.2" />
        <rect x="-2" y="1.5" width="4" height="5.5" fill="#7c2d12" />
        <rect x="-6" y="0" width="3" height="3" fill="#fde047" />
        <rect x="3" y="0" width="3" height="3" fill="#fde047" />
      </g>
      {/* Striped coastal lighthouse on right headland */}
      <g transform="translate(13, 0)">
        {/* Sweeping golden beam */}
        <polygon points="0,-13 15,-18 15,-9" fill="#fef08a" opacity="0.62">
          <animate attributeName="opacity" values="0.25;0.78;0.25" dur="2.4s" repeatCount="indefinite" />
        </polygon>
        <polygon points="-4,8 -2.5,-11 2.5,-11 4,8" fill="#ffffff" stroke="#1e293b" strokeWidth="1.1" />
        <rect x="-3.4" y="-7" width="6.8" height="3.2" fill="#ef4444" />
        <rect x="-3.8" y="0" width="7.6" height="3.5" fill="#ef4444" />
        <rect x="-3" y="-14" width="6" height="3.2" fill="#fde047" stroke="#7c2d12" strokeWidth="0.9" />
        <polygon points="-3.8,-14 0,-18 3.8,-14" fill="#dc2626" stroke="#450a0a" strokeWidth="0.9" />
      </g>
      {/* Outer gilded crest ring */}
      <circle cx="0" cy="0" r="31" fill="none" stroke="#92400e" strokeWidth="2.6" />
      <circle cx="0" cy="-31" r="3" fill="#facc15" stroke="#78350f" strokeWidth="1" />
    </g>
  );
}

/** 2. 极光雪峰省 — Aurora Snow Peaks (Twin Peaks + Aurora Ribbon + Ice Citadel) */
export function CountryAuroraPeaksIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="30" fill="#0f172a" opacity="0.28" />
      <circle cx="0" cy="0" r="29" fill="#0f172a" stroke="#64748b" strokeWidth="2.6" />
      <circle cx="0" cy="0" r="25.8" fill="#172554" stroke="#94a3b8" strokeWidth="0.9" />
      {/* Shimmering Aurora Ribbon */}
      <path
        d="M -21 -9 Q -9 -19 2 -11 T 22 -14"
        fill="none"
        stroke="#34d399"
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity="0.72"
      >
        <animate attributeName="opacity" values="0.45;0.9;0.45" dur="3.4s" repeatCount="indefinite" />
      </path>
      <path
        d="M -18 -6 Q -6 -16 5 -8 T 20 -11"
        fill="none"
        stroke="#a78bfa"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Twinkling stars */}
      <circle cx="-13" cy="-16" r="1.2" fill="#fef08a" />
      <circle cx="11" cy="-18" r="1.1" fill="#e0f2fe" />
      {/* Twin Alpine Peaks */}
      <polygon points="-24,15 -9,-9 6,15" fill="#475569" stroke="#1e293b" strokeWidth="1.2" />
      <polygon points="-9,-9 -14,-1 -9,-3 -4,-1" fill="#f8fafc" />
      <polygon points="-2,15 11,-12 24,15" fill="#64748b" stroke="#1e293b" strokeWidth="1.2" />
      <polygon points="11,-12 5,-2 11,-4 17,-2" fill="#ffffff" />
      {/* Crystalline Ice Citadel Spire between peaks */}
      <polygon points="0,14 -4,2 0,-7 4,2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1" />
      <polygon points="0,14 -8,8 -6,2 -2,6" fill="#7dd3fc" stroke="#e0f2fe" strokeWidth="0.8" />
      <polygon points="0,14 8,8 6,2 2,6" fill="#0284c7" stroke="#e0f2fe" strokeWidth="0.8" />
      {/* Frosty base */}
      <path d="M -22 14 Q 0 10 22 14 A 25.8 25.8 0 0 1 -22 14 Z" fill="#cbd5e1" />
      <circle cx="0" cy="0" r="29" fill="none" stroke="#64748b" strokeWidth="2.4" />
    </g>
  );
}

/** 3. 珊瑚群岛省 — Coral Archipelago (Palm Island + Coral Reef + Pearl Spire) */
export function CountryCoralIslesIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="30" fill="#0f172a" opacity="0.26" />
      <circle cx="0" cy="0" r="29" fill="#0c4a6e" stroke="#0e7490" strokeWidth="2.6" />
      <circle cx="0" cy="0" r="25.8" fill="#38bdf8" stroke="#67e8f9" strokeWidth="0.9" />
      {/* Warm tropical horizon */}
      <path d="M -25.8 2 L 25.8 2 A 25.8 25.8 0 0 1 -25.8 2 Z" fill="#0284c7" />
      {/* Sandy crescent island */}
      <path d="M -20 7 Q -4 -3 16 7 Q 0 12 -20 7 Z" fill="#fde68a" stroke="#b45309" strokeWidth="1.1" />
      {/* Curved Coconut Palm Tree */}
      <path d="M -8 5 Q -12 -4 -9 -12" fill="none" stroke="#92400e" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M -9 -12 Q -18 -14 -20 -8" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M -9 -12 Q -2 -17 2 -11" fill="none" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M -9 -12 Q -12 -19 -5 -19" fill="none" stroke="#4ade80" strokeWidth="2.2" strokeLinecap="round" />
      {/* Pearl Spire on right side of island */}
      <polygon points="8,5 5,-8 11,-8" fill="#fdf2f8" stroke="#be185d" strokeWidth="1" />
      <circle cx="8" cy="-11" r="4" fill="#fff1f2" stroke="#f472b6" strokeWidth="1.1" />
      <circle cx="7" cy="-12" r="1.4" fill="#ffffff" />
      {/* Pink & Coral Reef Fan in foreground water */}
      <g transform="translate(-1, 14)">
        <path d="M -12 4 Q -10 -2 -14 -5 M -12 4 Q -8 -1 -7 -4" fill="none" stroke="#fb7185" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 10 4 Q 8 -2 13 -5 M 10 4 Q 6 -1 5 -3" fill="none" stroke="#fb923c" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M -10 7 Q 0 4 10 7" fill="none" stroke="#a5f3fc" strokeWidth="1.4" strokeLinecap="round" />
      </g>
      <circle cx="0" cy="0" r="29" fill="none" stroke="#0e7490" strokeWidth="2.4" />
    </g>
  );
}

/** 4. 赤枫高原省 — Crimson Maple Highland (Maple Mountains + Torii Pagoda + Lanterns) */
export function CountryCrimsonHighlandIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="30" fill="#291002" opacity="0.28" />
      <circle cx="0" cy="0" r="29" fill="#fef3c7" stroke="#991b1b" strokeWidth="2.6" />
      <circle cx="0" cy="0" r="25.8" fill="#fed7aa" stroke="#ea580c" strokeWidth="0.9" />
      {/* Crimson Autumn Sun */}
      <circle cx="9" cy="-11" r="7" fill="#fb923c" opacity="0.85" />
      {/* Maple Mountain Ridge */}
      <polygon points="-25,13 -11,-6 4,13" fill="#c2410c" />
      <polygon points="-4,13 13,-4 25,13" fill="#9a3412" />
      {/* Crimson Torii / Pagoda Silhouette */}
      <g transform="translate(-1, 2)">
        <path d="M -13 -8 Q 0 -11 13 -8 L 11 -5 Q 0 -7 -11 -5 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="1" />
        <rect x="-9" y="-3" width="18" height="2.4" fill="#b91c1c" />
        <rect x="-7.5" y="-5" width="2.6" height="15" fill="#991b1b" />
        <rect x="4.9" y="-5" width="2.6" height="15" fill="#991b1b" />
        {/* Hanging glowing lanterns */}
        <circle cx="-11" cy="0" r="2.6" fill="#fde047" stroke="#b45309" strokeWidth="0.8" />
        <circle cx="11" cy="0" r="2.6" fill="#fde047" stroke="#b45309" strokeWidth="0.8" />
      </g>
      {/* Autumn hill foreground + maple dots */}
      <path d="M -23 13 Q 0 7 23 13 A 25.8 25.8 0 0 1 -23 13 Z" fill="#7c2d12" />
      <circle cx="-14" cy="-12" r="2" fill="#dc2626" />
      <circle cx="-17" cy="-8" r="1.5" fill="#f97316" />
      <circle cx="15" cy="-14" r="1.8" fill="#dc2626" />
      <circle cx="0" cy="0" r="29" fill="none" stroke="#991b1b" strokeWidth="2.4" />
    </g>
  );
}

/* ============================================================================
 * LEVEL 2 — CITY LEVEL EMBLEMS (星绒海湾省 · 城市群图)
 * ========================================================================== */

/** 1. 绒海市 — Fluffbay Metro (Forest Valley + Harbour Clocktower + Train Bridge) */
export function CityFluffbayIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="32" fill="#1e293b" opacity="0.3" />
      <circle cx="0" cy="0" r="31" fill="#fffbeb" stroke="#b45309" strokeWidth="2.8" />
      <circle cx="0" cy="0" r="27.5" fill="#e0f2fe" stroke="#f59e0b" strokeWidth="1" />
      {/* Green forest hills behind */}
      <path d="M -27 4 Q -13 -12 4 3 T 27 0 L 27 14 L -27 14 Z" fill="#4ade80" />
      <path d="M -27 9 Q -4 -2 27 8 L 27 16 L -27 16 Z" fill="#16a34a" />
      {/* Arched stone railway viaduct bridge */}
      <path
        d="M -24 5 L 8 5 L 8 15 L 4 15 A 4 4 0 0 0 -4 15 L -8 15 A 4 4 0 0 0 -16 15 L -24 15 Z"
        fill="#a8a29e"
        stroke="#44403c"
        strokeWidth="1.1"
      />
      {/* Miniature emerald express crossing bridge */}
      <rect x="-18" y="0.5" width="9" height="4.2" rx="1" fill="#059669" stroke="#064e3b" strokeWidth="0.8" />
      <rect x="-7.5" y="0.5" width="9" height="4.2" rx="1" fill="#fbbf24" stroke="#78350f" strokeWidth="0.8" />
      <rect x="-16" y="1.6" width="2.5" height="1.8" fill="#fef08a" />
      <rect x="-5.5" y="1.6" width="2.5" height="1.8" fill="#fef08a" />
      {/* Harbour Clocktower on right */}
      <g transform="translate(13, 0)">
        <rect x="-6" y="-12" width="12" height="25" fill="#e2b887" stroke="#593318" strokeWidth="1.2" />
        <polygon points="-8,-12 0,-21 8,-12" fill="#dc2626" stroke="#450a0a" strokeWidth="1.2" />
        <circle cx="0" cy="-6" r="3.8" fill="#ffffff" stroke="#78350f" strokeWidth="1" />
        <line x1="0" y1="-6" x2="0" y2="-8.5" stroke="#1e293b" strokeWidth="1" />
        <line x1="0" y1="-6" x2="2" y2="-6" stroke="#dc2626" strokeWidth="1" />
        <rect x="-2.2" y="4" width="4.4" height="8" rx="2" fill="#7c2d12" />
      </g>
      {/* Harbour turquoise water at base */}
      <path d="M -23 14 Q 0 10 23 14 A 27.5 27.5 0 0 1 -23 14 Z" fill="#0284c7" />
      <path d="M -14 18 Q 0 15 14 18" fill="none" stroke="#bae6fd" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="0" cy="0" r="31" fill="none" stroke="#b45309" strokeWidth="2.8" />
    </g>
  );
}

/** 2. 霜冠雪原市 — Frostcrown Alpine City (Snow Chalets + Steaming Onsen + Gondola) */
export function CityFrostcrownIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="29" fill="#0f172a" opacity="0.26" />
      <circle cx="0" cy="0" r="28" fill="#eff6ff" stroke="#3b82f6" strokeWidth="2.4" />
      <circle cx="0" cy="0" r="24.8" fill="#dbeafe" />
      {/* Snowy peaks */}
      <polygon points="-24,10 -8,-14 8,10" fill="#93c5fd" />
      <polygon points="-8,-14 -14,-5 -8,-7 -2,-5" fill="#ffffff" />
      <polygon points="-2,10 13,-10 24,10" fill="#60a5fa" />
      <polygon points="13,-10 8,-3 13,-5 18,-3" fill="#ffffff" />
      {/* Cable Gondola Wire & Car */}
      <line x1="-20" y1="-12" x2="20" y2="-4" stroke="#334155" strokeWidth="1" />
      <g transform="translate(2, -7.5)">
        <line x1="0" y1="0" x2="0" y2="3.5" stroke="#334155" strokeWidth="1" />
        <rect x="-4" y="3.5" width="8" height="5.5" rx="1.5" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.9" />
        <rect x="-2.5" y="4.8" width="5" height="2.4" fill="#fef08a" />
      </g>
      {/* Snow Chalet left */}
      <g transform="translate(-10, 7)">
        <rect x="-7" y="-4" width="14" height="9" fill="#92400e" stroke="#451a03" strokeWidth="1" />
        <polygon points="-9,-4 0,-11 9,-4" fill="#ffffff" stroke="#64748b" strokeWidth="1" />
        <rect x="-4.5" y="-1" width="3.5" height="3.5" fill="#fde047" />
        <rect x="1.5" y="-1" width="3.5" height="3.5" fill="#fde047" />
      </g>
      {/* Steaming Onsen right */}
      <g transform="translate(10, 11)">
        <ellipse cx="0" cy="1" rx="10" ry="5" fill="#64748b" stroke="#ffffff" strokeWidth="1.2" />
        <ellipse cx="0" cy="1" rx="8" ry="3.4" fill="#22d3ee" />
        <path d="M -3 -2 Q -5 -6 -2 -9" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.85">
          <animate attributeName="opacity" values="0.9;0.2;0.9" dur="2.4s" repeatCount="indefinite" />
        </path>
        <path d="M 3 -2 Q 5 -6 2 -9" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
      </g>
      <circle cx="0" cy="0" r="28" fill="none" stroke="#2563eb" strokeWidth="2.4" />
    </g>
  );
}

/** 3. 苍穹星港城 — Skyport Citadel (Brass Dome + Floating Airship + Astrolabe) */
export function CitySkyportIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="29" fill="#1e1b4b" opacity="0.28" />
      <circle cx="0" cy="0" r="28" fill="#1e1b4b" stroke="#a855f7" strokeWidth="2.4" />
      <circle cx="0" cy="0" r="24.8" fill="#312e81" />
      {/* Astrolabe brass rings */}
      <ellipse cx="0" cy="0" rx="20" ry="8" fill="none" stroke="#fbbf24" strokeWidth="0.9" opacity="0.55" transform="rotate(-20)" />
      <ellipse cx="0" cy="0" rx="20" ry="8" fill="none" stroke="#38bdf8" strokeWidth="0.8" opacity="0.5" transform="rotate(25)" />
      {/* Floating Striped Airship */}
      <g transform="translate(-8, -10)">
        <ellipse cx="0" cy="0" rx="10" ry="5" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
        <path d="M -9 0 L 9 0" stroke="#fef3c7" strokeWidth="1.6" />
        <polygon points="-10,0 -14,-3 -13,3" fill="#dc2626" />
        <rect x="-3" y="5" width="6" height="2.8" rx="0.8" fill="#7c2d12" />
      </g>
      {/* Brass Observatory Dome Citadel */}
      <g transform="translate(5, 7)">
        <path d="M -12 8 L -10 -2 L 10 -2 L 12 8 Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.1" />
        <path d="M -9 -2 A 9 9 0 0 1 9 -2 Z" fill="#eab308" stroke="#78350f" strokeWidth="1.1" />
        <line x1="0" y1="-11" x2="0" y2="-16" stroke="#fde047" strokeWidth="1.4" />
        <circle cx="0" cy="-16.5" r="2" fill="#38bdf8" />
        <rect x="-3" y="1" width="6" height="6" rx="2" fill="#fde047" />
      </g>
      {/* Fluffy cloud shelf at bottom */}
      <path d="M -21 15 Q -10 10 0 14 T 21 14 A 24.8 24.8 0 0 1 -21 15 Z" fill="#e0e7ff" opacity="0.9" />
      <circle cx="0" cy="0" r="28" fill="none" stroke="#8b5cf6" strokeWidth="2.4" />
    </g>
  );
}

/** 4. 琥珀砂海城 — Amber Oasis City (Sandstone Clocktower + Oasis Palms + Caravan) */
export function CityAmberOasisIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="29" fill="#451a03" opacity="0.28" />
      <circle cx="0" cy="0" r="28" fill="#fef3c7" stroke="#d97706" strokeWidth="2.4" />
      <circle cx="0" cy="0" r="24.8" fill="#fde68a" />
      {/* Golden sand dunes */}
      <path d="M -25 8 Q -8 -4 10 8 T 25 6 L 25 22 L -25 22 Z" fill="#f59e0b" />
      <path d="M -25 12 Q 4 4 25 12 L 25 25 L -25 25 Z" fill="#d97706" />
      {/* Oasis Lagoon */}
      <ellipse cx="-6" cy="14" rx="12" ry="4.5" fill="#06b6d4" stroke="#cffafe" strokeWidth="1" />
      {/* Oasis Palms */}
      <path d="M -14 12 Q -16 3 -13 -3" fill="none" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M -13 -3 Q -20 -5 -21 0 M -13 -3 Q -7 -7 -4 -2" fill="none" stroke="#15803d" strokeWidth="2.1" strokeLinecap="round" />
      {/* Sandstone Clocktower & Arch */}
      <g transform="translate(9, 2)">
        <rect x="-7" y="-12" width="14" height="22" fill="#f5d0a9" stroke="#78350f" strokeWidth="1.2" />
        <path d="M -8 -12 Q 0 -20 8 -12 Z" fill="#b45309" stroke="#451a03" strokeWidth="1.1" />
        <circle cx="0" cy="-6" r="3.4" fill="#fffbeb" stroke="#78350f" strokeWidth="0.9" />
        <line x1="0" y1="-6" x2="1.8" y2="-7.5" stroke="#78350f" strokeWidth="1" />
        <path d="M -3 10 L -3 3 A 3 3 0 0 1 3 3 L 3 10 Z" fill="#451a03" />
      </g>
      {/* Caravan canopy tent */}
      <polygon points="-6,9 -1,3 4,9" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.9" />
      <circle cx="0" cy="0" r="28" fill="none" stroke="#d97706" strokeWidth="2.4" />
    </g>
  );
}

/* ============================================================================
 * LEVEL 1 — TOWN LEVEL EMBLEMS (绒海市辖区 · 各个小镇)
 * ========================================================================== */

/** 1. 东东绒谷小镇 — Timber Cabin + Chimney Smoke + Koi Pond + Apple Tree */
export function TownDongdongIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="24" rx="28" ry="8" fill="#14532d" opacity="0.28" />
      <circle cx="0" cy="0" r="31" fill="#fefce8" stroke="#15803d" strokeWidth="2.8" />
      <circle cx="0" cy="0" r="27.5" fill="#bbf7d0" stroke="#86efac" strokeWidth="1" />
      {/* Sky top arc */}
      <path d="M -27 -4 A 27.5 27.5 0 0 1 27 -4 Z" fill="#e0f2fe" />
      {/* Mini Koi Pond at bottom-left */}
      <ellipse cx="-10" cy="14" rx="12" ry="6.2" fill="#0ea5e9" stroke="#0369a1" strokeWidth="1.2" />
      <ellipse cx="-12" cy="13.5" rx="3.2" ry="1.4" fill="#fb923c" />
      <ellipse cx="-7" cy="15.5" rx="2.4" ry="1.1" fill="#facc15" />
      {/* Chimney + Animated Rising Smoke */}
      <rect x="6" y="-17" width="4.5" height="9" fill="#8c5242" stroke="#3b1d08" strokeWidth="0.9" />
      <circle cx="8.5" cy="-21" r="2.4" fill="#ffffff" opacity="0.82">
        <animate attributeName="cy" values="-19;-25;-19" dur="3s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.85;0.12;0.85" dur="3s" repeatCount="indefinite" />
      </circle>
      {/* Cozy Timber Cabin */}
      <rect x="-15" y="-5" width="26" height="15" rx="1.2" fill="#d99a5b" stroke="#451a03" strokeWidth="1.4" />
      <polygon points="-18,-5 -2,-19 14,-5" fill="#c2410c" stroke="#451a03" strokeWidth="1.4" />
      <rect x="-4.5" y="2" width="6" height="8" fill="#7c2d12" stroke="#451a03" strokeWidth="0.9" />
      <rect x="-12" y="-1" width="5.5" height="5.5" rx="0.8" fill="#fde047" stroke="#451a03" strokeWidth="0.9" />
      <rect x="3.5" y="-1" width="5.5" height="5.5" rx="0.8" fill="#fde047" stroke="#451a03" strokeWidth="0.9" />
      {/* Apple Tree right */}
      <g transform="translate(17, 5)">
        <rect x="-1.8" y="2" width="3.6" height="9" fill="#6b3e1f" />
        <circle cx="0" cy="-3" r="8" fill="#16a34a" stroke="#14532d" strokeWidth="1.1" />
        <circle cx="-2.8" cy="-4.5" r="1.8" fill="#ef4444" />
        <circle cx="3" cy="-2" r="1.8" fill="#ef4444" />
        <circle cx="0" cy="-7" r="1.5" fill="#ef4444" />
      </g>
      <circle cx="0" cy="0" r="31" fill="none" stroke="#15803d" strokeWidth="2.8" />
    </g>
  );
}

/** 2. 潮汐灯塔海滨镇 — Striped Lighthouse + Rotating Beam + Sailboat + Beach */
export function TownSeasideIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="24" rx="28" ry="8" fill="#0c4a6e" opacity="0.28" />
      <circle cx="0" cy="0" r="31" fill="#ecfeff" stroke="#0284c7" strokeWidth="2.8" />
      <circle cx="0" cy="0" r="27.5" fill="#bae6fd" stroke="#7dd3fc" strokeWidth="1" />
      {/* Deep turquoise ocean */}
      <path d="M -27.5 4 L 27.5 4 A 27.5 27.5 0 0 1 -27.5 4 Z" fill="#0ea5e9" />
      <path d="M -20 15 Q -10 12 0 15 T 20 15" fill="none" stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round" />
      {/* Golden sandy beach on left */}
      <path d="M -26 6 Q -8 1 2 14 L -22 18 Z" fill="#fde68a" stroke="#d97706" strokeWidth="1" />
      {/* Sailboat on right waves */}
      <g transform="translate(13, 8)">
        <path d="M -7 2 L 7 2 L 5 5.5 L -5 5.5 Z" fill="#9a3412" />
        <polygon points="0,-8 6,1 0,1" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.6" />
        <polygon points="-1,-6 -5,1 -1,1" fill="#fef3c7" />
      </g>
      {/* Striped Red-White Lighthouse */}
      <g transform="translate(-8, 4)">
        {/* Sweeping Golden Beacon Beam */}
        <polygon points="0,-19 28,-25 28,-12" fill="#fef08a" opacity="0.68">
          <animate attributeName="opacity" values="0.2;0.82;0.2" dur="2.2s" repeatCount="indefinite" />
        </polygon>
        <polygon points="-6,9 -3.5,-16 3.5,-16 6,9" fill="#ffffff" stroke="#1e293b" strokeWidth="1.2" />
        <rect x="-4.5" y="-11" width="9" height="4" fill="#ef4444" />
        <rect x="-5.3" y="-2" width="10.6" height="4.5" fill="#ef4444" />
        <rect x="-4.5" y="-20" width="9" height="4" fill="#fde047" stroke="#78350f" strokeWidth="1" />
        <polygon points="-5.5,-20 0,-25 5.5,-20" fill="#dc2626" stroke="#450a0a" strokeWidth="1" />
      </g>
      <circle cx="0" cy="0" r="31" fill="none" stroke="#0284c7" strokeWidth="2.8" />
    </g>
  );
}

/** 3. K404 午夜迷雾铁道 — Viaduct Bridge + Purple-Gold Locomotive + Signal Lamp */
export function TownK404TrainIcon({
  x = 0,
  y = 0,
  scale = 1,
  purified = false,
}: MapEmblemProps & { purified?: boolean }) {
  const accent = purified ? '#c084fc' : '#f43f5e';
  const rim = purified ? '#9333ea' : '#be123c';
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="23" rx="26" ry="7" fill="#090418" opacity="0.4" />
      <circle cx="0" cy="0" r="29" fill="#140b29" stroke={rim} strokeWidth="2.6" />
      <circle cx="0" cy="0" r="25.8" fill="#1e103b" stroke={accent} strokeWidth="0.9" />
      {/* Midnight mist & stars */}
      <circle cx="-13" cy="-14" r="1.4" fill="#fef08a" />
      <circle cx="10" cy="-16" r="1.1" fill="#e9d5ff" />
      <circle cx="17" cy="-9" r="1.3" fill="#38bdf8" />
      <ellipse cx="0" cy="14" rx="22" ry="7" fill="#6d28d9" opacity="0.32" />
      {/* Stone Viaduct Bridge */}
      <path
        d="M -25 7 L 25 7 L 25 19 L 17 19 A 5 5 0 0 0 7 19 L 3 19 A 5 5 0 0 0 -7 19 L -11 19 A 5 5 0 0 0 -21 19 L -25 19 Z"
        fill="#312e81"
        stroke="#6366f1"
        strokeWidth="1"
      />
      {/* Purple-Gold K404 Locomotive */}
      <g transform="translate(-2, 0)">
        {/* Golden Headlight Cone */}
        <polygon points="14,1 26,-5 26,6" fill="#fde047" opacity="0.52">
          <animate attributeName="opacity" values="0.3;0.78;0.3" dur="1.9s" repeatCount="indefinite" />
        </polygon>
        <rect x="-15" y="-5" width="27" height="11" rx="2" fill="#4c1d95" stroke="#fbbf24" strokeWidth="1.2" />
        <rect x="-15" y="-9" width="10" height="5" rx="1" fill="#581c87" stroke="#fbbf24" strokeWidth="1" />
        <rect x="4" y="-10" width="4" height="5" fill="#fbbf24" />
        {/* Warm glowing train windows */}
        <rect x="-12" y="-3" width="4" height="3.5" rx="0.6" fill="#fde047" />
        <rect x="-5" y="-3" width="4" height="3.5" rx="0.6" fill="#fde047" />
        <rect x="2" y="-3" width="4" height="3.5" rx="0.6" fill={purified ? '#38bdf8' : '#fb7185'} />
        {/* Cowcatcher & wheels */}
        <polygon points="12,6 17,6 12,1" fill="#fbbf24" />
        <circle cx="-10" cy="6.5" r="2.2" fill="#f59e0b" />
        <circle cx="-2" cy="6.5" r="2.2" fill="#f59e0b" />
        <circle cx="6" cy="6.5" r="2.2" fill="#f59e0b" />
      </g>
      {/* Signal Lamp post on left */}
      <rect x="-20" y="-14" width="2" height="21" fill="#94a3b8" />
      <circle cx="-19" cy="-14" r="2.8" fill={purified ? '#4ade80' : '#f43f5e'}>
        <animate attributeName="opacity" values="1;0.3;1" dur="1.6s" repeatCount="indefinite" />
      </circle>
      <circle cx="0" cy="0" r="29" fill="none" stroke={rim} strokeWidth="2.6" />
    </g>
  );
}

/** 4. 云杉温泉雪岭镇 — Snow Pine + Steaming Rock Pool */
export function TownSpruceOnsenIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="27" fill="#0f172a" opacity="0.22" />
      <circle cx="0" cy="0" r="26" fill="#f0f9ff" stroke="#64748b" strokeWidth="2.2" />
      <circle cx="0" cy="0" r="23" fill="#dbeafe" />
      {/* Snow Pine Trees */}
      <g transform="translate(-10, -2)">
        <rect x="-1.6" y="4" width="3.2" height="7" fill="#593318" />
        <polygon points="0,-13 -9,4 9,4" fill="#1e464d" />
        <polygon points="0,-13 -5,-4 5,-4" fill="#ffffff" />
      </g>
      <g transform="translate(11, -3)">
        <rect x="-1.5" y="4" width="3" height="6" fill="#593318" />
        <polygon points="0,-11 -8,4 8,4" fill="#2c5f66" />
        <polygon points="0,-11 -4.5,-3 4.5,-3" fill="#ffffff" />
      </g>
      {/* Steaming Rock Onsen Pool */}
      <ellipse cx="0" cy="11" rx="14" ry="6.5" fill="#64748b" stroke="#ffffff" strokeWidth="1.5" />
      <ellipse cx="0" cy="11" rx="11" ry="4.5" fill="#38bdf8" />
      <path d="M -4 6 Q -6 1 -3 -3" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85">
        <animate attributeName="opacity" values="0.85;0.2;0.85" dur="2.5s" repeatCount="indefinite" />
      </path>
      <path d="M 4 6 Q 7 1 4 -4" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
      <circle cx="0" cy="0" r="26" fill="none" stroke="#64748b" strokeWidth="2.2" />
    </g>
  );
}

/** 5. 枫影古巷学园镇 — Maple Lanterns + Academy Clocktower */
export function TownMapleAcademyIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="2" r="27" fill="#451a03" opacity="0.24" />
      <circle cx="0" cy="0" r="26" fill="#fff7ed" stroke="#b45309" strokeWidth="2.2" />
      <circle cx="0" cy="0" r="23" fill="#ffedd5" />
      {/* Maple foliage left */}
      <circle cx="-12" cy="-4" r="8.5" fill="#dc2626" opacity="0.92" />
      <circle cx="-15" cy="-7" r="4.5" fill="#f97316" />
      {/* Vintage Academy Clocktower */}
      <g transform="translate(5, 2)">
        <rect x="-7" y="-10" width="14" height="22" fill="#9a3412" stroke="#451a03" strokeWidth="1.1" />
        <polygon points="-9,-10 0,-19 9,-10" fill="#7c2d12" stroke="#451a03" strokeWidth="1.1" />
        <circle cx="0" cy="-4" r="3.6" fill="#fffbeb" stroke="#451a03" strokeWidth="0.9" />
        <line x1="0" y1="-4" x2="0" y2="-6.5" stroke="#1e293b" strokeWidth="0.9" />
        <line x1="0" y1="-4" x2="2" y2="-4" stroke="#dc2626" strokeWidth="0.9" />
        <rect x="-2.5" y="4" width="5" height="8" rx="2" fill="#fde047" />
      </g>
      {/* Hanging Alley Lanterns */}
      <path d="M -20 6 Q -9 9 0 6" fill="none" stroke="#78350f" strokeWidth="1" />
      <circle cx="-14" cy="9" r="3" fill="#ef4444" stroke="#fef08a" strokeWidth="0.9" />
      <circle cx="-6" cy="9.5" r="3" fill="#facc15" stroke="#9a3412" strokeWidth="0.9" />
      <circle cx="0" cy="0" r="26" fill="none" stroke="#b45309" strokeWidth="2.2" />
    </g>
  );
}

/* ============================================================================
 * LEVEL 0 — SEASIDE TOWN INTERIOR LANDMARK DIORAMAS (潮汐灯塔海滨镇 · 内部)
 * ========================================================================== */

/** 1. 潮汐海滨车站 — Coastal Station + Parked Train (adapts to K404 Express skin!) */
export function SeasideStationIcon({
  x = 0,
  y = 0,
  scale = 1,
  isK404Skin = false,
}: MapEmblemProps & { isK404Skin?: boolean }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Platform base */}
      <rect x="-46" y="14" width="92" height="9" rx="2.5" fill="#94a3b8" stroke="#334155" strokeWidth="1.3" />
      <line x1="-44" y1="17" x2="44" y2="17" stroke="#facc15" strokeWidth="1.5" strokeDasharray="5 4" />
      {/* Coastal Station House */}
      <rect x="-32" y="-10" width="46" height="24" rx="1.5" fill="#fff7ed" stroke="#451a03" strokeWidth="1.4" />
      <polygon points="-37,-10 -9,-25 19,-10" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.4" />
      {/* Station Clock & Door */}
      <circle cx="-9" cy="-16" r="4" fill="#ffffff" stroke="#0c4a6e" strokeWidth="1" />
      <line x1="-9" y1="-16" x2="-9" y2="-18.5" stroke="#0f172a" strokeWidth="0.9" />
      <line x1="-9" y1="-16" x2="-7" y2="-16" stroke="#dc2626" strokeWidth="0.9" />
      <rect x="-25" y="-3" width="10" height="9" rx="1" fill="#7dd3fc" stroke="#0369a1" strokeWidth="1" />
      <rect x="-11" y="-1" width="9" height="15" rx="1" fill="#7c2d12" stroke="#451a03" strokeWidth="1" />
      <rect x="2" y="-3" width="9" height="9" rx="1" fill="#7dd3fc" stroke="#0369a1" strokeWidth="1" />
      {/* Parked Train beside station */}
      <g transform="translate(26, 2)">
        <rect
          x="-16"
          y="-6"
          width="34"
          height="16"
          rx="3"
          fill={isK404Skin ? '#4c1d95' : '#059669'}
          stroke={isK404Skin ? '#fbbf24' : '#064e3b'}
          strokeWidth="1.4"
        />
        <rect
          x="-14"
          y="4"
          width="30"
          height="2.6"
          fill={isK404Skin ? '#fbbf24' : '#fef3c7'}
        />
        <rect x="-12" y="-3" width="7" height="5" rx="1" fill="#fde047" />
        <rect x="-2" y="-3" width="7" height="5" rx="1" fill="#fde047" />
        <rect x="8" y="-3" width="7" height="5" rx="1" fill={isK404Skin ? '#38bdf8' : '#e0f2fe'} />
        <circle cx="-9" cy="11" r="2.5" fill="#1e293b" />
        <circle cx="1" cy="11" r="2.5" fill="#1e293b" />
        <circle cx="11" cy="11" r="2.5" fill="#1e293b" />
      </g>
    </g>
  );
}

/** 2. 潮汐赶海滩 — Golden Cove with 3 Sparkling Tide Pools + Starfish & Bucket */
export function SeasideTidePoolIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* 3 Sparkling Tide Pools */}
      <ellipse cx="-24" cy="4" rx="17" ry="8.5" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.5" />
      <ellipse cx="-26" cy="2.5" rx="10" ry="4" fill="#bae6fd" opacity="0.7" />
      <ellipse cx="14" cy="8" rx="19" ry="9" fill="#0ea5e9" stroke="#0369a1" strokeWidth="1.5" />
      <ellipse cx="12" cy="6.5" rx="11" ry="4.2" fill="#7dd3fc" opacity="0.7" />
      <ellipse cx="-4" cy="-10" rx="13" ry="6" fill="#22d3ee" stroke="#0891b2" strokeWidth="1.3" />
      {/* Coral Starfish */}
      <g transform="translate(-24, 4)">
        <polygon points="0,-4.5 1.2,-1.2 4.5,-1 1.8,1.1 2.8,4.3 0,2.3 -2.8,4.3 -1.8,1.1 -4.5,-1 -1.2,-1.2" fill="#fb7185" stroke="#be123c" strokeWidth="0.6" />
      </g>
      {/* Conch Shell & Pearls */}
      <ellipse cx="15" cy="8" rx="4.2" ry="2.8" fill="#fef3c7" stroke="#d97706" strokeWidth="0.9" />
      <circle cx="-4" cy="-10" r="2.2" fill="#ffffff">
        <animate attributeName="opacity" values="0.5;1;0.5" dur="1.8s" repeatCount="indefinite" />
      </circle>
      {/* Beachcombing Bucket & Spade */}
      <g transform="translate(30, -6)">
        <polygon points="-6,-4 6,-4 4.5,7 -4.5,7" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.1" />
        <path d="M -5 -4 Q 0 -10 5 -4" fill="none" stroke="#fde047" strokeWidth="1.2" />
        <line x1="8" y1="-8" x2="11" y2="5" stroke="#eab308" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="8.5" y="4" width="5" height="4" rx="1" fill="#38bdf8" />
      </g>
    </g>
  );
}

/** 3. 栈桥深海钓台 — Wooden Fishing Pier + Harbor Lamp + Bobber & Jumping Fish */
export function SeasideFishingPierIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Water ripples beneath pier */}
      <ellipse cx="8" cy="14" rx="44" ry="11" fill="#0369a1" opacity="0.35" />
      {/* Pier support pilings */}
      {[-28, -10, 8, 26].map((px) => (
        <rect key={px} x={px} y="2" width="4.5" height="14" fill="#593318" stroke="#291002" strokeWidth="0.9" />
      ))}
      {/* Wooden Pier Deck */}
      <rect x="-34" y="-6" width="68" height="10" rx="2" fill="#b4743e" stroke="#451a03" strokeWidth="1.4" />
      {[-24, -14, -4, 6, 16, 26].map((lx) => (
        <line key={lx} x1={lx} y1="-5.5" x2={lx} y2="3.5" stroke="#6b3e1e" strokeWidth="1" />
      ))}
      {/* Harbor Lantern Post */}
      <rect x="-24" y="-22" width="3" height="16" fill="#451a03" />
      <rect x="-26" y="-27" width="7" height="6" rx="1.5" fill="#fde047" stroke="#92400e" strokeWidth="1" />
      {/* Fishing Rod & Line with Bobber */}
      <path d="M 24 -6 Q 36 -20 46 -12" fill="none" stroke="#78350f" strokeWidth="2" strokeLinecap="round" />
      <line x1="46" y1="-12" x2="46" y2="9" stroke="#e0f2fe" strokeWidth="1" strokeDasharray="2 2" />
      <circle cx="46" cy="10" r="2.6" fill="#ef4444" stroke="#ffffff" strokeWidth="0.9">
        <animate attributeName="cy" values="9.5;12;9.5" dur="1.8s" repeatCount="indefinite" />
      </circle>
      {/* Jumping Silver Marlin / Sea Fish */}
      <g transform="translate(18, 12)">
        <path d="M -8 0 Q 0 -6 8 0 Q 0 5 -8 0 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1" />
        <polygon points="-8,0 -12,-3 -11,3" fill="#0284c7" />
        <circle cx="4" cy="-0.6" r="1" fill="#0f172a" />
      </g>
    </g>
  );
}

/** 4. 星穹古灯塔 — Tall Red-White Celestial Lighthouse with Rotating Golden Beam */
export function SeasideLighthouseIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Rocky Cliff Promontory */}
      <path d="M -26 26 L -18 10 L 18 10 L 28 26 Z" fill="#64748b" stroke="#334155" strokeWidth="1.4" />
      <path d="M -18 10 L -6 16 L 10 12 L 18 10 Z" fill="#94a3b8" opacity="0.6" />
      {/* Rotating Golden Celestial Light Beam */}
      <g transform="translate(0, -24)">
        <polygon points="0,0 -54,-16 -54,14" fill="#fef08a" opacity="0.45">
          <animate attributeName="opacity" values="0.18;0.68;0.18" dur="2.8s" repeatCount="indefinite" />
        </polygon>
        <polygon points="0,0 50,-12 50,12" fill="#fde047" opacity="0.32">
          <animate attributeName="opacity" values="0.62;0.15;0.62" dur="2.8s" repeatCount="indefinite" />
        </polygon>
      </g>
      {/* Tall Striped Lighthouse Tower */}
      <polygon points="-12,12 -7,-20 7,-20 12,12" fill="#ffffff" stroke="#1e293b" strokeWidth="1.5" />
      <polygon points="-10.5,4 -9.5,-3 9.5,-3 10.5,4" fill="#dc2626" />
      <polygon points="-8.7,-9 -7.7,-15 7.7,-15 8.7,-9" fill="#dc2626" />
      {/* Keeper Door & Porthole */}
      <rect x="-3" y="4" width="6" height="8" rx="2" fill="#7c2d12" />
      <circle cx="0" cy="-6" r="2.2" fill="#fde047" stroke="#1e293b" strokeWidth="0.9" />
      {/* Gallery Deck & Glowing Lantern Room */}
      <rect x="-10" y="-22" width="20" height="3" rx="1" fill="#1e293b" />
      <rect x="-6.5" y="-30" width="13" height="8" fill="#fef08a" stroke="#92400e" strokeWidth="1.2" />
      <circle cx="0" cy="-26" r="3" fill="#ffffff">
        <animate attributeName="r" values="2.5;3.8;2.5" dur="1.8s" repeatCount="indefinite" />
      </circle>
      {/* Cupola Roof & Star Finial */}
      <polygon points="-9,-30 0,-38 9,-30" fill="#dc2626" stroke="#450a0a" strokeWidth="1.3" />
      <circle cx="0" cy="-40" r="2.2" fill="#facc15" />
    </g>
  );
}

/** 5. 海獭阿浪小馆 — Sea-Otter Chef Seaside Café with Striped Awning & Coffee Sign */
export function SeasideOtterCafeIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Driftwood terrace deck */}
      <rect x="-32" y="13" width="64" height="7" rx="2" fill="#a16207" stroke="#451a03" strokeWidth="1.2" />
      {/* Cozy Café Cabin */}
      <rect x="-24" y="-8" width="48" height="21" rx="1.5" fill="#fef3c7" stroke="#593318" strokeWidth="1.4" />
      {/* Blue & White Striped Seaside Awning */}
      <polygon points="-28,-8 -22,-17 22,-17 28,-8" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.3" />
      {[-16, -4, 8].map((sx) => (
        <rect key={sx} x={sx} y="-16" width="6" height="8" fill="#ffffff" opacity="0.92" />
      ))}
      {/* Warm Café Counter Window & Door */}
      <rect x="-18" y="-3" width="18" height="10" rx="1.2" fill="#fde68a" stroke="#78350f" strokeWidth="1.1" />
      <rect x="6" y="-2" width="11" height="15" rx="1" fill="#92400e" stroke="#451a03" strokeWidth="1" />
      {/* Cute Sea-Otter Chef Mascot Head Sign on Roof */}
      <g transform="translate(0, -21)">
        <circle cx="-5.5" cy="-3.5" r="2.2" fill="#92400e" stroke="#451a03" strokeWidth="0.9" />
        <circle cx="5.5" cy="-3.5" r="2.2" fill="#92400e" stroke="#451a03" strokeWidth="0.9" />
        <circle cx="0" cy="0" r="6" fill="#b45309" stroke="#451a03" strokeWidth="1.1" />
        <ellipse cx="0" cy="1.2" rx="4.2" ry="3.2" fill="#fef3c7" />
        <circle cx="-2" cy="-1" r="0.9" fill="#0f172a" />
        <circle cx="2" cy="-1" r="0.9" fill="#0f172a" />
        <ellipse cx="0" cy="1" rx="1.4" ry="1" fill="#451a03" />
      </g>
      {/* Outdoor Seaside Parasol Table */}
      <g transform="translate(28, 3)">
        <line x1="0" y1="-8" x2="0" y2="10" stroke="#451a03" strokeWidth="1.4" />
        <path d="M -9 -6 Q 0 -14 9 -6 Z" fill="#f43f5e" stroke="#881337" strokeWidth="1" />
        <rect x="-5" y="2" width="10" height="2.4" fill="#d97706" />
      </g>
    </g>
  );
}

/** 6. 昭盛绒光集团大楼 — Obsidian-Gold Financial Skyscraper & Starlight Plaza Fountain */
export function TownZhaoshengTowerIcon({ x = 0, y = 0, scale = 1 }: MapEmblemProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="0" r="26" fill="#171130" stroke="#f59e0b" strokeWidth="2.4" />
      <circle cx="0" cy="0" r="23" fill="#1e1b4b" stroke="#fde68a" strokeWidth="0.9" opacity="0.9" />
      {/* Starry Harbor Backdrop */}
      <circle cx="-13" cy="-12" r="1.2" fill="#fef08a" />
      <circle cx="14" cy="-13" r="1.4" fill="#38bdf8" />
      <circle cx="16" cy="-4" r="1" fill="#f9a8d4" />
      {/* Marble Plaza Base */}
      <path d="M -21 11 A 23 23 0 0 0 21 11 Z" fill="#334155" />
      <rect x="-18" y="9" width="36" height="3" fill="#f59e0b" opacity="0.85" />
      {/* Left & Right Wing Towers */}
      <rect x="-15" y="-5" width="8" height="15" rx="1" fill="#312e81" stroke="#c084fc" strokeWidth="0.9" />
      <rect x="7" y="-3" width="8" height="13" rx="1" fill="#312e81" stroke="#c084fc" strokeWidth="0.9" />
      {/* Central Soaring Obsidian-Gold Zhaosheng Skyscraper */}
      <rect x="-7" y="-17" width="14" height="27" rx="1.2" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.2" />
      <polygon points="-5,-17 0,-22 5,-17" fill="#f59e0b" />
      <line x1="0" y1="-22" x2="0" y2="-25" stroke="#fef08a" strokeWidth="1.3" />
      {/* Lit Gold-Cyan Glass Office Windows */}
      {[-13, -9, -5, -1, 3].map((wy, idx) => (
        <g key={idx}>
          <rect x="-4.5" y={wy} width="3.5" height="2" fill={idx % 2 === 0 ? '#fde047' : '#38bdf8'} />
          <rect x="1" y={wy} width="3.5" height="2" fill={idx % 2 === 0 ? '#38bdf8' : '#fde047'} />
        </g>
      ))}
      {/* Plaza Starlight Fountain */}
      <ellipse cx="0" cy="14" rx="7" ry="2.2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.8" />
      <circle cx="0" cy="12" r="1.5" fill="#ffffff" />
    </g>
  );
}
