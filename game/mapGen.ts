import {getConfig} from '../constants';
import {
  BattleAuxiliary,
  BattleUnit,
  BuildingVariant,
  CorpseMarker,
  MapProp,
  MapTemplate,
  MissionType,
  OuterCityData,
  OuterCityProp,
  OuterCityTile,
  OuterPropKind,
  PropKind,
  ReachableSubGrid,
  SubRect,
  TacticalMap,
  WeatherType,
} from './types';
import {AUXILIARY_DEFS, nextUid, UNIT_DEFS} from './roster';

export const SUB = 2; // 2x2 = 4 sub-squares per macro character space
export const DISENGAGE_GRACE_SUB_SQUARES = 4 * SUB; // 8 sub-squares (4 macro spaces) free after a disengage check (unless engaging a different foe)

export function subKey(sx: number, sy: number): string {
  return `${sx},${sy}`;
}

export function tileKey(mx: number, my: number): string {
  return `${mx},${my}`;
}

export function inMacroBounds(mx: number, my: number, map: TacticalMap): boolean {
  return mx >= 0 && my >= 0 && mx < map.width && my < map.height;
}

export function inSubBounds(sx: number, sy: number, map: TacticalMap): boolean {
  return sx >= 0 && sy >= 0 && sx < map.subWidth && sy < map.subHeight;
}

export function inFootprintBounds(
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  map: TacticalMap,
): boolean {
  return sx >= 0 && sy >= 0 && sx + sw <= map.subWidth && sy + sh <= map.subHeight;
}

export function getElevationAtMacro(map: TacticalMap, mx: number, my: number): number {
  if (!inMacroBounds(mx, my, map)) return 0;
  return map.elevations[my]?.[mx] ?? 0;
}

export function getElevationAtSub(map: TacticalMap, sx: number, sy: number): number {
  if (!inSubBounds(sx, sy, map)) return 0;
  return map.subElevations[sy * map.subWidth + sx] ?? 0;
}

/**
 * Representative integer elevation for a sw x sh footprint (sampled at center sub-square).
 */
export function getFootprintElev(
  map: TacticalMap,
  sx: number,
  sy: number,
  sw = SUB,
  sh = SUB,
): number {
  const cx = Math.max(0, Math.min(map.subWidth - 1, Math.floor(sx + sw * 0.5)));
  const cy = Math.max(0, Math.min(map.subHeight - 1, Math.floor(sy + sh * 0.5)));
  return map.subElevations[cy * map.subWidth + cx] ?? 0;
}

/**
 * Smooth continuous elevation for rendering a moving footprint across elevation boundaries.
 */
export function getFootprintVisualElev(
  map: TacticalMap,
  sxFloat: number,
  syFloat: number,
  sw = SUB,
  sh = SUB,
): number {
  const cx = Math.max(0, Math.min(map.subWidth - 1, Math.floor(sxFloat + sw * 0.5)));
  const cy = Math.max(0, Math.min(map.subHeight - 1, Math.floor(syFloat + sh * 0.5)));
  return map.subElevations[cy * map.subWidth + cx] ?? 0;
}

export function footprintsOverlap(a: SubRect, b: SubRect): boolean {
  return (
    a.sx < b.sx + b.sw &&
    a.sx + a.sw > b.sx &&
    a.sy < b.sy + b.sh &&
    a.sy + a.sh > b.sy
  );
}

export function footprintContainsSub(r: SubRect, sx: number, sy: number): boolean {
  return sx >= r.sx && sx < r.sx + r.sw && sy >= r.sy && sy < r.sy + r.sh;
}

/**
 * Exact orthogonal edge adjacency between two sub-square footprints (strictly NO diagonal corner-only contact!).
 */
export function areFootprintsOrthogonallyAdjacent(a: SubRect, b: SubRect): boolean {
  const touchHoriz =
    (a.sx + a.sw === b.sx || b.sx + b.sw === a.sx) &&
    a.sy < b.sy + b.sh &&
    b.sy < a.sy + a.sh;
  if (touchHoriz) return true;
  const touchVert =
    (a.sy + a.sh === b.sy || b.sy + b.sh === a.sy) &&
    a.sx < b.sx + b.sw &&
    b.sx < a.sx + a.sw;
  return touchVert;
}

/**
 * Chebyshev distance in sub-squares between two footprints (for 2x2 vs 2x2, adjacent = 2 sub-squares = 1 space).
 * For larger footprints like 4x2 Makeshift Barricade, measures distance from A to the closest 2x2 sub-block inside B.
 */
export function subChebyshevDist(a: SubRect, b: SubRect): number {
  const clampedBx = Math.max(b.sx, Math.min(b.sx + Math.max(0, b.sw - a.sw), a.sx));
  const clampedBy = Math.max(b.sy, Math.min(b.sy + Math.max(0, b.sh - a.sh), a.sy));
  return Math.max(Math.abs(a.sx - clampedBx), Math.abs(a.sy - clampedBy));
}

/**
 * Center-to-center Euclidean distance in sub-squares between two footprints.
 */
export function subCenterDist(a: SubRect, b: SubRect): number {
  const acx = a.sx + a.sw * 0.5;
  const acy = a.sy + a.sh * 0.5;
  const bcx = b.sx + b.sw * 0.5;
  const bcy = b.sy + b.sh * 0.5;
  return Math.hypot(bcx - acx, bcy - acy);
}

export function isFootprintOnMapEdge(r: SubRect, map: TacticalMap): boolean {
  return (
    r.sx <= 0 ||
    r.sy <= 0 ||
    r.sx + r.sw >= map.subWidth ||
    r.sy + r.sh >= map.subHeight
  );
}

/**
 * Determines map macro character-space dimension (18..20, averaging 19 = 38x38 sub-squares).
 */
function getTemplateGridSpaces(template: MapTemplate): number {
  const base = Math.max(16, Math.min(22, getConfig('gridSpaces'))); // default 19
  switch (template) {
    case 'dense_alleys':
      return Math.max(18, base - 1); // 18x18 macro (36x36 sub-squares)
    case 'central_citadel':
      return Math.min(20, base + 1); // 20x20 macro (40x40 sub-squares)
    case 'town_square':
    case 'narrow_core':
    case 'breached_alleys':
    default:
      return base; // 19x19 macro (38x38 sub-squares)
  }
}

const ACTIVE_WEATHERS: readonly Exclude<WeatherType, 'none'>[] = [
  'rain',
  'mist',
  'snow',
];

/**
 * Rolls atmospheric weather for a generated mission map:
 * 66.67% chance (2/3) of Rain, Mist, or Snow (~22.2% each);
 * 33.33% chance (1/3) of clear gothic overcast ('none').
 */
export function rollMapWeather(): WeatherType {
  if (Math.random() < 2 / 3) {
    return ACTIVE_WEATHERS[Math.floor(Math.random() * ACTIVE_WEATHERS.length)];
  }
  return 'none';
}

export const OUTER_CITY_PAD = 12; // 12 macro spaces (24 sub-squares) extending beyond all 4 playable edges

function hashStringSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically builds a lightweight non-interactive outer gothic city ring around all 4
 * edges of the playable arena without touching playable tiles, collisions, LOS, or AI state.
 * - Leaves a slim 1-macro-tile cobblestone street/gutter rim around the playable battlefield.
 * - Packs varied gothic Guildhall blocks (~50/50 variants), alleys, courtyards, and sparse muted props.
 * - Back-edge Guildhalls tower dramatically behind the arena; front-edge tiles keep buildings
 *   pushed >= 4 macro spaces away (immediate front rim = low-profile streets, walls, crates, railings).
 */
