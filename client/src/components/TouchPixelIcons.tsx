import type { FurryClassId, WeaponRarity, WeaponShape } from '../lib/furryWeapons';

export type TouchWeaponIconArchetype =
  | 'blade'
  | 'axe'
  | 'bow'
  | 'gun'
  | 'staff'
  | 'tome'
  | 'summon'
  | 'whip'
  | 'school'
  | 'music';

export function resolveTouchWeaponArchetype(
  shape?: WeaponShape,
  classId?: FurryClassId
): TouchWeaponIconArchetype {
  switch (shape) {
    case 'dagger':
    case 'sword':
    case 'greatsword':
    case 'katana':
      return 'blade';
    case 'axe':
    case 'bat':
    case 'pan':
    case 'racket':
    case 'broom':
      return 'axe';
    case 'bow':
    case 'slingshot':
      return 'bow';
    case 'shotgun':
    case 'smg':
    case 'rifle':
    case 'gatling':
    case 'cannon':
      return 'gun';
    case 'wand':
    case 'staff':
    case 'orb':
      return 'staff';
    case 'tome':
    case 'book':
      return 'tome';
    case 'summonStaff':
      return 'summon';
    case 'whip':
      return 'whip';
    case 'pencil':
    case 'ruler':
    case 'scissors':
    case 'chalk':
    case 'paintbrush':
    case 'flask':
      return 'school';
    case 'trumpet':
    case 'guitar':
    case 'megaphone':
    case 'whistle':
    case 'yoyo':
    case 'ball':
    case 'fruit':
    case 'umbrella':
      return 'music';
    default:
      if (classId === 'ranger') return 'bow';
      if (classId === 'mage') return 'staff';
      if (classId === 'summoner') return 'summon';
      if (classId === 'student') return 'school';
      return 'blade';
  }
}

export function getRarityGemColor(rarity?: WeaponRarity): string {
  switch (rarity) {
    case 'legendary':
      return '#facc15';
    case 'epic':
      return '#c084fc';
    case 'fine':
      return '#38bdf8';
    default:
      return '#e2e8f0';
  }
}

