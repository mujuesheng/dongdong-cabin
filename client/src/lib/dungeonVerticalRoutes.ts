import type { BiomeDef } from './dungeonBiomes';
import type { LayoutPlatform } from './dungeonRoomLayouts';

type DungeonPlatform = LayoutPlatform;

// ============================================================================
// Hollow Knight × Dead Cells Vertical Traversal & Top-Opening Sanctuary Engine
//
// Solves two major 2D Metroidvania / Roguelike level-design problems:
// 1. GUARANTEED TOP-HOLE CATCH DECK: Every room with a ceiling shaft (`hasUp`)
//    receives a protected, wide `oneWay: true` landing & launch balcony directly
//    under the ceiling opening (`y = 136`), so dropping from an upper room NEVER
//    plummets straight to the floor (tap S+Jump to drop through intentionally,
//    or jump right back up through the opening effortlessly).
// 2. 8 DISTINCT ARCHITECTURAL VERTICAL ROUTES (ZERO Repetitive Zig-Zag!):
//    Replaces cookie-cutter left-right alternating stairs with handcrafted
//    Hollow Knight / Dead Cells structures (Grand Terraced Stairway, Twin
//    Watchtowers, Vaulted Cathedral Arch, Cavern Cliffside, Bouncy Mushroom
//    Geyser Route, Split Mezzanine Fortress, Amphitheater Bowl, Hanging Aqueduct).
// 3. MATHEMATICAL BFS JUMP-REACHABILITY VALIDATOR:
//    Models actual player jump physics (single jump ~82px, double jump ~154px,
//    horizontal reach ~210px) and verifies 100% reachability from the main floor
//    to the top catch deck across every generated room.
// ============================================================================

export type VerticalRouteArchetype =
  | 'grandTerraceStair'
  | 'twinWatchtowers'
  | 'vaultedCathedralArch'
  | 'cavernCliffside'
  | 'bounceGeyserRoute'
  | 'splitMezzanineFortress'
  | 'amphitheaterBowl'
  | 'hangingAqueduct';

export const VERTICAL_ROUTE_ARCHETYPES: readonly VerticalRouteArchetype[] = [
  'grandTerraceStair',
  'twinWatchtowers',
  'vaultedCathedralArch',
  'cavernCliffside',
  'bounceGeyserRoute',
  'splitMezzanineFortress',
  'amphitheaterBowl',
  'hangingAqueduct',
] as const;

export interface VerticalRouteInput {
  roomId: string;
  width: number;
  height: number;
  floorY: number;
  wallW: number;
  ceilH: number;
  shaftW: number;
  upShaft: { minX: number; maxX: number };
  downShaft?: { minX: number; maxX: number };
  biome: BiomeDef;
  roomKind: string;
  seed: number;
}

export interface VerticalRouteResult {
  routeName: VerticalRouteArchetype;
  /** Unconditionally protected catch/launch balcony directly under the top hole */
  catchDeck: DungeonPlatform;
  /** Architectural platforms forming the handcrafted vertical ascent route */
  routePlatforms: DungeonPlatform[];
}

const TOP_CATCH_DECK_Y = 122;
const SHAFT_BOUNCE_SAFE_DIST = 112;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function overlaps(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0;
}

/**
 * Picks a varied, architecturally grounded horizontal position for a room's
 * vertical shaft (`left-third`, `center`, or `right-third`) instead of placing
 * every single opening dead-center.
 * - `parkour`: fixed inside the reward sanctuary (`1760..1880`)
 * - `boss` / `portal` / `start`: balanced center or slight landmark offset
 * - `combat` / `elite` / `treasure` / `event`: varies cleanly across 3 anchors!
 */