function buildOuterCity(
  width: number,
  height: number,
  template: MapTemplate,
  missionType: MissionType,
  props: MapProp[],
): OuterCityData {
  let seed = hashStringSeed(`${template}:${missionType}:${width}x${height}`);
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    seed = (seed ^ Math.imul(p.sx * 31 + p.sy * 17 + i * 7, 2654435761)) >>> 0;
  }
  const rng = createMulberry32(seed);
  const pad = OUTER_CITY_PAD;
  const maxEuclid = pad + 1.4;

  // Deterministic per-block layout cache so adjacent tiles form cohesive gothic city blocks
  const blockCache = new Map<string, number>();
  const getBlockType = (bx: number, by: number): number => {
    const key = `${bx},${by}`;
    const hit = blockCache.get(key);
    if (hit !== undefined) return hit;
    const h = Math.sin(bx * 127.1 + by * 311.7 + (seed & 0xffff) * 0.017) * 43758.5453;
    const v = h - Math.floor(h);
    blockCache.set(key, v);
    return v;
  };

  const tiles: OuterCityTile[] = [];
  const backProps: OuterCityProp[] = [];
  const frontProps: OuterCityProp[] = [];
  let guildhallCounter = Math.floor(rng() * 2);

  for (let my = -pad; my < height + pad; my++) {
    for (let mx = -pad; mx < width + pad; mx++) {
      // Strictly skip playable arena interior
      if (mx >= 0 && mx < width && my >= 0 && my < height) continue;

      const dx = mx < 0 ? -mx : mx >= width ? mx - (width - 1) : 0;
      const dy = my < 0 ? -my : my >= height ? my - (height - 1) : 0;
      const chebDist = Math.max(dx, dy);
      const euclidDist = Math.hypot(dx, dy);
      if (euclidDist > maxEuclid) continue;

      // Smooth fade from cool visible desaturated slate near the arena rim to dark #121319 void
      const normDist = Math.max(0, Math.min(1, (euclidDist - 1) / (pad + 0.1)));
      const fadeAlpha =
        chebDist === 1
          ? 0.9
          : Math.max(0.05, Math.min(0.86, 0.88 * Math.pow(1 - normDist, 1.38)));

      const isRimStreet = chebDist === 1;
      const darkTone = ((mx + my) & 1) !== 0;

      tiles.push({mx, my, chebDist, fadeAlpha, isRimStreet, darkTone});

      // Keep the 1-macro-tile cobblestone street/gutter strip completely clear for boundary readability
      if (isRimStreet) continue;

      // Positive shifted coordinates for repeating 4-tile urban blocks + 1-tile alleys/cross-streets
      const gx = mx + 64;
      const gy = my + 64;
      const modX = gx % 4;
      const modY = gy % 4;
      const isStreetX = modX === 0;
      const isStreetY = modY === 0;
      const isFront = mx >= width || my >= height;
      const roll = rng();

      // Street intersections occasionally hold an unlit muted lantern post
      if (isStreetX && isStreetY) {
        if (roll < (isFront ? 0.16 : 0.34)) {
          const prop: OuterCityProp = {
            kind: 'lantern',
            mx,
            my,
            flipped: roll > 0.15,
            fadeAlpha: Math.min(0.88, fadeAlpha * (isFront ? 0.65 : 0.95)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        }
        continue;
      }

      // Narrow alley corridors remain mostly walkable/clear with rare crates or low walls
      if (isStreetX || isStreetY) {
        if (roll < 0.08 && chebDist >= 2) {
          const kind: OuterPropKind = roll < 0.04 ? 'crate' : 'crates';
          const prop: OuterCityProp = {
            kind,
            mx,
            my,
            flipped: rng() < 0.5,
            fadeAlpha: Math.min(0.84, fadeAlpha * (isFront ? 0.68 : 0.92)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        }
        continue;
      }

      // Inside a gothic urban block (3x3 block footprint)
      const bx = Math.floor(gx / 4);
      const by = Math.floor(gy / 4);
      const blockType = getBlockType(bx, by);
      const isBlockEdge = modX === 1 || modX === 3 || modY === 1 || modY === 3;
      const isBlockCorner = (modX === 1 || modX === 3) && (modY === 1 || modY === 3);

      // Foreground tiles keep buildings pushed back >= 4 macro tiles (and tall Guildhalls >= 5)
      // so ZERO playable edge units or Retreat/Break Through/Repel Foe/Deployment tiles are obstructed!
      const canPlaceBuilding = !isFront || chebDist >= 4;
      const pickBuildingVariant = (): BuildingVariant =>
        isFront && chebDist === 4
          ? 'alt_guildhall'
          : (guildhallCounter++ & 1) === 0
          ? 'guildhall'
          : 'alt_guildhall';

      if (blockType < 0.72) {
        // Dense gothic block packed with ~50/50 Guildhalls & occasional recessed courtyard props
        if (canPlaceBuilding && roll < 0.84) {
          const variant = pickBuildingVariant();
          const frontSoften = isFront
            ? chebDist === 4
              ? 0.38
              : chebDist === 5
              ? 0.58
              : 0.8
            : 1.0;
          const prop: OuterCityProp = {
            kind: 'building',
            mx,
            my,
            flipped: rng() < 0.5,
            buildingVariant: variant,
            fadeAlpha: Math.min(0.88, fadeAlpha * frontSoften),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        } else if (roll < 0.92) {
          const sparseKind: OuterPropKind =
            !isFront && roll < 0.86
              ? 'lantern'
              : roll < 0.88
              ? 'crate'
              : roll < 0.9
              ? 'crates'
              : 'low_wall';
          const prop: OuterCityProp = {
            kind: sparseKind,
            mx,
            my,
            flipped: rng() < 0.5,
            fadeAlpha: Math.min(0.82, fadeAlpha * (isFront ? 0.58 : 0.9)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        }
      } else if (blockType < 0.9) {
        // Ruined courtyard: buildings on corners (if allowed), muted walls/railings around rim, open center
        if (canPlaceBuilding && isBlockCorner && roll < 0.78) {
          const variant = pickBuildingVariant();
          const frontSoften = isFront ? (chebDist === 4 ? 0.38 : 0.62) : 1.0;
          const prop: OuterCityProp = {
            kind: 'building',
            mx,
            my,
            flipped: rng() < 0.5,
            buildingVariant: variant,
            fadeAlpha: Math.min(0.86, fadeAlpha * frontSoften),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        } else if (isBlockEdge && roll < 0.46) {
          const edgeKind: OuterPropKind = roll < 0.24 ? 'low_wall' : 'railing';
          const prop: OuterCityProp = {
            kind: edgeKind,
            mx,
            my,
            flipped: isStreetY || rng() < 0.5,
            fadeAlpha: Math.min(0.8, fadeAlpha * (isFront ? 0.56 : 0.88)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        } else if (!isBlockEdge && roll < 0.32) {
          const midKind: OuterPropKind = roll < 0.16 ? 'crates' : 'crate';
          const prop: OuterCityProp = {
            kind: midKind,
            mx,
            my,
            flipped: rng() < 0.5,
            fadeAlpha: Math.min(0.8, fadeAlpha * (isFront ? 0.54 : 0.88)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        }
      } else {
        // Open alley square / ruined lot with sparse walls, crates, barrels, railings, or unlit lantern
        if (roll < 0.28) {
          const lotKind: OuterPropKind =
            roll < 0.08
              ? 'low_wall'
              : roll < 0.14
              ? 'railing'
              : roll < 0.2
              ? 'crate'
              : roll < 0.25
              ? 'crates'
              : 'lantern';
          const prop: OuterCityProp = {
            kind: lotKind,
            mx,
            my,
            flipped: rng() < 0.5,
            fadeAlpha: Math.min(0.8, fadeAlpha * (isFront ? 0.52 : 0.88)),
            chebDist,
            isFront,
          };
          (isFront ? frontProps : backProps).push(prop);
        }
      }
    }
  }

  tiles.sort((a, b) => a.mx + a.my - (b.mx + b.my) || a.mx - b.mx);
  backProps.sort((a, b) => a.mx + a.my - (b.mx + b.my) || a.mx - b.mx);
  frontProps.sort((a, b) => a.mx + a.my - (b.mx + b.my) || a.mx - b.mx);

  return {
    pad,
    tiles,
    backProps,
    frontProps,
  };
}

/**
 * Generates a symmetric 18x18..20x20 character-space (36x36..40x40 sub-square, avg 38x38)
 * gothic urban battlefield with true 2x2 (4 sub-square) footprints and fast typed-array caches.
 */
export function generateTacticalMap(
  template: MapTemplate,
  missionType: MissionType,
  weatherOverride?: WeatherType,
  widthMultiplier = 1,
): TacticalMap {
  const baseWidth = getTemplateGridSpaces(template);
  const width = baseWidth * Math.max(1, Math.floor(widthMultiplier));
  const height = baseWidth;
  const subWidth = width * SUB;
  const subHeight = height * SUB;
  const midX = (width - 1) * 0.5;
  const midY = (height - 1) * 0.5;
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);

  const elevations: number[][] = Array.from({length: height}, () =>
    Array.from({length: width}, () => 0),
  );
  const stairs: boolean[][] = Array.from({length: height}, () =>
    Array.from({length: width}, () => false),
  );
  const puddles: boolean[][] = Array.from({length: height}, () =>
    Array.from({length: width}, () => false),
  );

  const props: MapProp[] = [];
  const occupied = new Set<string>();
  const sewerOccupied = new Set<string>();
  let buildingPairCounter = 0;

  const setElev = (mx: number, my: number, val: number) => {
    if (mx >= 0 && my >= 0 && mx < width && my < height) {
      elevations[my][mx] = val;
    }
  };
  const setStair = (mx: number, my: number) => {
    if (mx >= 0 && my >= 0 && mx < width && my < height) {
      stairs[my][mx] = true;
    }
  };

  // Reserve deployment strips so units never get walled off
  const isDeployArea = (mx: number, my: number) => {
    if (missionType === 'ambush') {
      return Math.hypot(mx - midX, my - midY) <= 2.9;
    }
    return my <= 2 || my >= height - 3;
  };

  // Strict 2-space (4-sub-square) deployment edge / ambush circle protection
  const isHardDeployTile = (mx: number, my: number) => {
    if (missionType === 'ambush') {
      return Math.hypot(mx - midX, my - midY) <= 2.75;
    }
    return my <= 1 || my >= height - 2;
  };

  const addSymmetricProp = (
    mx: number,
    my: number,
    kind: PropKind,
    flipped = false,
  ) => {
    const coverMap: Record<PropKind, number> = {
      building: 50,
      low_wall: 40,
      crates: 30,
      crate: 30,
      railing: 15,
      statue: 45,
      lantern: 10,
      sewer_grate: 0,
    };

    const buildingVariant: BuildingVariant | undefined =
      kind === 'building'
        ? buildingPairCounter % 2 === 0
          ? 'guildhall'
          : 'alt_guildhall'
        : undefined;

    let placedAny = false;

    const placeOne = (x: number, y: number, flip: boolean) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const k = tileKey(x, y);
      if (occupied.has(k)) return;
      if (stairs[y]?.[x]) return;
      const blocksMove = kind !== 'sewer_grate';
      if (blocksMove && isHardDeployTile(x, y)) return;
      if (kind === 'sewer_grate') {
        if (sewerOccupied.has(k) || (elevations[y]?.[x] ?? 0) > 0) return;
        sewerOccupied.add(k);
      }
      const blocksLOS = kind === 'building';
      if (blocksMove) occupied.add(k);
      // Every map feature occupies a 2x2 = 4 sub-square footprint aligned 1:1 with its sprite
      props.push({
        id: nextUid('prop'),
        kind,
        sx: x * SUB,
        sy: y * SUB,
        sw: SUB,
        sh: SUB,
        coverValue: coverMap[kind],
        blocksMove,
        blocksLOS,
        flipped: flip,
        ...(buildingVariant ? {buildingVariant} : {}),
      });
      placedAny = true;
    };

    placeOne(mx, my, flipped);
    const mirrorX = width - 1 - mx;
    const mirrorY = height - 1 - my;
    if (mirrorX !== mx || mirrorY !== my) {
      placeOne(mirrorX, mirrorY, !flipped);
    }

    if (kind === 'building' && placedAny) {
      buildingPairCounter += 1;
    }
  };

  // Build symmetric architectural layouts scaled cleanly to 18..20 macro spaces (36..40 sub-squares)
  if (template === 'town_square') {
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        setElev(x, y, 1);
      }
    }
    setStair(cx - 1, cy - 3);
    setStair(cx, cy - 3);
    setStair(cx + 1, cy - 3);
    setStair(cx - 1, cy + 3);
    setStair(cx, cy + 3);
    setStair(cx + 1, cy + 3);
    setStair(cx - 3, cy - 1);
    setStair(cx - 3, cy);
    setStair(cx - 3, cy + 1);
    setStair(cx + 3, cy - 1);
    setStair(cx + 3, cy);
    setStair(cx + 3, cy + 1);

    const bCoords = [
      [1, 3], [2, 3], [3, 3], [width - 4, 3], [width - 3, 3], [width - 2, 3],
      [0, 6], [0, 7], [1, 5], [1, 8], [1, 10],
      [3, 5], [width - 4, 5],
    ];
    bCoords.forEach(([x, y]) => {
      if (!isDeployArea(x, y)) addSymmetricProp(x, y, 'building');
    });

    addSymmetricProp(cx - 3, cy - 2, 'low_wall', false);
    addSymmetricProp(cx - 2, cy - 3, 'low_wall', true);
    addSymmetricProp(cx + 3, cy - 2, 'low_wall', false);
    addSymmetricProp(cx - 4, cy, 'crate');
    addSymmetricProp(cx - 5, cy - 3, 'crates');
    addSymmetricProp(cx - 2, cy - 2, 'statue');
    addSymmetricProp(cx + 4, cy - 4, 'railing', true);
  } else if (template === 'dense_alleys') {
    const bCoords = [
      [2, 3], [3, 3], [6, 3], [11, 3], [14, 3],
      [1, 5], [5, 5], [8, 5], [12, 5], [16, 5],
      [3, 7], [6, 7], [11, 7], [14, 7],
      [2, 9], [15, 9],
    ];
    bCoords.forEach(([x, y]) => {
      if (!isDeployArea(x, y)) addSymmetricProp(x, y, 'building');
    });
    setElev(4, 4, 1);
    setElev(5, 4, 1);
    setElev(width - 5, height - 5, 1);
    setElev(width - 6, height - 5, 1);
    setStair(3, 4);
    setStair(width - 4, height - 5);

    setElev(cx - 1, cy - 1, 1);
    setElev(cx, cy, 1);
    setElev(cx - 1, cy, 2);
    setStair(cx - 2, cy - 1);
    setStair(cx + 1, cy);
    setStair(cx - 1, cy - 2);

    addSymmetricProp(4, 3, 'crate');
    addSymmetricProp(7, 4, 'low_wall', true);
    addSymmetricProp(2, 6, 'railing', false);
    addSymmetricProp(9, 6, 'crates');
    addSymmetricProp(5, 8, 'low_wall', false);
    addSymmetricProp(12, 6, 'statue');
  } else if (template === 'narrow_core') {
    const bCoords = [
      [5, 6], [6, 6], [7, 6], [width - 8, 6], [width - 7, 6], [width - 6, 6],
      [5, 7], [width - 6, 7], [5, 8], [width - 6, 8],
      [7, 4], [width - 8, 4], [2, 8],
    ];
    bCoords.forEach(([x, y]) => {
      if (!isDeployArea(x, y)) addSymmetricProp(x, y, 'building');
    });
    setElev(cx, cy, 2);
    setElev(cx - 1, cy, 2);
    setElev(cx + 1, cy, 2);
    setElev(cx, cy - 1, 1);
    setElev(cx, cy + 1, 1);
    setElev(cx - 2, cy, 1);
    setElev(cx + 2, cy, 1);
    setStair(cx, cy - 2);
    setStair(cx, cy + 2);
    setStair(cx - 3, cy);
    setStair(cx + 3, cy);

    addSymmetricProp(3, 6, 'low_wall', false);
    addSymmetricProp(3, 7, 'crate');
    addSymmetricProp(width - 4, 6, 'railing', true);
    addSymmetricProp(6, 3, 'statue');
    addSymmetricProp(4, 4, 'crates');
    addSymmetricProp(cx - 3, 4, 'low_wall', true);
  } else if (template === 'central_citadel') {
    const bCoords = [
      [cx - 3, cy - 3], [cx - 2, cy - 3], [cx + 1, cy - 3], [cx + 2, cy - 3],
      [cx - 3, cy - 2], [cx + 2, cy - 2],
      [cx - 3, cy - 1], [cx - 1, cy - 2],
    ];
    bCoords.forEach(([x, y]) => {
      if (!isDeployArea(x, y)) addSymmetricProp(x, y, 'building');
    });
    for (let y = 4; y <= height - 5; y++) {
      setElev(2, y, 1);
      setElev(width - 3, y, 1);
    }
    setStair(2, 3);
    setStair(2, height - 4);
    setStair(width - 3, 3);
    setStair(width - 3, height - 4);
    for (let y = cy - 2; y <= cy + 1; y++) {
      setElev(1, y, 2);
      setElev(width - 2, y, 2);
    }
    setStair(2, cy - 1);
    setStair(width - 3, cy);

    addSymmetricProp(4, 6, 'low_wall', false);
    addSymmetricProp(4, 9, 'railing', false);
    addSymmetricProp(cx, 4, 'statue');
    addSymmetricProp(5, 4, 'crate');
    addSymmetricProp(cx - 4, 5, 'crates');
    addSymmetricProp(cx + 4, 7, 'low_wall', true);
  } else {
    const bCoords = [
      [0, 3], [1, 3], [2, 3], [width - 3, 3], [width - 2, 3], [width - 1, 3],
      [0, 6], [1, 6], [width - 2, 6], [width - 1, 6],
      [cx - 1, 5], [cx, 5], [cx + 1, 5],
      [1, 9], [width - 2, 9],
    ];
    bCoords.forEach(([x, y]) => {
      if (!isDeployArea(x, y)) addSymmetricProp(x, y, 'building');
    });
    for (let y = cy - 2; y <= cy + 1; y++) {
      for (let x = 3; x <= 5; x++) setElev(x, y, 1);
      for (let x = width - 6; x <= width - 4; x++) setElev(x, y, 1);
    }
    setStair(4, cy - 3);
    setStair(4, cy + 2);
    setStair(width - 5, cy - 3);
    setStair(width - 5, cy + 2);
    setStair(6, cy);
    setStair(width - 7, cy - 1);

    addSymmetricProp(5, cy - 3, 'low_wall', true);
    addSymmetricProp(2, cy, 'crate');
    addSymmetricProp(6, cy - 1, 'railing', false);
    addSymmetricProp(4, 4, 'statue');
    addSymmetricProp(cx - 2, 7, 'crates');
    addSymmetricProp(cx + 2, 4, 'low_wall', false);
  }

  const lanternSpots = [
    [3, 4], [width - 4, 4], [cx, 3], [2, cy - 1], [6, cy - 2], [width - 7, 5],
  ];
  lanternSpots.forEach(([x, y]) => {
    if (!occupied.has(tileKey(x, y)) && !isDeployArea(x, y)) {
      addSymmetricProp(x, y, 'lantern');
    }
  });

  const sewerSpots = [
    [cx - 2, cy - 1], [cx + 2, cy - 3], [4, cy + 1], [cx, cy], [cx - 4, 4],
  ];
  sewerSpots.forEach(([x, y]) => {
    if (!occupied.has(tileKey(x, y))) {
      addSymmetricProp(x, y, 'sewer_grate');
    }
  });

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const k = tileKey(x, y);
      if (
        elevations[y][x] === 0 &&
        !stairs[y][x] &&
        !occupied.has(k) &&
        !sewerOccupied.has(k) &&
        Math.random() < 0.07
      ) {
        puddles[y][x] = true;
      }
    }
  }

  // Initial ambient corpse markers (each 2x2 = 4 sub-squares)
  const corpses: CorpseMarker[] = [];
  const corpseCandidates = [
    [cx, cy], [cx - 1, cy + 1], [cx + 1, cy - 1], [cx - 2, cy], [cx + 2, cy], [cx, cy - 2],
  ];
  for (const [mx, my] of corpseCandidates) {
    if (
      mx >= 0 &&
      my >= 0 &&
      mx < width &&
      my < height &&
      !occupied.has(tileKey(mx, my)) &&
      corpses.length < 3
    ) {
      corpses.push({id: nextUid('corpse'), sx: mx * SUB, sy: my * SUB, sw: SUB, sh: SUB});
    }
  }

  // Build flat sub-grid typed arrays (36x36..40x40 = ~1444 bytes each)
  const totalSubs = subWidth * subHeight;
  const subElevations = new Uint8Array(totalSubs);
  const subStairs = new Uint8Array(totalSubs);
  const subBlockMove = new Uint8Array(totalSubs);
  const subBlockLOS = new Uint8Array(totalSubs);
  const subCover = new Uint8Array(totalSubs);
  const subDeployPlayer = new Uint8Array(totalSubs);
  const subObjective = new Uint8Array(totalSubs);

  for (let my = 0; my < height; my++) {
    for (let mx = 0; mx < width; mx++) {
      const e = elevations[my][mx];
      const st = stairs[my][mx] ? 1 : 0;
      const baseSy = my * SUB;
      const baseSx = mx * SUB;
      for (let dy = 0; dy < SUB; dy++) {
        const rowOff = (baseSy + dy) * subWidth + baseSx;
        for (let dx = 0; dx < SUB; dx++) {
          subElevations[rowOff + dx] = e;
          subStairs[rowOff + dx] = st;
        }
      }
    }
  }

  for (const prop of props) {
    for (let dy = 0; dy < prop.sh; dy++) {
      const sy = prop.sy + dy;
      if (sy < 0 || sy >= subHeight) continue;
      const rowOff = sy * subWidth;
      for (let dx = 0; dx < prop.sw; dx++) {
        const sx = prop.sx + dx;
        if (sx < 0 || sx >= subWidth) continue;
        const idx = rowOff + sx;
        if (prop.blocksMove) subBlockMove[idx] = 1;
        if (prop.blocksLOS) subBlockLOS[idx] = 1;
        if (prop.coverValue > subCover[idx]) subCover[idx] = prop.coverValue;
      }
    }
  }

  const playerDeployZones: Array<{sx: number; sy: number}> = [];
  const enemyDeployZones: Array<{sx: number; sy: number}> = [];
  const objectiveZones: Array<{sx: number; sy: number}> = [];

  const markSubBlock = (arr: Uint8Array, sx: number, sy: number, sw = SUB, sh = SUB) => {
    for (let dy = 0; dy < sh; dy++) {
      const y = sy + dy;
      if (y < 0 || y >= subHeight) continue;
      const row = y * subWidth;
      for (let dx = 0; dx < sw; dx++) {
        const x = sx + dx;
        if (x >= 0 && x < subWidth) arr[row + x] = 1;
      }
    }
  };

  if (missionType === 'ambush') {
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (Math.hypot(x - midX, y - midY) <= 2.7 && !occupied.has(tileKey(x, y))) {
          const sx = x * SUB;
          const sy = y * SUB;
          playerDeployZones.push({sx, sy});
          objectiveZones.push({sx, sy});
          markSubBlock(subDeployPlayer, sx, sy);
          markSubBlock(subObjective, sx, sy);
        }
      }
    }
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const d = Math.hypot(x - midX, y - midY);
        if (d >= 4.5 && d <= 7.2 && !occupied.has(tileKey(x, y))) {
          enemyDeployZones.push({sx: x * SUB, sy: y * SUB});
        }
      }
    }
  } else {
    // Player deploys in the first 2 macro spaces (4 sub-squares deep: sub-rows [subHeight - 4 .. subHeight - 1])
    const rawPlayerZones: Array<{sx: number; sy: number}> = [];
    for (let y = height - 2; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!occupied.has(tileKey(x, y))) {
          const sx = x * SUB;
          const sy = y * SUB;
          rawPlayerZones.push({sx, sy});
          markSubBlock(subDeployPlayer, sx, sy);
        }
      }
    }
    rawPlayerZones.sort((a, b) => {
      if (a.sy !== b.sy) return a.sy - b.sy;
      return Math.abs(a.sx / SUB - midX) - Math.abs(b.sx / SUB - midX);
    });
    playerDeployZones.push(...rawPlayerZones);

    for (let y = 0; y <= 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (!occupied.has(tileKey(x, y))) {
          enemyDeployZones.push({sx: x * SUB, sy: y * SUB});
        }
      }
    }

    if (missionType === 'take_ground') {
      const rMin = cx - 2;
      const rMax = width % 2 === 0 ? cx + 1 : cx + 2;
      for (let y = rMin; y <= rMax; y++) {
        for (let x = rMin; x <= rMax; x++) {
          if (!occupied.has(tileKey(x, y))) {
            const sx = x * SUB;
            const sy = y * SUB;
            objectiveZones.push({sx, sy});
            markSubBlock(subObjective, sx, sy);
          }
        }
      }
    } else if (missionType === 'break_through') {
      for (let x = 0; x < width; x++) {
        if (!occupied.has(tileKey(x, 0))) {
          const sx = x * SUB;
          objectiveZones.push({sx, sy: 0});
          markSubBlock(subObjective, sx, 0);
        }
      }
    } else if (missionType === 'repel_foe') {
      const southSy = (height - 1) * SUB;
      for (let x = 0; x < width; x++) {
        if (!occupied.has(tileKey(x, height - 1))) {
          const sx = x * SUB;
          objectiveZones.push({sx, sy: southSy});
          markSubBlock(subObjective, sx, southSy);
        }
      }
    }
  }

  const weather: WeatherType = weatherOverride ?? rollMapWeather();
  const outerCity = buildOuterCity(width, height, template, missionType, props);

  return {
    width,
    height,
    subWidth,
    subHeight,
    elevations,
    stairs,
    puddles,
    subElevations,
    subStairs,
    subBlockMove,
    subBlockLOS,
    subCover,
    subDeployPlayer,
    subObjective,
    props,
    corpses,
    mists: [],
    diseaseClouds: [],
    consecratedZones: [],
    playerDeployZones,
    enemyDeployZones,
    objectiveZones,
    template,
    missionType,
    weather,
    outerCity,
  };
}