/** 30x30 integer-grid handcrafted Warm Oak Octagonal Joystick Pad (zero anti-aliased blur!) */
export function PixelJoystickPadSvg({
  active,
  dirs,
}: {
  active: boolean;
  dirs: { up: boolean; down: boolean; left: boolean; right: boolean };
}) {
  const rimHi = active ? '#e2a957' : '#b87c47';
  const rimMid = active ? '#874f26' : '#6b3d1e';
  const rimLo = '#3e210e';
  const wellBg = '#462511';
  const wellShade = '#361b0b';
  const rivet = active ? '#fff3b0' : '#f6cf70';
  const dirOff = '#8f5e36';
  const dirOn = '#fef08a';

  return (
    <svg
      viewBox="0 0 30 30"
      width="120"
      height="120"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none block h-[120px] w-[120px]"
    >
      {/* Crisp pixel drop base (1 unit south) */}
      <rect x="7" y="29" width="16" height="1" fill="#1a0d05" />
      <rect x="4" y="28" width="22" height="1" fill="#1a0d05" />

      {/* Outer ink silhouette (true stepped pixel octagon) */}
      <rect x="7" y="0" width="16" height="29" fill="#2a170b" />
      <rect x="4" y="2" width="22" height="25" fill="#2a170b" />
      <rect x="2" y="4" width="26" height="21" fill="#2a170b" />
      <rect x="0" y="7" width="30" height="15" fill="#2a170b" />

      {/* Oak body frame */}
      <rect x="7" y="1" width="16" height="27" fill={rimMid} />
      <rect x="5" y="3" width="20" height="23" fill={rimMid} />
      <rect x="3" y="5" width="24" height="19" fill={rimMid} />
      <rect x="1" y="7" width="28" height="15" fill={rimMid} />

      {/* Top highlight bevel */}
      <rect x="7" y="1" width="16" height="2" fill={rimHi} />
      <rect x="5" y="3" width="3" height="1" fill={rimHi} />
      <rect x="22" y="3" width="3" height="1" fill={rimHi} />
      <rect x="3" y="5" width="2" height="2" fill={rimHi} />
      <rect x="25" y="5" width="2" height="2" fill={rimHi} />
      <rect x="1" y="7" width="2" height="7" fill={rimHi} />

      {/* Bottom shadow bevel */}
      <rect x="7" y="26" width="16" height="2" fill={rimLo} />
      <rect x="5" y="25" width="3" height="1" fill={rimLo} />
      <rect x="22" y="25" width="3" height="1" fill={rimLo} />
      <rect x="3" y="22" width="2" height="2" fill={rimLo} />
      <rect x="25" y="22" width="2" height="2" fill={rimLo} />
      <rect x="27" y="15" width="2" height="7" fill={rimLo} />

      {/* Inner honey wood trim ring */}
      <rect x="8" y="4" width="14" height="21" fill="#d49b54" />
      <rect x="6" y="6" width="18" height="17" fill="#d49b54" />
      <rect x="4" y="8" width="22" height="13" fill="#d49b54" />

      {/* Recessed inner well */}
      <rect x="8" y="5" width="14" height="19" fill={wellBg} />
      <rect x="6" y="7" width="18" height="15" fill={wellBg} />
      <rect x="5" y="8" width="20" height="13" fill={wellBg} />

      {/* Subtle recessed top shade & pixel crosshair guide */}
      <rect x="8" y="5" width="14" height="1" fill={wellShade} />
      <rect x="6" y="7" width="2" height="1" fill={wellShade} />
      <rect x="22" y="7" width="2" height="1" fill={wellShade} />
      <rect x="14" y="10" width="2" height="9" fill="#593219" />
      <rect x="10" y="14" width="10" height="1" fill="#593219" />
      {/* Center dot */}
      <rect x="14" y="14" width="2" height="1" fill="#8f5e36" />

      {/* 4 Brass corner rivets */}
      <rect x="6" y="4" width="1" height="1" fill={rivet} />
      <rect x="23" y="4" width="1" height="1" fill={rivet} />
      <rect x="6" y="24" width="1" height="1" fill={rivet} />
      <rect x="23" y="24" width="1" height="1" fill={rivet} />

      {/* UP Pixel Arrow Lamp */}
      <rect x="14" y="6" width="2" height="1" fill={dirs.up ? dirOn : dirOff} />
      <rect x="13" y="7" width="4" height="1" fill={dirs.up ? dirOn : dirOff} />
      {dirs.up && <rect x="12" y="8" width="6" height="1" fill="#f59e0b" />}

      {/* DOWN Pixel Arrow Lamp */}
      <rect x="14" y="22" width="2" height="1" fill={dirs.down ? dirOn : dirOff} />
      <rect x="13" y="21" width="4" height="1" fill={dirs.down ? dirOn : dirOff} />
      {dirs.down && <rect x="12" y="20" width="6" height="1" fill="#f59e0b" />}

      {/* LEFT Pixel Arrow Lamp */}
      <rect x="6" y="14" width="1" height="1" fill={dirs.left ? dirOn : dirOff} />
      <rect x="7" y="13" width="1" height="3" fill={dirs.left ? dirOn : dirOff} />
      {dirs.left && <rect x="8" y="12" width="1" height="5" fill="#f59e0b" />}

      {/* RIGHT Pixel Arrow Lamp */}
      <rect x="23" y="14" width="1" height="1" fill={dirs.right ? dirOn : dirOff} />
      <rect x="22" y="13" width="1" height="3" fill={dirs.right ? dirOn : dirOff} />
      {dirs.right && <rect x="21" y="12" width="1" height="5" fill="#f59e0b" />}
    </svg>
  );
}

