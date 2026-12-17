import React from 'react';

export type PixelArcadeIconId =
  | 'dungeon'
  | 'dorm'
  | 'train'
  | 'skyrunner3d'
  | 'rhythm'
  | 'breakout'
  | 'pinball'
  | 'cipher'
  | 'liarsBar'
  | 'landlord'
  | 'pacman'
  | 'minesweeper'
  | 'gomoku'
  | 'furry2048'
  | 'neonsnake'
  | 'memory'
  | 'galaga'
  | 'tetris'
  | 'archery'
  | 'monopoly'
  | 'whack'
  | 'mahjong'
  | 'racer'
  | 'gaokao'
  | 'csquiz'
  | 'demidovich'
  | 'leetcode100'
  | 'blackjack'
  | 'bubble';

export interface PixelArcadeIconProps {
  id: PixelArcadeIconId;
  size?: number;
  className?: string;
}

export interface PixelArcadeCartridgeIconProps {
  id: PixelArcadeIconId;
  size?: number;
  className?: string;
}

const CARTRIDGE_SOCKET_STYLE: Record<
  PixelArcadeIconId,
  { bg: string; rim: string; rivet: string }
> = {
  dungeon: { bg: '#162447', rim: '#38bdf8', rivet: '#7dd3fc' },
  dorm: { bg: '#26143b', rim: '#c084fc', rivet: '#e879f9' },
  train: { bg: '#30101e', rim: '#fb7185', rivet: '#fda4af' },
  skyrunner3d: { bg: '#11214a', rim: '#22d3ee', rivet: '#67e8f9' },
  rhythm: { bg: '#351238', rim: '#f472b6', rivet: '#67e8f9' },
  breakout: { bg: '#2c1140', rim: '#e879f9', rivet: '#38bdf8' },
  pinball: { bg: '#122940', rim: '#22d3ee', rivet: '#f472b6' },
  cipher: { bg: '#2f1f14', rim: '#fbbf24', rivet: '#38bdf8' },
  liarsBar: { bg: '#381c10', rim: '#fb923c', rivet: '#fde047' },
  landlord: { bg: '#103128', rim: '#34d399', rivet: '#facc15' },
  pacman: { bg: '#1b1130', rim: '#e879f9', rivet: '#facc15' },
  minesweeper: { bg: '#132736', rim: '#38bdf8', rivet: '#f87171' },
  gomoku: { bg: '#2e2114', rim: '#fcd34d', rivet: '#fde68a' },
  furry2048: { bg: '#381d0e', rim: '#fdba74', rivet: '#fef08a' },
  neonsnake: { bg: '#0e302a', rim: '#34d399', rivet: '#22d3ee' },
  memory: { bg: '#36132b', rim: '#fda4af', rivet: '#fde047' },
  galaga: { bg: '#131d47', rim: '#7dd3fc', rivet: '#f87171' },
  tetris: { bg: '#271342', rim: '#c4b5fd', rivet: '#22d3ee' },
  archery: { bg: '#16301a', rim: '#bef264', rivet: '#facc15' },
  monopoly: { bg: '#33240d', rim: '#fde047', rivet: '#34d399' },
  whack: { bg: '#13311a', rim: '#6ee7b7', rivet: '#fb923c' },
  mahjong: { bg: '#0f2f2b', rim: '#5eead4', rivet: '#f87171' },
  racer: { bg: '#331126', rim: '#fcd34d', rivet: '#fb7185' },
  gaokao: { bg: '#102e2c', rim: '#6ee7b7', rivet: '#facc15' },
  csquiz: { bg: '#112642', rim: '#7dd3fc', rivet: '#fde047' },
  demidovich: { bg: '#261f18', rim: '#fcd34d', rivet: '#7dd3fc' },
  leetcode100: { bg: '#102438', rim: '#67e8f9', rivet: '#4ade80' },
  blackjack: { bg: '#0f2e20', rim: '#6ee7b7', rivet: '#facc15' },
  bubble: { bg: '#1c2044', rim: '#f9a8d4', rivet: '#67e8f9' },
};

/**
 * Handcrafted 16x16 integer-grid pixel art cartridge sprites (`shapeRendering="crispEdges"`).
 * Unified `#1c1018` dark pixel ink outline + multi-shade midtones & specular highlights.
 * Zero gradients, zero smooth curves, zero system emoji fallback.
 */
export const PixelArcadeIcon: React.FC<PixelArcadeIconProps> = ({
  id,
  size = 28,
  className = '',
}) => {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pointer-events-none inline-block shrink-0 ${className}`}
    >
      {renderArcadeGlyph(id)}
    </svg>
  );
};

/**
 * Tactile 16-bit Arcade Cartridge Socket framing each 16x16 pixel sprite.
 * Features dark ink border, inset specular bevel, recessed shadow lip, and corner rivets.
 */
export const PixelArcadeCartridgeIcon: React.FC<PixelArcadeCartridgeIconProps> = ({
  id,
  size = 32,
  className = '',
}) => {
  const palette = CARTRIDGE_SOCKET_STYLE[id];
  return (
    <span
      aria-hidden="true"
      style={{
        backgroundColor: palette.bg,
        boxShadow: `inset 2px 2px 0 rgba(255,255,255,0.28), inset -2px -2px 0 rgba(8,4,16,0.75), 0 0 0 1px ${palette.rim}88, 0 0 12px ${palette.rim}33, 2px 2px 0 #1c1018`,
      }}
      className={`relative inline-flex h-12 w-12 shrink-0 items-center justify-center border-2 border-[#1c1018] transition-transform duration-150 group-hover:scale-105 ${className}`}
    >
      {/* Top 1px arcade marquee gloss bar */}
      <span
        style={{ backgroundColor: palette.rim }}
        className="pointer-events-none absolute top-0 right-1 left-1 h-[2px] opacity-45"
      />
      {/* Top-left & top-right pixel cartridge rivets */}
      <span
        style={{ backgroundColor: palette.rivet }}
        className="pointer-events-none absolute top-[2px] left-[2px] h-[2px] w-[2px] opacity-90"
      />
      <span
        style={{ backgroundColor: palette.rivet }}
        className="pointer-events-none absolute top-[2px] right-[2px] h-[2px] w-[2px] opacity-90"
      />
      {/* Bottom recessed gold cartridge edge-connector pins */}
      <span className="pointer-events-none absolute bottom-[2px] left-1/2 flex -translate-x-1/2 gap-[2px] opacity-60">
        <span className="h-[2px] w-[2px] bg-[#fde047]" />
        <span className="h-[2px] w-[2px] bg-[#fde047]" />
        <span className="h-[2px] w-[2px] bg-[#fde047]" />
      </span>
      <PixelArcadeIcon id={id} size={size} className="relative z-10 drop-shadow-[0_1px_0_rgba(0,0,0,0.85)]" />
    </span>
  );
};