export function getPropAtSub(map: TacticalMap, sx: number, sy: number): MapProp | undefined {
  return map.props.find(
    (p) => p.blocksMove && footprintContainsSub(p, sx, sy),
  );
}

/**
 * Checks whether a sw x sh footprint at (sx, sy) fits completely inside map bounds,
 * has zero static obstacle overlap, respects elevation continuity (max elev diff <= 1 across footprint unless on stairs),
 * and has zero overlap with other living units or living auxiliaries.
 */
export function isFootprintWalkable(
  map: TacticalMap,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  units: BattleUnit[],
  auxiliaries: BattleAuxiliary[],
  ignoreUnitId?: string,
  ignoreAuxId?: string,
): boolean {
  if (!inFootprintBounds(sx, sy, sw, sh, map)) return false;

  const subW = map.subWidth;
  const block = map.subBlockMove;
  const elevs = map.subElevations;
  const stairs = map.subStairs;
  let minE = 99;
  let maxE = -1;
  let touchesStair = false;

  for (let dy = 0; dy < sh; dy++) {
    const rowOff = (sy + dy) * subW + sx;
    for (let dx = 0; dx < sw; dx++) {
      const idx = rowOff + dx;
      if (block[idx] !== 0) return false;
      const e = elevs[idx];
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      if (stairs[idx] !== 0) touchesStair = true;
    }
  }
  if (maxE - minE > 1 && !touchesStair) return false;

  const box: SubRect = {sx, sy, sw, sh};
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.alive && u.id !== ignoreUnitId && footprintsOverlap(box, u)) {
      return false;
    }
  }
  for (let i = 0; i < auxiliaries.length; i++) {
    const a = auxiliaries[i];
    if (a.alive && a.id !== ignoreAuxId && footprintsOverlap(box, a)) {
      return false;
    }
  }
  return true;
}