/** 16x16 Honey-Gold Furry Paw Pad Medallion Knob */
export function PixelPawKnobSvg({ active }: { active: boolean }) {
  const hi = active ? '#fffbe6' : '#fff5cf';
  const top = active ? '#fde047' : '#fae094';
  const body = active ? '#f59e0b' : '#e5a93c';
  const lo = '#9c6211';
  const paw = active ? '#c23632' : '#7a3e19';
  const pawHi = active ? '#ffa899' : '#b86832';

  return (
    <svg
      viewBox="0 0 16 16"
      width="52"
      height="52"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none block h-[52px] w-[52px]"
    >
      {/* Crisp ink outline */}
      <rect x="4" y="0" width="8" height="16" fill="#2a170b" />
      <rect x="2" y="2" width="12" height="12" fill="#2a170b" />
      <rect x="0" y="4" width="16" height="8" fill="#2a170b" />
      <rect x="1" y="3" width="14" height="10" fill="#2a170b" />
      <rect x="3" y="1" width="10" height="14" fill="#2a170b" />

      {/* Medallion honey fill */}
      <rect x="4" y="1" width="8" height="14" fill={body} />
      <rect x="2" y="3" width="12" height="10" fill={body} />
      <rect x="1" y="4" width="14" height="8" fill={body} />

      {/* Top flat-step cel highlight */}
      <rect x="4" y="1" width="8" height="2" fill={hi} />
      <rect x="2" y="3" width="12" height="4" fill={top} />
      <rect x="1" y="4" width="14" height="3" fill={top} />

      {/* Lower bevel */}
      <rect x="4" y="13" width="8" height="2" fill={lo} />
      <rect x="2" y="12" width="12" height="1" fill={lo} />

      {/* 4 Cute Pixel Toe Beans */}
      <rect x="4" y="5" width="2" height="2" fill={paw} />
      <rect x="6" y="4" width="2" height="2" fill={paw} />
      <rect x="8" y="4" width="2" height="2" fill={paw} />
      <rect x="10" y="5" width="2" height="2" fill={paw} />

      {/* Main Heart/Paw Pad */}
      <rect x="5" y="8" width="6" height="3" fill={paw} />
      <rect x="6" y="7" width="4" height="1" fill={paw} />
      <rect x="6" y="11" width="4" height="1" fill={paw} />
      {/* Tiny pad highlight pixel */}
      <rect x="6" y="8" width="1" height="1" fill={pawHi} />
    </svg>
  );
}

