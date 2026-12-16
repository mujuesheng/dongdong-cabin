import React from 'react';

export type PixelUiIconName =
  | 'map'
  | 'door'
  | 'honey'
  | 'menu'
  | 'compass'
  | 'music'
  | 'mute'
  | 'settings'
  | 'dungeon'
  | 'arcade'
  | 'trophy'
  | 'fortune'
  | 'treasure'
  | 'passport'
  | 'dressup'
  | 'pet'
  | 'cube3d'
  | 'sun'
  | 'sunset'
  | 'rain'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'camera'
  | 'musicbox'
  | 'jukebox'
  | 'news'
  | 'mail'
  | 'guide'
  | 'firework'
  | 'notes'
  | 'books'
  | 'admin'
  | 'play'
  | 'sparkle'
  | 'quit'
  | 'decor'
  | 'paw'
  | 'chest'
  | 'hall'
  | 'coin'
  | 'backup'
  | 'emote';

export interface PixelUiIconProps {
  name: PixelUiIconName;
  size?: number;
  className?: string;
}

/**
 * Handcrafted 16x16 integer-grid pixel art UI icons (`shapeRendering="crispEdges"`).
 * Unified #2a170b ink outline + warm Furry Town honey/oak/enamel palette.
 * Zero external requests, zero system Emoji inconsistency, razor-sharp at every scale.
 */