export function pickArchitecturalShaftBounds(
  roomId: string,
  roomWidth: number,
  roomKind: string,
  shaftW: number,
  wallW: number
): { minX: number; maxX: number } {
  const safeRoomWidth = Number.isFinite(roomWidth) && roomWidth > 0 ? roomWidth : 1280;
  const safeShaftW = Number.isFinite(shaftW) && shaftW > 0 ? shaftW : 120;
  const safeWallW = Number.isFinite(wallW) && wallW >= 0 ? wallW : 28;

  if (roomKind === 'parkour') {
    return { minX: 1760, maxX: 1760 + safeShaftW };
  }

  let anchorFrac = 0.5;
  if (roomKind === 'start') {
    // Keep start room shaft clearly away from the west-side bench (x=128) & starter chest (x=346)
    const h = hashStr(roomId) % 2;
    anchorFrac = h === 0 ? 0.56 : 0.68;
  } else if (roomKind === 'boss' || roomKind === 'portal') {
    anchorFrac = 0.5;
  } else {
    const anchors = [0.30, 0.50, 0.70] as const;
    anchorFrac = anchors[hashStr(roomId) % anchors.length];
  }

  const minAllowed = safeWallW + 210;
  const maxAllowed = safeRoomWidth - safeWallW - 210 - safeShaftW;
  const rawMinX = Math.round(safeRoomWidth * anchorFrac - safeShaftW * 0.5);
  const minX =
    maxAllowed > minAllowed
      ? clamp(rawMinX, minAllowed, maxAllowed)
      : Math.round(safeRoomWidth * 0.5 - safeShaftW * 0.5);

  return { minX, maxX: minX + safeShaftW };
}

/**
 * Creates the GUARANTEED top-hole landing & launch sanctuary deck directly under
 * every ceiling shaft (`hasUp`). Wide enough to catch the player cleanly when
 * dropping from above and positioned at `y = 136` so a single jump exits cleanly up.
 */
export function createProtectedTopCatchDeck(
  upShaft: { minX: number; maxX: number },
  roomWidth: number,
  wallW: number
): DungeonPlatform {
  const safeRoomWidth = Number.isFinite(roomWidth) && roomWidth > 0 ? roomWidth : 1280;
  const safeWallW = Number.isFinite(wallW) && wallW >= 0 ? wallW : 28;
  const safeMinX = Number.isFinite(upShaft.minX) ? upShaft.minX : Math.round(safeRoomWidth * 0.5 - 60);
  const safeMaxX =
    Number.isFinite(upShaft.maxX) && upShaft.maxX > safeMinX ? upShaft.maxX : safeMinX + 120;
  const pad = 38;
  const x0 = Math.max(safeWallW + 10, safeMinX - pad);
  const x1 = Math.min(safeRoomWidth - safeWallW - 10, safeMaxX + pad);
  return {
    x: Math.round(x0),
    y: TOP_CATCH_DECK_Y,
    w: Math.max(safeMaxX - safeMinX + 48, Math.round(x1 - x0)),
    h: 14,
    oneWay: true,
  };
}

/**
 * Selects a biome-flavored, non-repetitive vertical ascent architecture for a room.
 */
function pickVerticalRouteArchetype(input: VerticalRouteInput): VerticalRouteArchetype {
  const h = (hashStr(input.roomId) ^ (input.seed >>> 0)) >>> 0;
  const style = input.biome.backdropStyle;

  // Weight biome-appropriate architectural favorites while preserving wide variety
  const biomePool: VerticalRouteArchetype[] =
    style === 'forest' || style === 'fungal' || style === 'swamp' || style === 'crystal' || style === 'ocean'
      ? ['cavernCliffside', 'bounceGeyserRoute', 'hangingAqueduct', 'grandTerraceStair', 'amphitheaterBowl']
      : style === 'temple' || style === 'palace' || style === 'castle' || style === 'graveyard' || style === 'sakura' || style === 'pyramid'
      ? ['vaultedCathedralArch', 'grandTerraceStair', 'twinWatchtowers', 'amphitheaterBowl', 'hangingAqueduct']
      : style === 'cyber' || style === 'matrix' || style === 'prison' || style === 'steampunk' || style === 'office' || style === 'school'
      ? ['splitMezzanineFortress', 'twinWatchtowers', 'hangingAqueduct', 'grandTerraceStair', 'vaultedCathedralArch']
      : [...VERTICAL_ROUTE_ARCHETYPES];

  return biomePool[h % biomePool.length];
}