/** Dynamic 16x16 Crisp Pixel Weapon Icon for Attack Button */
export function PixelWeaponActionIcon({
  archetype,
  size = 30,
}: {
  archetype: TouchWeaponIconArchetype;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none block"
    >
      {archetype === 'blade' && (
        <>
          {/* Diagonal pixel broadsword */}
          <rect x="11" y="1" width="4" height="4" fill="#2a170b" />
          <rect x="9" y="3" width="4" height="4" fill="#2a170b" />
          <rect x="7" y="5" width="4" height="4" fill="#2a170b" />
          <rect x="5" y="7" width="4" height="4" fill="#2a170b" />
          {/* Blade steel + edge shine */}
          <rect x="12" y="2" width="2" height="2" fill="#fffbeb" />
          <rect x="10" y="4" width="2" height="2" fill="#f8fafc" />
          <rect x="8" y="6" width="2" height="2" fill="#e2e8f0" />
          <rect x="6" y="8" width="2" height="2" fill="#cbd5e1" />
          <rect x="11" y="3" width="1" height="1" fill="#fde047" />
          {/* Golden crossguard */}
          <rect x="3" y="7" width="2" height="2" fill="#2a170b" />
          <rect x="7" y="11" width="2" height="2" fill="#2a170b" />
          <rect x="4" y="8" width="4" height="4" fill="#2a170b" />
          <rect x="4" y="8" width="2" height="1" fill="#facc15" />
          <rect x="5" y="9" width="2" height="2" fill="#f59e0b" />
          <rect x="7" y="11" width="1" height="1" fill="#facc15" />
          {/* Grip + pommel */}
          <rect x="2" y="11" width="3" height="3" fill="#2a170b" />
          <rect x="3" y="11" width="1" height="2" fill="#92400e" />
          <rect x="2" y="13" width="2" height="1" fill="#fde047" />
        </>
      )}

      {archetype === 'axe' && (
        <>
          {/* Heavy wooden handle */}
          <rect x="7" y="2" width="3" height="13" fill="#2a170b" />
          <rect x="8" y="3" width="1" height="11" fill="#b45309" />
          <rect x="8" y="13" width="1" height="1" fill="#fde047" />
          {/* Double-bit pixel axe head */}
          <rect x="2" y="3" width="12" height="6" fill="#2a170b" />
          <rect x="3" y="2" width="3" height="8" fill="#2a170b" />
          <rect x="10" y="2" width="3" height="8" fill="#2a170b" />
          <rect x="3" y="4" width="10" height="4" fill="#cbd5e1" />
          <rect x="4" y="3" width="2" height="6" fill="#f8fafc" />
          <rect x="10" y="3" width="2" height="6" fill="#f8fafc" />
          <rect x="7" y="4" width="2" height="4" fill="#f59e0b" />
          <rect x="3" y="4" width="1" height="4" fill="#fffbeb" />
          <rect x="12" y="4" width="1" height="4" fill="#fffbeb" />
        </>
      )}

      {archetype === 'bow' && (
        <>
          {/* Wooden recurve bow arc */}
          <rect x="4" y="1" width="4" height="2" fill="#2a170b" />
          <rect x="2" y="3" width="3" height="10" fill="#2a170b" />
          <rect x="4" y="13" width="4" height="2" fill="#2a170b" />
          <rect x="5" y="2" width="2" height="1" fill="#f59e0b" />
          <rect x="3" y="3" width="1" height="10" fill="#d97706" />
          <rect x="3" y="7" width="2" height="2" fill="#fde047" />
          <rect x="5" y="13" width="2" height="1" fill="#f59e0b" />
          {/* Bowstring */}
          <rect x="6" y="3" width="1" height="10" fill="#fef3c7" />
          {/* Loaded pixel arrow pointing right */}
          <rect x="5" y="7" width="9" height="2" fill="#2a170b" />
          <rect x="6" y="7" width="7" height="1" fill="#fef9c3" />
          <rect x="11" y="5" width="2" height="6" fill="#2a170b" />
          <rect x="13" y="6" width="2" height="4" fill="#2a170b" />
          <rect x="12" y="6" width="2" height="4" fill="#38bdf8" />
          <rect x="13" y="7" width="2" height="2" fill="#e0f2fe" />
        </>
      )}

      {archetype === 'gun' && (
        <>
          {/* Brass pixel blunderbuss / rifle */}
          <rect x="1" y="6" width="14" height="5" fill="#2a170b" />
          <rect x="1" y="9" width="5" height="5" fill="#2a170b" />
          <rect x="12" y="5" width="3" height="2" fill="#2a170b" />
          {/* Wood stock */}
          <rect x="2" y="8" width="4" height="2" fill="#b45309" />
          <rect x="2" y="10" width="3" height="3" fill="#92400e" />
          <rect x="3" y="8" width="2" height="1" fill="#f59e0b" />
          {/* Barrel + brass band */}
          <rect x="6" y="7" width="8" height="3" fill="#94a3b8" />
          <rect x="6" y="7" width="8" height="1" fill="#f1f5f9" />
          <rect x="8" y="7" width="2" height="3" fill="#facc15" />
          <rect x="13" y="6" width="1" height="1" fill="#fde047" />
          {/* Muzzle spark */}
          <rect x="15" y="7" width="1" height="2" fill="#fef08a" />
        </>
      )}

      {archetype === 'staff' && (
        <>
          {/* Diagonal oak mage staff + glowing crystal */}
          <rect x="9" y="1" width="6" height="6" fill="#2a170b" />
          <rect x="10" y="2" width="4" height="4" fill="#38bdf8" />
          <rect x="11" y="2" width="2" height="2" fill="#e0f2fe" />
          <rect x="10" y="5" width="4" height="1" fill="#0284c7" />
          {/* Staff shaft */}
          <rect x="7" y="6" width="3" height="3" fill="#2a170b" />
          <rect x="5" y="8" width="3" height="3" fill="#2a170b" />
          <rect x="3" y="10" width="3" height="3" fill="#2a170b" />
          <rect x="1" y="12" width="3" height="3" fill="#2a170b" />
          <rect x="8" y="7" width="1" height="1" fill="#facc15" />
          <rect x="6" y="9" width="1" height="1" fill="#d97706" />
          <rect x="4" y="11" width="1" height="1" fill="#b45309" />
          <rect x="2" y="13" width="1" height="1" fill="#facc15" />
          {/* Magic sparkles */}
          <rect x="6" y="2" width="1" height="1" fill="#fef08a" />
          <rect x="14" y="8" width="1" height="1" fill="#fef08a" />
        </>
      )}

      {archetype === 'tome' && (
        <>
          {/* Open spellbook */}
          <rect x="1" y="3" width="14" height="11" fill="#2a170b" />
          <rect x="2" y="4" width="5" height="9" fill="#fef3c7" />
          <rect x="9" y="4" width="5" height="9" fill="#fde68a" />
          <rect x="7" y="4" width="2" height="9" fill="#92400e" />
          {/* Rune lines */}
          <rect x="3" y="6" width="3" height="1" fill="#7c3aed" />
          <rect x="3" y="8" width="3" height="1" fill="#a855f7" />
          <rect x="10" y="6" width="3" height="1" fill="#7c3aed" />
          <rect x="10" y="8" width="2" height="1" fill="#a855f7" />
          {/* Red bookmark ribbon */}
          <rect x="7" y="11" width="2" height="4" fill="#ef4444" />
        </>
      )}

      {archetype === 'summon' && (
        <>
          {/* Paw-crest Summoner Scepter */}
          <rect x="5" y="1" width="6" height="7" fill="#2a170b" />
          <rect x="4" y="2" width="8" height="5" fill="#2a170b" />
          <rect x="5" y="2" width="6" height="5" fill="#fde047" />
          {/* Mini pink/amber paw inside crest */}
          <rect x="6" y="3" width="1" height="1" fill="#c026d3" />
          <rect x="9" y="3" width="1" height="1" fill="#c026d3" />
          <rect x="6" y="5" width="4" height="1" fill="#c026d3" />
          <rect x="7" y="4" width="2" height="2" fill="#e879f9" />
          {/* Scepter stem */}
          <rect x="6" y="8" width="4" height="7" fill="#2a170b" />
          <rect x="7" y="8" width="2" height="6" fill="#d97706" />
          <rect x="7" y="9" width="2" height="1" fill="#fef08a" />
          {/* Spirit orbs */}
          <rect x="2" y="4" width="1" height="1" fill="#a5f3fc" />
          <rect x="13" y="4" width="1" height="1" fill="#a5f3fc" />
        </>
      )}

      {archetype === 'whip' && (
        <>
          {/* Coiled leather tamer whip + lash spark */}
          <rect x="2" y="10" width="4" height="4" fill="#2a170b" />
          <rect x="3" y="11" width="2" height="2" fill="#b45309" />
          <rect x="4" y="7" width="4" height="4" fill="#2a170b" />
          <rect x="5" y="8" width="2" height="2" fill="#f59e0b" />
          <rect x="6" y="4" width="6" height="4" fill="#2a170b" />
          <rect x="7" y="5" width="4" height="2" fill="#d97706" />
          <rect x="10" y="2" width="4" height="3" fill="#2a170b" />
          <rect x="11" y="3" width="2" height="1" fill="#fde047" />
          {/* Crack spark at tip */}
          <rect x="13" y="1" width="2" height="2" fill="#fef08a" />
          <rect x="14" y="4" width="1" height="1" fill="#fb923c" />
        </>
      )}

      {archetype === 'school' && (
        <>
          {/* Sharpened golden pixel pencil / brush */}
          <rect x="10" y="1" width="5" height="5" fill="#2a170b" />
          <rect x="11" y="2" width="3" height="3" fill="#fb7185" />
          <rect x="8" y="4" width="4" height="4" fill="#2a170b" />
          <rect x="6" y="6" width="4" height="4" fill="#2a170b" />
          <rect x="4" y="8" width="4" height="4" fill="#2a170b" />
          <rect x="9" y="5" width="2" height="2" fill="#facc15" />
          <rect x="7" y="7" width="2" height="2" fill="#fde047" />
          <rect x="5" y="9" width="2" height="2" fill="#facc15" />
          <rect x="2" y="10" width="4" height="4" fill="#2a170b" />
          <rect x="3" y="11" width="2" height="2" fill="#fef3c7" />
          <rect x="2" y="13" width="1" height="1" fill="#38bdf8" />
        </>
      )}

      {archetype === 'music' && (
        <>
          {/* Pixel eighth note + soundwave */}
          <rect x="6" y="2" width="7" height="4" fill="#2a170b" />
          <rect x="6" y="5" width="3" height="8" fill="#2a170b" />
          <rect x="11" y="5" width="3" height="6" fill="#2a170b" />
          <rect x="3" y="10" width="6" height="5" fill="#2a170b" />
          <rect x="9" y="9" width="5" height="4" fill="#2a170b" />
          <rect x="7" y="3" width="5" height="2" fill="#fde047" />
          <rect x="7" y="5" width="1" height="7" fill="#facc15" />
          <rect x="12" y="5" width="1" height="5" fill="#facc15" />
          <rect x="4" y="11" width="4" height="3" fill="#fef08a" />
          <rect x="10" y="10" width="3" height="2" fill="#fef08a" />
        </>
      )}
    </svg>
  );
}