function renderArcadeGlyph(id: PixelArcadeIconId): React.ReactNode {
  switch (id) {
    // 1. Crossed steel blade & royal gold heater shield
    case 'dungeon':
      return (
        <>
          {/* Sword outline diagonal bottom-left -> top-right */}
          <rect x="11" y="1" width="4" height="4" fill="#1c1018" />
          <rect x="9" y="3" width="4" height="4" fill="#1c1018" />
          <rect x="2" y="9" width="5" height="5" fill="#1c1018" />
          <rect x="1" y="12" width="3" height="3" fill="#1c1018" />
          {/* Sword blade & hilt */}
          <rect x="12" y="2" width="2" height="2" fill="#f8fafc" />
          <rect x="11" y="3" width="2" height="2" fill="#cbd5e1" />
          <rect x="10" y="4" width="2" height="1" fill="#94a3b8" />
          <rect x="3" y="10" width="3" height="1" fill="#fde047" />
          <rect x="4" y="11" width="2" height="2" fill="#d97706" />
          <rect x="2" y="13" width="1" height="1" fill="#f43f5e" />
          {/* Heater shield outline */}
          <rect x="4" y="3" width="9" height="8" fill="#1c1018" />
          <rect x="5" y="11" width="7" height="2" fill="#1c1018" />
          <rect x="6" y="13" width="5" height="1" fill="#1c1018" />
          <rect x="7" y="14" width="3" height="1" fill="#1c1018" />
          {/* Gold shield rim */}
          <rect x="5" y="4" width="7" height="7" fill="#facc15" />
          <rect x="6" y="11" width="5" height="2" fill="#eab308" />
          <rect x="7" y="13" width="3" height="1" fill="#b45309" />
          <rect x="5" y="4" width="4" height="1" fill="#fef08a" />
          {/* Royal cobalt shield face */}
          <rect x="6" y="5" width="5" height="5" fill="#2563eb" />
          <rect x="7" y="10" width="3" height="2" fill="#1d4ed8" />
          <rect x="6" y="5" width="2" height="2" fill="#60a5fa" />
          {/* Golden crest cross */}
          <rect x="8" y="6" width="1" height="5" fill="#fef08a" />
          <rect x="7" y="7" width="3" height="1" fill="#fde047" />
          <rect x="8" y="9" width="1" height="2" fill="#f59e0b" />
        </>
      );

    // 2. Crescent moon + haunted oak dorm door
    case 'dorm':
      return (
        <>
          {/* Haunted oak door outline */}
          <rect x="6" y="3" width="9" height="12" fill="#1c1018" />
          <rect x="5" y="14" width="11" height="1" fill="#1c1018" />
          {/* Oak planks */}
          <rect x="7" y="4" width="7" height="10" fill="#8b4513" />
          <rect x="7" y="4" width="7" height="1" fill="#c27640" />
          <rect x="9" y="4" width="1" height="10" fill="#5c2b0e" />
          <rect x="12" y="4" width="1" height="10" fill="#5c2b0e" />
          {/* Eerie glowing purple transom window */}
          <rect x="8" y="5" width="5" height="3" fill="#1c1018" />
          <rect x="9" y="6" width="3" height="1" fill="#c084fc" />
          <rect x="10" y="6" width="1" height="1" fill="#f5d0fe" />
          {/* Lower panel + brass knob */}
          <rect x="8" y="10" width="3" height="3" fill="#6b3210" />
          <rect x="12" y="9" width="1" height="2" fill="#fde047" />
          <rect x="12" y="10" width="1" height="1" fill="#d97706" />
          {/* Crescent moon outline */}
          <rect x="2" y="1" width="4" height="7" fill="#1c1018" />
          <rect x="1" y="2" width="4" height="5" fill="#1c1018" />
          {/* Crescent moon body */}
          <rect x="2" y="2" width="3" height="1" fill="#fef08a" />
          <rect x="2" y="3" width="2" height="3" fill="#facc15" />
          <rect x="2" y="6" width="3" height="1" fill="#f59e0b" />
          <rect x="4" y="3" width="1" height="3" fill="#1c1018" />
          {/* Spooky violet stars */}
          <rect x="2" y="10" width="1" height="1" fill="#e879f9" />
          <rect x="4" y="12" width="1" height="1" fill="#fde047" />
        </>
      );

    // 3. Crimson K404 steam locomotive with glowing headlight
    case 'train':
      return (
        <>
          {/* Steam plume */}
          <rect x="3" y="1" width="4" height="3" fill="#1c1018" />
          <rect x="4" y="1" width="2" height="1" fill="#f1f5f9" />
          <rect x="3" y="2" width="2" height="1" fill="#cbd5e1" />
          {/* Chimney & cab & boiler outline */}
          <rect x="3" y="4" width="3" height="3" fill="#1c1018" />
          <rect x="9" y="3" width="6" height="9" fill="#1c1018" />
          <rect x="1" y="6" width="14" height="7" fill="#1c1018" />
          <rect x="1" y="12" width="14" height="3" fill="#1c1018" />
          {/* Chimney */}
          <rect x="4" y="4" width="1" height="2" fill="#64748b" />
          {/* Crimson boiler */}
          <rect x="3" y="7" width="6" height="4" fill="#be123c" />
          <rect x="3" y="7" width="6" height="1" fill="#fb7185" />
          <rect x="3" y="10" width="6" height="1" fill="#881337" />
          {/* Brass boiler rings */}
          <rect x="5" y="7" width="1" height="4" fill="#facc15" />
          <rect x="8" y="7" width="1" height="4" fill="#eab308" />
          {/* Glowing K404 headlight */}
          <rect x="2" y="7" width="1" height="3" fill="#fde047" />
          <rect x="1" y="8" width="1" height="1" fill="#fffbeb" />
          {/* Cab & warm window */}
          <rect x="10" y="4" width="4" height="7" fill="#e11d48" />
          <rect x="9" y="4" width="6" height="1" fill="#fda4af" />
          <rect x="11" y="6" width="2" height="2" fill="#fef08a" />
          <rect x="11" y="8" width="2" height="1" fill="#f59e0b" />
          {/* Cowcatcher & steel wheels */}
          <rect x="1" y="11" width="2" height="2" fill="#94a3b8" />
          <rect x="4" y="12" width="2" height="2" fill="#475569" />
          <rect x="8" y="12" width="2" height="2" fill="#475569" />
          <rect x="12" y="12" width="2" height="2" fill="#475569" />
          <rect x="4" y="13" width="1" height="1" fill="#facc15" />
          <rect x="8" y="13" width="1" height="1" fill="#facc15" />
          <rect x="12" y="13" width="1" height="1" fill="#facc15" />
        </>
      );

    // 4. Cyan voxel jet glider + stars
    case 'skyrunner3d':
      return (
        <>
          {/* Stars */}
          <rect x="2" y="2" width="1" height="1" fill="#fef08a" />
          <rect x="13" y="11" width="1" height="1" fill="#7dd3fc" />
          <rect x="14" y="8" width="1" height="1" fill="#ffffff" />
          {/* Voxel glider silhouette */}
          <rect x="10" y="1" width="4" height="4" fill="#1c1018" />
          <rect x="6" y="3" width="7" height="4" fill="#1c1018" />
          <rect x="2" y="5" width="10" height="4" fill="#1c1018" />
          <rect x="4" y="7" width="9" height="4" fill="#1c1018" />
          <rect x="7" y="10" width="5" height="4" fill="#1c1018" />
          <rect x="2" y="10" width="4" height="4" fill="#1c1018" />
          {/* Swept cyan wings (voxel light + shadow faces) */}
          <rect x="3" y="6" width="5" height="2" fill="#22d3ee" />
          <rect x="3" y="6" width="4" height="1" fill="#cffafe" />
          <rect x="8" y="9" width="3" height="4" fill="#06b6d4" />
          <rect x="9" y="11" width="2" height="2" fill="#0e7490" />
          {/* White voxel fuselage */}
          <rect x="11" y="2" width="2" height="2" fill="#ffffff" />
          <rect x="9" y="4" width="3" height="2" fill="#e0f2fe" />
          <rect x="7" y="6" width="3" height="2" fill="#ffffff" />
          <rect x="5" y="8" width="3" height="2" fill="#bae6fd" />
          {/* Cockpit visor */}
          <rect x="8" y="5" width="2" height="2" fill="#f472b6" />
          <rect x="9" y="5" width="1" height="1" fill="#fdf2f8" />
          {/* Thruster plasma */}
          <rect x="3" y="11" width="2" height="2" fill="#f43f5e" />
          <rect x="3" y="11" width="1" height="1" fill="#fef08a" />
          <rect x="2" y="13" width="1" height="1" fill="#fb923c" />
        </>
      );

    // 5. Neon pink/cyan 4-lane eighth notes
    case 'rhythm':
      return (
        <>
          {/* 4-lane beat highway floor */}
          <rect x="1" y="13" width="3" height="2" fill="#1c1018" />
          <rect x="5" y="13" width="3" height="2" fill="#1c1018" />
          <rect x="9" y="13" width="3" height="2" fill="#1c1018" />
          <rect x="13" y="13" width="2" height="2" fill="#1c1018" />
          <rect x="2" y="14" width="1" height="1" fill="#22d3ee" />
          <rect x="6" y="14" width="1" height="1" fill="#f472b6" />
          <rect x="10" y="14" width="1" height="1" fill="#facc15" />
          <rect x="13" y="14" width="1" height="1" fill="#c084fc" />
          {/* Connected double eighth-note outline */}
          <rect x="5" y="1" width="9" height="4" fill="#1c1018" />
          <rect x="5" y="4" width="3" height="8" fill="#1c1018" />
          <rect x="11" y="4" width="3" height="7" fill="#1c1018" />
          <rect x="2" y="8" width="6" height="5" fill="#1c1018" />
          <rect x="8" y="7" width="6" height="5" fill="#1c1018" />
          {/* Top neon split beam */}
          <rect x="6" y="2" width="4" height="2" fill="#ec4899" />
          <rect x="6" y="2" width="3" height="1" fill="#fbcfe8" />
          <rect x="10" y="2" width="3" height="2" fill="#22d3ee" />
          <rect x="10" y="2" width="3" height="1" fill="#cffafe" />
          {/* Left pink note */}
          <rect x="6" y="4" width="1" height="6" fill="#f472b6" />
          <rect x="3" y="9" width="4" height="3" fill="#ec4899" />
          <rect x="3" y="9" width="2" height="1" fill="#fdf2f8" />
          <rect x="4" y="11" width="3" height="1" fill="#be185d" />
          {/* Right cyan note */}
          <rect x="12" y="4" width="1" height="5" fill="#22d3ee" />
          <rect x="9" y="8" width="4" height="3" fill="#06b6d4" />
          <rect x="9" y="8" width="2" height="1" fill="#ecfeff" />
          <rect x="10" y="10" width="3" height="1" fill="#0e7490" />
          {/* Fever spark */}
          <rect x="2" y="4" width="1" height="1" fill="#fde047" />
        </>
      );

    // 6. Brick wall + glowing paddle & ball
    case 'breakout':
      return (
        <>
          {/* Brick wall backing */}
          <rect x="1" y="1" width="14" height="7" fill="#1c1018" />
          {/* Row 1: Neon magenta bricks */}
          <rect x="2" y="2" width="3" height="1" fill="#f0abfc" />
          <rect x="6" y="2" width="4" height="1" fill="#e879f9" />
          <rect x="11" y="2" width="3" height="1" fill="#d946ef" />
          {/* Row 2: Neon amber bricks (with broken gap) */}
          <rect x="2" y="4" width="4" height="1" fill="#fdba74" />
          <rect x="7" y="4" width="3" height="1" fill="#fb923c" />
          <rect x="11" y="4" width="1" height="1" fill="#fde047" />
          {/* Row 3: Neon cyan bricks */}
          <rect x="2" y="6" width="3" height="1" fill="#7dd3fc" />
          <rect x="6" y="6" width="4" height="1" fill="#38bdf8" />
          <rect x="11" y="6" width="3" height="1" fill="#0284c7" />
          {/* Energy ball + trail */}
          <rect x="8" y="8" width="4" height="4" fill="#1c1018" />
          <rect x="9" y="9" width="2" height="2" fill="#fde047" />
          <rect x="9" y="9" width="1" height="1" fill="#ffffff" />
          <rect x="7" y="10" width="1" height="1" fill="#38bdf8" />
          {/* Glowing neon paddle */}
          <rect x="2" y="12" width="12" height="3" fill="#1c1018" />
          <rect x="3" y="13" width="2" height="1" fill="#f43f5e" />
          <rect x="5" y="13" width="6" height="1" fill="#22d3ee" />
          <rect x="6" y="13" width="4" height="1" fill="#cffafe" />
          <rect x="11" y="13" width="2" height="1" fill="#f43f5e" />
        </>
      );

    // 7. Chrome pinball + neon bumper spark
    case 'pinball':
      return (
        <>
          {/* Neon bumper top-right */}
          <rect x="9" y="1" width="6" height="6" fill="#1c1018" />
          <rect x="10" y="2" width="4" height="4" fill="#ec4899" />
          <rect x="11" y="2" width="2" height="1" fill="#fbcfe8" />
          <rect x="11" y="3" width="2" height="2" fill="#22d3ee" />
          <rect x="11" y="3" width="1" height="1" fill="#fef08a" />
          {/* Electric impact sparks */}
          <rect x="7" y="4" width="1" height="1" fill="#fde047" />
          <rect x="8" y="6" width="1" height="1" fill="#ffffff" />
          <rect x="10" y="8" width="1" height="1" fill="#fde047" />
          {/* Chrome steel pinball outline */}
          <rect x="3" y="5" width="5" height="9" fill="#1c1018" />
          <rect x="2" y="6" width="7" height="7" fill="#1c1018" />
          <rect x="1" y="7" width="9" height="5" fill="#1c1018" />
          {/* Chrome shading */}
          <rect x="3" y="6" width="5" height="7" fill="#94a3b8" />
          <rect x="2" y="7" width="7" height="5" fill="#94a3b8" />
          <rect x="3" y="6" width="3" height="4" fill="#e2e8f0" />
          <rect x="3" y="7" width="2" height="2" fill="#ffffff" />
          <rect x="5" y="10" width="3" height="3" fill="#475569" />
          <rect x="7" y="8" width="2" height="2" fill="#67e8f9" />
          {/* Mini golden flipper bottom-right */}
          <rect x="10" y="11" width="5" height="4" fill="#1c1018" />
          <rect x="11" y="12" width="3" height="2" fill="#facc15" />
          <rect x="11" y="12" width="2" height="1" fill="#fef08a" />
        </>
      );

    // 8. Golden arcane lock + laser beam
    case 'cipher':
      return (
        <>
          {/* Shackle outline */}
          <rect x="5" y="1" width="6" height="6" fill="#1c1018" />
          <rect x="6" y="2" width="4" height="4" fill="#f59e0b" />
          <rect x="6" y="2" width="2" height="1" fill="#fef08a" />
          <rect x="7" y="3" width="2" height="3" fill="#1c1018" />
          {/* Lock body outline */}
          <rect x="3" y="5" width="10" height="10" fill="#1c1018" />
          {/* Gold lock body */}
          <rect x="4" y="6" width="8" height="8" fill="#eab308" />
          <rect x="4" y="6" width="8" height="1" fill="#fef08a" />
          <rect x="4" y="13" width="8" height="1" fill="#92400e" />
          <rect x="11" y="7" width="1" height="6" fill="#b45309" />
          {/* Arcane cyan keyhole */}
          <rect x="7" y="8" width="2" height="4" fill="#1c1018" />
          <rect x="7" y="8" width="2" height="2" fill="#22d3ee" />
          <rect x="7" y="8" width="1" height="1" fill="#ecfeff" />
          {/* Piercing laser beam left -> prism -> upper-right */}
          <rect x="0" y="9" width="6" height="1" fill="#f43f5e" />
          <rect x="1" y="9" width="4" height="1" fill="#fda4af" />
          <rect x="12" y="7" width="2" height="1" fill="#38bdf8" />
          <rect x="13" y="6" width="2" height="1" fill="#22d3ee" />
          <rect x="14" y="5" width="2" height="1" fill="#ffffff" />
        </>
      );

    // 9. Fox mask + playing card
    case 'liarsBar':
      return (
        <>
          {/* Playing card peeking behind right */}
          <rect x="9" y="1" width="6" height="10" fill="#1c1018" />
          <rect x="10" y="2" width="4" height="8" fill="#fffbeb" />
          <rect x="13" y="2" width="1" height="8" fill="#cbd5e1" />
          <rect x="11" y="4" width="2" height="2" fill="#e11d48" />
          {/* Fox mask ears + face outline */}
          <rect x="2" y="2" width="3" height="4" fill="#1c1018" />
          <rect x="8" y="2" width="3" height="4" fill="#1c1018" />
          <rect x="1" y="5" width="11" height="6" fill="#1c1018" />
          <rect x="2" y="11" width="9" height="2" fill="#1c1018" />
          <rect x="4" y="13" width="5" height="2" fill="#1c1018" />
          {/* Orange fox ears & forehead */}
          <rect x="3" y="3" width="1" height="2" fill="#f97316" />
          <rect x="9" y="3" width="1" height="2" fill="#f97316" />
          <rect x="2" y="6" width="9" height="3" fill="#f97316" />
          <rect x="3" y="6" width="7" height="1" fill="#fdba74" />
          {/* Cream lower kitsune mask */}
          <rect x="2" y="9" width="9" height="2" fill="#fffbeb" />
          <rect x="3" y="11" width="7" height="1" fill="#fef3c7" />
          <rect x="5" y="12" width="3" height="2" fill="#fffbeb" />
          {/* Sly eyes, crimson cheek marks, nose */}
          <rect x="3" y="8" width="2" height="1" fill="#1c1018" />
          <rect x="4" y="8" width="1" height="1" fill="#fde047" />
          <rect x="8" y="8" width="2" height="1" fill="#1c1018" />
          <rect x="8" y="8" width="1" height="1" fill="#fde047" />
          <rect x="2" y="10" width="1" height="1" fill="#e11d48" />
          <rect x="10" y="10" width="1" height="1" fill="#e11d48" />
          <rect x="6" y="12" width="1" height="1" fill="#1c1018" />
        </>
      );

    // 10. Gold crown + spade playing card
    case 'landlord':
      return (
        <>
          {/* Playing card outline */}
          <rect x="4" y="5" width="10" height="10" fill="#1c1018" />
          <rect x="5" y="6" width="8" height="8" fill="#fffbeb" />
          <rect x="12" y="6" width="1" height="8" fill="#cbd5e1" />
          <rect x="5" y="13" width="8" height="1" fill="#cbd5e1" />
          {/* Spade glyph */}
          <rect x="8" y="7" width="2" height="1" fill="#1e1b4b" />
          <rect x="7" y="8" width="4" height="3" fill="#1e1b4b" />
          <rect x="8" y="8" width="1" height="1" fill="#6366f1" />
          <rect x="8" y="11" width="2" height="1" fill="#1e1b4b" />
          <rect x="7" y="12" width="4" height="1" fill="#1e1b4b" />
          {/* Gold crown outline perched on top-left */}
          <rect x="1" y="2" width="3" height="5" fill="#1c1018" />
          <rect x="5" y="1" width="3" height="6" fill="#1c1018" />
          <rect x="9" y="2" width="3" height="5" fill="#1c1018" />
          <rect x="1" y="4" width="11" height="4" fill="#1c1018" />
          {/* Crown gold & jewels */}
          <rect x="2" y="3" width="1" height="3" fill="#fef08a" />
          <rect x="6" y="2" width="1" height="4" fill="#fef08a" />
          <rect x="10" y="3" width="1" height="3" fill="#facc15" />
          <rect x="2" y="5" width="9" height="2" fill="#facc15" />
          <rect x="2" y="6" width="9" height="1" fill="#d97706" />
          <rect x="3" y="5" width="1" height="1" fill="#ef4444" />
          <rect x="6" y="5" width="1" height="1" fill="#34d399" />
          <rect x="9" y="5" width="1" height="1" fill="#38bdf8" />
        </>
      );

    // 11. Yellow Pac-Chomper + pink pixel ghost
    case 'pacman':
      return (
        <>
          {/* Pac-Chomper outline */}
          <rect x="2" y="3" width="5" height="10" fill="#1c1018" />
          <rect x="1" y="4" width="7" height="8" fill="#1c1018" />
          {/* Yellow Pac body */}
          <rect x="2" y="4" width="5" height="8" fill="#facc15" />
          <rect x="2" y="4" width="3" height="2" fill="#fef08a" />
          <rect x="2" y="11" width="4" height="1" fill="#ca8a04" />
          {/* Eye & open mouth wedge */}
          <rect x="4" y="5" width="1" height="1" fill="#1c1018" />
          <rect x="5" y="7" width="3" height="2" fill="#1c1018" />
          <rect x="6" y="6" width="2" height="4" fill="#1c1018" />
          {/* Energy dot */}
          <rect x="7" y="7" width="1" height="2" fill="#fffbeb" />
          {/* Pink ghost outline */}
          <rect x="9" y="3" width="6" height="10" fill="#1c1018" />
          <rect x="8" y="4" width="8" height="8" fill="#1c1018" />
          {/* Pink ghost body */}
          <rect x="9" y="4" width="6" height="7" fill="#f472b6" />
          <rect x="10" y="4" width="3" height="1" fill="#fbcfe8" />
          <rect x="14" y="5" width="1" height="6" fill="#db2777" />
          {/* Scalloped ghost hem */}
          <rect x="9" y="11" width="1" height="1" fill="#f472b6" />
          <rect x="11" y="11" width="2" height="1" fill="#f472b6" />
          <rect x="14" y="11" width="1" height="1" fill="#db2777" />
          {/* Ghost eyes looking left */}
          <rect x="10" y="6" width="2" height="2" fill="#ffffff" />
          <rect x="13" y="6" width="2" height="2" fill="#ffffff" />
          <rect x="10" y="7" width="1" height="1" fill="#1d4ed8" />
          <rect x="13" y="7" width="1" height="1" fill="#1d4ed8" />
        </>
      );

    // 12. Naval mine + red warning flag
    case 'minesweeper':
      return (
        <>
          {/* Mine spikes */}
          <rect x="5" y="4" width="2" height="11" fill="#1c1018" />
          <rect x="1" y="8" width="10" height="2" fill="#1c1018" />
          <rect x="2" y="5" width="8" height="8" fill="#1c1018" />
          {/* Spherical dark iron mine */}
          <rect x="3" y="6" width="6" height="6" fill="#334155" />
          <rect x="4" y="7" width="2" height="2" fill="#94a3b8" />
          <rect x="4" y="7" width="1" height="1" fill="#f8fafc" />
          <rect x="6" y="10" width="3" height="2" fill="#1e293b" />
          {/* Red LED trigger */}
          <rect x="6" y="9" width="2" height="2" fill="#ef4444" />
          <rect x="6" y="9" width="1" height="1" fill="#fca5a5" />
          {/* Spike metal tips */}
          <rect x="5" y="4" width="1" height="1" fill="#64748b" />
          <rect x="1" y="8" width="1" height="1" fill="#64748b" />
          <rect x="5" y="14" width="1" height="1" fill="#475569" />
          {/* Red flag pole + pennant top-right */}
          <rect x="9" y="1" width="2" height="8" fill="#1c1018" />
          <rect x="10" y="1" width="5" height="5" fill="#1c1018" />
          <rect x="10" y="2" width="1" height="6" fill="#cbd5e1" />
          <rect x="11" y="2" width="3" height="3" fill="#ef4444" />
          <rect x="11" y="2" width="2" height="1" fill="#fca5a5" />
          <rect x="13" y="3" width="1" height="2" fill="#b91c1c" />
        </>
      );

    // 13. Kaya wood Go board + black/white stones
    case 'gomoku':
      return (
        <>
          {/* Board frame */}
          <rect x="1" y="1" width="14" height="14" fill="#1c1018" />
          <rect x="2" y="2" width="12" height="12" fill="#d99b43" />
          <rect x="2" y="2" width="12" height="1" fill="#fde68a" />
          <rect x="2" y="13" width="12" height="1" fill="#92400e" />
          {/* Grid lines */}
          <rect x="5" y="2" width="1" height="12" fill="#78350f" />
          <rect x="10" y="2" width="1" height="12" fill="#78350f" />
          <rect x="2" y="5" width="12" height="1" fill="#78350f" />
          <rect x="2" y="10" width="12" height="1" fill="#78350f" />
          {/* Black stone top-left */}
          <rect x="3" y="3" width="4" height="4" fill="#1c1018" />
          <rect x="4" y="4" width="2" height="2" fill="#334155" />
          <rect x="4" y="4" width="1" height="1" fill="#94a3b8" />
          {/* Black stone bottom-right */}
          <rect x="8" y="8" width="4" height="4" fill="#1c1018" />
          <rect x="9" y="9" width="2" height="2" fill="#334155" />
          <rect x="9" y="9" width="1" height="1" fill="#94a3b8" />
          {/* White stone top-right */}
          <rect x="8" y="3" width="4" height="4" fill="#1c1018" />
          <rect x="9" y="4" width="2" height="2" fill="#f8fafc" />
          <rect x="10" y="5" width="1" height="1" fill="#cbd5e1" />
          {/* White stone bottom-left */}
          <rect x="3" y="8" width="4" height="4" fill="#1c1018" />
          <rect x="4" y="9" width="2" height="2" fill="#f8fafc" />
          <rect x="5" y="10" width="1" height="1" fill="#cbd5e1" />
        </>
      );

    // 14. Golden fox-eared 2048 tile
    case 'furry2048':
      return (
        <>
          {/* Pointed fox ears */}
          <rect x="2" y="0" width="3" height="3" fill="#1c1018" />
          <rect x="11" y="0" width="3" height="3" fill="#1c1018" />
          <rect x="3" y="1" width="1" height="2" fill="#f97316" />
          <rect x="12" y="1" width="1" height="2" fill="#f97316" />
          <rect x="3" y="2" width="1" height="1" fill="#fef3c7" />
          <rect x="12" y="2" width="1" height="1" fill="#fef3c7" />
          {/* Golden 2048 tile frame */}
          <rect x="1" y="2" width="14" height="14" fill="#1c1018" />
          <rect x="2" y="3" width="12" height="12" fill="#f59e0b" />
          <rect x="2" y="3" width="12" height="1" fill="#fef08a" />
          <rect x="2" y="14" width="12" height="1" fill="#b45309" />
          {/* Re-open fox ear bases seamlessly into tile */}
          <rect x="3" y="2" width="1" height="1" fill="#fb923c" />
          <rect x="12" y="2" width="1" height="1" fill="#fb923c" />
          {/* Crisp 3x5 pixel bitmap numerals with 1px separator at y=9: "20" / "48" */}
          {/* Digit 2 (x=4..6, y=4..8) */}
          <rect x="4" y="4" width="3" height="1" fill="#fffbeb" />
          <rect x="6" y="5" width="1" height="1" fill="#fffbeb" />
          <rect x="4" y="6" width="3" height="1" fill="#fffbeb" />
          <rect x="4" y="7" width="1" height="1" fill="#fffbeb" />
          <rect x="4" y="8" width="3" height="1" fill="#fffbeb" />
          {/* Digit 0 (x=9..11, y=4..8) */}
          <rect x="9" y="4" width="3" height="1" fill="#fffbeb" />
          <rect x="9" y="5" width="1" height="3" fill="#fffbeb" />
          <rect x="11" y="5" width="1" height="3" fill="#fffbeb" />
          <rect x="9" y="8" width="3" height="1" fill="#fffbeb" />
          {/* Digit 4 (x=4..6, y=10..14) */}
          <rect x="4" y="10" width="1" height="3" fill="#fef3c7" />
          <rect x="6" y="10" width="1" height="5" fill="#fef3c7" />
          <rect x="4" y="12" width="3" height="1" fill="#fef3c7" />
          {/* Digit 8 (x=9..11, y=10..14) */}
          <rect x="9" y="10" width="3" height="1" fill="#fef3c7" />
          <rect x="9" y="11" width="1" height="3" fill="#fef3c7" />
          <rect x="11" y="11" width="1" height="3" fill="#fef3c7" />
          <rect x="9" y="12" width="3" height="1" fill="#fef3c7" />
          <rect x="9" y="14" width="3" height="1" fill="#fef3c7" />
        </>
      );

    // 15. Emerald/cyan segmented snake + golden apple
    case 'neonsnake':
      return (
        <>
          {/* S-curved snake outline */}
          <rect x="2" y="2" width="6" height="5" fill="#1c1018" />
          <rect x="2" y="6" width="4" height="5" fill="#1c1018" />
          <rect x="2" y="8" width="9" height="4" fill="#1c1018" />
          <rect x="7" y="11" width="4" height="4" fill="#1c1018" />
          <rect x="1" y="12" width="9" height="3" fill="#1c1018" />
          {/* Snake segments alternating emerald & cyan */}
          <rect x="3" y="3" width="4" height="3" fill="#10b981" />
          <rect x="3" y="3" width="3" height="1" fill="#6ee7b7" />
          <rect x="3" y="6" width="2" height="3" fill="#22d3ee" />
          <rect x="5" y="9" width="3" height="2" fill="#10b981" />
          <rect x="8" y="9" width="2" height="4" fill="#22d3ee" />
          <rect x="5" y="13" width="4" height="1" fill="#10b981" />
          <rect x="2" y="13" width="3" height="1" fill="#22d3ee" />
          {/* Eye & forked red tongue */}
          <rect x="5" y="4" width="1" height="1" fill="#fef08a" />
          <rect x="8" y="4" width="1" height="1" fill="#f43f5e" />
          {/* Golden apple top-right */}
          <rect x="10" y="2" width="5" height="6" fill="#1c1018" />
          <rect x="11" y="3" width="3" height="4" fill="#facc15" />
          <rect x="11" y="3" width="1" height="2" fill="#fef08a" />
          <rect x="13" y="5" width="1" height="2" fill="#d97706" />
          <rect x="12" y="1" width="2" height="2" fill="#1c1018" />
          <rect x="12" y="1" width="2" height="1" fill="#4ade80" />
        </>
      );

    // 16. Twin flipping star cards
    case 'memory':
      return (
        <>
          {/* Back purple star card (top-left) */}
          <rect x="1" y="1" width="9" height="11" fill="#1c1018" />
          <rect x="2" y="2" width="7" height="9" fill="#7c3aed" />
          <rect x="2" y="2" width="7" height="1" fill="#c4b5fd" />
          <rect x="3" y="3" width="5" height="7" fill="#5b21b6" />
          {/* Gold star on back card */}
          <rect x="5" y="4" width="1" height="5" fill="#fde047" />
          <rect x="4" y="6" width="3" height="1" fill="#fef08a" />
          {/* Front ivory-rose card (bottom-right) */}
          <rect x="6" y="4" width="9" height="11" fill="#1c1018" />
          <rect x="7" y="5" width="7" height="9" fill="#fff1f2" />
          <rect x="13" y="5" width="1" height="9" fill="#fda4af" />
          <rect x="7" y="13" width="7" height="1" fill="#fda4af" />
          {/* Crimson-gold match star on front card */}
          <rect x="10" y="7" width="1" height="5" fill="#f43f5e" />
          <rect x="8" y="9" width="5" height="1" fill="#f43f5e" />
          <rect x="9" y="8" width="3" height="3" fill="#fb7185" />
          <rect x="10" y="9" width="1" height="1" fill="#fef08a" />
          {/* Flip sparkle */}
          <rect x="12" y="2" width="1" height="1" fill="#fde047" />
          <rect x="3" y="13" width="1" height="1" fill="#38bdf8" />
        </>
      );

    // 17. White/blue starfighter + twin laser bolts
    case 'galaga':
      return (
        <>
          {/* Twin cyan laser bolts & nose shot */}
          <rect x="3" y="1" width="2" height="4" fill="#22d3ee" />
          <rect x="3" y="1" width="1" height="3" fill="#ffffff" />
          <rect x="11" y="1" width="2" height="4" fill="#22d3ee" />
          <rect x="12" y="1" width="1" height="3" fill="#ffffff" />
          <rect x="7" y="1" width="2" height="2" fill="#fde047" />
          {/* Starfighter outline */}
          <rect x="6" y="4" width="4" height="11" fill="#1c1018" />
          <rect x="4" y="7" width="8" height="7" fill="#1c1018" />
          <rect x="1" y="9" width="14" height="5" fill="#1c1018" />
          {/* White fuselage */}
          <rect x="7" y="5" width="2" height="8" fill="#ffffff" />
          <rect x="5" y="8" width="6" height="4" fill="#e0f2fe" />
          <rect x="7" y="5" width="2" height="2" fill="#ef4444" />
          {/* Royal blue wing pods */}
          <rect x="2" y="10" width="3" height="3" fill="#2563eb" />
          <rect x="3" y="10" width="2" height="1" fill="#38bdf8" />
          <rect x="11" y="10" width="3" height="3" fill="#2563eb" />
          <rect x="11" y="10" width="2" height="1" fill="#38bdf8" />
          {/* Red wingtips & orange thrusters */}
          <rect x="2" y="9" width="1" height="2" fill="#ef4444" />
          <rect x="13" y="9" width="1" height="2" fill="#ef4444" />
          <rect x="5" y="14" width="1" height="1" fill="#fb923c" />
          <rect x="10" y="14" width="1" height="1" fill="#fb923c" />
          <rect x="7" y="14" width="2" height="1" fill="#fef08a" />
        </>
      );

    // 18. Colored T & L & I tetromino blocks
    case 'tetris':
      return (
        <>
          {/* Exact 4x4 grid of 2x2 beveled minos with 1px dark ink mortar */}
          {/* Cyan I-piece outline (col 0, rows 0..3) */}
          <rect x="1" y="1" width="4" height="13" fill="#1c1018" />
          {/* Purple T-piece outline (top row cols 1..3 + center stem) */}
          <rect x="5" y="1" width="10" height="4" fill="#1c1018" />
          <rect x="8" y="4" width="4" height="4" fill="#1c1018" />
          {/* Orange L-piece outline (bottom row cols 1..3 + right upright) */}
          <rect x="11" y="7" width="4" height="7" fill="#1c1018" />
          <rect x="5" y="10" width="10" height="4" fill="#1c1018" />
          {/* Vertical Cyan I-piece (4 uniform 2x2 minos) */}
          <rect x="2" y="2" width="2" height="2" fill="#22d3ee" />
          <rect x="2" y="2" width="1" height="1" fill="#cffafe" />
          <rect x="2" y="5" width="2" height="2" fill="#22d3ee" />
          <rect x="2" y="5" width="1" height="1" fill="#cffafe" />
          <rect x="2" y="8" width="2" height="2" fill="#06b6d4" />
          <rect x="2" y="8" width="1" height="1" fill="#a5f3fc" />
          <rect x="2" y="11" width="2" height="2" fill="#0891b2" />
          <rect x="2" y="11" width="1" height="1" fill="#67e8f9" />
          {/* Purple T-piece (top-right) */}
          <rect x="6" y="2" width="2" height="2" fill="#a855f7" />
          <rect x="6" y="2" width="1" height="1" fill="#e9d5ff" />
          <rect x="9" y="2" width="2" height="2" fill="#a855f7" />
          <rect x="9" y="2" width="1" height="1" fill="#e9d5ff" />
          <rect x="12" y="2" width="2" height="2" fill="#9333ea" />
          <rect x="12" y="2" width="1" height="1" fill="#d8b4fe" />
          <rect x="9" y="5" width="2" height="2" fill="#9333ea" />
          <rect x="9" y="5" width="1" height="1" fill="#e9d5ff" />
          {/* Orange L-piece (bottom-right) */}
          <rect x="12" y="8" width="2" height="2" fill="#fb923c" />
          <rect x="12" y="8" width="1" height="1" fill="#ffedd5" />
          <rect x="6" y="11" width="2" height="2" fill="#fb923c" />
          <rect x="6" y="11" width="1" height="1" fill="#ffedd5" />
          <rect x="9" y="11" width="2" height="2" fill="#f97316" />
          <rect x="9" y="11" width="1" height="1" fill="#fed7aa" />
          <rect x="12" y="11" width="2" height="2" fill="#ea580c" />
          <rect x="12" y="11" width="1" height="1" fill="#fdba74" />
        </>
      );

    // 19. Oak bow + red/white bullseye target
    case 'archery':
      return (
        <>
          {/* Bullseye target on right */}
          <rect x="7" y="2" width="8" height="11" fill="#1c1018" />
          <rect x="8" y="3" width="6" height="9" fill="#ef4444" />
          <rect x="9" y="4" width="4" height="7" fill="#ffffff" />
          <rect x="10" y="5" width="2" height="5" fill="#dc2626" />
          <rect x="10" y="7" width="2" height="1" fill="#facc15" />
          {/* Curved oak bow on left */}
          <rect x="1" y="2" width="5" height="3" fill="#1c1018" />
          <rect x="3" y="4" width="3" height="8" fill="#1c1018" />
          <rect x="1" y="11" width="5" height="3" fill="#1c1018" />
          <rect x="2" y="3" width="3" height="1" fill="#f59e0b" />
          <rect x="4" y="4" width="1" height="8" fill="#b45309" />
          <rect x="4" y="6" width="1" height="3" fill="#fde047" />
          <rect x="2" y="12" width="3" height="1" fill="#d97706" />
          {/* Taut bowstring */}
          <rect x="2" y="4" width="1" height="8" fill="#e2e8f0" />
          {/* Piercing feathered arrow */}
          <rect x="1" y="7" width="10" height="1" fill="#1c1018" />
          <rect x="2" y="7" width="8" height="1" fill="#fde68a" />
          <rect x="1" y="6" width="2" height="1" fill="#38bdf8" />
          <rect x="1" y="8" width="2" height="1" fill="#38bdf8" />
          <rect x="9" y="7" width="2" height="1" fill="#ffffff" />
        </>
      );

    // 20. Ivory die + gold Monopoly coin
    case 'monopoly':
      return (
        <>
          {/* Ivory die outline */}
          <rect x="1" y="2" width="10" height="10" fill="#1c1018" />
          {/* Die ivory face */}
          <rect x="2" y="3" width="8" height="8" fill="#fffbeb" />
          <rect x="9" y="3" width="1" height="8" fill="#cbd5e1" />
          <rect x="2" y="10" width="8" height="1" fill="#cbd5e1" />
          {/* 5 pips (red center) */}
          <rect x="3" y="4" width="1" height="1" fill="#1e293b" />
          <rect x="7" y="4" width="1" height="1" fill="#1e293b" />
          <rect x="5" y="6" width="1" height="1" fill="#e11d48" />
          <rect x="3" y="8" width="1" height="1" fill="#1e293b" />
          <rect x="7" y="8" width="1" height="1" fill="#1e293b" />
          {/* Gold coin overlapping bottom-right */}
          <rect x="8" y="7" width="6" height="8" fill="#1c1018" />
          <rect x="7" y="8" width="8" height="6" fill="#1c1018" />
          <rect x="8" y="8" width="6" height="6" fill="#facc15" />
          <rect x="8" y="8" width="3" height="2" fill="#fef08a" />
          <rect x="12" y="10" width="2" height="4" fill="#d97706" />
          <rect x="10" y="9" width="2" height="4" fill="#b45309" />
          <rect x="10" y="9" width="1" height="3" fill="#fffbeb" />
        </>
      );

    // 21. Wooden mallet + cute mole peeking out
    case 'whack':
      return (
        <>
          {/* Burrow & grass mound */}
          <rect x="1" y="11" width="11" height="4" fill="#1c1018" />
          <rect x="2" y="12" width="9" height="2" fill="#22c55e" />
          <rect x="2" y="12" width="4" height="1" fill="#86efac" />
          {/* Cute brown mole peeking up */}
          <rect x="3" y="5" width="6" height="8" fill="#1c1018" />
          <rect x="2" y="6" width="8" height="6" fill="#1c1018" />
          <rect x="3" y="6" width="6" height="6" fill="#92400e" />
          <rect x="4" y="6" width="4" height="2" fill="#b45309" />
          {/* Mole eyes & pink snout */}
          <rect x="4" y="8" width="1" height="1" fill="#1c1018" />
          <rect x="7" y="8" width="1" height="1" fill="#1c1018" />
          <rect x="5" y="9" width="2" height="2" fill="#fda4af" />
          <rect x="5" y="9" width="1" height="1" fill="#fff1f2" />
          {/* Carnival wooden mallet swinging top-right */}
          <rect x="8" y="1" width="6" height="5" fill="#1c1018" />
          <rect x="11" y="5" width="4" height="6" fill="#1c1018" />
          <rect x="9" y="2" width="4" height="3" fill="#b45309" />
          <rect x="9" y="2" width="1" height="3" fill="#ef4444" />
          <rect x="12" y="2" width="1" height="3" fill="#ef4444" />
          <rect x="10" y="2" width="2" height="1" fill="#f59e0b" />
          <rect x="12" y="6" width="2" height="4" fill="#d97706" />
          <rect x="12" y="6" width="1" height="3" fill="#fde68a" />
          {/* Bonk impact star */}
          <rect x="7" y="3" width="1" height="1" fill="#fef08a" />
        </>
      );

    // 22. Ivory/jade Mahjong tile with crimson Zhong glyph
    case 'mahjong':
      return (
        <>
          {/* Outer tile outline */}
          <rect x="3" y="1" width="10" height="14" fill="#1c1018" />
          {/* 3D Jade backing on right & bottom */}
          <rect x="11" y="2" width="1" height="12" fill="#10b981" />
          <rect x="4" y="13" width="8" height="1" fill="#047857" />
          <rect x="11" y="2" width="1" height="3" fill="#6ee7b7" />
          {/* Thick ivory face */}
          <rect x="4" y="2" width="7" height="11" fill="#fffbeb" />
          <rect x="4" y="2" width="7" height="1" fill="#ffffff" />
          <rect x="10" y="2" width="1" height="11" fill="#e2e8f0" />
          {/* Crimson Zhong (中) glyph */}
          <rect x="7" y="3" width="1" height="9" fill="#dc2626" />
          <rect x="5" y="5" width="5" height="4" fill="#dc2626" />
          <rect x="6" y="6" width="1" height="2" fill="#fffbeb" />
          <rect x="8" y="6" width="1" height="2" fill="#fffbeb" />
          <rect x="7" y="4" width="1" height="2" fill="#f87171" />
          {/* Jade corner accents */}
          <rect x="5" y="3" width="1" height="1" fill="#10b981" />
          <rect x="9" y="11" width="1" height="1" fill="#10b981" />
        </>
      );

    // 23. Crimson OutRun race car + checkered finish stripe
    case 'racer':
      return (
        <>
          {/* Checkered stripe top */}
          <rect x="1" y="1" width="14" height="3" fill="#1c1018" />
          <rect x="2" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="6" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="10" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="4" y="2" width="2" height="1" fill="#334155" />
          <rect x="8" y="2" width="2" height="1" fill="#334155" />
          <rect x="12" y="2" width="2" height="1" fill="#334155" />
          {/* Wide supercar outline */}
          <rect x="3" y="5" width="10" height="4" fill="#1c1018" />
          <rect x="1" y="8" width="14" height="6" fill="#1c1018" />
          <rect x="2" y="13" width="3" height="2" fill="#1c1018" />
          <rect x="11" y="13" width="3" height="2" fill="#1c1018" />
          {/* Windshield & cabin */}
          <rect x="4" y="6" width="8" height="2" fill="#38bdf8" />
          <rect x="5" y="6" width="3" height="1" fill="#bae6fd" />
          {/* Crimson body + white racing stripe */}
          <rect x="2" y="9" width="12" height="4" fill="#dc2626" />
          <rect x="2" y="9" width="12" height="1" fill="#fb7185" />
          <rect x="7" y="9" width="2" height="4" fill="#ffffff" />
          {/* Glowing taillights & tires */}
          <rect x="3" y="10" width="2" height="2" fill="#fde047" />
          <rect x="11" y="10" width="2" height="2" fill="#fde047" />
          <rect x="3" y="13" width="2" height="1" fill="#475569" />
          <rect x="11" y="13" width="2" height="1" fill="#475569" />
        </>
      );

    // 24. Scholar graduation cap + gold tassel
    case 'gaokao':
      return (
        <>
          {/* Mortarboard diamond outline */}
          <rect x="5" y="2" width="6" height="7" fill="#1c1018" />
          <rect x="2" y="4" width="12" height="4" fill="#1c1018" />
          <rect x="1" y="5" width="14" height="2" fill="#1c1018" />
          {/* Cap skull outline */}
          <rect x="4" y="8" width="8" height="5" fill="#1c1018" />
          {/* Mortarboard shaded planes */}
          <rect x="6" y="3" width="4" height="4" fill="#334155" />
          <rect x="3" y="5" width="10" height="2" fill="#1e293b" />
          <rect x="3" y="5" width="5" height="1" fill="#475569" />
          {/* Skull & emerald honor trim */}
          <rect x="5" y="9" width="6" height="3" fill="#1e293b" />
          <rect x="5" y="11" width="6" height="1" fill="#10b981" />
          {/* Gold button & draping tassel */}
          <rect x="7" y="5" width="2" height="1" fill="#fef08a" />
          <rect x="12" y="6" width="3" height="8" fill="#1c1018" />
          <rect x="13" y="6" width="1" height="5" fill="#facc15" />
          <rect x="13" y="11" width="1" height="2" fill="#fef08a" />
        </>
      );

    // 25. Glowing cyan/gold CPU microchip
    case 'csquiz':
      return (
        <>
          {/* Gold CPU pins on all 4 edges */}
          <rect x="5" y="1" width="1" height="2" fill="#facc15" />
          <rect x="8" y="1" width="1" height="2" fill="#fde047" />
          <rect x="10" y="1" width="1" height="2" fill="#facc15" />
          <rect x="5" y="13" width="1" height="2" fill="#d97706" />
          <rect x="8" y="13" width="1" height="2" fill="#facc15" />
          <rect x="10" y="13" width="1" height="2" fill="#d97706" />
          <rect x="1" y="5" width="2" height="1" fill="#fde047" />
          <rect x="1" y="8" width="2" height="1" fill="#facc15" />
          <rect x="1" y="10" width="2" height="1" fill="#facc15" />
          <rect x="13" y="5" width="2" height="1" fill="#facc15" />
          <rect x="13" y="8" width="2" height="1" fill="#d97706" />
          <rect x="13" y="10" width="2" height="1" fill="#d97706" />
          {/* Chip ceramic housing */}
          <rect x="3" y="3" width="10" height="10" fill="#1c1018" />
          <rect x="4" y="4" width="8" height="8" fill="#1e293b" />
          <rect x="4" y="4" width="8" height="1" fill="#475569" />
          {/* Glowing cyan silicon die */}
          <rect x="5" y="5" width="6" height="6" fill="#0891b2" />
          <rect x="6" y="6" width="4" height="4" fill="#22d3ee" />
          <rect x="7" y="7" width="2" height="2" fill="#cffafe" />
          <rect x="7" y="7" width="1" height="1" fill="#ffffff" />
        </>
      );

    // 26. Golden integral sign & drafting triangle ruler
    case 'demidovich':
      return (
        <>
          {/* Drafting triangle ruler bottom-right */}
          <rect x="7" y="5" width="8" height="10" fill="#1c1018" />
          <rect x="12" y="6" width="2" height="8" fill="#38bdf8" />
          <rect x="10" y="9" width="4" height="5" fill="#0284c7" />
          <rect x="8" y="12" width="6" height="2" fill="#38bdf8" />
          <rect x="11" y="10" width="2" height="2" fill="#1c1018" />
          <rect x="9" y="13" width="1" height="1" fill="#e0f2fe" />
          <rect x="11" y="13" width="1" height="1" fill="#e0f2fe" />
          <rect x="13" y="13" width="1" height="1" fill="#e0f2fe" />
          {/* Golden integral sign (∫) on left */}
          <rect x="4" y="1" width="5" height="4" fill="#1c1018" />
          <rect x="4" y="4" width="4" height="8" fill="#1c1018" />
          <rect x="1" y="11" width="6" height="4" fill="#1c1018" />
          <rect x="5" y="2" width="3" height="1" fill="#fef08a" />
          <rect x="5" y="3" width="2" height="9" fill="#facc15" />
          <rect x="5" y="3" width="1" height="6" fill="#fef08a" />
          <rect x="2" y="13" width="4" height="1" fill="#d97706" />
          <rect x="2" y="12" width="1" height="1" fill="#facc15" />
          {/* Math sparkle */}
          <rect x="11" y="2" width="1" height="1" fill="#fde047" />
        </>
      );

    // 27. Dark terminal screen with cyan </> code pixels
    case 'leetcode100':
      return (
        <>
          {/* Monitor outer frame & stand */}
          <rect x="1" y="2" width="14" height="11" fill="#1c1018" />
          <rect x="6" y="13" width="4" height="1" fill="#1c1018" />
          <rect x="4" y="14" width="8" height="1" fill="#475569" />
          {/* Metallic bezel & title bar */}
          <rect x="2" y="3" width="12" height="1" fill="#334155" />
          <rect x="3" y="3" width="1" height="1" fill="#f43f5e" />
          <rect x="5" y="3" width="1" height="1" fill="#facc15" />
          <rect x="7" y="3" width="1" height="1" fill="#4ade80" />
          {/* Midnight code screen */}
          <rect x="2" y="4" width="12" height="8" fill="#090d1a" />
          {/* Cyan '<' */}
          <rect x="4" y="6" width="1" height="1" fill="#22d3ee" />
          <rect x="3" y="7" width="1" height="2" fill="#67e8f9" />
          <rect x="4" y="9" width="1" height="1" fill="#22d3ee" />
          {/* Emerald '/' */}
          <rect x="8" y="5" width="1" height="2" fill="#4ade80" />
          <rect x="7" y="7" width="1" height="2" fill="#86efac" />
          <rect x="6" y="9" width="1" height="2" fill="#4ade80" />
          {/* Cyan '>' */}
          <rect x="10" y="6" width="1" height="1" fill="#22d3ee" />
          <rect x="11" y="7" width="1" height="2" fill="#67e8f9" />
          <rect x="10" y="9" width="1" height="1" fill="#22d3ee" />
        </>
      );

    // 28. Twin Ace cards + 21 gold casino chip
    case 'blackjack':
      return (
        <>
          {/* Left Ace card */}
          <rect x="1" y="1" width="8" height="11" fill="#1c1018" />
          <rect x="2" y="2" width="6" height="9" fill="#fffbeb" />
          <rect x="3" y="3" width="1" height="2" fill="#e11d48" />
          <rect x="4" y="5" width="2" height="3" fill="#e11d48" />
          {/* Right Ace card */}
          <rect x="6" y="2" width="8" height="10" fill="#1c1018" />
          <rect x="7" y="3" width="6" height="8" fill="#ffffff" />
          <rect x="12" y="3" width="1" height="8" fill="#cbd5e1" />
          <rect x="9" y="5" width="2" height="3" fill="#1e1b4b" />
          <rect x="8" y="6" width="4" height="1" fill="#1e1b4b" />
          {/* 21 Gold & emerald poker chip bottom-right */}
          <rect x="8" y="8" width="6" height="7" fill="#1c1018" />
          <rect x="7" y="9" width="8" height="5" fill="#1c1018" />
          <rect x="8" y="9" width="6" height="5" fill="#10b981" />
          <rect x="10" y="9" width="2" height="1" fill="#fef08a" />
          <rect x="10" y="13" width="2" height="1" fill="#fef08a" />
          <rect x="8" y="11" width="1" height="1" fill="#fef08a" />
          <rect x="13" y="11" width="1" height="1" fill="#fef08a" />
          <rect x="9" y="10" width="4" height="3" fill="#facc15" />
          <rect x="10" y="11" width="2" height="1" fill="#fffbeb" />
        </>
      );

    // 29. Triple glossy iridescent bubbles
    case 'bubble':
      return (
        <>
          {/* Large cyan bubble (top-left) */}
          <rect x="2" y="2" width="6" height="8" fill="#1c1018" />
          <rect x="1" y="3" width="8" height="6" fill="#1c1018" />
          <rect x="2" y="3" width="6" height="6" fill="#38bdf8" />
          <rect x="3" y="3" width="2" height="2" fill="#bae6fd" />
          <rect x="3" y="4" width="1" height="1" fill="#ffffff" />
          <rect x="6" y="7" width="2" height="2" fill="#0284c7" />
          <rect x="6" y="7" width="1" height="1" fill="#f9a8d4" />
          {/* Small violet-gold pearl bubble (top-right) */}
          <rect x="10" y="1" width="4" height="6" fill="#1c1018" />
          <rect x="9" y="2" width="6" height="4" fill="#1c1018" />
          <rect x="10" y="2" width="4" height="4" fill="#c084fc" />
          <rect x="11" y="2" width="1" height="1" fill="#ffffff" />
          <rect x="13" y="4" width="1" height="1" fill="#fde047" />
          {/* Medium rose-pink bubble (bottom-right) */}
          <rect x="8" y="7" width="5" height="7" fill="#1c1018" />
          <rect x="7" y="8" width="7" height="5" fill="#1c1018" />
          <rect x="8" y="8" width="5" height="5" fill="#f472b6" />
          <rect x="9" y="8" width="2" height="2" fill="#fbcfe8" />
          <rect x="9" y="9" width="1" height="1" fill="#ffffff" />
          <rect x="11" y="11" width="2" height="2" fill="#db2777" />
          <rect x="11" y="11" width="1" height="1" fill="#67e8f9" />
        </>
      );
  }
}