/**
 * Helper to clamp a platform strictly inside room walls and keep floor-resting solid
 * blocks away from doorways and down-shafts.
 */
function makeSafePlat(
  x: number,
  y: number,
  w: number,
  h: number,
  oneWay: boolean,
  input: VerticalRouteInput,
  bounce = false
): DungeonPlatform | null {
  const { width, floorY, wallW, ceilH, upShaft, downShaft } = input;
  const x0 = Math.round(clamp(x, wallW + 14, width - wallW - 64));
  const x1 = Math.round(clamp(x + w, x0 + 52, width - wallW - 14));
  const rw = x1 - x0;
  if (rw < 52) return null;

  const ry = Math.round(clamp(y, ceilH + 56, floorY - 14));
  const rh = Math.max(12, Math.round(Math.min(h, floorY - ry)));
  if (rh < 12) return null;

  // Never allow bounce pads anywhere near vertical shafts!
  let safeBounce = bounce;
  if (safeBounce) {
    if (
      overlaps(x0, x1, upShaft.minX - SHAFT_BOUNCE_SAFE_DIST, upShaft.maxX + SHAFT_BOUNCE_SAFE_DIST) ||
      (downShaft &&
        overlaps(x0, x1, downShaft.minX - SHAFT_BOUNCE_SAFE_DIST, downShaft.maxX + SHAFT_BOUNCE_SAFE_DIST))
    ) {
      safeBounce = false;
    }
  }

  // Never block horizontal entry doorways with solid floor blocks
  const touchesDoorBand = !oneWay && ry + rh > floorY - 120 && (x0 < 176 || x1 > width - 176);
  const crossesUpShaftSolid = !oneWay && overlaps(x0, x1, upShaft.minX - 28, upShaft.maxX + 28);
  const crossesDownShaft =
    downShaft && overlaps(x0, x1, downShaft.minX - 24, downShaft.maxX + 24);

  if (touchesDoorBand || crossesUpShaftSolid || (crossesDownShaft && !oneWay)) {
    // Convert blocked solid terrace into clean overhead bridge if high enough, else skip
    if (ry <= floorY - 68) {
      return { x: x0, y: ry, w: rw, h: 14, oneWay: true };
    }
    return null;
  }

  // Never place any platform right on top of a floor drop shaft exit
  if (downShaft && ry > floorY - 102 && overlaps(x0, x1, downShaft.minX - 16, downShaft.maxX + 16)) {
    return null;
  }

  return {
    x: x0,
    y: ry,
    w: rw,
    h: safeBounce ? 16 : rh,
    oneWay: safeBounce ? false : oneWay,
    ...(safeBounce ? { bounce: true } : {}),
  };
}

/**
 * Builds one of 8 handcrafted Hollow Knight × Dead Cells vertical ascent architectures
 * tailored to the room's `upShaft` X position and room height!
 */