export function PixelJumpWingIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="6" y="1" width="4" height="14" fill="#2a170b" />
      <rect x="4" y="3" width="8" height="5" fill="#2a170b" />
      <rect x="2" y="5" width="12" height="4" fill="#2a170b" />
      <rect x="7" y="2" width="2" height="12" fill="#fffbeb" />
      <rect x="5" y="4" width="6" height="3" fill="#e0f2fe" />
      <rect x="3" y="6" width="10" height="2" fill="#bae6fd" />
      <rect x="7" y="12" width="2" height="2" fill="#7dd3fc" />
    </svg>
  );
}

export function PixelDashGustIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      {/* Speed lines + double pixel chevron */}
      <rect x="1" y="4" width="5" height="2" fill="#2a170b" />
      <rect x="2" y="4" width="3" height="1" fill="#f5d0fe" />
      <rect x="0" y="8" width="6" height="2" fill="#2a170b" />
      <rect x="1" y="8" width="4" height="1" fill="#fae8ff" />
      <rect x="2" y="12" width="5" height="2" fill="#2a170b" />
      <rect x="3" y="12" width="3" height="1" fill="#e879f9" />
      {/* Forward dash arrow */}
      <rect x="7" y="3" width="3" height="10" fill="#2a170b" />
      <rect x="9" y="4" width="3" height="8" fill="#2a170b" />
      <rect x="11" y="6" width="4" height="4" fill="#2a170b" />
      <rect x="8" y="4" width="2" height="8" fill="#f5d0fe" />
      <rect x="10" y="5" width="2" height="6" fill="#ffffff" />
      <rect x="12" y="7" width="2" height="2" fill="#fef08a" />
    </svg>
  );
}