export const PixelUiIcon: React.FC<PixelUiIconProps> = ({
  name,
  size = 16,
  className = '',
}) => {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pointer-events-none inline-block shrink-0 align-middle ${className}`}
    >
      {renderIconGlyph(name)}
    </svg>
  );
};

function renderIconGlyph(name: PixelUiIconName): React.ReactNode {
  switch (name) {
    case 'map':
      return (
        <>
          <rect x="1" y="2" width="14" height="12" fill="#2a170b" />
          <rect x="2" y="3" width="4" height="10" fill="#fae094" />
          <rect x="6" y="4" width="4" height="9" fill="#e5c070" />
          <rect x="10" y="3" width="4" height="10" fill="#fae094" />
          <rect x="3" y="5" width="2" height="2" fill="#3bb873" />
          <rect x="7" y="7" width="2" height="2" fill="#4596e8" />
          <rect x="11" y="5" width="2" height="2" fill="#e6584f" />
          <rect x="5" y="9" width="6" height="1" fill="#8f5c30" />
        </>
      );

    case 'door':
      return (
        <>
          <rect x="3" y="1" width="10" height="14" fill="#2a170b" />
          <rect x="4" y="2" width="8" height="12" fill="#9c5a27" />
          <rect x="5" y="3" width="6" height="4" fill="#c98242" />
          <rect x="5" y="8" width="6" height="5" fill="#7c4218" />
          <rect x="9" y="8" width="2" height="2" fill="#fde047" />
          <rect x="2" y="14" width="12" height="1" fill="#2a170b" />
        </>
      );

    case 'honey':
      return (
        <>
          <rect x="4" y="1" width="8" height="3" fill="#2a170b" />
          <rect x="5" y="2" width="6" height="1" fill="#9c5a27" />
          <rect x="3" y="4" width="10" height="10" fill="#2a170b" />
          <rect x="4" y="5" width="8" height="8" fill="#f59e0b" />
          <rect x="4" y="5" width="8" height="3" fill="#fde047" />
          <rect x="5" y="6" width="2" height="2" fill="#fffbeb" />
          <rect x="5" y="10" width="6" height="2" fill="#b45309" />
          <rect x="7" y="8" width="2" height="2" fill="#fff7d6" />
        </>
      );

    case 'menu':
      return (
        <>
          <rect x="2" y="3" width="12" height="2" fill="#2a170b" />
          <rect x="2" y="7" width="12" height="2" fill="#2a170b" />
          <rect x="2" y="11" width="12" height="2" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="1" fill="#6b3d1e" />
          <rect x="3" y="7" width="10" height="1" fill="#6b3d1e" />
          <rect x="3" y="11" width="10" height="1" fill="#6b3d1e" />
        </>
      );

    case 'compass':
      return (
        <>
          <rect x="4" y="1" width="8" height="14" fill="#2a170b" />
          <rect x="2" y="3" width="12" height="10" fill="#2a170b" />
          <rect x="1" y="4" width="14" height="8" fill="#2a170b" />
          <rect x="4" y="2" width="8" height="12" fill="#f5c656" />
          <rect x="2" y="4" width="12" height="8" fill="#f5c656" />
          <rect x="4" y="4" width="8" height="8" fill="#fff8e0" />
          <rect x="8" y="4" width="3" height="3" fill="#e6584f" />
          <rect x="5" y="9" width="3" height="3" fill="#38bdf8" />
          <rect x="7" y="7" width="2" height="2" fill="#2a170b" />
        </>
      );

    case 'music':
      return (
        <>
          <rect x="6" y="2" width="7" height="4" fill="#2a170b" />
          <rect x="6" y="5" width="3" height="8" fill="#2a170b" />
          <rect x="11" y="5" width="3" height="6" fill="#2a170b" />
          <rect x="3" y="10" width="6" height="5" fill="#2a170b" />
          <rect x="9" y="9" width="5" height="4" fill="#2a170b" />
          <rect x="7" y="3" width="5" height="2" fill="#fde047" />
          <rect x="7" y="5" width="1" height="6" fill="#f59e0b" />
          <rect x="12" y="5" width="1" height="5" fill="#f59e0b" />
          <rect x="4" y="11" width="4" height="3" fill="#facc15" />
          <rect x="10" y="10" width="3" height="2" fill="#facc15" />
        </>
      );

    case 'mute':
      return (
        <>
          <rect x="2" y="5" width="4" height="6" fill="#2a170b" />
          <rect x="5" y="3" width="4" height="10" fill="#2a170b" />
          <rect x="3" y="6" width="2" height="4" fill="#cbd5e1" />
          <rect x="6" y="4" width="2" height="8" fill="#94a3b8" />
          <rect x="10" y="5" width="2" height="2" fill="#ef4444" />
          <rect x="12" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="14" y="9" width="1" height="2" fill="#ef4444" />
          <rect x="14" y="5" width="1" height="2" fill="#ef4444" />
          <rect x="10" y="9" width="2" height="2" fill="#ef4444" />
        </>
      );

    case 'settings':
      return (
        <>
          <rect x="6" y="1" width="4" height="14" fill="#2a170b" />
          <rect x="1" y="6" width="14" height="4" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="10" fill="#2a170b" />
          <rect x="7" y="2" width="2" height="12" fill="#cbd5e1" />
          <rect x="2" y="7" width="12" height="2" fill="#cbd5e1" />
          <rect x="4" y="4" width="8" height="8" fill="#94a3b8" />
          <rect x="6" y="6" width="4" height="4" fill="#2a170b" />
          <rect x="7" y="7" width="2" height="2" fill="#fde047" />
        </>
      );

    case 'dungeon':
      return (
        <>
          <rect x="10" y="1" width="5" height="5" fill="#2a170b" />
          <rect x="8" y="3" width="5" height="5" fill="#2a170b" />
          <rect x="6" y="5" width="5" height="5" fill="#2a170b" />
          <rect x="4" y="7" width="5" height="5" fill="#2a170b" />
          <rect x="11" y="2" width="3" height="2" fill="#fffbeb" />
          <rect x="9" y="4" width="2" height="2" fill="#f1f5f9" />
          <rect x="7" y="6" width="2" height="2" fill="#cbd5e1" />
          <rect x="3" y="8" width="5" height="5" fill="#2a170b" />
          <rect x="4" y="9" width="3" height="2" fill="#facc15" />
          <rect x="2" y="11" width="3" height="3" fill="#2a170b" />
          <rect x="3" y="12" width="1" height="1" fill="#fde047" />
        </>
      );

    case 'arcade':
      return (
        <>
          <rect x="2" y="8" width="12" height="6" fill="#2a170b" />
          <rect x="3" y="9" width="10" height="4" fill="#4c1d95" />
          <rect x="3" y="9" width="10" height="1" fill="#a855f7" />
          <rect x="6" y="4" width="4" height="5" fill="#2a170b" />
          <rect x="7" y="5" width="2" height="4" fill="#cbd5e1" />
          <rect x="5" y="1" width="6" height="5" fill="#2a170b" />
          <rect x="6" y="2" width="4" height="3" fill="#ef4444" />
          <rect x="6" y="2" width="2" height="1" fill="#fca5a5" />
          <rect x="10" y="10" width="2" height="2" fill="#fde047" />
          <rect x="4" y="10" width="2" height="2" fill="#38bdf8" />
        </>
      );

    case 'trophy':
      return (
        <>
          <rect x="4" y="2" width="8" height="7" fill="#2a170b" />
          <rect x="2" y="3" width="12" height="4" fill="#2a170b" />
          <rect x="5" y="3" width="6" height="5" fill="#facc15" />
          <rect x="5" y="3" width="2" height="4" fill="#fef08a" />
          <rect x="3" y="4" width="1" height="2" fill="#f59e0b" />
          <rect x="12" y="4" width="1" height="2" fill="#f59e0b" />
          <rect x="6" y="9" width="4" height="3" fill="#2a170b" />
          <rect x="7" y="9" width="2" height="2" fill="#d97706" />
          <rect x="4" y="12" width="8" height="3" fill="#2a170b" />
          <rect x="5" y="13" width="6" height="1" fill="#b45309" />
        </>
      );

    case 'fortune':
      return (
        <>
          <rect x="5" y="1" width="6" height="5" fill="#2a170b" />
          <rect x="6" y="2" width="1" height="4" fill="#fde68a" />
          <rect x="8" y="2" width="1" height="4" fill="#fef3c7" />
          <rect x="4" y="5" width="8" height="10" fill="#2a170b" />
          <rect x="5" y="6" width="6" height="8" fill="#d97706" />
          <rect x="5" y="6" width="6" height="2" fill="#f59e0b" />
          <rect x="6" y="9" width="4" height="3" fill="#ef4444" />
          <rect x="7" y="10" width="2" height="1" fill="#fef08a" />
        </>
      );

    case 'treasure':
      return (
        <>
          <rect x="2" y="4" width="12" height="10" fill="#2a170b" />
          <rect x="3" y="5" width="10" height="3" fill="#f59e0b" />
          <rect x="3" y="8" width="10" height="5" fill="#b45309" />
          <rect x="3" y="7" width="10" height="2" fill="#2a170b" />
          <rect x="6" y="6" width="4" height="4" fill="#fde047" />
          <rect x="7" y="7" width="2" height="2" fill="#2a170b" />
          <rect x="4" y="5" width="2" height="1" fill="#fef08a" />
        </>
      );

    case 'passport':
      return (
        <>
          <rect x="2" y="2" width="12" height="12" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="10" fill="#1d4ed8" />
          <rect x="3" y="3" width="10" height="2" fill="#3b82f6" />
          <rect x="5" y="6" width="6" height="4" fill="#fde047" />
          <rect x="6" y="7" width="4" height="2" fill="#b45309" />
          <rect x="5" y="11" width="6" height="1" fill="#fef08a" />
        </>
      );

    case 'dressup':
      return (
        <>
          <rect x="5" y="2" width="6" height="3" fill="#2a170b" />
          <rect x="2" y="4" width="12" height="5" fill="#2a170b" />
          <rect x="4" y="8" width="8" height="6" fill="#2a170b" />
          <rect x="3" y="5" width="10" height="3" fill="#fb7185" />
          <rect x="5" y="8" width="6" height="5" fill="#f43f5e" />
          <rect x="6" y="3" width="4" height="2" fill="#fff1f2" />
          <rect x="7" y="6" width="2" height="3" fill="#fde047" />
        </>
      );

    case 'pet':
    case 'paw':
      return (
        <>
          <rect x="2" y="5" width="3" height="3" fill="#2a170b" />
          <rect x="5" y="2" width="3" height="3" fill="#2a170b" />
          <rect x="8" y="2" width="3" height="3" fill="#2a170b" />
          <rect x="11" y="5" width="3" height="3" fill="#2a170b" />
          <rect x="4" y="7" width="8" height="6" fill="#2a170b" />
          <rect x="5" y="6" width="6" height="8" fill="#2a170b" />
          <rect x="3" y="6" width="1" height="1" fill="#fda4af" />
          <rect x="6" y="3" width="1" height="1" fill="#fda4af" />
          <rect x="9" y="3" width="1" height="1" fill="#fda4af" />
          <rect x="12" y="6" width="1" height="1" fill="#fda4af" />
          <rect x="5" y="8" width="6" height="4" fill="#fb7185" />
          <rect x="6" y="8" width="2" height="2" fill="#ffe4e6" />
        </>
      );

    case 'cube3d':
      return (
        <>
          <rect x="3" y="2" width="10" height="12" fill="#2a170b" />
          <rect x="2" y="4" width="12" height="8" fill="#2a170b" />
          <rect x="4" y="3" width="8" height="4" fill="#c084fc" />
          <rect x="3" y="7" width="5" height="6" fill="#9333ea" />
          <rect x="8" y="7" width="5" height="6" fill="#6b21a8" />
          <rect x="7" y="7" width="2" height="6" fill="#2a170b" />
          <rect x="5" y="4" width="2" height="1" fill="#f5d0fe" />
        </>
      );

    case 'sun':
      return (
        <>
          <rect x="7" y="1" width="2" height="2" fill="#fde047" />
          <rect x="7" y="13" width="2" height="2" fill="#fde047" />
          <rect x="1" y="7" width="2" height="2" fill="#fde047" />
          <rect x="13" y="7" width="2" height="2" fill="#fde047" />
          <rect x="4" y="4" width="8" height="8" fill="#2a170b" />
          <rect x="5" y="5" width="6" height="6" fill="#facc15" />
          <rect x="6" y="6" width="2" height="2" fill="#fffbeb" />
        </>
      );

    case 'sunset':
      return (
        <>
          <rect x="2" y="9" width="12" height="5" fill="#2a170b" />
          <rect x="4" y="4" width="8" height="6" fill="#2a170b" />
          <rect x="5" y="5" width="6" height="4" fill="#fb923c" />
          <rect x="6" y="6" width="4" height="2" fill="#fef08a" />
          <rect x="3" y="10" width="10" height="3" fill="#be123c" />
          <rect x="5" y="11" width="6" height="1" fill="#fdba74" />
        </>
      );

    case 'rain':
      return (
        <>
          <rect x="4" y="2" width="8" height="5" fill="#2a170b" />
          <rect x="2" y="4" width="12" height="5" fill="#2a170b" />
          <rect x="5" y="3" width="6" height="3" fill="#e2e8f0" />
          <rect x="3" y="5" width="10" height="3" fill="#cbd5e1" />
          <rect x="4" y="10" width="2" height="3" fill="#38bdf8" />
          <rect x="8" y="11" width="2" height="3" fill="#38bdf8" />
          <rect x="11" y="10" width="2" height="3" fill="#7dd3fc" />
        </>
      );

    case 'spring':
      return (
        <>
          <rect x="6" y="2" width="4" height="12" fill="#2a170b" />
          <rect x="2" y="6" width="12" height="4" fill="#2a170b" />
          <rect x="4" y="4" width="8" height="8" fill="#2a170b" />
          <rect x="7" y="3" width="2" height="10" fill="#f9a8d4" />
          <rect x="3" y="7" width="10" height="2" fill="#f9a8d4" />
          <rect x="5" y="5" width="6" height="6" fill="#fbcfe8" />
          <rect x="7" y="7" width="2" height="2" fill="#facc15" />
        </>
      );

    case 'summer':
      return (
        <>
          <rect x="3" y="3" width="10" height="10" fill="#2a170b" />
          <rect x="4" y="4" width="8" height="8" fill="#22c55e" />
          <rect x="5" y="5" width="6" height="6" fill="#ef4444" />
          <rect x="6" y="6" width="1" height="1" fill="#2a170b" />
          <rect x="9" y="7" width="1" height="1" fill="#2a170b" />
          <rect x="7" y="9" width="1" height="1" fill="#2a170b" />
        </>
      );

    case 'autumn':
      return (
        <>
          <rect x="6" y="1" width="4" height="12" fill="#2a170b" />
          <rect x="2" y="5" width="12" height="5" fill="#2a170b" />
          <rect x="7" y="2" width="2" height="10" fill="#f97316" />
          <rect x="3" y="6" width="10" height="3" fill="#ea580c" />
          <rect x="6" y="5" width="4" height="4" fill="#facc15" />
          <rect x="7" y="12" width="2" height="3" fill="#7c2d12" />
        </>
      );

    case 'winter':
      return (
        <>
          <rect x="7" y="1" width="2" height="14" fill="#bae6fd" />
          <rect x="1" y="7" width="14" height="2" fill="#bae6fd" />
          <rect x="3" y="3" width="2" height="2" fill="#e0f2fe" />
          <rect x="11" y="3" width="2" height="2" fill="#e0f2fe" />
          <rect x="3" y="11" width="2" height="2" fill="#e0f2fe" />
          <rect x="11" y="11" width="2" height="2" fill="#e0f2fe" />
          <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
        </>
      );

    case 'camera':
      return (
        <>
          <rect x="5" y="2" width="6" height="3" fill="#2a170b" />
          <rect x="1" y="4" width="14" height="10" fill="#2a170b" />
          <rect x="2" y="5" width="12" height="8" fill="#fef3c7" />
          <rect x="2" y="10" width="12" height="3" fill="#d97706" />
          <rect x="6" y="6" width="4" height="4" fill="#2a170b" />
          <rect x="7" y="7" width="2" height="2" fill="#38bdf8" />
          <rect x="11" y="6" width="2" height="1" fill="#ef4444" />
        </>
      );

    case 'musicbox':
      return (
        <>
          <rect x="2" y="3" width="12" height="11" fill="#2a170b" />
          <rect x="3" y="4" width="10" height="9" fill="#92400e" />
          <rect x="4" y="5" width="8" height="4" fill="#fde68a" />
          <rect x="5" y="5" width="1" height="3" fill="#2a170b" />
          <rect x="7" y="5" width="1" height="3" fill="#2a170b" />
          <rect x="9" y="5" width="1" height="3" fill="#2a170b" />
          <rect x="4" y="10" width="8" height="2" fill="#f59e0b" />
        </>
      );

    case 'jukebox':
      return (
        <>
          <rect x="4" y="1" width="8" height="14" fill="#2a170b" />
          <rect x="2" y="3" width="12" height="12" fill="#2a170b" />
          <rect x="4" y="2" width="8" height="5" fill="#38bdf8" />
          <rect x="3" y="7" width="10" height="7" fill="#b45309" />
          <rect x="5" y="3" width="6" height="3" fill="#fef08a" />
          <rect x="5" y="9" width="6" height="3" fill="#f59e0b" />
        </>
      );

    case 'news':
      return (
        <>
          <rect x="2" y="2" width="12" height="12" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="10" fill="#fef3c7" />
          <rect x="4" y="4" width="8" height="2" fill="#92400e" />
          <rect x="4" y="7" width="4" height="4" fill="#f59e0b" />
          <rect x="9" y="7" width="3" height="1" fill="#78350f" />
          <rect x="9" y="9" width="3" height="1" fill="#78350f" />
          <rect x="9" y="11" width="3" height="1" fill="#78350f" />
        </>
      );

    case 'mail':
      return (
        <>
          <rect x="1" y="3" width="14" height="10" fill="#2a170b" />
          <rect x="2" y="4" width="12" height="8" fill="#fef3c7" />
          <rect x="3" y="5" width="2" height="1" fill="#b45309" />
          <rect x="11" y="5" width="2" height="1" fill="#b45309" />
          <rect x="5" y="6" width="2" height="1" fill="#b45309" />
          <rect x="9" y="6" width="2" height="1" fill="#b45309" />
          <rect x="7" y="7" width="2" height="2" fill="#ef4444" />
        </>
      );

    case 'guide':
    case 'books':
      return (
        <>
          <rect x="1" y="3" width="14" height="11" fill="#2a170b" />
          <rect x="2" y="4" width="5" height="9" fill="#fef3c7" />
          <rect x="9" y="4" width="5" height="9" fill="#fde68a" />
          <rect x="7" y="4" width="2" height="9" fill="#92400e" />
          <rect x="3" y="6" width="3" height="1" fill="#3b82f6" />
          <rect x="3" y="8" width="3" height="1" fill="#3b82f6" />
          <rect x="10" y="6" width="3" height="1" fill="#b45309" />
          <rect x="10" y="8" width="3" height="1" fill="#b45309" />
        </>
      );

    case 'firework':
      return (
        <>
          <rect x="7" y="1" width="2" height="3" fill="#fde047" />
          <rect x="7" y="12" width="2" height="3" fill="#f97316" />
          <rect x="1" y="7" width="3" height="2" fill="#f43f5e" />
          <rect x="12" y="7" width="3" height="2" fill="#38bdf8" />
          <rect x="3" y="3" width="2" height="2" fill="#c084fc" />
          <rect x="11" y="3" width="2" height="2" fill="#4ade80" />
          <rect x="3" y="11" width="2" height="2" fill="#38bdf8" />
          <rect x="11" y="11" width="2" height="2" fill="#fde047" />
          <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
        </>
      );

    case 'notes':
      return (
        <>
          <rect x="3" y="1" width="10" height="14" fill="#2a170b" />
          <rect x="4" y="2" width="8" height="12" fill="#fffbeb" />
          <rect x="5" y="4" width="6" height="1" fill="#3b82f6" />
          <rect x="5" y="6" width="6" height="1" fill="#64748b" />
          <rect x="5" y="8" width="5" height="1" fill="#64748b" />
          <rect x="5" y="10" width="4" height="1" fill="#f59e0b" />
        </>
      );

    case 'admin':
      return (
        <>
          <rect x="2" y="4" width="6" height="6" fill="#2a170b" />
          <rect x="3" y="5" width="4" height="4" fill="#facc15" />
          <rect x="4" y="6" width="2" height="2" fill="#2a170b" />
          <rect x="8" y="6" width="7" height="3" fill="#2a170b" />
          <rect x="8" y="7" width="6" height="1" fill="#fde047" />
          <rect x="11" y="9" width="2" height="2" fill="#f59e0b" />
          <rect x="13" y="9" width="2" height="3" fill="#f59e0b" />
        </>
      );

    case 'play':
      return (
        <>
          <rect x="4" y="2" width="3" height="12" fill="#2a170b" />
          <rect x="7" y="4" width="3" height="8" fill="#2a170b" />
          <rect x="10" y="6" width="3" height="4" fill="#2a170b" />
          <rect x="5" y="3" width="2" height="10" fill="#fffbeb" />
          <rect x="7" y="5" width="2" height="6" fill="#fef08a" />
          <rect x="9" y="7" width="2" height="2" fill="#fde047" />
        </>
      );

    case 'sparkle':
      return (
        <>
          <rect x="7" y="1" width="2" height="14" fill="#2a170b" />
          <rect x="1" y="7" width="14" height="2" fill="#2a170b" />
          <rect x="5" y="5" width="6" height="6" fill="#2a170b" />
          <rect x="7" y="2" width="2" height="12" fill="#fde047" />
          <rect x="2" y="7" width="12" height="2" fill="#fde047" />
          <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
        </>
      );

    case 'quit':
      return (
        <>
          <rect x="2" y="2" width="7" height="12" fill="#2a170b" />
          <rect x="3" y="3" width="5" height="10" fill="#b45309" />
          <rect x="7" y="7" width="6" height="2" fill="#2a170b" />
          <rect x="10" y="5" width="2" height="6" fill="#2a170b" />
          <rect x="12" y="6" width="2" height="4" fill="#2a170b" />
          <rect x="8" y="7" width="4" height="2" fill="#ef4444" />
          <rect x="11" y="6" width="2" height="4" fill="#fca5a5" />
        </>
      );

    case 'decor':
      return (
        <>
          <rect x="3" y="2" width="10" height="5" fill="#2a170b" />
          <rect x="4" y="3" width="8" height="3" fill="#f43f5e" />
          <rect x="7" y="7" width="2" height="7" fill="#2a170b" />
          <rect x="6" y="10" width="4" height="4" fill="#d97706" />
        </>
      );

    case 'chest':
      return (
        <>
          <rect x="2" y="4" width="12" height="10" fill="#2a170b" />
          <rect x="3" y="5" width="10" height="3" fill="#facc15" />
          <rect x="3" y="8" width="10" height="5" fill="#b45309" />
          <rect x="6" y="7" width="4" height="3" fill="#fef08a" />
        </>
      );

    case 'hall':
      return (
        <>
          <rect x="2" y="2" width="12" height="3" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="1" fill="#fde047" />
          <rect x="3" y="5" width="2" height="7" fill="#cbd5e1" />
          <rect x="7" y="5" width="2" height="7" fill="#e2e8f0" />
          <rect x="11" y="5" width="2" height="7" fill="#cbd5e1" />
          <rect x="1" y="12" width="14" height="3" fill="#2a170b" />
          <rect x="2" y="13" width="12" height="1" fill="#94a3b8" />
        </>
      );

    case 'coin':
      return (
        <>
          <rect x="4" y="2" width="8" height="12" fill="#2a170b" />
          <rect x="2" y="4" width="12" height="8" fill="#2a170b" />
          <rect x="4" y="3" width="8" height="10" fill="#facc15" />
          <rect x="3" y="4" width="10" height="8" fill="#f59e0b" />
          <rect x="5" y="4" width="6" height="8" fill="#fde047" />
          <rect x="7" y="5" width="2" height="6" fill="#b45309" />
        </>
      );

    case 'backup':
      return (
        <>
          <rect x="2" y="2" width="12" height="12" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="10" fill="#3b82f6" />
          <rect x="5" y="3" width="6" height="4" fill="#f8fafc" />
          <rect x="9" y="4" width="1" height="2" fill="#2a170b" />
          <rect x="4" y="9" width="8" height="4" fill="#fef3c7" />
        </>
      );

    case 'emote':
      return (
        <>
          <rect x="3" y="2" width="10" height="12" fill="#2a170b" />
          <rect x="2" y="3" width="12" height="10" fill="#2a170b" />
          <rect x="3" y="3" width="10" height="10" fill="#fde047" />
          <rect x="5" y="6" width="2" height="2" fill="#2a170b" />
          <rect x="9" y="6" width="2" height="2" fill="#2a170b" />
          <rect x="5" y="9" width="1" height="1" fill="#2a170b" />
          <rect x="6" y="10" width="4" height="1" fill="#2a170b" />
          <rect x="10" y="9" width="1" height="1" fill="#2a170b" />
        </>
      );
  }
}