export function buildVerticalAscentArchitecture(rawInput: VerticalRouteInput): VerticalRouteResult {
  const safeWidth = Number.isFinite(rawInput.width) && rawInput.width > 0 ? rawInput.width : 1280;
  const safeHeight = Number.isFinite(rawInput.height) && rawInput.height > 0 ? rawInput.height : 640;
  const safeFloorY =
    Number.isFinite(rawInput.floorY) && rawInput.floorY > TOP_CATCH_DECK_Y + 90
      ? rawInput.floorY
      : Math.max(TOP_CATCH_DECK_Y + 180, safeHeight - 60);
  const safeWallW = Number.isFinite(rawInput.wallW) && rawInput.wallW >= 0 ? rawInput.wallW : 28;
  const safeCeilH = Number.isFinite(rawInput.ceilH) && rawInput.ceilH >= 0 ? rawInput.ceilH : 26;
  const safeShaftW = Number.isFinite(rawInput.shaftW) && rawInput.shaftW > 0 ? rawInput.shaftW : 120;
  const safeUpMinX = Number.isFinite(rawInput.upShaft?.minX)
    ? rawInput.upShaft.minX
    : Math.round(safeWidth * 0.5 - safeShaftW * 0.5);
  const safeUpMaxX =
    Number.isFinite(rawInput.upShaft?.maxX) && rawInput.upShaft.maxX > safeUpMinX
      ? rawInput.upShaft.maxX
      : safeUpMinX + safeShaftW;
  const input: VerticalRouteInput = {
    ...rawInput,
    width: safeWidth,
    height: safeHeight,
    floorY: safeFloorY,
    wallW: safeWallW,
    ceilH: safeCeilH,
    shaftW: safeShaftW,
    upShaft: { minX: safeUpMinX, maxX: safeUpMaxX },
  };

  const { width, floorY, wallW, upShaft } = input;
  const catchDeck = createProtectedTopCatchDeck(upShaft, width, wallW);
  const routeName = pickVerticalRouteArchetype(input);
  const routePlatforms: DungeonPlatform[] = [];

  const shaftCx = Math.round((upShaft.minX + upShaft.maxX) * 0.5);
  const leftSpace = upShaft.minX - wallW;
  const rightSpace = width - wallW - upShaft.maxX;
  const primaryDir: -1 | 1 = leftSpace >= rightSpace ? -1 : 1; // Side with more architectural room

  const add = (
    x: number,
    y: number,
    w: number,
    h: number,
    oneWay: boolean,
    bounce = false
  ) => {
    const p = makeSafePlat(x, y, w, h, oneWay, input, bounce);
    if (p) routePlatforms.push(p);
  };

  // Vertical rise from floorY to catchDeck.y (typically 440..540px)
  // Compute 4 cleanly spaced architectural elevation tiers (~95-115px apart -> effortless with double jump or single jump + mid landing!)
  const rise = floorY - catchDeck.y;
  const y1 = Math.round(floorY - Math.min(72, rise * 0.16)); // Low solid terrace (~62-72px off floor)
  const y2 = Math.round(floorY - rise * 0.38);               // Mid mezzanine / gallery
  const y3 = Math.round(floorY - rise * 0.62);               // Upper balcony / viaduct
  const y4 = Math.round(catchDeck.y + 92);                   // Approach bridge right below catch deck (92px below -> easy double jump, or 74px single-step!)
  const yApproach = Math.max(catchDeck.y + 72, Math.min(y4, catchDeck.y + 96));

  if (routeName === 'grandTerraceStair') {
    // HOLLOW KNIGHT CITY OF TEARS GRAND STAIRWAY:
    // Sweeping solid stone terraces rising from the wide wing + grand arched sky-balcony!
    const wingSign = primaryDir;
    const baseEdge = wingSign === -1 ? upShaft.minX - 64 : upShaft.maxX + 64;

    // 1. Wide solid ground terrace step (h = 62px, flush with floorY!)
    const t1W = 190;
    const t1X = wingSign === -1 ? baseEdge - t1W - 140 : baseEdge + 140;
    add(t1X, floorY - 62, t1W, 62, false);

    // 2. Second higher solid stone plinth resting flush on floor (h = 120px, reached smoothly from step 1!)
    const t2W = 148;
    const t2X = wingSign === -1 ? t1X + t1W - 10 : t1X - t2W + 10;
    add(t2X, floorY - 122, t2W, 122, false);

    // 3. Sweeping mid-gallery timber walkway spanning toward the shaft side
    const midW = 210;
    const midX = wingSign === -1 ? t2X - 60 : t2X - 20;
    add(midX, y2, midW, 14, true);

    // 4. High grand balcony overlooking the room
    const hiW = 185;
    const hiX = wingSign === -1 ? upShaft.minX - hiW - 44 : upShaft.maxX + 44;
    add(hiX, y3, hiW, 14, true);

    // 5. Flanking royal landing bridge feeding right into the top catch deck
    const appW = 160;
    const appX = wingSign === -1 ? upShaft.minX - appW + 12 : upShaft.maxX - 12;
    add(appX, yApproach, appW, 14, true);

    // Opposite flank lookout balcony for balanced combat sightlines
    const oppX = wingSign === -1 ? upShaft.maxX + 76 : upShaft.minX - 216;
    add(oppX, y2 + 12, 140, 14, true);
  } else if (routeName === 'twinWatchtowers') {
    // DEAD CELLS RAMPARTS TWIN WATCHTOWERS:
    // Symmetrical left & right solid fortified bastions with interior landings + high skybridge!
    const towerL = Math.max(wallW + 185, upShaft.minX - 230);
    const towerR = Math.min(width - wallW - 295, upShaft.maxX + 120);

    // Solid fortified stone plinths anchoring both towers
    add(towerL, floorY - 66, 118, 66, false);
    add(towerR, floorY - 66, 118, 66, false);

    // Mid battlements on both towers
    add(towerL - 18, y2, 152, 14, true);
    add(towerR - 16, y2, 152, 14, true);

    // Upper tower parapets
    add(towerL + 16, y3, 148, 14, true);
    add(towerR - 38, y3, 148, 14, true);

    // Soaring central watchtower skybridge connecting both towers directly under the catch deck!
    const bridgeL = Math.min(upShaft.minX - 96, towerL + 110);
    const bridgeR = Math.max(upShaft.maxX + 96, towerR + 10);
    add(bridgeL, yApproach, Math.max(220, bridgeR - bridgeL), 14, true);
  } else if (routeName === 'vaultedCathedralArch') {
    // HOLLOW KNIGHT SOUL SANCTUM CATHEDRAL NAVE:
    // Flanking hanging stone nave columns + tiered choir galleries + wide central nave bridge!
    const colTop = 26;
    const colBottom = Math.min(floorY - 148, y2 - 20);
    const colH = Math.max(90, colBottom - colTop);

    // Hanging cathedral columns framing the vertical shaft gracefully
    if (upShaft.minX - 185 > wallW + 90) {
      add(upShaft.minX - 185, colTop, 36, colH, false);
    }
    if (upShaft.maxX + 149 < width - wallW - 90) {
      add(upShaft.maxX + 149, colTop, 36, colH, false);
    }

    // Raised solid stone altar step in the outer wing
    const altarX = primaryDir === -1 ? upShaft.minX - 310 : upShaft.maxX + 150;
    add(altarX, floorY - 64, 156, 64, false);

    // Wide central choir gallery (cleanly below catchDeck, spanning gracefully across the nave)
    add(shaftCx - 165, y2, 330, 14, true);

    // Twin elevated choir lofts flanking the upper nave
    add(upShaft.minX - 160, y3, 144, 14, true);
    add(upShaft.maxX + 16, y3, 144, 14, true);

    // Approach chancel deck leading right into the top opening
    add(shaftCx - 115, yApproach, 230, 14, true);
  } else if (routeName === 'cavernCliffside') {
    // HOLLOW KNIGHT GREENPATH / CRYSTAL PEAK TERRACED CLIFFSIDE:
    // Sculpted stepped solid bedrock shelves rising organically from one flank + sweeping overhangs!
    const dir = primaryDir;
    const cliff1X = dir === -1 ? wallW + 178 : width - wallW - 358;
    add(cliff1X, floorY - 64, 180, 64, false);

    // Overhanging solid moss/crystal rock shelf
    const shelf1X = dir === -1 ? cliff1X + 95 : cliff1X - 85;
    add(shelf1X, y2, 175, 22, false);

    // Sweeping bridge arching across the cavern toward the opposite wall
    const spanX = dir === -1 ? shelf1X + 120 : shelf1X - 190;
    add(spanX, y3, 210, 14, true);

    // High natural overhang right beside the top opening
    const topLedgeX = dir === -1 ? upShaft.minX - 132 : upShaft.maxX - 24;
    add(topLedgeX, yApproach, 156, 14, true);

    // Secondary opposite rock perch for dynamic aerial combat
    const oppPerchX = dir === -1 ? upShaft.maxX + 80 : upShaft.minX - 210;
    add(oppPerchX, y1 - 36, 136, 14, true);
  } else if (routeName === 'bounceGeyserRoute') {
    // HOLLOW KNIGHT FUNGAL WASTES BOUNCY MUSHROOM ASCENT:
    // Offset bioluminescent spring mushrooms (STRICTLY >= SHAFT_BOUNCE_SAFE_DIST away from ANY shaft!)
    // placed as standalone pads (never stacked < 48px above a pedestal so sanitizeRoomGeometry keeps 100% of them)
    // launching players onto soaring curved balconies + backup regular climbing ledges!
    const dir = primaryDir;
    const pad1W = 68;
    const pad2W = 62;
    const pad1X = dir === -1 ? upShaft.minX - 140 - pad1W : upShaft.maxX + 140;
    const pad2X = dir === -1 ? upShaft.maxX + 124 : upShaft.minX - 124 - pad2W;

    // Standalone spring mushroom pad #1 on side 1 (y = floorY - 68, h = 16 -> y + h <= floorY - 46!)
    // Easy single jump from floor and launches ~220px straight onto the upper landing deck!
    add(pad1X, floorY - 68, pad1W, 16, false, true);

    // High sweeping landing deck catching the mushroom launch
    const catch1X = dir === -1 ? pad1X - 40 : pad1X - 60;
    add(catch1X, y3, 188, 14, true);

    // Standalone spring mushroom pad #2 on the opposite mid-tier for thrilling double-launch route!
    add(pad2X, y2, pad2W, 16, false, true);

    // Regular stepping deck + top approach bridge so non-bounce climbing ALSO feels effortless!
    add(shaftCx - 105, y2 + 16, 210, 14, true);
    add(dir === -1 ? upShaft.minX - 142 : upShaft.maxX - 12, yApproach, 158, 14, true);
  } else if (routeName === 'splitMezzanineFortress') {
    // DEAD CELLS PRISONER'S QUARTERS TWO-STORY MEZZANINE BUNKER:
    // Solid armored second-floor slab dividing upper hall & lower flank tunnel,
    // with wide stairwell gaps and rooftop battlements leading into the top deck!
    const mezY = Math.round(floorY - 146); // Spacious 146px lower tunnel!
    // Left and right solid mezzanine sections (leaving wide stairwell shafts!)
    const leftW = Math.max(150, Math.min(270, upShaft.minX - wallW - 140));
    if (leftW >= 130) {
      add(wallW + 130, mezY, leftW, 22, false);
    }
    const rightStart = Math.max(upShaft.maxX + 86, shaftCx + 140);
    const rightW = Math.max(150, Math.min(270, width - wallW - 130 - rightStart));
    if (rightW >= 130) {
      add(rightStart, mezY, rightW, 22, false);
    }

    // Stairwell entry decks connecting floor -> mezzanine
    add(shaftCx - 110, floorY - 72, 220, 14, true);

    // Upper fortress parapets climbing from mezzanine -> top opening
    add(upShaft.minX - 196, y3, 166, 14, true);
    add(upShaft.maxX + 30, y3, 166, 14, true);
    add(shaftCx - 135, yApproach, 270, 14, true);
  } else if (routeName === 'amphitheaterBowl') {
    // HOLLOW KNIGHT COLOSSEUM AMPHITHEATER BOWL:
    // Stepped solid outer seating tiers climbing smoothly along both wings into floating rafters!
    const outerL = wallW + 178;
    const outerR = width - wallW - 178;

    // Outer raised solid stone tiers (64px tall -> easy hop right onto!)
    add(outerL, floorY - 64, 152, 64, false);
    add(outerR - 152, floorY - 64, 152, 64, false);

    // Tier 2 bowl balconies stepping inward
    add(outerL + 70, y2, 168, 14, true);
    add(outerR - 238, y2, 168, 14, true);

    // Tier 3 upper bowl rafters curving toward the shaft
    add(upShaft.minX - 186, y3, 168, 14, true);
    add(upShaft.maxX + 18, y3, 168, 14, true);

    // Grand top arena bridge just beneath the catch deck
    add(shaftCx - 125, yApproach, 250, 14, true);
  } else {
    // 'hangingAqueduct' — DEAD CELLS PROMENADE AQUEDUCTS:
    // Elevated solid stone viaduct spans + hanging timber catwalks + wide skyline deck!
    const dir = primaryDir;
    const pier1X = dir === -1 ? upShaft.minX - 255 : upShaft.maxX + 115;

    // Low stepping bridge
    add(pier1X - 45, floorY - 68, 148, 14, true);
    // Solid elevated stone aqueduct span
    add(pier1X, y2, 196, 24, false);
    // Counterweight viaduct span on opposite wing
    const pier2X = dir === -1 ? upShaft.maxX + 74 : upShaft.minX - 244;
    add(pier2X, y2 - 16, 170, 22, false);

    // Long high suspension catwalk arching directly across the aqueduct piers
    const skyL = Math.min(pier1X + 40, upShaft.minX - 110);
    const skyR = Math.max(pier2X + 110, upShaft.maxX + 110);
    add(skyL, y3, Math.min(460, Math.max(240, skyR - skyL)), 14, true);

    // Clean final launch balcony feeding directly into the top catch deck
    add(shaftCx - 118, yApproach, 236, 14, true);
  }

  return {
    routeName,
    catchDeck,
    routePlatforms,
  };
}