export function PixelPawInteractIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      {/* Crisp dark-brown paw silhouette for honey-gold button */}
      <rect x="2" y="5" width="3" height="3" fill="#381e0c" />
      <rect x="5" y="2" width="3" height="3" fill="#381e0c" />
      <rect x="8" y="2" width="3" height="3" fill="#381e0c" />
      <rect x="11" y="5" width="3" height="3" fill="#381e0c" />
      <rect x="4" y="7" width="8" height="6" fill="#381e0c" />
      <rect x="5" y="6" width="6" height="1" fill="#381e0c" />
      <rect x="5" y="13" width="6" height="1" fill="#381e0c" />
      {/* Warm cream highlights */}
      <rect x="3" y="6" width="1" height="1" fill="#fae094" />
      <rect x="6" y="3" width="1" height="1" fill="#fae094" />
      <rect x="9" y="3" width="1" height="1" fill="#fae094" />
      <rect x="12" y="6" width="1" height="1" fill="#fae094" />
      <rect x="6" y="8" width="2" height="2" fill="#b45309" />
    </svg>
  );
}

export function PixelHoneyPotionIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="6" y="1" width="4" height="3" fill="#2a170b" />
      <rect x="7" y="2" width="2" height="1" fill="#d97706" />
      <rect x="4" y="4" width="8" height="2" fill="#2a170b" />
      <rect x="3" y="6" width="10" height="8" fill="#2a170b" />
      <rect x="5" y="14" width="6" height="1" fill="#2a170b" />
      <rect x="4" y="7" width="8" height="6" fill="#4ade80" />
      <rect x="5" y="8" width="2" height="3" fill="#dcfce7" />
      <rect x="4" y="11" width="8" height="2" fill="#16a34a" />
      <rect x="7" y="9" width="2" height="2" fill="#fef08a" />
    </svg>
  );
}

export function PixelSoulStarIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="1" width="2" height="14" fill="#2a170b" />
      <rect x="1" y="7" width="14" height="2" fill="#2a170b" />
      <rect x="4" y="4" width="8" height="8" fill="#2a170b" />
      <rect x="7" y="2" width="2" height="12" fill="#fef08a" />
      <rect x="2" y="7" width="12" height="2" fill="#fef08a" />
      <rect x="5" y="5" width="6" height="6" fill="#e9d5ff" />
      <rect x="7" y="7" width="2" height="2" fill="#ffffff" />
    </svg>
  );
}

export function PixelSwapWeaponIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      {/* Top right-pointing arrow */}
      <rect x="2" y="4" width="10" height="2" fill="#381e0c" />
      <rect x="9" y="2" width="2" height="6" fill="#381e0c" />
      <rect x="11" y="3" width="2" height="4" fill="#381e0c" />
      <rect x="13" y="4" width="1" height="2" fill="#381e0c" />
      {/* Bottom left-pointing arrow */}
      <rect x="4" y="10" width="10" height="2" fill="#7c3f1c" />
      <rect x="5" y="8" width="2" height="6" fill="#7c3f1c" />
      <rect x="3" y="9" width="2" height="4" fill="#7c3f1c" />
      <rect x="2" y="10" width="1" height="2" fill="#7c3f1c" />
    </svg>
  );
}