/**
 * Checks whether every sub-square of a sw x sh footprint at (sx, sy) lies inside
 * the player's valid 2-space (4-sub-square deep) deployment zone.
 */
export function isFootprintInDeployZone(
  map: TacticalMap,
  sx: number,
  sy: number,
  sw = SUB,
  sh = SUB,
): boolean {
  if (!inFootprintBounds(sx, sy, sw, sh, map)) return false;
  const subW = map.subWidth;
  const deploy = map.subDeployPlayer;
  for (let dy = 0; dy < sh; dy++) {
    const rowOff = (sy + dy) * subW + sx;
    for (let dx = 0; dx < sw; dx++) {
      if (deploy[rowOff + dx] === 0) return false;
    }
  }
  return true;
}

/**
 * Checks exact orthogonal 2x2 sub-square edge contact between two units
 * (strictly NO diagonal corner-only contact) with elevation difference <= 1.
 */
export function areUnitsEngaged(
  a: BattleUnit,
  b: BattleUnit,
  map: TacticalMap,
): boolean {
  if (!a.alive || !b.alive || a.team === b.team) return false;
  if (!areFootprintsOrthogonallyAdjacent(a, b)) return false;
  const elevDiff = Math.abs(
    getFootprintElev(map, a.sx, a.sy, a.sw, a.sh) -
      getFootprintElev(map, b.sx, b.sy, b.sw, b.sh),
  );
  return elevDiff <= 1;
}

export function getEngagedEnemies(
  unit: BattleUnit,
  units: BattleUnit[],
  map: TacticalMap,
): BattleUnit[] {
  return units.filter((other) => areUnitsEngaged(unit, other, map));
}

/**
 * Shared single-source-of-truth check for whether moving `unit` triggers a disengagement check.
 * Exempts engaged enemies listed in `unit.disengagedFromIds` while `unit.disengageGraceSubRemaining > 0`.
 */
export function getDisengageCheckState(
  unit: BattleUnit,
  units: BattleUnit[],
  map: TacticalMap,
): {
  engagedEnemies: BattleUnit[];
  unexemptedEnemies: BattleUnit[];
  needsDisengageCheck: boolean;
  graceActive: boolean;
} {
  const engagedEnemies = getEngagedEnemies(unit, units, map);
  const freeDisengage = Boolean(UNIT_DEFS[unit.kind].freeDisengage);
  const graceRemaining = Math.max(0, unit.disengageGraceSubRemaining ?? 0);
  if (engagedEnemies.length === 0 || freeDisengage) {
    return {
      engagedEnemies,
      unexemptedEnemies: [],
      needsDisengageCheck: false,
      graceActive: !freeDisengage && graceRemaining > 0,
    };
  }
  const exemptedSet =
    graceRemaining > 0 ? new Set(unit.disengagedFromIds ?? []) : new Set<string>();
  const unexemptedEnemies = engagedEnemies.filter((foe) => !exemptedSet.has(foe.id));
  return {
    engagedEnemies,
    unexemptedEnemies,
    needsDisengageCheck: unexemptedEnemies.length > 0,
    graceActive: graceRemaining > 0 && unexemptedEnemies.length === 0,
  };
}