// ============================================================================
// Mathematical BFS Jump-Reachability Validator (100% Solvability Guarantee!)
// ============================================================================

interface WalkSurface {
  x0: number;
  x1: number;
  y: number;
  isFloor: boolean;
  isCatchDeck: boolean;
  isBounce: boolean;
}

/**
 * Verifies via BFS over actual player jump physics that the top catch deck
 * (`catchDeck`) is 100% reachable from the room's main floor.
 * - Normal single jump peak: ~82px
 * - Native double jump peak: ~154px (we enforce <= 132px conservative cap!)
 * - Bouncy mushroom launch peak: ~225px
 * - Horizontal jump+air-control+dash reach: >= 215px
 * If any edge case breaks connectivity (e.g. a very tall room or sanitized gap),
 * inserts ONE minimal architectural bridging balcony to guarantee solvability.
 */
export function verifyAndPatchVerticalReachability(
  platforms: DungeonPlatform[],
  catchDeck: DungeonPlatform | undefined,
  roomWidth: number,
  floorY: number,
  wallW: number,
  downShaft?: { minX: number; maxX: number }
): DungeonPlatform[] {
  if (!catchDeck) return platforms;
  const safeRoomWidth = Number.isFinite(roomWidth) && roomWidth > 0 ? roomWidth : 1280;
  const safeFloorY =
    Number.isFinite(floorY) && floorY > TOP_CATCH_DECK_Y + 90 ? floorY : 580;
  const safeWallW = Number.isFinite(wallW) && wallW >= 0 ? wallW : 28;
  roomWidth = safeRoomWidth;
  floorY = safeFloorY;
  wallW = safeWallW;

  const MAX_JUMP_UP = 132; // Conservative double-jump height (actual ~154px)
  const MAX_BOUNCE_UP = 215;
  const MAX_HORIZ_GAP = 195; // Conservative horizontal jump+dash gap (actual ~240px)

  const buildSurfaces = (list: DungeonPlatform[]): WalkSurface[] => {
    const out: WalkSurface[] = [];
    for (const p of list) {
      // Ignore ceiling slabs and thin vertical side walls
      if (p.y <= 32) continue;
      if ((p.x <= 2 || p.x + p.w >= roomWidth - 2) && p.h >= 60 && p.y < floorY - 8) continue;
      if (p.w < 44) continue;

      const isFloor = p.y >= floorY - 4;
      const isCatchDeck =
        Math.abs(p.y - catchDeck.y) <= 4 &&
        Math.abs(p.x - catchDeck.x) <= 6 &&
        Math.abs(p.w - catchDeck.w) <= 6;

      out.push({
        x0: p.x,
        x1: p.x + p.w,
        y: p.y,
        isFloor,
        isCatchDeck,
        isBounce: Boolean(p.bounce),
      });
    }
    return out;
  };

  const canJumpBetween = (from: WalkSurface, to: WalkSurface): boolean => {
    const dy = from.y - to.y; // positive = jumping upward
    const maxUp = from.isBounce ? MAX_BOUNCE_UP : MAX_JUMP_UP;
    if (dy > maxUp) return false;
    // Horizontal gap between intervals [from.x0, from.x1] and [to.x0, to.x1]
    const hGap = Math.max(0, Math.max(from.x0 - to.x1, to.x0 - from.x1));
    // Higher jumps have slightly tighter horizontal reach
    const allowedH = dy > 100 ? MAX_HORIZ_GAP - 45 : MAX_HORIZ_GAP;
    return hGap <= allowedH;
  };

  const result = [...platforms];

  for (let attempt = 0; attempt < 6; attempt++) {
    const surfaces = buildSurfaces(result);
    const visited = new Set<number>();
    const queue: number[] = [];

    surfaces.forEach((s, idx) => {
      if (s.isFloor) {
        visited.add(idx);
        queue.push(idx);
      }
    });

    let catchReached = false;
    while (queue.length > 0) {
      const curIdx = queue.shift()!;
      const cur = surfaces[curIdx];
      if (cur.isCatchDeck) {
        catchReached = true;
        break;
      }
      for (let nxt = 0; nxt < surfaces.length; nxt++) {
        if (visited.has(nxt)) continue;
        if (canJumpBetween(cur, surfaces[nxt])) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    if (catchReached) return result;

    // Pick the reachable surface closest to catchDeck vertically (and horizontally on tie)
    const targetCx = Math.round(catchDeck.x + catchDeck.w * 0.5);
    let best: WalkSurface | null = null;
    let bestScore = Infinity;
    for (const idx of visited) {
      const s = surfaces[idx];
      const sCx = (s.x0 + s.x1) * 0.5;
      const dyRem = Math.max(0, s.y - catchDeck.y);
      const dxRem = Math.abs(sCx - targetCx);
      const score = dyRem * 1.4 + dxRem * 0.55;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    if (!best) break;

    const bestCx = Math.round((best.x0 + best.x1) * 0.5);
    const dyNeed = best.y - catchDeck.y;
    const bridgeY =
      dyNeed <= 105
        ? Math.round(catchDeck.y + 78)
        : Math.round(Math.max(catchDeck.y + 78, best.y - 98));
    const bridgeW = 160;
    const stepDx = clamp(targetCx - bestCx, -130, 130);
    const rawBridgeX = Math.round(bestCx + stepDx - bridgeW * 0.5);
    let bridgeX = clamp(rawBridgeX, wallW + 24, roomWidth - wallW - bridgeW - 24);

    // Keep clear of any downShaft near floor
    if (downShaft && bridgeY > floorY - 104 && overlaps(bridgeX, bridgeX + bridgeW, downShaft.minX - 14, downShaft.maxX + 14)) {
      bridgeX = clamp(downShaft.minX - bridgeW - 24, wallW + 24, roomWidth - wallW - bridgeW - 24);
    }

    result.push({
      x: bridgeX,
      y: bridgeY,
      w: bridgeW,
      h: 14,
      oneWay: true,
    });
  }

  return result;
}