/**
 * Builds a fast temporary Uint8Array mask for active Mist Clouds blocking LOS
 * for a given observer (ignoring mist cast by `observerId`).
 */
export function buildMistMaskForObserver(
  map: TacticalMap,
  observerId: string,
): Uint8Array | null {
  if (map.mists.length === 0) return null;
  let anyActive = false;
  const subW = map.subWidth;
  const subH = map.subHeight;
  const mask = new Uint8Array(subW * subH);
  for (let i = 0; i < map.mists.length; i++) {
    const m = map.mists[i];
    if (m.casterId === observerId) continue;
    anyActive = true;
    for (let dy = 0; dy < m.sh; dy++) {
      const y = m.sy + dy;
      if (y < 0 || y >= subH) continue;
      const row = y * subW;
      for (let dx = 0; dx < m.sw; dx++) {
        const x = m.sx + dx;
        if (x >= 0 && x < subW) mask[row + x] = 1;
      }
    }
  }
  return anyActive ? mask : null;
}

/**
 * Fast raycast from continuous sub-square point (x0, y0) at height eye0
 * to (x1, y1) at height eye1 on typed arrays, ignoring sub-squares inside `ignoreA` and `ignoreB`.
 */
function traceSubRayClear(
  map: TacticalMap,
  x0: number,
  y0: number,
  eye0: number,
  x1: number,
  y1: number,
  eye1: number,
  ignoreA: SubRect,
  ignoreB: SubRect | null,
  mistMask: Uint8Array | null,
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return true;

  const subW = map.subWidth;
  const subH = map.subHeight;
  const elevs = map.subElevations;
  const losBlock = map.subBlockLOS;
  const steps = Math.max(4, Math.ceil(dist * 2));
  const invSteps = 1 / steps;

  let prevX = -1;
  let prevY = -1;

  for (let i = 1; i < steps; i++) {
    const t = i * invSteps;
    const rx = Math.floor(x0 + dx * t);
    const ry = Math.floor(y0 + dy * t);
    if (rx === prevX && ry === prevY) continue;
    prevX = rx;
    prevY = ry;

    if (rx < 0 || ry < 0 || rx >= subW || ry >= subH) return false;
    if (footprintContainsSub(ignoreA, rx, ry)) continue;
    if (ignoreB && footprintContainsSub(ignoreB, rx, ry)) continue;

    const idx = ry * subW + rx;
    if (losBlock[idx] !== 0) return false;
    if (mistMask && mistMask[idx] !== 0) return false;

    const rayElev = eye0 + (eye1 - eye0) * t;
    if (elevs[idx] > rayElev) return false;
  }
  return true;
}

/**
 * Checks whether an observer footprint has unobstructed LOS to a single sub-square (tx, ty)
 * (used for high-speed sub-square Fog of War computation).
 */
export function hasSubLOS(
  map: TacticalMap,
  observer: SubRect,
  tx: number,
  ty: number,
  observerId: string,
  maxVisionSub?: number,
  precomputedMistMask?: Uint8Array | null,
): boolean {
  if (!inSubBounds(tx, ty, map)) return false;
  if (footprintContainsSub(observer, tx, ty)) return true;

  const obsCx = observer.sx + observer.sw * 0.5;
  const obsCy = observer.sy + observer.sh * 0.5;
  const tCx = tx + 0.5;
  const tCy = ty + 0.5;

  if (maxVisionSub !== undefined) {
    const d2 = (tCx - obsCx) * (tCx - obsCx) + (tCy - obsCy) * (tCy - obsCy);
    const lim = maxVisionSub + 0.05;
    if (d2 > lim * lim) return false;
  }

  const mistMask =
    precomputedMistMask !== undefined
      ? precomputedMistMask
      : buildMistMaskForObserver(map, observerId);

  // Conjure Mist blocks sight INTO the mist sub-square as well
  if (mistMask && mistMask[ty * map.subWidth + tx] !== 0) {
    return false;
  }

  const obsEye = getFootprintElev(map, observer.sx, observer.sy, observer.sw, observer.sh) + 1.05;
  const tgtEye = map.subElevations[ty * map.subWidth + tx] + 1.05;
  const tgtRect: SubRect = {sx: tx, sy: ty, sw: 1, sh: 1};

  // Check center ray first (fastest path, succeeds 90%+ of time)
  if (traceSubRayClear(map, obsCx, obsCy, obsEye, tCx, tCy, tgtEye, observer, tgtRect, mistMask)) {
    return true;
  }

  // Peek from all 4 sub-squares (corners) of the observer's 2x2 footprint
  const corners: Array<[number, number]> = [
    [observer.sx + 0.45, observer.sy + 0.45],
    [observer.sx + observer.sw - 0.45, observer.sy + 0.45],
    [observer.sx + 0.45, observer.sy + observer.sh - 0.45],
    [observer.sx + observer.sw - 0.45, observer.sy + observer.sh - 0.45],
  ];
  for (let c = 0; c < 4; c++) {
    if (
      traceSubRayClear(
        map,
        corners[c][0],
        corners[c][1],
        obsEye,
        tCx,
        tCy,
        tgtEye,
        observer,
        tgtRect,
        mistMask,
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether an observer 2x2 footprint has unobstructed LOS to ANY part of a target footprint
 * (uses center + all 4 sub-squares on both footprints so peeking 1 sub-square around corners works cleanly).
 */
export function hasFootprintLOS(
  map: TacticalMap,
  observer: SubRect,
  target: SubRect,
  observerId: string,
  maxVisionSpaces?: number,
  precomputedMistMask?: Uint8Array | null,
): boolean {
  if (!inFootprintBounds(target.sx, target.sy, target.sw, target.sh, map)) return false;
  if (footprintsOverlap(observer, target)) return true;

  if (maxVisionSpaces !== undefined) {
    const distSub = subCenterDist(observer, target);
    if (distSub > maxVisionSpaces * SUB + 0.05) {
      return false;
    }
  }

  const mistMask =
    precomputedMistMask !== undefined
      ? precomputedMistMask
      : buildMistMaskForObserver(map, observerId);

  const obsEye = getFootprintElev(map, observer.sx, observer.sy, observer.sw, observer.sh) + 1.05;
  const tgtEye = getFootprintElev(map, target.sx, target.sy, target.sw, target.sh) + 1.05;

  const obsPts: Array<[number, number]> = [
    [observer.sx + observer.sw * 0.5, observer.sy + observer.sh * 0.5],
    [observer.sx + 0.45, observer.sy + 0.45],
    [observer.sx + observer.sw - 0.45, observer.sy + 0.45],
    [observer.sx + 0.45, observer.sy + observer.sh - 0.45],
    [observer.sx + observer.sw - 0.45, observer.sy + observer.sh - 0.45],
  ];
  const tgtPts: Array<[number, number]> = [
    [target.sx + target.sw * 0.5, target.sy + target.sh * 0.5],
    [target.sx + 0.45, target.sy + 0.45],
    [target.sx + target.sw - 0.45, target.sy + 0.45],
    [target.sx + 0.45, target.sy + target.sh - 0.45],
    [target.sx + target.sw - 0.45, target.sy + target.sh - 0.45],
  ];

  const subW = map.subWidth;
  for (let i = 0; i < obsPts.length; i++) {
    for (let j = 0; j < tgtPts.length; j++) {
      const tx = Math.floor(tgtPts[j][0]);
      const ty = Math.floor(tgtPts[j][1]);
      if (mistMask && mistMask[ty * subW + tx] !== 0) continue;
      if (
        traceSubRayClear(
          map,
          obsPts[i][0],
          obsPts[i][1],
          obsEye,
          tgtPts[j][0],
          tgtPts[j][1],
          tgtEye,
          observer,
          target,
          mistMask,
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true if sub-square (cx, cy) is within 1 character space (<= 2 sub-squares Euclidean)
 * of the closest edge of the attacker's footprint ([sx .. sx+sw-1] x [sy .. sy+sh-1]).
 */
export function isSubWithinAttackerCoverIgnore(
  attacker: SubRect,
  cx: number,
  cy: number,
): boolean {
  const dx = Math.max(0, attacker.sx - cx, cx - (attacker.sx + attacker.sw - 1));
  const dy = Math.max(0, attacker.sy - cy, cy - (attacker.sy + attacker.sh - 1));
  return dx * dx + dy * dy <= SUB * SUB;
}

/**
 * Returns true if the closest sub-square edge of `coverRect` (e.g., 2x2 cover prop or 4x2 Barricade)
 * is within 1 character space (<= 2 sub-squares Euclidean) of the attacker's footprint, so the
 * entire adjacent cover prop/barricade is ignored for the attacker's outgoing ranged shot.
 */
export function isRectWithinAttackerCoverIgnore(
  attacker: SubRect,
  coverRect: SubRect,
): boolean {
  const dx = Math.max(
    0,
    attacker.sx - (coverRect.sx + coverRect.sw - 1),
    coverRect.sx - (attacker.sx + attacker.sw - 1),
  );
  const dy = Math.max(
    0,
    attacker.sy - (coverRect.sy + coverRect.sh - 1),
    coverRect.sy - (attacker.sy + attacker.sh - 1),
  );
  return dx * dx + dy * dy <= SUB * SUB;
}

/**
 * Multi-Angle 5x5 (25-ray) Sub-Grid LOS & Fractional Cover Calculator!
 * Casts rays from all 4 sub-squares + center of attacker's 2x2 footprint to all 4 sub-squares + center
 * of defender's footprint so stepping 1 sub-square around corners or behind props
 * smoothly shifts LOS angles and fractional cover (-5% to -50%)!
 *
 * Tactical Cover Rule:
 * Physical cover within 1 character space (<= 2 sub-squares) of the attacking ranged unit's
 * 2x2 footprint does NOT grant cover to the target (while full LOS blockers — Gothic Buildings,
 * high elevation cliffs, and Conjure Mist — still block Line of Sight normally, and Rite of
 * Twilight's 20% light-cover aura still protects the defender).
 */
export function computeCoverAndLOS(
  map: TacticalMap,
  attacker: SubRect,
  target: SubRect,
  attackerId: string,
  targetTeam: 'player' | 'enemy',
  auxiliaries: BattleAuxiliary[],
  maxVisionSpaces?: number,
): {
  hasLOS: boolean;
  coverPct: number;
  interveningProps: Array<{sx: number; sy: number; sw: number; sh: number; cover: number}>;
} {
  if (maxVisionSpaces !== undefined) {
    if (subCenterDist(attacker, target) > maxVisionSpaces * SUB + 0.05) {
      return {hasLOS: false, coverPct: 0, interveningProps: []};
    }
  }

  const mistMask = buildMistMaskForObserver(map, attackerId);
  const subW = map.subWidth;
  const subH = map.subHeight;
  const elevs = map.subElevations;
  const losBlock = map.subBlockLOS;
  const coverArr = map.subCover;

  const obsEye = getFootprintElev(map, attacker.sx, attacker.sy, attacker.sw, attacker.sh) + 1.05;
  const tgtEye = getFootprintElev(map, target.sx, target.sy, target.sw, target.sh) + 1.05;

  const attPts: Array<[number, number]> = [
    [attacker.sx + 0.45, attacker.sy + 0.45],
    [attacker.sx + attacker.sw - 0.45, attacker.sy + 0.45],
    [attacker.sx + 0.45, attacker.sy + attacker.sh - 0.45],
    [attacker.sx + attacker.sw - 0.45, attacker.sy + attacker.sh - 0.45],
    [attacker.sx + attacker.sw * 0.5, attacker.sy + attacker.sh * 0.5],
  ];
  const tgtPts: Array<[number, number]> = [
    [target.sx + 0.45, target.sy + 0.45],
    [target.sx + target.sw - 0.45, target.sy + 0.45],
    [target.sx + 0.45, target.sy + target.sh - 0.45],
    [target.sx + target.sw - 0.45, target.sy + target.sh - 0.45],
    [target.sx + target.sw * 0.5, target.sy + target.sh * 0.5],
  ];

  // Physical cover props whose closest edge is within 1 character space (<= 2 sub-squares)
  // of the attacker's footprint are ignored as cover for the target (whole prop ignored so
  // far sub-squares of an adjacent wall/crate/barricade never half-count).
  const ignoredPropIds = new Set<string>();
  const ignoredBuildingPropIds = new Set<string>();
  for (let p = 0; p < map.props.length; p++) {
    const prop = map.props[p];
    if (prop.coverValue <= 0 && !prop.blocksLOS) continue;
    if (isRectWithinAttackerCoverIgnore(attacker, prop)) {
      ignoredPropIds.add(prop.id);
      if (prop.blocksLOS) {
        ignoredBuildingPropIds.add(prop.id);
      }
    }
  }

  // Pre-filter cover-providing auxiliaries (e.g., 4x2 Makeshift Barricade),
  // ignoring any whose closest edge is within 1 space (<= 2 sub-squares) of the attacker.
  const coverAuxList = auxiliaries.filter(
    (a) =>
      a.alive &&
      (AUXILIARY_DEFS[a.kind].coverValue ?? 0) > 0 &&
      !isRectWithinAttackerCoverIgnore(attacker, a),
  );

  const totalRays = attPts.length * tgtPts.length; // 25
  let blockedRays = 0;
  let ignoredBlockedRays = 0;
  let coverBlockedRays = 0;
  let propCoverSum = 0;
  let anyCoverHit = false;
  const coverMap = new Map<string, {sx: number; sy: number; sw: number; sh: number; cover: number}>();

  for (let i = 0; i < attPts.length; i++) {
    const [sx0, sy0] = attPts[i];
    for (let j = 0; j < tgtPts.length; j++) {
      const [tx1, ty1] = tgtPts[j];
      const endSubX = Math.floor(tx1);
      const endSubY = Math.floor(ty1);

      if (mistMask && mistMask[endSubY * subW + endSubX] !== 0) {
        blockedRays += 1;
        coverBlockedRays += 1;
        continue;
      }

      const dx = tx1 - sx0;
      const dy = ty1 - sy0;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(6, Math.ceil(dist * 2));
      const invSteps = 1 / steps;
      let rayBlocked = false;
      let rayBlockedByIgnoredNearBuilding = false;
      let rayCover = 0;
      let prevX = -1;
      let prevY = -1;

      for (let s = 1; s < steps; s++) {
        const t = s * invSteps;
        const rx = Math.floor(sx0 + dx * t);
        const ry = Math.floor(sy0 + dy * t);
        if (rx === prevX && ry === prevY) continue;
        prevX = rx;
        prevY = ry;

        if (rx < 0 || ry < 0 || rx >= subW || ry >= subH) {
          rayBlocked = true;
          break;
        }
        if (footprintContainsSub(attacker, rx, ry) || footprintContainsSub(target, rx, ry)) {
          continue;
        }

        const idx = ry * subW + rx;
        const rayElev = obsEye + (tgtEye - obsEye) * t;
        const hitElev = elevs[idx] > rayElev;
        const hitBuilding = losBlock[idx] !== 0;
        const hitMist = mistMask !== null && mistMask[idx] !== 0;
        if (hitElev || hitBuilding || hitMist) {
          rayBlocked = true;
          // Gothic Buildings, high elevation cliffs, and Conjure Mist ALWAYS block LOS.
          // If a ray is clipped only by a Gothic Building corner within 1 space of the shooter
          // (peeking past an adjacent corner), ignore that adjacent corner for cover calculation
          // while still counting it toward full-LOS blocking.
          if (hitBuilding && !hitElev && !hitMist) {
            const bProp = getPropAtSub(map, rx, ry);
            if (
              isSubWithinAttackerCoverIgnore(attacker, rx, ry) ||
              (bProp !== undefined && ignoredBuildingPropIds.has(bProp.id))
            ) {
              rayBlockedByIgnoredNearBuilding = true;
            }
          }
          break;
        }

        const cVal = coverArr[idx];
        if (cVal > 0) {
          const prop = getPropAtSub(map, rx, ry);
          const nearAttackerCover =
            isSubWithinAttackerCoverIgnore(attacker, rx, ry) ||
            (prop !== undefined && ignoredPropIds.has(prop.id));
          if (!nearAttackerCover) {
            rayCover = Math.max(rayCover, cVal);
            if (prop) {
              coverMap.set(prop.id, {
                sx: prop.sx,
                sy: prop.sy,
                sw: prop.sw,
                sh: prop.sh,
                cover: prop.coverValue,
              });
            }
          }
        }

        for (let k = 0; k < coverAuxList.length; k++) {
          const aux = coverAuxList[k];
          if (
            footprintContainsSub(aux, rx, ry) &&
            !isSubWithinAttackerCoverIgnore(attacker, rx, ry)
          ) {
            const auxCov = AUXILIARY_DEFS[aux.kind].coverValue ?? 0;
            rayCover = Math.max(rayCover, auxCov);
            coverMap.set(aux.id, {
              sx: aux.sx,
              sy: aux.sy,
              sw: aux.sw,
              sh: aux.sh,
              cover: auxCov,
            });
          }
        }
      }

      if (rayBlocked) {
        blockedRays += 1;
        if (rayBlockedByIgnoredNearBuilding) {
          ignoredBlockedRays += 1;
        } else {
          coverBlockedRays += 1;
        }
      } else if (rayCover > 0) {
        propCoverSum += rayCover;
        anyCoverHit = true;
      }
    }
  }

  if (blockedRays >= totalRays) {
    return {hasLOS: false, coverPct: 0, interveningProps: []};
  }

  let coverPct = 0;
  if (coverBlockedRays > 0 || anyCoverHit) {
    const effectiveRays = Math.max(1, totalRays - ignoredBlockedRays);
    const hardFraction = coverBlockedRays / effectiveRays;
    const rawCover = hardFraction * 55 + propCoverSum / effectiveRays;
    coverPct = Math.max(5, Math.min(50, Math.round(rawCover)));
  }

  // Rite of Twilight aura: 20% light cover if friendly auxiliary is within 5 spaces (10 sub-squares)
  const twilightAura = auxiliaries.some(
    (a) =>
      a.alive &&
      a.kind === 'rite_twilight' &&
      a.team === targetTeam &&
      subChebyshevDist(a, target) <= 5 * SUB,
  );
  if (twilightAura) {
    coverPct = Math.max(coverPct, 20);
  }

  return {
    hasLOS: true,
    coverPct,
    interveningProps: Array.from(coverMap.values()),
  };
}

/**
 * Computes effective Speed after active status debuffs:
 * - Plagued: -2 to all STR & DEX stats (including Speed)
 * - Diseased: -1 to all DEX stats (including Speed)
 */
export function getEffectiveSpeed(
  unit: Pick<BattleUnit, 'stats'> &
    Partial<Pick<BattleUnit, 'plaguedTurns' | 'diseasedTurns' | 'hamstringTurns' | 'hamstringPenalty'>>,
): number {
  return (
    unit.stats.speed -
    ((unit.plaguedTurns ?? 0) > 0 ? 2 : 0) -
    ((unit.diseasedTurns ?? 0) > 0 ? 1 : 0) -
    ((unit.hamstringTurns ?? 0) > 0 ? (unit.hamstringPenalty ?? 0) : 0)
  );
}

/**
 * Single source of truth for effective movement rate in character spaces per AP (unrounded):
 * Base = 1.0 spaces/AP; each point of effective Speed adds +0.1 spaces/AP.
 * Clamped at a safe floor of 0.25 spaces/AP (= 1 sub-square/AP) so heavily debuffed units can still move.
 * Halved when pulling an auxiliary (still floored at 0.25 spaces/AP = 1 sub-square/AP).
 */
export function getUnitEffectiveSpacesPerAp(
  unit: Pick<BattleUnit, 'stats'> &
    Partial<Pick<BattleUnit, 'plaguedTurns' | 'diseasedTurns' | 'hamstringTurns' | 'hamstringPenalty' | 'pullingAuxId'>>,
): number {
  const effSpeed = getEffectiveSpeed(unit);
  const rawSpaces = Math.max(0.25, 1 + effSpeed * 0.1);
  return unit.pullingAuxId ? Math.max(0.25, rawSpaces * 0.5) : rawSpaces;
}

/**
 * Exact unrounded sub-squares per 1 AP spent on movement (`effectiveSpacesPerAp * SUB`).
 * Do NOT floor this per-AP value; floor only after multiplying by cumulative AP spent!
 */
export function getUnitSubSquaresPerAp(
  unit: Pick<BattleUnit, 'stats'> &
    Partial<Pick<BattleUnit, 'plaguedTurns' | 'diseasedTurns' | 'hamstringTurns' | 'hamstringPenalty' | 'pullingAuxId'>>,
): number {
  return getUnitEffectiveSpacesPerAp(unit) * SUB;
}

/**
 * Total cumulative sub-squares unlocked by spending `totalMoveAp` Action Points on movement:
 * `Math.floor(totalMoveAp * effectiveSpacesPerAp * SUB)` (or `* 0.5` when pulling an auxiliary),
 * with +1e-9 epsilon guard against IEEE-754 representation shortfalls (e.g. 11.999999999999998 -> 12).
 */
export function getMoveBudgetSubsForAp(
  totalMoveAp: number,
  subSquaresPerAp: number,
): number {
  if (totalMoveAp <= 0) return 0;
  return Math.floor(totalMoveAp * subSquaresPerAp + 1e-9);
}

/**
 * Single source of truth for movement AP cost on the 2x2 sub-square grid.
 * Returns the smallest integer AP increment `deltaAp` such that the cumulative turn budget
 * `Math.floor((moveApSpentBefore + deltaAp) * subSquaresPerAp)` covers `moveSubUsedBefore + distSub`.
 * Returns null if `distSub` exceeds the budget reachable with `availableAp`.
 */
export function getApCostForSubSteps(
  distSub: number,
  subSquaresPerAp: number,
  moveApSpentBefore: number,
  moveSubUsedBefore: number,
  availableAp?: number,
): number | null {
  if (distSub <= 0) return 0;
  const targetTotalSubs = moveSubUsedBefore + distSub;
  const maxCheckAp =
    availableAp !== undefined
      ? Math.max(0, availableAp)
      : Math.ceil(distSub / Math.max(0.5, subSquaresPerAp)) + 2;

  for (let deltaAp = 0; deltaAp <= maxCheckAp; deltaAp++) {
    const budget = getMoveBudgetSubsForAp(moveApSpentBefore + deltaAp, subSquaresPerAp);
    if (budget >= targetTotalSubs) {
      return deltaAp;
    }
  }
  return null;
}

/**
 * Blazing-fast typed-array BFS across the 36x36..40x40 sub-square grid!
 * - True 1-sub-square movement granularity for 2x2 footprints.
 * - O(1) 2x2 obstacle test via 2D prefix sum over static + dynamic blockers.
 * - O(1) precomputed melee engagement zone lookup.
 * - Exact cumulative speed-scaled sub-square budget across multiple moves in a turn.
 */
export function computeReachableSubs(
  unit: BattleUnit,
  map: TacticalMap,
  units: BattleUnit[],
  auxiliaries: BattleAuxiliary[],
): ReachableSubGrid {
  const subW = map.subWidth;
  const subH = map.subHeight;
  const total = subW * subH;
  const dist = new Int16Array(total);
  dist.fill(-1);
  const parent = new Int32Array(total);
  parent.fill(-1);
  const coveredMask = new Uint8Array(total);
  const reachableList = new Int32Array(total);
  let reachableCount = 0;

  const subSquaresPerAp = getUnitSubSquaresPerAp(unit);
  const moveApSpentBefore = Math.max(0, unit.moveApSpentThisTurn ?? 0);
  const moveSubUsedBefore = Math.max(0, unit.moveSubUsedThisTurn ?? 0);
  const availableAp = Math.max(0, unit.ap);
  const udef = UNIT_DEFS[unit.kind];
  const freeDisengage = Boolean(udef.freeDisengage);
  const isFlying = Boolean(udef.flying);
  const graceRemaining = Math.max(0, unit.disengageGraceSubRemaining ?? 0);
  const exemptedSet =
    !freeDisengage && graceRemaining > 0
      ? new Set(unit.disengagedFromIds ?? [])
      : new Set<string>();
  const disengageState = getDisengageCheckState(unit, units, map);
  const isEngagedStart = disengageState.needsDisengageCheck;

  const maxTotalBudgetSubs = getMoveBudgetSubsForAp(
    moveApSpentBefore + availableAp,
    subSquaresPerAp,
  );
  const maxSteps = Math.max(0, maxTotalBudgetSubs - moveSubUsedBefore);

  // Disallow attempting a disengage move with 0 AP remaining (prevents free disengage retries)
  if (!unit.alive || maxSteps <= 0 || (isEngagedStart && availableAp <= 0)) {
    return {
      subWidth: subW,
      subHeight: subH,
      originSx: unit.sx,
      originSy: unit.sy,
      subSquaresPerAp,
      moveApSpentBefore,
      moveSubUsedBefore,
      availableAp,
      disengageRisk: isEngagedStart,
      dist,
      parent,
      coveredMask,
      reachableList,
      reachableCount: 0,
    };
  }
  const sw = unit.sw; // 2
  const sh = unit.sh; // 2

  // 1. Build combined sub-square blocked mask (static props + other living units + auxiliaries)
  const blocked = new Uint8Array(map.subBlockMove);
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.alive || u.id === unit.id) continue;
    for (let dy = 0; dy < u.sh; dy++) {
      const y = u.sy + dy;
      if (y < 0 || y >= subH) continue;
      const row = y * subW;
      for (let dx = 0; dx < u.sw; dx++) {
        const x = u.sx + dx;
        if (x >= 0 && x < subW) blocked[row + x] = 1;
      }
    }
  }
  for (let i = 0; i < auxiliaries.length; i++) {
    const a = auxiliaries[i];
    if (!a.alive || a.id === unit.pullingAuxId) continue;
    for (let dy = 0; dy < a.sh; dy++) {
      const y = a.sy + dy;
      if (y < 0 || y >= subH) continue;
      const row = y * subW;
      for (let dx = 0; dx < a.sw; dx++) {
        const x = a.sx + dx;
        if (x >= 0 && x < subW) blocked[row + x] = 1;
      }
    }
  }

  // 2. Build 2D prefix sums over `blocked` and `subStairs` for O(1) 2x2 footprint queries!
  const pStride = subW + 1;
  const blockPref = new Int32Array(pStride * (subH + 1));
  const stairPref = new Int32Array(pStride * (subH + 1));
  const stairsArr = map.subStairs;
  for (let y = 0; y < subH; y++) {
    let bRowSum = 0;
    let sRowSum = 0;
    const prevRow = y * pStride;
    const curRow = (y + 1) * pStride;
    const srcRow = y * subW;
    for (let x = 0; x < subW; x++) {
      bRowSum += blocked[srcRow + x];
      sRowSum += stairsArr[srcRow + x];
      blockPref[curRow + x + 1] = blockPref[prevRow + x + 1] + bRowSum;
      stairPref[curRow + x + 1] = stairPref[prevRow + x + 1] + sRowSum;
    }
  }

  const rectSum = (pref: Int32Array, x: number, y: number, w: number, h: number) =>
    pref[(y + h) * pStride + (x + w)] -
    pref[y * pStride + (x + w)] -
    pref[(y + h) * pStride + x] +
    pref[y * pStride + x];

  const elevs = map.subElevations;
  const maxAnchorX = subW - sw;
  const maxAnchorY = subH - sh;

  // Helper: checks if footprint (x, y, sw, sh) has elevation spread <= 1 (unless touching stairs or flying)
  const elevSpanOk = (x: number, y: number): boolean => {
    if (isFlying) return true;
    if (rectSum(stairPref, x, y, sw, sh) > 0) return true;
    // Macro tiles are 2x2 uniform, so checking the 4 corners of the 2x2 footprint covers every sub-square it touches!
    const e00 = elevs[y * subW + x];
    const e10 = elevs[y * subW + (x + sw - 1)];
    const e01 = elevs[(y + sh - 1) * subW + x];
    const e11 = elevs[(y + sh - 1) * subW + (x + sw - 1)];
    const minE = Math.min(e00, e10, e01, e11);
    const maxE = Math.max(e00, e10, e01, e11);
    return maxE - minE <= 1;
  };

  // 3. Precompute O(1) melee engagement anchor masks for all living enemies (12 anchors per enemy)
  // Enemies exempted by an active disengage grace window only stop movement once grace expires.
  const newEnemyEngagedAnchors = new Uint8Array(total);
  const exemptedEngagedAnchors = new Uint8Array(total);
  if (!freeDisengage) {
    for (let i = 0; i < units.length; i++) {
      const foe = units[i];
      if (!foe.alive || foe.team === unit.team) continue;
      const targetMask = exemptedSet.has(foe.id)
        ? exemptedEngagedAnchors
        : newEnemyEngagedAnchors;
      const foeElev = getFootprintElev(map, foe.sx, foe.sy, foe.sw, foe.sh);
      const markIfValid = (ax: number, ay: number) => {
        if (ax < 0 || ay < 0 || ax > maxAnchorX || ay > maxAnchorY) return;
        const aElev = elevs[(ay + (sh >> 1)) * subW + (ax + (sw >> 1))];
        if (Math.abs(aElev - foeElev) <= 1) {
          targetMask[ay * subW + ax] = 1;
        }
      };
      // Left & right orthogonal edges
      for (let ay = foe.sy - sh + 1; ay <= foe.sy + foe.sh - 1; ay++) {
        markIfValid(foe.sx - sw, ay);
        markIfValid(foe.sx + foe.sw, ay);
      }
      // Top & bottom orthogonal edges
      for (let ax = foe.sx - sw + 1; ax <= foe.sx + foe.sw - 1; ax++) {
        markIfValid(ax, foe.sy - sh);
        markIfValid(ax, foe.sy + foe.sh);
      }
    }
  }

  // 4. Flat typed-array BFS
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const originIdx = unit.sy * subW + unit.sx;
  dist[originIdx] = 0;
  queue[tail++] = originIdx;

  const diff = new Int32Array(pStride * (subH + 1));

  while (head < tail) {
    const curIdx = queue[head++];
    const curSteps = dist[curIdx];
    if (curSteps >= maxSteps) continue;

    // Entering melee engagement stops further movement (except Rat Swarm freeDisengage or active grace on the same foe)
    if (curSteps > 0 && !freeDisengage) {
      if (newEnemyEngagedAnchors[curIdx] !== 0) {
        continue;
      }
      if (curSteps >= graceRemaining && exemptedEngagedAnchors[curIdx] !== 0) {
        continue;
      }
    }

    const cx = curIdx % subW;
    const cy = (curIdx - cx) / subW;
    const curElev = elevs[(cy + (sh >> 1)) * subW + (cx + (sw >> 1))];
    const curOnStair = rectSum(stairPref, cx, cy, sw, sh) > 0;
    const nextSteps = curSteps + 1;

    // 4 orthogonal 1-sub-square steps
    for (let d = 0; d < 4; d++) {
      const nx = d === 0 ? cx + 1 : d === 1 ? cx - 1 : cx;
      const ny = d === 2 ? cy + 1 : d === 3 ? cy - 1 : cy;
      if (nx < 0 || ny < 0 || nx > maxAnchorX || ny > maxAnchorY) continue;
      const nIdx = ny * subW + nx;
      if (dist[nIdx] !== -1) continue;
      if (rectSum(blockPref, nx, ny, sw, sh) !== 0) continue;
      if (!elevSpanOk(nx, ny)) continue;

      const nextElev = elevs[(ny + (sh >> 1)) * subW + (nx + (sw >> 1))];
      if (
        !isFlying &&
        Math.abs(nextElev - curElev) > 1 &&
        !curOnStair &&
        rectSum(stairPref, nx, ny, sw, sh) === 0
      ) {
        continue;
      }

      dist[nIdx] = nextSteps;
      parent[nIdx] = curIdx;
      reachableList[reachableCount++] = nIdx;
      queue[tail++] = nIdx;

      // Record 2x2 footprint into 2D difference array for fast union highlight mask
      diff[ny * pStride + nx] += 1;
      diff[ny * pStride + (nx + sw)] -= 1;
      diff[(ny + sh) * pStride + nx] -= 1;
      diff[(ny + sh) * pStride + (nx + sw)] += 1;
    }
  }

  // 5. Reconstruct coveredMask (union of all reachable 2x2 footprints) in O(subW * subH)
  for (let y = 0; y < subH; y++) {
    let run = 0;
    const curRow = y * pStride;
    const nextRow = (y + 1) * pStride;
    const outRow = y * subW;
    for (let x = 0; x < subW; x++) {
      run += diff[curRow + x];
      diff[nextRow + x] += diff[curRow + x];
      if (run > 0) coveredMask[outRow + x] = 1;
    }
  }

  return {
    subWidth: subW,
    subHeight: subH,
    originSx: unit.sx,
    originSy: unit.sy,
    subSquaresPerAp,
    moveApSpentBefore,
    moveSubUsedBefore,
    availableAp,
    disengageRisk: isEngagedStart,
    dist,
    parent,
    coveredMask,
    reachableList,
    reachableCount,
  };
}

export function getReachableMoveInfo(
  reach: ReachableSubGrid | null,
  sx: number,
  sy: number,
): {steps: number; apCost: number; disengageRisk: boolean} | null {
  if (!reach) return null;
  if (sx < 0 || sy < 0 || sx >= reach.subWidth || sy >= reach.subHeight) return null;
  const steps = reach.dist[sy * reach.subWidth + sx];
  if (steps <= 0) return null;
  const apCost = getApCostForSubSteps(
    steps,
    reach.subSquaresPerAp,
    reach.moveApSpentBefore,
    reach.moveSubUsedBefore,
    reach.availableAp,
  );
  if (apCost === null) return null;
  return {steps, apCost, disengageRisk: reach.disengageRisk};
}

export function getReachablePath(
  reach: ReachableSubGrid,
  destSx: number,
  destSy: number,
): Array<{sx: number; sy: number}> {
  const subW = reach.subWidth;
  let cur = destSy * subW + destSx;
  if (reach.dist[cur] <= 0) return [];
  const rev: Array<{sx: number; sy: number}> = [];
  while (cur !== -1 && reach.dist[cur] > 0) {
    const x = cur % subW;
    const y = (cur - x) / subW;
    rev.push({sx: x, sy: y});
    cur = reach.parent[cur];
  }
  rev.reverse();
  return rev;
}

/**
 * Given a hovered sub-square cursor, centers the unit's 2x2 footprint around it;
 * if the exact centered anchor is clipped by a wall or enemy, smoothly snaps to the closest
 * reachable 2x2 anchor that still contains the hovered sub-square!
 */
export function resolveReachableAnchor(
  reach: ReachableSubGrid | null,
  cursorSx: number,
  cursorSy: number,
  subXFloat: number,
  subYFloat: number,
  sw = SUB,
  sh = SUB,
): {sx: number; sy: number; steps: number; apCost: number; disengageRisk: boolean} | null {
  if (!reach) return null;
  const idealSx = Math.max(0, Math.min(reach.subWidth - sw, Math.round(subXFloat - sw * 0.5)));
  const idealSy = Math.max(0, Math.min(reach.subHeight - sh, Math.round(subYFloat - sh * 0.5)));

  // Hovering dead-center over the unit's current position means stay put (no accidental micro-step preview)
  if (idealSx === reach.originSx && idealSy === reach.originSy) {
    return null;
  }

  const direct = getReachableMoveInfo(reach, idealSx, idealSy);
  if (direct) {
    return {sx: idealSx, sy: idealSy, ...direct};
  }

  // Snap to closest reachable anchor whose 2x2 footprint covers the hovered sub-square
  let best: {sx: number; sy: number; steps: number; apCost: number; disengageRisk: boolean; d2: number} | null = null;
  const minAx = Math.max(0, cursorSx - sw + 1);
  const maxAx = Math.min(reach.subWidth - sw, cursorSx);
  const minAy = Math.max(0, cursorSy - sh + 1);
  const maxAy = Math.min(reach.subHeight - sh, cursorSy);

  for (let ay = minAy; ay <= maxAy; ay++) {
    for (let ax = minAx; ax <= maxAx; ax++) {
      const info = getReachableMoveInfo(reach, ax, ay);
      if (!info) continue;
      const dx = ax + sw * 0.5 - subXFloat;
      const dy = ay + sh * 0.5 - subYFloat;
      const d2 = dx * dx + dy * dy;
      if (!best || d2 < best.d2 || (d2 === best.d2 && info.steps < best.steps)) {
        best = {sx: ax, sy: ay, ...info, d2};
      }
    }
  }
  if (!best) return null;
  return {
    sx: best.sx,
    sy: best.sy,
    steps: best.steps,
    apCost: best.apCost,
    disengageRisk: best.disengageRisk,
  };
}

/**
 * Generic smart anchor resolver for sw x sh footprint placement (Deployment, Spirit Gate, Call Lesser Kin, Wave).
 * Centers around cursor, snapping flush inside valid region if near a wall/edge.
 */
export function resolveValidPlacementAnchor(
  map: TacticalMap,
  cursorSx: number,
  cursorSy: number,
  subXFloat: number,
  subYFloat: number,
  sw: number,
  sh: number,
  predicate: (ax: number, ay: number) => boolean,
): {sx: number; sy: number} | null {
  const idealSx = Math.max(0, Math.min(map.subWidth - sw, Math.round(subXFloat - sw * 0.5)));
  const idealSy = Math.max(0, Math.min(map.subHeight - sh, Math.round(subYFloat - sh * 0.5)));
  if (predicate(idealSx, idealSy)) return {sx: idealSx, sy: idealSy};

  let best: {sx: number; sy: number; d2: number} | null = null;
  const minAx = Math.max(0, cursorSx - sw + 1);
  const maxAx = Math.min(map.subWidth - sw, cursorSx);
  const minAy = Math.max(0, cursorSy - sh + 1);
  const maxAy = Math.min(map.subHeight - sh, cursorSy);

  for (let ay = minAy; ay <= maxAy; ay++) {
    for (let ax = minAx; ax <= maxAx; ax++) {
      if (!predicate(ax, ay)) continue;
      const dx = ax + sw * 0.5 - subXFloat;
      const dy = ay + sh * 0.5 - subYFloat;
      const d2 = dx * dx + dy * dy;
      if (!best || d2 < best.d2) {
        best = {sx: ax, sy: ay, d2};
      }
    }
  }
  return best ? {sx: best.sx, sy: best.sy} : null;
}
