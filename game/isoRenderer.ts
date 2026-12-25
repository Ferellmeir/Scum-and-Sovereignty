import {getConfig, THEME} from '../constants';
import {drawAsset} from '../utils/helper';
import {
  getActiveUnit,
  getConsecratedAreaRect,
  getConjureMistBlocks,
  getDefileAreaBlocks,
  getEffectiveActionRange,
  getEligibleDelayAllies,
  getWavePathSubs,
  isAuxVisibleToPlayer,
  isFootprintVisibleToPlayer,
  isSubVisibleToPlayer,
  isUnitVisibleToPlayer,
  resolveActionPlacementAnchor,
  resolveDeploymentPlacement,
  snapChargeDirection,
} from './combat';
import {
  areFootprintsOrthogonallyAdjacent,
  areUnitsEngaged,
  footprintContainsSub,
  footprintsOverlap,
  getElevationAtMacro,
  getElevationAtSub,
  getFootprintElev,
  getFootprintVisualElev,
  getReachablePath,
  inSubBounds,
  SUB,
  subChebyshevDist,
  tileKey,
} from './mapGen';
import {ABILITY_DEFS, AUXILIARY_DEFS, UNIT_DEFS} from './roster';
import {
  AmbientParticle,
  AuxiliaryKind,
  BattleAuxiliary,
  BattleState,
  BattleUnit,
  CombatPreview,
  HoveredSubCursor,
  MapProp,
  OuterCityData,
  OuterCityProp,
  SubRect,
  TacticalMap,
  UnitKind,
  WeatherType,
} from './types';

interface SpriteTuning {
  targetHeight: number;
  maxWidth: number;
  anchorX: number; // 0..1 horizontal stance/feet pivot from left edge of unflipped image
  footOffsetY: number; // px below footprint center pos.y where feet/wheels touch ground
  barGapY: number; // vertical gap above sprite top before overhead bars
}

export interface SpriteMetrics {
  drawW: number;
  drawH: number;
  anchorX: number;
  footOffsetY: number;
  barGapY: number;
  flipped: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
  barTopY: number;
}

const UNIT_SPRITE_TUNING: Record<UnitKind, SpriteTuning> = {
  // Necromortis Minions
  ghoul: {targetHeight: 48, maxWidth: 58, anchorX: 0.5, footOffsetY: 10, barGapY: 5},
  skeleton_warrior: {targetHeight: 60, maxWidth: 58, anchorX: 0.56, footOffsetY: 10, barGapY: 5},
  skeletal_archer: {targetHeight: 60, maxWidth: 58, anchorX: 0.44, footOffsetY: 10, barGapY: 5},
  zombie: {targetHeight: 58, maxWidth: 54, anchorX: 0.54, footOffsetY: 10, barGapY: 5},
  // Necromortis Core
  reaver: {targetHeight: 64, maxWidth: 76, anchorX: 0.62, footOffsetY: 10, barGapY: 5},
  necromancer: {targetHeight: 66, maxWidth: 64, anchorX: 0.52, footOffsetY: 10, barGapY: 5},
  spirit_binder: {targetHeight: 68, maxWidth: 60, anchorX: 0.49, footOffsetY: 10, barGapY: 5},
  bonelord: {targetHeight: 74, maxWidth: 68, anchorX: 0.48, footOffsetY: 10, barGapY: 5},
  // Necromortis Summoned Minion (hovering statically above base ring)
  spectre: {targetHeight: 58, maxWidth: 60, anchorX: 0.54, footOffsetY: 2, barGapY: 5},
  // Necromortis Monster
  abomination: {targetHeight: 90, maxWidth: 82, anchorX: 0.5, footOffsetY: 11, barGapY: 5},

  // Wererat Minions
  dog_rat: {targetHeight: 38, maxWidth: 64, anchorX: 0.5, footOffsetY: 11, barGapY: 5},
  giant_rat: {targetHeight: 38, maxWidth: 56, anchorX: 0.54, footOffsetY: 11, barGapY: 5},
  wererat_slinger: {targetHeight: 60, maxWidth: 54, anchorX: 0.44, footOffsetY: 10, barGapY: 5},
  // Wererat Core
  rat_guard: {targetHeight: 74, maxWidth: 86, anchorX: 0.49, footOffsetY: 10, barGapY: 5},
  pestilent_one: {targetHeight: 66, maxWidth: 72, anchorX: 0.44, footOffsetY: 10, barGapY: 5},
  rat_speaker: {targetHeight: 64, maxWidth: 62, anchorX: 0.5, footOffsetY: 10, barGapY: 5},
  ratman_sneak: {targetHeight: 60, maxWidth: 66, anchorX: 0.46, footOffsetY: 10, barGapY: 5},
  // Wererat Monster
  rat_swarm: {targetHeight: 82, maxWidth: 96, anchorX: 0.5, footOffsetY: 15, barGapY: 5},

  // The Baron's Men Minions (visually inspected via read_assets)
  hired_muscle: {targetHeight: 60, maxWidth: 52, anchorX: 0.45, footOffsetY: 10, barGapY: 5},
  hound: {targetHeight: 42, maxWidth: 56, anchorX: 0.54, footOffsetY: 11, barGapY: 5},
  pickpocket: {targetHeight: 58, maxWidth: 56, anchorX: 0.36, footOffsetY: 10, barGapY: 5},
  // The Baron's Men Core
  shielded_crossbowman: {targetHeight: 64, maxWidth: 60, anchorX: 0.46, footOffsetY: 10, barGapY: 5},
  commander: {targetHeight: 74, maxWidth: 60, anchorX: 0.4, footOffsetY: 10, barGapY: 5},
  greatsword: {targetHeight: 76, maxWidth: 68, anchorX: 0.34, footOffsetY: 10, barGapY: 5},
  war_priest: {targetHeight: 68, maxWidth: 58, anchorX: 0.42, footOffsetY: 10, barGapY: 5},
  // The Baron's Men Monster (imposing mounted knight)
  knight: {targetHeight: 88, maxWidth: 108, anchorX: 0.46, footOffsetY: 12, barGapY: 5},
};

const AUX_SPRITE_TUNING: Record<AuxiliaryKind, SpriteTuning> = {
  corpse_cart: {targetHeight: 52, maxWidth: 74, anchorX: 0.5, footOffsetY: 13, barGapY: 5},
  death_idol: {targetHeight: 78, maxWidth: 66, anchorX: 0.48, footOffsetY: 13, barGapY: 5},
  rite_twilight: {targetHeight: 76, maxWidth: 74, anchorX: 0.5, footOffsetY: 13, barGapY: 5},
  phylactery: {targetHeight: 64, maxWidth: 56, anchorX: 0.5, footOffsetY: 13, barGapY: 5},
  rat_warren: {targetHeight: 56, maxWidth: 78, anchorX: 0.5, footOffsetY: 15, barGapY: 5},
  makeshift_barricade: {targetHeight: 80, maxWidth: 124, anchorX: 0.5, footOffsetY: 20, barGapY: 4},
  filth_pool: {targetHeight: 62, maxWidth: 74, anchorX: 0.5, footOffsetY: 14, barGapY: 5},
  // The Baron's Men Auxiliaries (visually inspected via read_assets)
  holy_symbol: {targetHeight: 74, maxWidth: 46, anchorX: 0.5, footOffsetY: 13, barGapY: 5},
  armor_cart: {targetHeight: 58, maxWidth: 74, anchorX: 0.46, footOffsetY: 13, barGapY: 5},
  ballista: {targetHeight: 58, maxWidth: 74, anchorX: 0.5, footOffsetY: 13, barGapY: 5},
};

function computeAspectPreservingSize(
  img: HTMLImageElement | null | undefined,
  fallbackAspectRatio: number,
  targetHeight: number,
  maxWidth: number,
): {drawW: number; drawH: number} {
  const naturalAr =
    img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0
      ? img.naturalWidth / img.naturalHeight
      : fallbackAspectRatio;
  const safeAr = Number.isFinite(naturalAr) && naturalAr > 0 ? naturalAr : 1;
  let drawH = targetHeight;
  let drawW = drawH * safeAr;
  if (drawW > maxWidth) {
    const scale = maxWidth / drawW;
    drawW = maxWidth;
    drawH = drawH * scale;
  }
  return {drawW, drawH};
}

export function gridToIso(
  mx: number,
  my: number,
  elev = 0,
): {x: number; y: number} {
  const tw = getConfig('isoTileWidth');
  const th = getConfig('isoTileHeight');
  const eh = getConfig('isoElevationPx');
  return {
    x: (mx - my) * (tw * 0.5),
    y: (mx + my) * (th * 0.5) - elev * eh,
  };
}

/**
 * Converts a sub-square corner or continuous sub-square coordinate to isometric world pixels.
 * Macro tile (mx, my) spans sub-square coordinates [mx*2 .. (mx+1)*2] x [my*2 .. (my+1)*2].
 */
export function subCornerToIso(
  subX: number,
  subY: number,
  elev = 0,
): {x: number; y: number} {
  return gridToIso(subX / SUB - 0.5, subY / SUB - 0.5, elev);
}

/**
 * Returns the exact isometric world center of a sw x sh sub-square footprint at (sx, sy).
 * For a macro-aligned 2x2 footprint at (mx*2, my*2), equals gridToIso(mx, my, elev) identically!
 */
export function footprintCenterToIso(
  sx: number,
  sy: number,
  sw = SUB,
  sh = SUB,
  elev = 0,
): {x: number; y: number} {
  return subCornerToIso(sx + sw * 0.5, sy + sh * 0.5, elev);
}

export function getUnitWorldPos(
  unit: BattleUnit,
  map: TacticalMap,
): {x: number; y: number} {
  const elev = getFootprintVisualElev(map, unit.renderSx, unit.renderSy, unit.sw, unit.sh);
  return footprintCenterToIso(
    unit.renderSx + unit.lungeX,
    unit.renderSy + unit.lungeY,
    unit.sw,
    unit.sh,
    elev,
  );
}

export function getUnitSpriteMetrics(
  unit: BattleUnit,
  pos: {x: number; y: number},
  assets: Record<string, HTMLImageElement | null>,
): SpriteMetrics {
  const def = UNIT_DEFS[unit.kind];
  const tuning = UNIT_SPRITE_TUNING[unit.kind];
  const arKey = `asset_${def.assetKey}_aspectRatio` as Parameters<typeof getConfig>[0];
  const fallbackAr = (getConfig(arKey) as number) || 1;
  const scaleBoss = unit.isBoss ? 1.12 : 1;
  const {drawW, drawH} = computeAspectPreservingSize(
    assets[def.assetKey],
    fallbackAr,
    tuning.targetHeight * scaleBoss,
    tuning.maxWidth * scaleBoss,
  );
  const flipped = unit.facing !== def.baseFacing;
  const leftExtent = flipped ? (1 - tuning.anchorX) * drawW : tuning.anchorX * drawW;
  const rightExtent = drawW - leftExtent;
  const maxY = pos.y + tuning.footOffsetY;
  const minY = maxY - drawH;
  const hasSpells =
    unit.maxMana > 0 &&
    def.abilities.some(
      (abId) => ABILITY_DEFS[abId].isSpell && (unit.abilityRanks[abId] ?? 0) > 0,
    );
  const barHeight = hasSpells ? 10 : 7;

  return {
    drawW,
    drawH,
    anchorX: tuning.anchorX,
    footOffsetY: tuning.footOffsetY,
    barGapY: tuning.barGapY,
    flipped,
    minX: pos.x - leftExtent,
    maxX: pos.x + rightExtent,
    minY,
    maxY,
    centerX: pos.x,
    centerY: minY + drawH * 0.5,
    barTopY: minY - tuning.barGapY - barHeight,
  };
}

export function getAuxAnchorWorldPos(
  aux: BattleAuxiliary,
  map: TacticalMap,
): {x: number; y: number} {
  const elev = getFootprintVisualElev(map, aux.renderSx, aux.renderSy, aux.sw, aux.sh);
  return footprintCenterToIso(aux.renderSx, aux.renderSy, aux.sw, aux.sh, elev);
}

export function getAuxSpriteMetrics(
  aux: BattleAuxiliary,
  pos: {x: number; y: number},
  assets: Record<string, HTMLImageElement | null>,
): SpriteMetrics {
  const def = AUXILIARY_DEFS[aux.kind];
  const tuning = AUX_SPRITE_TUNING[aux.kind];
  const arKey = `asset_${def.assetKey}_aspectRatio` as Parameters<typeof getConfig>[0];
  const fallbackAr = (getConfig(arKey) as number) || 1;
  const {drawW, drawH} = computeAspectPreservingSize(
    assets[def.assetKey],
    fallbackAr,
    tuning.targetHeight,
    tuning.maxWidth,
  );
  const flipped =
    aux.kind === 'makeshift_barricade' ? true : aux.facing !== def.baseFacing;
  const leftExtent = flipped ? (1 - tuning.anchorX) * drawW : tuning.anchorX * drawW;
  const rightExtent = drawW - leftExtent;
  const maxY = pos.y + tuning.footOffsetY;
  const minY = maxY - drawH;

  return {
    drawW,
    drawH,
    anchorX: tuning.anchorX,
    footOffsetY: tuning.footOffsetY,
    barGapY: tuning.barGapY,
    flipped,
    minX: pos.x - leftExtent,
    maxX: pos.x + rightExtent,
    minY,
    maxY,
    centerX: pos.x,
    centerY: minY + drawH * 0.5,
    barTopY: minY - tuning.barGapY - 6,
  };
}

export interface IsoCamera {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  zoom: number;
  targetZoom: number;
}

/**
 * Exact inverse projection from logical canvas coordinates to the hovered sub-square (sx, sy),
 * testing elevations from highest (3) down to lowest (0) so elevated terraces win clicks cleanly!
 */
export function screenToSubGrid(
  canvasX: number,
  canvasY: number,
  canvasWidth: number,
  canvasHeight: number,
  cam: IsoCamera,
  map: TacticalMap,
): HoveredSubCursor | null {
  const tw = getConfig('isoTileWidth');
  const th = getConfig('isoTileHeight');
  const eh = getConfig('isoElevationPx');

  const wx = (canvasX - canvasWidth * 0.5) / cam.zoom + cam.x;
  const wy = (canvasY - canvasHeight * 0.5) / cam.zoom + cam.y;

  for (let elev = 3; elev >= 0; elev--) {
    const adjY = wy + elev * eh;
    const mxFloat = (wx / (tw * 0.5) + adjY / (th * 0.5)) * 0.5;
    const myFloat = (adjY / (th * 0.5) - wx / (tw * 0.5)) * 0.5;
    const subXFloat = (mxFloat + 0.5) * SUB;
    const subYFloat = (myFloat + 0.5) * SUB;
    const sx = Math.floor(subXFloat);
    const sy = Math.floor(subYFloat);
    if (inSubBounds(sx, sy, map) && getElevationAtSub(map, sx, sy) === elev) {
      return {sx, sy, subXFloat, subYFloat};
    }
  }

  // Fallback at elevation 0
  const mxFloat = (wx / (tw * 0.5) + wy / (th * 0.5)) * 0.5;
  const myFloat = (wy / (th * 0.5) - wx / (tw * 0.5)) * 0.5;
  const subXFloat = (mxFloat + 0.5) * SUB;
  const subYFloat = (myFloat + 0.5) * SUB;
  const sx = Math.floor(subXFloat);
  const sy = Math.floor(subYFloat);
  if (inSubBounds(sx, sy, map)) {
    return {sx, sy, subXFloat, subYFloat};
  }
  return null;
}

export function createAmbientParticles(count = 48): AmbientParticle[] {
  const out: AmbientParticle[] = [];
  for (let i = 0; i < count; i++) {
    const isFog = i < 16;
    out.push({
      x: Math.random() * 1400 - 100,
      y: Math.random() * 800 - 40,
      vx: isFog ? 10 + Math.random() * 14 : 5 + Math.random() * 12,
      vy: isFog ? -2 + Math.random() * 4 : 8 + Math.random() * 10,
      size: isFog ? 45 + Math.random() * 70 : 1.5 + Math.random() * 2.2,
      alpha: isFog ? 0.04 + Math.random() * 0.05 : 0.2 + Math.random() * 0.35,
      kind: isFog ? 'fog' : 'ash',
      phase: Math.random() * Math.PI * 2,
    });
  }
  return out;
}

// ============================================================================
// POOLED PIXEL-ART GOTHIC WEATHER SYSTEM (Rain / Mist / Snow)
// ============================================================================

interface RainDropParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  steps: number;
  thickness: number;
  alpha: number;
  depth: 0 | 1;
}

interface RainSplashParticle {
  mx: number;
  my: number;
  offX: number;
  offY: number;
  age: number;
  duration: number;
  isPuddle: boolean;
  active: boolean;
}

interface MistBankParticle {
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  alpha: number;
  depth: 0 | 1;
  phase: number;
  edgeBias: boolean;
}

interface MistWispParticle {
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  alpha: number;
  phase: number;
  depth: 0 | 1;
}

interface SnowFlakeParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  alpha: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  depth: 0 | 1;
  isCross: boolean;
}

export interface WeatherPool {
  width: number;
  height: number;
  rainBack: RainDropParticle[];
  rainFront: RainDropParticle[];
  rainSplashes: RainSplashParticle[];
  mistBanks: MistBankParticle[];
  mistWisps: MistWispParticle[];
  mistFront: MistBankParticle[];
  snowBack: SnowFlakeParticle[];
  snowFront: SnowFlakeParticle[];
  boundMap: TacticalMap | null;
  splashCandidates: Array<{mx: number; my: number; isPuddle: boolean}>;
}

function wrapCoord(v: number, span: number): number {
  if (span <= 0 || !Number.isFinite(v)) return 0;
  return ((v % span) + span) % span;
}

export function createWeatherPool(width: number, height: number): WeatherPool {
  const safeW = Math.max(320, width);
  const safeH = Math.max(200, height);
  const margin = 64;
  const spanW = safeW + margin * 2;
  const spanH = safeH + margin * 2;

  const rainBack: RainDropParticle[] = [];
  for (let i = 0; i < 128; i++) {
    const depth: 0 | 1 = i < 68 ? 0 : 1;
    const vy = depth === 0 ? 310 + Math.random() * 90 : 470 + Math.random() * 130;
    rainBack.push({
      x: Math.random() * spanW,
      y: Math.random() * spanH,
      vy,
      vx: -vy * (0.21 + Math.random() * 0.04),
      steps: depth === 0 ? 3 + (i % 2) : 4 + (i % 2),
      thickness: depth === 0 ? 1 : 2,
      alpha: depth === 0 ? 0.24 + Math.random() * 0.16 : 0.4 + Math.random() * 0.24,
      depth,
    });
  }

  const rainFront: RainDropParticle[] = [];
  for (let i = 0; i < 28; i++) {
    const vy = 560 + Math.random() * 140;
    rainFront.push({
      x: Math.random() * spanW,
      y: Math.random() * spanH,
      vy,
      vx: -vy * 0.23,
      steps: 4 + (i % 2),
      thickness: i % 3 === 0 ? 2 : 1,
      alpha: 0.14 + Math.random() * 0.1,
      depth: 1,
    });
  }

  const rainSplashes: RainSplashParticle[] = [];
  for (let i = 0; i < 22; i++) {
    const duration = 0.42 + Math.random() * 0.34;
    rainSplashes.push({
      mx: 0,
      my: 0,
      offX: 0,
      offY: 0,
      age: Math.random() * duration,
      duration,
      isPuddle: false,
      active: false,
    });
  }

  const mistBanks: MistBankParticle[] = [];
  for (let i = 0; i < 18; i++) {
    const depth: 0 | 1 = i < 9 ? 0 : 1;
    mistBanks.push({
      x: Math.random() * (safeW + 360),
      y: 28 + Math.random() * (safeH - 56),
      vx: depth === 0 ? 10 + Math.random() * 9 : 19 + Math.random() * 13,
      width: (depth === 0 ? 180 : 130) + Math.floor(Math.random() * 150),
      height: (depth === 0 ? 32 : 24) + Math.floor(Math.random() * 24),
      alpha: depth === 0 ? 0.06 + Math.random() * 0.05 : 0.08 + Math.random() * 0.06,
      depth,
      phase: Math.random() * Math.PI * 2,
      edgeBias: false,
    });
  }

  const mistWisps: MistWispParticle[] = [];
  for (let i = 0; i < 44; i++) {
    const depth: 0 | 1 = i < 22 ? 0 : 1;
    mistWisps.push({
      x: Math.random() * (safeW + 160),
      y: Math.random() * safeH,
      vx: depth === 0 ? 14 + Math.random() * 12 : 24 + Math.random() * 16,
      width: 12 + Math.floor(Math.random() * 24),
      height: 2 + (i % 2),
      alpha: depth === 0 ? 0.1 + Math.random() * 0.09 : 0.14 + Math.random() * 0.1,
      phase: Math.random() * Math.PI * 2,
      depth,
    });
  }

  const mistFront: MistBankParticle[] = [];
  for (let i = 0; i < 14; i++) {
    const isBottom = i < 8;
    const y = isBottom
      ? safeH * 0.68 + Math.random() * (safeH * 0.3)
      : i % 2 === 0
      ? 24 + Math.random() * (safeH * 0.24)
      : safeH * 0.35 + Math.random() * (safeH * 0.3);
    mistFront.push({
      x: Math.random() * (safeW + 300),
      y,
      vx: 16 + Math.random() * 14,
      width: 110 + Math.floor(Math.random() * 120),
      height: 18 + Math.floor(Math.random() * 16),
      alpha: 0.05 + Math.random() * 0.045,
      depth: 1,
      phase: Math.random() * Math.PI * 2,
      edgeBias: !isBottom,
    });
  }

  const snowBack: SnowFlakeParticle[] = [];
  for (let i = 0; i < 120; i++) {
    const depth: 0 | 1 = i < 65 ? 0 : 1;
    const size = depth === 0 ? (i % 3 === 0 ? 2 : 1) : i % 4 === 0 ? 3 : 2;
    snowBack.push({
      x: Math.random() * spanW,
      y: Math.random() * spanH,
      vy: depth === 0 ? 26 + Math.random() * 22 : 44 + Math.random() * 28,
      vx: -10 - Math.random() * 10,
      size,
      alpha: depth === 0 ? 0.32 + Math.random() * 0.24 : 0.52 + Math.random() * 0.32,
      swayAmp: depth === 0 ? 10 + Math.random() * 12 : 16 + Math.random() * 18,
      swayFreq: 0.8 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      depth,
      isCross: depth === 1 && size === 3 && i % 8 === 0,
    });
  }

  const snowFront: SnowFlakeParticle[] = [];
  for (let i = 0; i < 34; i++) {
    snowFront.push({
      x: Math.random() * spanW,
      y: Math.random() * spanH,
      vy: 54 + Math.random() * 32,
      vx: -14 - Math.random() * 12,
      size: i % 3 === 0 ? 2 : 1,
      alpha: 0.28 + Math.random() * 0.2,
      swayAmp: 18 + Math.random() * 18,
      swayFreq: 1.0 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      depth: 1,
      isCross: false,
    });
  }

  return {
    width: safeW,
    height: safeH,
    rainBack,
    rainFront,
    rainSplashes,
    mistBanks,
    mistWisps,
    mistFront,
    snowBack,
    snowFront,
    boundMap: null,
    splashCandidates: [],
  };
}

function assignRandomSplashTile(
  splash: RainSplashParticle,
  candidates: Array<{mx: number; my: number; isPuddle: boolean}>,
): void {
  if (candidates.length === 0) {
    splash.active = false;
    return;
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  splash.mx = pick.mx;
  splash.my = pick.my;
  splash.isPuddle = pick.isPuddle;
  splash.offX = pick.isPuddle
    ? (Math.random() - 0.5) * 20
    : (Math.random() - 0.5) * 34;
  splash.offY = pick.isPuddle
    ? (Math.random() - 0.5) * 8
    : (Math.random() - 0.5) * 14;
  splash.age = 0;
  splash.duration = 0.42 + Math.random() * 0.36;
  splash.active = true;
}

export function resetWeatherSplashes(
  pool: WeatherPool,
  map: TacticalMap | null,
): void {
  pool.boundMap = map;
  pool.splashCandidates = [];
  if (!map) {
    for (const s of pool.rainSplashes) s.active = false;
    return;
  }

  const blocked = new Set<string>();
  for (const prop of map.props) {
    if (prop.blocksMove) {
      blocked.add(tileKey(Math.floor(prop.sx / SUB), Math.floor(prop.sy / SUB)));
    }
  }

  for (let my = 0; my < map.height; my++) {
    for (let mx = 0; mx < map.width; mx++) {
      if (blocked.has(tileKey(mx, my))) continue;
      const isPuddle = Boolean(map.puddles[my]?.[mx]);
      pool.splashCandidates.push({mx, my, isPuddle});
      if (isPuddle) {
        pool.splashCandidates.push({mx, my, isPuddle: true});
        pool.splashCandidates.push({mx, my, isPuddle: true});
      }
    }
  }

  for (const s of pool.rainSplashes) {
    assignRandomSplashTile(s, pool.splashCandidates);
    s.age = Math.random() * s.duration;
  }
}

export function updateWeatherPool(
  pool: WeatherPool,
  weather: WeatherType,
  dt: number,
  width: number,
  height: number,
  map?: TacticalMap | null,
): void {
  const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  if (safeDt <= 0 || weather === 'none') return;

  if (Math.abs(pool.width - width) > 2 || Math.abs(pool.height - height) > 2) {
    const sx = width / Math.max(1, pool.width);
    const sy = height / Math.max(1, pool.height);
    pool.width = Math.max(320, width);
    pool.height = Math.max(200, height);
    for (const r of pool.rainBack) {
      r.x *= sx;
      r.y *= sy;
    }
    for (const r of pool.rainFront) {
      r.x *= sx;
      r.y *= sy;
    }
    for (const m of pool.mistBanks) {
      m.x *= sx;
      m.y *= sy;
    }
    for (const w of pool.mistWisps) {
      w.x *= sx;
      w.y *= sy;
    }
    for (const m of pool.mistFront) {
      m.x *= sx;
      m.y *= sy;
    }
    for (const s of pool.snowBack) {
      s.x *= sx;
      s.y *= sy;
    }
    for (const s of pool.snowFront) {
      s.x *= sx;
      s.y *= sy;
    }
  }

  const margin = 64;
  const spanW = pool.width + margin * 2;
  const spanH = pool.height + margin * 2;

  if (weather === 'rain') {
    for (const r of pool.rainBack) {
      r.x = wrapCoord(r.x + r.vx * safeDt, spanW);
      r.y = wrapCoord(r.y + r.vy * safeDt, spanH);
    }
    for (const r of pool.rainFront) {
      r.x = wrapCoord(r.x + r.vx * safeDt, spanW);
      r.y = wrapCoord(r.y + r.vy * safeDt, spanH);
    }
    if (map && pool.boundMap !== map) {
      resetWeatherSplashes(pool, map);
    }
    if (pool.splashCandidates.length > 0) {
      for (const s of pool.rainSplashes) {
        if (!s.active) {
          assignRandomSplashTile(s, pool.splashCandidates);
          continue;
        }
        s.age += safeDt;
        if (s.age >= s.duration) {
          assignRandomSplashTile(s, pool.splashCandidates);
        }
      }
    }
  } else if (weather === 'mist') {
    const bankSpan = pool.width + 380;
    const wispSpan = pool.width + 180;
    const frontSpan = pool.width + 320;
    for (const b of pool.mistBanks) {
      b.x = wrapCoord(b.x + b.vx * safeDt, bankSpan);
    }
    for (const w of pool.mistWisps) {
      w.x = wrapCoord(w.x + w.vx * safeDt, wispSpan);
    }
    for (const f of pool.mistFront) {
      f.x = wrapCoord(f.x + f.vx * safeDt, frontSpan);
    }
  } else if (weather === 'snow') {
    for (const s of pool.snowBack) {
      s.x = wrapCoord(s.x + s.vx * safeDt, spanW);
      s.y = wrapCoord(s.y + s.vy * safeDt, spanH);
    }
    for (const s of pool.snowFront) {
      s.x = wrapCoord(s.x + s.vx * safeDt, spanW);
      s.y = wrapCoord(s.y + s.vy * safeDt, spanH);
    }
  }
}

function drawPixelSteppedRain(
  ctx: CanvasRenderingContext2D,
  drops: RainDropParticle[],
  cam: IsoCamera,
  canvasWidth: number,
  canvasHeight: number,
  isForeground: boolean,
): void {
  const margin = 64;
  const spanW = canvasWidth + margin * 2;
  const spanH = canvasHeight + margin * 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < drops.length; i++) {
    const r = drops[i];
    const parallax = isForeground ? 0.24 : r.depth === 0 ? 0.06 : 0.13;
    const sx = Math.round(wrapCoord(r.x - cam.x * parallax, spanW) - margin);
    const sy = Math.round(wrapCoord(r.y - cam.y * parallax, spanH) - margin);
    if (sx < -16 || sx > canvasWidth + 16 || sy < -24 || sy > canvasHeight + 24) {
      continue;
    }

    ctx.fillStyle = isForeground
      ? `rgba(184, 212, 240, ${r.alpha})`
      : r.depth === 0
      ? `rgba(104, 134, 174, ${r.alpha})`
      : `rgba(148, 184, 222, ${r.alpha})`;

    for (let st = 0; st < r.steps; st++) {
      ctx.fillRect(sx - st, sy + st * 3, r.thickness, 3);
    }
  }
  ctx.restore();
}

function drawPixelMistBank(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number,
  isCoolBright: boolean,
): void {
  const qx = Math.round(x / 4) * 4;
  const qy = Math.round(y / 4) * 4;
  const qw = Math.max(24, Math.round(w / 4) * 4);
  const qh = Math.max(8, Math.round(h / 4) * 4);
  const barH = Math.max(4, Math.round(qh / 3 / 2) * 2);

  ctx.fillStyle = isCoolBright
    ? `rgba(197, 210, 222, ${alpha})`
    : `rgba(154, 168, 184, ${alpha})`;
  ctx.fillRect(qx + Math.round(qw * 0.18), qy, Math.round(qw * 0.64), barH);
  ctx.fillStyle = isCoolBright
    ? `rgba(197, 210, 222, ${alpha * 1.25})`
    : `rgba(154, 168, 184, ${alpha * 1.25})`;
  ctx.fillRect(qx, qy + barH, qw, barH);
  ctx.fillStyle = `rgba(140, 155, 172, ${alpha * 0.9})`;
  ctx.fillRect(qx + Math.round(qw * 0.1), qy + barH * 2, Math.round(qw * 0.8), barH);
}

function drawBackgroundWeather(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  pool: WeatherPool,
  cam: IsoCamera,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
): void {
  if (weather === 'none') return;

  if (weather === 'rain') {
    drawPixelSteppedRain(ctx, pool.rainBack, cam, canvasWidth, canvasHeight, false);
    return;
  }

  if (weather === 'mist') {
    const bankSpan = canvasWidth + 380;
    const wispSpan = canvasWidth + 180;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < pool.mistBanks.length; i++) {
      const b = pool.mistBanks[i];
      const parallax = b.depth === 0 ? 0.05 : 0.11;
      const sx = wrapCoord(b.x - cam.x * parallax, bankSpan) - 240;
      const bobY = Math.sin(time * 0.45 + b.phase) * 5;
      const sy = wrapCoord(b.y - cam.y * (parallax * 0.6) + bobY, canvasHeight + 80) - 40;
      drawPixelMistBank(ctx, sx, sy, b.width, b.height, b.alpha, b.depth === 1);
    }

    for (let i = 0; i < pool.mistWisps.length; i++) {
      const w = pool.mistWisps[i];
      const parallax = w.depth === 0 ? 0.07 : 0.14;
      const sx = Math.round(wrapCoord(w.x - cam.x * parallax, wispSpan) - 90);
      const sy = Math.round(
        wrapCoord(
          w.y - cam.y * (parallax * 0.5) + Math.sin(time * 0.8 + w.phase) * 6,
          canvasHeight + 40,
        ) - 20,
      );
      ctx.fillStyle =
        w.depth === 1
          ? `rgba(197, 210, 222, ${w.alpha})`
          : `rgba(154, 168, 184, ${w.alpha})`;
      ctx.fillRect(sx, sy, w.width, w.height);
      ctx.fillRect(sx - 4, sy + 1, 4, Math.max(1, w.height - 1));
    }
    ctx.restore();
    return;
  }

  if (weather === 'snow') {
    const margin = 64;
    const spanW = canvasWidth + margin * 2;
    const spanH = canvasHeight + margin * 2;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < pool.snowBack.length; i++) {
      const s = pool.snowBack[i];
      const parallax = s.depth === 0 ? 0.05 : 0.12;
      const sway = Math.sin(time * s.swayFreq + s.phase) * s.swayAmp;
      const sx = Math.round(wrapCoord(s.x + sway - cam.x * parallax, spanW) - margin);
      const sy = Math.round(wrapCoord(s.y - cam.y * parallax, spanH) - margin);
      if (sx < -8 || sx > canvasWidth + 8 || sy < -8 || sy > canvasHeight + 8) {
        continue;
      }

      ctx.fillStyle =
        s.depth === 0
          ? `rgba(176, 198, 230, ${s.alpha})`
          : `rgba(226, 238, 252, ${s.alpha})`;

      if (s.isCross) {
        ctx.fillRect(sx + 1, sy, 1, 3);
        ctx.fillRect(sx, sy + 1, 3, 1);
      } else {
        ctx.fillRect(sx, sy, s.size, s.size);
      }
    }
    ctx.restore();
  }
}

function drawWorldRainSplashes(
  ctx: CanvasRenderingContext2D,
  map: TacticalMap,
  pool: WeatherPool,
  isMacroAnyVis: (mx: number, my: number) => boolean,
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < pool.rainSplashes.length; i++) {
    const s = pool.rainSplashes[i];
    if (!s.active || !isMacroAnyVis(s.mx, s.my)) continue;
    const t = Math.max(0, Math.min(1, s.age / Math.max(0.01, s.duration)));
    const elev = getElevationAtMacro(map, s.mx, s.my);
    const pos = gridToIso(s.mx, s.my, elev);
    const cx = Math.round(pos.x + s.offX);
    const cy = Math.round(pos.y + s.offY);
    const alpha = (1 - t) * (s.isPuddle ? 0.58 : 0.38);

    ctx.fillStyle = s.isPuddle
      ? `rgba(178, 214, 245, ${alpha})`
      : `rgba(148, 184, 218, ${alpha})`;

    if (t < 0.22) {
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
      ctx.fillRect(cx - 2, cy - 3, 1, 1);
      ctx.fillRect(cx + 2, cy - 3, 1, 1);
    } else {
      const rx = Math.round(2 + t * (s.isPuddle ? 8 : 5));
      const ry = Math.max(1, Math.round(rx * 0.45));
      ctx.fillRect(cx - rx, cy, 2, 1);
      ctx.fillRect(cx + rx - 1, cy, 2, 1);
      ctx.fillRect(cx - Math.round(rx * 0.55), cy - ry, 2, 1);
      ctx.fillRect(cx + Math.round(rx * 0.55) - 1, cy - ry, 2, 1);
      ctx.fillRect(cx - Math.round(rx * 0.55), cy + ry, 2, 1);
      ctx.fillRect(cx + Math.round(rx * 0.55) - 1, cy + ry, 2, 1);
    }
  }
  ctx.restore();
}

function drawForegroundWeatherVeil(
  ctx: CanvasRenderingContext2D,
  weather: WeatherType,
  pool: WeatherPool,
  cam: IsoCamera,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
): void {
  if (weather === 'none') return;

  if (weather === 'rain') {
    drawPixelSteppedRain(ctx, pool.rainFront, cam, canvasWidth, canvasHeight, true);
    return;
  }

  if (weather === 'mist') {
    const frontSpan = canvasWidth + 320;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < pool.mistFront.length; i++) {
      const f = pool.mistFront[i];
      const sx = wrapCoord(f.x - cam.x * 0.18, frontSpan) - 200;
      const sy = f.y + Math.sin(time * 0.55 + f.phase) * 4;
      const centerDistX = Math.abs(sx + f.width * 0.5 - canvasWidth * 0.5) / (canvasWidth * 0.5);
      const alphaScale = f.edgeBias ? Math.min(1, 0.45 + centerDistX * 0.7) : 1;
      drawPixelMistBank(ctx, sx, sy, f.width, f.height, f.alpha * alphaScale, true);
    }
    ctx.restore();
    return;
  }

  if (weather === 'snow') {
    const margin = 64;
    const spanW = canvasWidth + margin * 2;
    const spanH = canvasHeight + margin * 2;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < pool.snowFront.length; i++) {
      const s = pool.snowFront[i];
      const sway = Math.sin(time * s.swayFreq + s.phase) * s.swayAmp;
      const sx = Math.round(wrapCoord(s.x + sway - cam.x * 0.2, spanW) - margin);
      const sy = Math.round(wrapCoord(s.y - cam.y * 0.2, spanH) - margin);
      if (sx < -6 || sx > canvasWidth + 6 || sy < -6 || sy > canvasHeight + 6) {
        continue;
      }
      ctx.fillStyle = `rgba(235, 244, 255, ${s.alpha})`;
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.restore();
  }
}

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tw: number,
  th: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - th * 0.5);
  ctx.lineTo(cx + tw * 0.5, cy);
  ctx.lineTo(cx, cy + th * 0.5);
  ctx.lineTo(cx - tw * 0.5, cy);
  ctx.closePath();
}

/**
 * Traces the exact isometric diamond polygon of ANY rectangular sw x sh sub-square footprint.
 */
function traceSubRectDiamond(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  elev: number,
  inset = 0,
): void {
  const n = subCornerToIso(sx + inset, sy + inset, elev);
  const e = subCornerToIso(sx + sw - inset, sy + inset, elev);
  const s = subCornerToIso(sx + sw - inset, sy + sh - inset, elev);
  const w = subCornerToIso(sx + inset, sy + sh - inset, elev);
  ctx.beginPath();
  ctx.moveTo(n.x, n.y);
  ctx.lineTo(e.x, e.y);
  ctx.lineTo(s.x, s.y);
  ctx.lineTo(w.x, w.y);
  ctx.closePath();
}

function computeAspectByWidth(
  img: HTMLImageElement | null | undefined,
  fallbackAspectRatio: number,
  targetWidth: number,
): {drawW: number; drawH: number} {
  const naturalAr =
    img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0
      ? img.naturalWidth / img.naturalHeight
      : fallbackAspectRatio;
  const safeAr = Number.isFinite(naturalAr) && naturalAr > 0 ? naturalAr : 1;
  return {drawW: targetWidth, drawH: targetWidth / safeAr};
}

// ============================================================================
// PRE-BAKED DESATURATED OUTER-CITY SPRITE CACHE (zero per-frame ctx.filter)
// ============================================================================

type DesatTone = 'floor' | 'building' | 'prop';

const desaturatedSpriteCache = new WeakMap<
  HTMLImageElement,
  Partial<Record<DesatTone, HTMLCanvasElement>>
>();

/**
 * Pre-bakes a cool slate-grey desaturated, dimmed offscreen canvas copy of a sprite
 * ONCE when first rendered after image load. Preserves exact alpha silhouette & crisp pixels.
 */
function getDesaturatedSprite(
  img: HTMLImageElement | null | undefined,
  tone: DesatTone,
): HTMLCanvasElement | null {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null;
  }
  if (typeof document === 'undefined') return null;

  let entry = desaturatedSpriteCache.get(img);
  if (entry && entry[tone]) {
    return entry[tone] ?? null;
  }

  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const off = document.createElement('canvas');
  off.width = nw;
  off.height = nh;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, 0, 0, nw, nh);

  try {
    const imgData = octx.getImageData(0, 0, nw, nh);
    const data = imgData.data;
    // Cool ash/slate-grey monochrome tone profiles: unmistakably dimmer & flatter than the playable arena
    const contrast = tone === 'floor' ? 0.52 : tone === 'building' ? 0.46 : 0.5;
    const baseR = tone === 'floor' ? 20 : tone === 'building' ? 18 : 22;
    const baseG = tone === 'floor' ? 22 : tone === 'building' ? 20 : 24;
    const baseB = tone === 'floor' ? 28 : tone === 'building' ? 27 : 30;
    const tintR = tone === 'floor' ? 0.62 : tone === 'building' ? 0.56 : 0.58;
    const tintG = tone === 'floor' ? 0.64 : tone === 'building' ? 0.59 : 0.6;
    const tintB = tone === 'floor' ? 0.72 : tone === 'building' ? 0.67 : 0.68;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      const c = baseR + lum * contrast * tintR;
      const g = baseG + lum * contrast * tintG;
      const b = baseB + lum * contrast * tintB;
      data[i] = c < 255 ? c : 255;
      data[i + 1] = g < 255 ? g : 255;
      data[i + 2] = b < 255 ? b : 255;
    }
    octx.putImageData(imgData, 0, 0);
  } catch {
    // Graceful fallback for CORS-tainted canvases: flat dark slate wash over original alpha
    octx.save();
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle =
      tone === 'floor'
        ? 'rgba(18, 20, 28, 0.66)'
        : 'rgba(18, 20, 28, 0.72)';
    octx.fillRect(0, 0, nw, nh);
    octx.restore();
  }

  if (!entry) {
    entry = {};
    desaturatedSpriteCache.set(img, entry);
  }
  entry[tone] = off;
  return off;
}

function getOuterPropMetrics(
  prop: OuterCityProp,
  assets: Record<string, HTMLImageElement | null>,
): PropRenderMetrics {
  if (prop.kind === 'building') {
    const isAlt = prop.buildingVariant === 'alt_guildhall';
    const assetKey = isAlt
      ? 'new_asset_1797531021177'
      : 'new_asset_1797530757633';
    const targetW = getConfig(
      isAlt
        ? 'asset_new_asset_1797531021177_width'
        : 'asset_new_asset_1797530757633_width',
    ) as number;
    const fallbackAr = getConfig(
      isAlt
        ? 'asset_new_asset_1797531021177_aspectRatio'
        : 'asset_new_asset_1797530757633_aspectRatio',
    ) as number;
    const {drawW, drawH} = computeAspectByWidth(assets[assetKey], fallbackAr, targetW);
    return {
      assetKey,
      drawW,
      drawH,
      anchorX: 0.5,
      yOff: isAlt ? 17 : 21,
    };
  }
  switch (prop.kind) {
    case 'low_wall': {
      const assetKey = 'env_low_stone_wall';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_env_low_stone_wall_aspectRatio') as number,
        getConfig('asset_env_low_stone_wall_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.53, yOff: 13};
    }
    case 'railing': {
      const assetKey = 'env_iron_railing';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_env_iron_railing_aspectRatio') as number,
        getConfig('asset_env_iron_railing_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.52, yOff: 13};
    }
    case 'crate': {
      const assetKey = 'new_asset_1797530599798';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_new_asset_1797530599798_aspectRatio') as number,
        getConfig('asset_new_asset_1797530599798_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 12};
    }
    case 'crates': {
      const assetKey = 'env_crates_barrels';
      const {drawW, drawH} = computeAspectPreservingSize(
        assets[assetKey],
        getConfig('asset_env_crates_barrels_aspectRatio') as number,
        getConfig('asset_env_crates_barrels_height') as number,
        48,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 11};
    }
    case 'lantern':
    default: {
      const assetKey = 'env_street_lantern';
      const {drawW, drawH} = computeAspectPreservingSize(
        assets[assetKey],
        getConfig('asset_env_street_lantern_aspectRatio') as number,
        getConfig('asset_env_street_lantern_height') as number,
        30,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 6};
    }
  }
}

function drawOuterCityGround(
  ctx: CanvasRenderingContext2D,
  outer: OuterCityData,
  assets: Record<string, HTMLImageElement | null>,
  viewMinX: number,
  viewMaxX: number,
  viewMinY: number,
  viewMaxY: number,
): void {
  const tw = getConfig('isoTileWidth');
  const th = getConfig('isoTileHeight');
  const floorImg = assets['new_asset_1797531091485'];
  const desatFloor = getDesaturatedSprite(floorImg, 'floor');
  const floorW = getConfig('asset_new_asset_1797531091485_width') as number;
  const floorAr = getConfig('asset_new_asset_1797531091485_aspectRatio') as number;
  const {drawW, drawH} = computeAspectByWidth(floorImg, floorAr, floorW);
  const padX = tw * 0.7;
  const padY = th * 1.1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < outer.tiles.length; i++) {
    const t = outer.tiles[i];
    const pos = gridToIso(t.mx, t.my, 0);
    if (
      pos.x < viewMinX - padX ||
      pos.x > viewMaxX + padX ||
      pos.y < viewMinY - padY ||
      pos.y > viewMaxY + padY
    ) {
      continue;
    }

    ctx.globalAlpha = t.fadeAlpha;
    if (desatFloor) {
      ctx.drawImage(
        desatFloor,
        pos.x - drawW * 0.5,
        pos.y - drawW * 0.25,
        drawW,
        drawH,
      );
    } else {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = t.darkTone ? '#262933' : '#2d313d';
      ctx.fill();
    }

    // Subtle cool gutter curb wash on the 1-macro-tile rim street so the boundary reads cleanly
    if (t.isRimStreet) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = 'rgba(12, 13, 18, 0.34)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 18, 26, 0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (t.darkTone) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = 'rgba(12, 13, 18, 0.12)';
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawOuterCityProps(
  ctx: CanvasRenderingContext2D,
  props: OuterCityProp[],
  assets: Record<string, HTMLImageElement | null>,
  viewMinX: number,
  viewMaxX: number,
  viewMinY: number,
  viewMaxY: number,
): void {
  const padX = 110;
  const padTop = 30;
  const padBottom = 170;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const pos = gridToIso(prop.mx, prop.my, 0);
    if (
      pos.x < viewMinX - padX ||
      pos.x > viewMaxX + padX ||
      pos.y < viewMinY - padTop ||
      pos.y > viewMaxY + padBottom
    ) {
      continue;
    }

    const spec = getOuterPropMetrics(prop, assets);
    const w = spec.drawW;
    const h = spec.drawH;
    const srcImg = assets[spec.assetKey];
    const desat = getDesaturatedSprite(
      srcImg,
      prop.kind === 'building' ? 'building' : 'prop',
    );

    ctx.globalAlpha = prop.fadeAlpha;
    if (prop.kind !== 'building') {
      ctx.fillStyle = 'rgba(10, 11, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 3, Math.max(8, w * 0.3), 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(pos.x, pos.y + spec.yOff);
    if (prop.flipped) {
      ctx.scale(-1, 1);
    }
    if (desat) {
      ctx.drawImage(desat, -spec.anchorX * w, -h, w, h);
    } else {
      ctx.fillStyle = prop.kind === 'building' ? '#1f222b' : '#2f333e';
      ctx.fillRect(-w * 0.35, -h * 0.75, w * 0.7, h * 0.75);
    }
    ctx.restore();

    // Unlit / faint flat cool-grey glass pixel on outer lanterns (ZERO warm amber flickering halos!)
    if (prop.kind === 'lantern') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.fillRect(Math.round(pos.x - 1), Math.round(pos.y + spec.yOff - h * 0.81 - 1), 3, 3);
    }
  }

  ctx.restore();
}

/**
 * Draws a crisp, unmistakable perimeter border around the exact playable battlefield edge:
 * - Stepped dark-stone curb lip along the front-facing outer edges
 * - Thin muted bone/gold/slate tactical boundary line honoring every edge tile's exact elevation
 */
function drawPlayablePerimeterBorder(
  ctx: CanvasRenderingContext2D,
  map: TacticalMap,
): void {
  const tw = getConfig('isoTileWidth');
  const th = getConfig('isoTileHeight');
  const eh = getConfig('isoElevationPx');
  const wTiles = map.width;
  const hTiles = map.height;

  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  // 1. Stepped dark-stone curb on the two front-exposed edges (my = hTiles - 1 and mx = wTiles - 1)
  const curbDepth = 10;
  for (let mx = 0; mx < wTiles; mx++) {
    const elev = getElevationAtMacro(map, mx, hTiles - 1);
    const pos = gridToIso(mx, hTiles - 1, elev);
    const faceH = elev * eh + curbDepth;
    ctx.fillStyle = '#242731';
    ctx.beginPath();
    ctx.moveTo(pos.x - tw * 0.5, pos.y);
    ctx.lineTo(pos.x, pos.y + th * 0.5);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + faceH);
    ctx.lineTo(pos.x - tw * 0.5, pos.y + faceH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#121319';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Subtle lighter stone bevel strip right under the top edge
    ctx.strokeStyle = 'rgba(130, 140, 158, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pos.x - tw * 0.5, pos.y + 3);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + 3);
    ctx.stroke();
  }
  for (let my = 0; my < hTiles; my++) {
    const elev = getElevationAtMacro(map, wTiles - 1, my);
    const pos = gridToIso(wTiles - 1, my, elev);
    const faceH = elev * eh + curbDepth;
    ctx.fillStyle = '#1d2029';
    ctx.beginPath();
    ctx.moveTo(pos.x + tw * 0.5, pos.y);
    ctx.lineTo(pos.x, pos.y + th * 0.5);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + faceH);
    ctx.lineTo(pos.x + tw * 0.5, pos.y + faceH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#121319';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110, 120, 138, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pos.x + tw * 0.5, pos.y + 3);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + 3);
    ctx.stroke();
  }

  // 2. Crisp tactical boundary line along all 4 playable edges honoring each edge tile's elevation
  const traceEdgeSegments = () => {
    ctx.beginPath();
    // North-West edge (my = 0)
    for (let mx = 0; mx < wTiles; mx++) {
      const e = getElevationAtMacro(map, mx, 0);
      const a = subCornerToIso(mx * SUB, 0, e);
      const b = subCornerToIso((mx + 1) * SUB, 0, e);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (mx > 0) {
        const prevE = getElevationAtMacro(map, mx - 1, 0);
        if (prevE !== e) {
          const prevB = subCornerToIso(mx * SUB, 0, prevE);
          ctx.moveTo(prevB.x, prevB.y);
          ctx.lineTo(a.x, a.y);
        }
      }
    }
    // South-East edge (my = hTiles - 1)
    for (let mx = 0; mx < wTiles; mx++) {
      const e = getElevationAtMacro(map, mx, hTiles - 1);
      const a = subCornerToIso(mx * SUB, hTiles * SUB, e);
      const b = subCornerToIso((mx + 1) * SUB, hTiles * SUB, e);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (mx > 0) {
        const prevE = getElevationAtMacro(map, mx - 1, hTiles - 1);
        if (prevE !== e) {
          const prevB = subCornerToIso(mx * SUB, hTiles * SUB, prevE);
          ctx.moveTo(prevB.x, prevB.y);
          ctx.lineTo(a.x, a.y);
        }
      }
    }
    // North-East edge (mx = 0)
    for (let my = 0; my < hTiles; my++) {
      const e = getElevationAtMacro(map, 0, my);
      const a = subCornerToIso(0, my * SUB, e);
      const b = subCornerToIso(0, (my + 1) * SUB, e);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (my > 0) {
        const prevE = getElevationAtMacro(map, 0, my - 1);
        if (prevE !== e) {
          const prevB = subCornerToIso(0, my * SUB, prevE);
          ctx.moveTo(prevB.x, prevB.y);
          ctx.lineTo(a.x, a.y);
        }
      }
    }
    // South-West edge (mx = wTiles - 1)
    for (let my = 0; my < hTiles; my++) {
      const e = getElevationAtMacro(map, wTiles - 1, my);
      const a = subCornerToIso(wTiles * SUB, my * SUB, e);
      const b = subCornerToIso(wTiles * SUB, (my + 1) * SUB, e);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (my > 0) {
        const prevE = getElevationAtMacro(map, wTiles - 1, my - 1);
        if (prevE !== e) {
          const prevB = subCornerToIso(wTiles * SUB, my * SUB, prevE);
          ctx.moveTo(prevB.x, prevB.y);
          ctx.lineTo(a.x, a.y);
        }
      }
    }
  };

  // Dark crisp outer stroke + thin muted bone/gold tactical inner boundary line
  traceEdgeSegments();
  ctx.strokeStyle = 'rgba(10, 11, 16, 0.85)';
  ctx.lineWidth = 4.2;
  ctx.stroke();

  traceEdgeSegments();
  ctx.strokeStyle = 'rgba(206, 186, 138, 0.72)';
  ctx.lineWidth = 1.65;
  ctx.stroke();

  ctx.restore();
}

function drawTileBase(
  ctx: CanvasRenderingContext2D,
  state: BattleState,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  mx: number,
  my: number,
  time: number,
  isObjective: boolean,
  isEdge: boolean,
  visMacro: number, // 0 = hidden, 1 = partial, 2 = full
  expMacro: number, // 0 = unexplored, 1 = partial, 2 = full
  showFogOfWar: boolean,
  hasBuilding: boolean,
  hasSewerGrate: boolean,
): void {
  const elev = getElevationAtMacro(map, mx, my);
  const tw = getConfig('isoTileWidth');
  const th = getConfig('isoTileHeight');
  const eh = getConfig('isoElevationPx');
  const pos = gridToIso(mx, my, elev);
  const isAnyVisible = !showFogOfWar || visMacro > 0;

  // Draw cliff sides if elevated
  if (elev > 0) {
    const wallH = elev * eh;
    ctx.fillStyle = '#363c48';
    ctx.beginPath();
    ctx.moveTo(pos.x - tw * 0.5, pos.y);
    ctx.lineTo(pos.x, pos.y + th * 0.5);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + wallH);
    ctx.lineTo(pos.x - tw * 0.5, pos.y + wallH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = THEME.colors.inkOutline;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#2a2f3a';
    ctx.beginPath();
    ctx.moveTo(pos.x + tw * 0.5, pos.y);
    ctx.lineTo(pos.x, pos.y + th * 0.5);
    ctx.lineTo(pos.x, pos.y + th * 0.5 + wallH);
    ctx.lineTo(pos.x + tw * 0.5, pos.y + wallH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(18, 20, 28, 0.45)';
    ctx.lineWidth = 1;
    for (let tier = 1; tier < elev; tier++) {
      const ty = tier * eh;
      ctx.beginPath();
      ctx.moveTo(pos.x - tw * 0.5, pos.y + ty);
      ctx.lineTo(pos.x, pos.y + th * 0.5 + ty);
      ctx.lineTo(pos.x + tw * 0.5, pos.y + ty);
      ctx.stroke();
    }
  }

  const checker = (mx + my) % 2 === 0;

  if (hasBuilding) {
    drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
    ctx.fillStyle = '#242934';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 20, 28, 0.72)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (hasSewerGrate) {
    const grateImg = assets['env_sewer_grate'];
    const grateW = getConfig('asset_env_sewer_grate_width') as number;
    const grateAr = getConfig('asset_env_sewer_grate_aspectRatio') as number;
    const {drawW, drawH} = computeAspectByWidth(grateImg, grateAr, grateW);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawAsset(
      ctx,
      grateImg,
      pos.x - drawW * 0.5,
      pos.y - drawW * 0.25,
      drawW,
      drawH,
      (fctx) => {
        drawIsoDiamond(fctx, pos.x, pos.y, tw, th);
        fctx.fillStyle = '#484f5c';
        fctx.fill();
        fctx.fillStyle = '#14191e';
        fctx.fillRect(pos.x - 14, pos.y - 7, 28, 14);
      },
    );
    ctx.restore();

    // Clean 2x2 macro grid outline over walkable sewer grate tile (no 1x1 inner grid lines)
    drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
    ctx.strokeStyle = isAnyVisible ? 'rgba(16, 20, 30, 0.52)' : 'rgba(16, 20, 30, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    const floorImg = assets['new_asset_1797531091485'];
    const floorW = getConfig('asset_new_asset_1797531091485_width') as number;
    const floorAr = getConfig('asset_new_asset_1797531091485_aspectRatio') as number;
    const {drawW, drawH} = computeAspectByWidth(floorImg, floorAr, floorW);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawAsset(
      ctx,
      floorImg,
      pos.x - drawW * 0.5,
      pos.y - drawW * 0.25,
      drawW,
      drawH,
      (fctx) => {
        let fallbackFill = checker ? '#59606c' : '#525864';
        if (elev === 1) fallbackFill = checker ? '#676e7b' : '#606773';
        if (elev >= 2) fallbackFill = checker ? '#757c8a' : '#6d7482';
        drawIsoDiamond(fctx, pos.x, pos.y, tw, th);
        fctx.fillStyle = fallbackFill;
        fctx.fill();
      },
    );
    ctx.restore();

    if (elev >= 2) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = 'rgba(225, 236, 255, 0.13)';
      ctx.fill();
    } else if (elev === 1) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = 'rgba(218, 230, 248, 0.065)';
      ctx.fill();
    } else if (!checker) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
      ctx.fillStyle = 'rgba(10, 12, 20, 0.06)';
      ctx.fill();
    }

    // Crisp, subtle 2x2 macro grid outline on uncovered floor tiles (1 tile = 2x2 sub-squares = 1 character space)
    if (isAnyVisible) {
      drawIsoDiamond(ctx, pos.x, pos.y, tw - 1.5, th - 0.75);
      ctx.strokeStyle = 'rgba(212, 224, 242, 0.13)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    drawIsoDiamond(ctx, pos.x, pos.y, tw, th);
    ctx.strokeStyle = isAnyVisible ? 'rgba(14, 18, 28, 0.56)' : 'rgba(14, 18, 28, 0.35)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  // Stairs steps stencil
  if (map.stairs[my]?.[mx]) {
    const upGx =
      getElevationAtMacro(map, mx + 1, my) > elev ||
      getElevationAtMacro(map, mx - 1, my) > elev;
    drawIsoDiamond(ctx, pos.x, pos.y, tw - 4, th - 2);
    ctx.fillStyle = 'rgba(138, 130, 114, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 26, 34, 0.72)';
    ctx.lineWidth = 1.4;
    for (let s = -1; s <= 1; s++) {
      const off = s * 0.24;
      if (upGx) {
        const cx = pos.x + off * (tw * 0.5);
        const cy = pos.y + off * (th * 0.5);
        ctx.beginPath();
        ctx.moveTo(cx - tw * 0.22, cy + th * 0.22);
        ctx.lineTo(cx + tw * 0.22, cy - th * 0.22);
        ctx.stroke();
      } else {
        const cx = pos.x - off * (tw * 0.5);
        const cy = pos.y + off * (th * 0.5);
        ctx.beginPath();
        ctx.moveTo(cx - tw * 0.22, cy - th * 0.22);
        ctx.lineTo(cx + tw * 0.22, cy + th * 0.22);
        ctx.stroke();
      }
    }
  }

  // Shimmering rain puddle
  if (map.puddles[my]?.[mx] && !hasBuilding && !hasSewerGrate && isAnyVisible) {
    const shimmer = 0.22 + Math.sin(time * 2.4 + mx * 1.7 + my) * 0.08;
    ctx.fillStyle = `rgba(125, 162, 195, ${shimmer})`;
    ctx.beginPath();
    ctx.ellipse(pos.x + 2, pos.y + 1, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Objective zone ground stencil
  if (isObjective) {
    const pulse = (isAnyVisible ? 0.24 : 0.1) + Math.sin(time * 3.0) * (isAnyVisible ? 0.08 : 0.03);
    drawIsoDiamond(ctx, pos.x, pos.y, tw - 6, th - 3);
    ctx.fillStyle = `rgba(230, 184, 76, ${pulse})`;
    ctx.fill();
    ctx.strokeStyle = isAnyVisible ? 'rgba(230, 184, 76, 0.78)' : 'rgba(230, 184, 76, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Subtle retreat edge indicator on perimeter tiles
  if (isEdge) {
    drawIsoDiamond(ctx, pos.x, pos.y, tw - 4, th - 2);
    ctx.strokeStyle = isAnyVisible ? 'rgba(148, 163, 184, 0.24)' : 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Sub-square-precision Fog of War shroud (ultra-fast macro pass + crisp 16-sub-square edge tiles!)
  if (showFogOfWar && visMacro < 2) {
    if (visMacro === 0) {
      const fogAlpha = expMacro > 0 ? 0.52 : 0.74;
      drawIsoDiamond(ctx, pos.x, pos.y, tw + 0.5, th + 0.5);
      ctx.fillStyle = `rgba(8, 10, 17, ${fogAlpha})`;
      ctx.fill();
      const lipH =
        elev > 0
          ? elev * eh
          : !hasBuilding && (mx === map.width - 1 || my === map.height - 1)
          ? 8
          : 0;
      if (lipH > 0) {
        ctx.fillStyle = `rgba(6, 8, 14, ${fogAlpha * 0.9})`;
        ctx.beginPath();
        ctx.moveTo(pos.x - tw * 0.5, pos.y);
        ctx.lineTo(pos.x, pos.y + th * 0.5);
        ctx.lineTo(pos.x + tw * 0.5, pos.y);
        ctx.lineTo(pos.x + tw * 0.5, pos.y + lipH);
        ctx.lineTo(pos.x, pos.y + th * 0.5 + lipH);
        ctx.lineTo(pos.x - tw * 0.5, pos.y + lipH);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Partial visibility frontier macro tile: shade ONLY individual unseen sub-squares!
      const subW = map.subWidth;
      const baseSx = mx * SUB;
      const baseSy = my * SUB;
      for (let dy = 0; dy < SUB; dy++) {
        const sy = baseSy + dy;
        const row = sy * subW;
        for (let dx = 0; dx < SUB; dx++) {
          const sx = baseSx + dx;
          const idx = row + sx;
          if (state.visibleSubs[idx] !== 0) continue;
          const fogAlpha = state.exploredSubs[idx] !== 0 ? 0.5 : 0.72;
          traceSubRectDiamond(ctx, sx, sy, 1, 1, elev, -0.02);
          ctx.fillStyle = `rgba(8, 10, 17, ${fogAlpha})`;
          ctx.fill();
        }
      }
    }
  }
}

interface OccluderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  depth: number;
  padX: number;
  padY: number;
}

interface FloorCutawayDiamond {
  cx: number;
  cy: number;
}

const BUILDING_CUTAWAY_STRENGTH = 0.76; // Tier 2 (occupied/feature): leaves building at ~0.24 opacity
const BUILDING_FLOOR_CUTAWAY_STRENGTH = BUILDING_CUTAWAY_STRENGTH * 0.5; // Tier 1 (empty traversable floor): 0.38 transparency -> ~0.62 opacity (half as transparent)
const BUILDING_SCRATCH_SCALE = 2; // 2x world resolution preserves crisp pixel art when zoomed in

let buildingScratchCanvas: HTMLCanvasElement | null = null;
let buildingScratchCtx: CanvasRenderingContext2D | null = null;
let buildingMaskCanvas: HTMLCanvasElement | null = null;
let buildingMaskCtx: CanvasRenderingContext2D | null = null;

function ensureBuildingCutawayBuffers(
  minW: number,
  minH: number,
): {
  scratch: HTMLCanvasElement;
  sctx: CanvasRenderingContext2D;
  mask: HTMLCanvasElement;
  mctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const needW = Math.max(256, Math.ceil(minW));
  const needH = Math.max(320, Math.ceil(minH));

  if (!buildingScratchCanvas) {
    buildingScratchCanvas = document.createElement('canvas');
    buildingScratchCanvas.width = needW;
    buildingScratchCanvas.height = needH;
    buildingScratchCtx = buildingScratchCanvas.getContext('2d');
  } else if (
    buildingScratchCanvas.width < needW ||
    buildingScratchCanvas.height < needH
  ) {
    buildingScratchCanvas.width = Math.max(buildingScratchCanvas.width, needW);
    buildingScratchCanvas.height = Math.max(buildingScratchCanvas.height, needH);
  }

  if (!buildingMaskCanvas) {
    buildingMaskCanvas = document.createElement('canvas');
    buildingMaskCanvas.width = needW;
    buildingMaskCanvas.height = needH;
    buildingMaskCtx = buildingMaskCanvas.getContext('2d');
  } else if (
    buildingMaskCanvas.width < needW ||
    buildingMaskCanvas.height < needH
  ) {
    buildingMaskCanvas.width = Math.max(buildingMaskCanvas.width, needW);
    buildingMaskCanvas.height = Math.max(buildingMaskCanvas.height, needH);
  }

  if (!buildingScratchCtx || !buildingMaskCtx) return null;
  return {
    scratch: buildingScratchCanvas,
    sctx: buildingScratchCtx,
    mask: buildingMaskCanvas,
    mctx: buildingMaskCtx,
  };
}

function boxesOverlap(
  a: {minX: number; maxX: number; minY: number; maxY: number},
  b: {minX: number; maxX: number; minY: number; maxY: number},
): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY
  );
}

/**
 * Renders a Gothic Building with two-tier localized cutaway transparency:
 * - Unoccluded regions (over own footprint, adjacent buildings, or void): 100% opaque (alpha 1.0)
 * - Tier 1 (empty traversable macro floor tiles behind building): 38% transparent (~0.62 opacity) via a single unified polygon path
 * - Tier 2 (visible characters, auxiliaries, props, corpses, hazards, hovered previews behind building): 76% transparent (~0.24 opacity)
 * Uses `source-out` mask composition so Tier 1 and Tier 2 NEVER double-subtract or stack alpha unpredictably.
 */
function drawBuildingWithLocalizedCutaway(
  ctx: CanvasRenderingContext2D,
  prop: MapProp,
  pos: {x: number; y: number},
  spec: PropRenderMetrics,
  assets: Record<string, HTMLImageElement | null>,
  baseFogAlpha: number,
  occludedBehind: OccluderBox[],
  occludedFloorTiles: FloorCutawayDiamond[],
): void {
  const hasTier2 = occludedBehind.length > 0;
  const hasTier1 = occludedFloorTiles.length > 0;
  const w = spec.drawW;
  const h = spec.drawH;
  const bLeft = pos.x - spec.anchorX * w;
  const bTop = pos.y + spec.yOff - h;
  const scale = BUILDING_SCRATCH_SCALE;
  const pw = Math.ceil(w * scale) + 2;
  const ph = Math.ceil(h * scale) + 2;

  const buffers = ensureBuildingCutawayBuffers(pw, ph);
  if (!buffers) {
    // Graceful fallback if offscreen canvas unavailable
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha =
      baseFogAlpha *
      (1 -
        (hasTier2
          ? BUILDING_CUTAWAY_STRENGTH * 0.5
          : BUILDING_FLOOR_CUTAWAY_STRENGTH * 0.5));
    ctx.translate(pos.x, pos.y + spec.yOff);
    if (prop.flipped) ctx.scale(-1, 1);
    drawAsset(ctx, assets[spec.assetKey], -spec.anchorX * w, -h, w, h, (fctx) => {
      fctx.fillStyle = '#2c3340';
      fctx.fillRect(-w * 0.35, -h * 0.75, w * 0.7, h * 0.75);
    });
    ctx.restore();
    return;
  }

  const {scratch, sctx, mask, mctx} = buffers;

  // 1. Draw crisp full-opacity building sprite onto reusable scratch canvas
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, pw, ph);
  sctx.save();
  sctx.scale(scale, scale);
  sctx.imageSmoothingEnabled = false;
  sctx.globalCompositeOperation = 'source-over';
  sctx.globalAlpha = 1;
  sctx.translate(spec.anchorX * w, h);
  if (prop.flipped) {
    sctx.scale(-1, 1);
  }
  drawAsset(sctx, assets[spec.assetKey], -spec.anchorX * w, -h, w, h, (fctx) => {
    fctx.fillStyle = '#2c3340';
    fctx.fillRect(-w * 0.35, -h * 0.75, w * 0.7, h * 0.75);
  });
  sctx.restore();

  // 2. Tier 2 — Unified feathered elliptical mask over entities/props/corpses/hazards/previews (~76% transparent -> ~0.24 opacity)
  if (hasTier2) {
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, pw, ph);
    mctx.globalCompositeOperation = 'source-over';
    mctx.globalAlpha = 1;

    for (let i = 0; i < occludedBehind.length; i++) {
      const item = occludedBehind[i];
      const localCx = ((item.minX + item.maxX) * 0.5 - bLeft) * scale;
      const localCy = ((item.minY + item.maxY) * 0.5 - bTop) * scale;
      const rx = Math.max(
        14,
        ((item.maxX - item.minX) * 0.5 + item.padX) * scale,
      );
      const ry = Math.max(
        14,
        ((item.maxY - item.minY) * 0.5 + item.padY) * scale,
      );
      if (
        !Number.isFinite(localCx) ||
        !Number.isFinite(localCy) ||
        !Number.isFinite(rx) ||
        !Number.isFinite(ry)
      ) {
        continue;
      }
      mctx.save();
      mctx.translate(localCx, localCy);
      mctx.scale(rx, ry);
      const grad = mctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.62, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      mctx.fillStyle = grad;
      mctx.beginPath();
      mctx.arc(0, 0, 1, 0, Math.PI * 2);
      mctx.fill();
      mctx.restore();
    }

    sctx.save();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'destination-out';
    sctx.globalAlpha = BUILDING_CUTAWAY_STRENGTH;
    sctx.drawImage(mask, 0, 0, pw, ph, 0, 0, pw, ph);
    sctx.restore();
  }

  // 3. Tier 1 — Single unified path for occluded walkable macro floor tiles (~38% transparent -> ~0.62 opacity)
  if (hasTier1) {
    const tw = getConfig('isoTileWidth');
    const th = getConfig('isoTileHeight');
    // Slight sub-pixel expansion avoids antialias seams between adjacent floor tiles;
    // single beginPath()+fill() guarantees uniform opacity with zero overlapping double-subtraction.
    const shw = (tw * 0.5 + 0.45) * scale;
    const shh = (th * 0.5 + 0.25) * scale;

    const traceUnifiedFloorPath = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.beginPath();
      for (let i = 0; i < occludedFloorTiles.length; i++) {
        const ft = occludedFloorTiles[i];
        const lx = (ft.cx - bLeft) * scale;
        const ly = (ft.cy - bTop) * scale;
        if (!Number.isFinite(lx) || !Number.isFinite(ly)) continue;
        targetCtx.moveTo(lx, ly - shh);
        targetCtx.lineTo(lx + shw, ly);
        targetCtx.lineTo(lx, ly + shh);
        targetCtx.lineTo(lx - shw, ly);
        targetCtx.closePath();
      }
    };

    if (!hasTier2) {
      // Fast path when only empty walkable floor tiles lie behind this building
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'destination-out';
      sctx.globalAlpha = BUILDING_FLOOR_CUTAWAY_STRENGTH;
      sctx.fillStyle = '#000000';
      traceUnifiedFloorPath(sctx);
      sctx.fill();
      sctx.restore();
    } else {
      // Exact two-tier non-stacking composition:
      // `mask` holds T2 in [0..1]; `source-out` writes F * (1 - T2) into `mask` so Tier 2 cores
      // (T2=1) stay cleanly at 0.24 opacity while empty floor tiles (T2=0, F=1) fade to 0.62 opacity.
      mctx.save();
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.beginPath();
      mctx.rect(0, 0, pw, ph);
      mctx.clip();
      mctx.globalCompositeOperation = 'source-out';
      mctx.globalAlpha = 1;
      mctx.fillStyle = '#000000';
      traceUnifiedFloorPath(mctx);
      mctx.fill();
      mctx.restore();

      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'destination-out';
      sctx.globalAlpha = BUILDING_FLOOR_CUTAWAY_STRENGTH;
      sctx.drawImage(mask, 0, 0, pw, ph, 0, 0, pw, ph);
      sctx.restore();
    }
  }

  // 4. Blit masked building crisply onto main world canvas
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (baseFogAlpha < 0.999) {
    ctx.globalAlpha = baseFogAlpha;
  }
  ctx.drawImage(scratch, 0, 0, w * scale, h * scale, bLeft, bTop, w, h);
  ctx.restore();
}

interface PropRenderMetrics {
  assetKey: string;
  drawW: number;
  drawH: number;
  anchorX: number;
  yOff: number;
}

function getPropRenderMetrics(
  prop: MapProp,
  assets: Record<string, HTMLImageElement | null>,
): PropRenderMetrics {
  if (prop.kind === 'building') {
    const isAlt = prop.buildingVariant === 'alt_guildhall';
    const assetKey = isAlt
      ? 'new_asset_1797531021177'
      : 'new_asset_1797530757633';
    const targetW = getConfig(
      isAlt
        ? 'asset_new_asset_1797531021177_width'
        : 'asset_new_asset_1797530757633_width',
    ) as number;
    const fallbackAr = getConfig(
      isAlt
        ? 'asset_new_asset_1797531021177_aspectRatio'
        : 'asset_new_asset_1797530757633_aspectRatio',
    ) as number;
    const {drawW, drawH} = computeAspectByWidth(assets[assetKey], fallbackAr, targetW);
    return {
      assetKey,
      drawW,
      drawH,
      anchorX: 0.5,
      yOff: isAlt ? 17 : 21,
    };
  }

  switch (prop.kind) {
    case 'low_wall': {
      const assetKey = 'env_low_stone_wall';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_env_low_stone_wall_aspectRatio') as number,
        getConfig('asset_env_low_stone_wall_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.53, yOff: 13};
    }
    case 'railing': {
      const assetKey = 'env_iron_railing';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_env_iron_railing_aspectRatio') as number,
        getConfig('asset_env_iron_railing_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.52, yOff: 13};
    }
    case 'crate': {
      const assetKey = 'new_asset_1797530599798';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_new_asset_1797530599798_aspectRatio') as number,
        getConfig('asset_new_asset_1797530599798_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 12};
    }
    case 'crates': {
      const assetKey = 'env_crates_barrels';
      const {drawW, drawH} = computeAspectPreservingSize(
        assets[assetKey],
        getConfig('asset_env_crates_barrels_aspectRatio') as number,
        getConfig('asset_env_crates_barrels_height') as number,
        48,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 11};
    }
    case 'statue': {
      const assetKey = 'env_stone_statue';
      const {drawW, drawH} = computeAspectPreservingSize(
        assets[assetKey],
        getConfig('asset_env_stone_statue_aspectRatio') as number,
        getConfig('asset_env_stone_statue_height') as number,
        52,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 11};
    }
    case 'lantern': {
      const assetKey = 'env_street_lantern';
      const {drawW, drawH} = computeAspectPreservingSize(
        assets[assetKey],
        getConfig('asset_env_street_lantern_aspectRatio') as number,
        getConfig('asset_env_street_lantern_height') as number,
        30,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 6};
    }
    case 'sewer_grate':
    default: {
      const assetKey = 'env_sewer_grate';
      const {drawW, drawH} = computeAspectByWidth(
        assets[assetKey],
        getConfig('asset_env_sewer_grate_aspectRatio') as number,
        getConfig('asset_env_sewer_grate_width') as number,
      );
      return {assetKey, drawW, drawH, anchorX: 0.5, yOff: 21};
    }
  }
}

function drawSewerGrateVfx(
  ctx: CanvasRenderingContext2D,
  prop: MapProp,
  map: TacticalMap,
  time: number,
  isVisible: boolean,
): void {
  if (!isVisible) return;
  const elev = getFootprintElev(map, prop.sx, prop.sy, prop.sw, prop.sh);
  const pos = footprintCenterToIso(prop.sx, prop.sy, prop.sw, prop.sh, elev);
  const pulse = 0.55 + Math.sin(time * 2.5 + prop.sx * 0.4 + prop.sy * 0.25) * 0.28;

  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.scale(1, 0.54);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
  grad.addColorStop(0, `rgba(94, 224, 122, ${0.42 * pulse})`);
  grad.addColorStop(0.55, `rgba(94, 224, 122, ${0.16 * pulse})`);
  grad.addColorStop(1, 'rgba(94, 224, 122, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < 3; i++) {
    const cyc = (time * 0.42 + i * 0.33 + prop.sx * 0.05) % 1;
    const wy = pos.y + 1 - cyc * 24;
    const wx = pos.x + Math.sin(cyc * 5.2 + i * 2.1 + prop.sy * 0.25) * 7;
    ctx.fillStyle = `rgba(94, 224, 122, ${(1 - cyc) * 0.34})`;
    ctx.beginPath();
    ctx.arc(wx, wy, Math.max(0, 2.5 + cyc * 4.5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: MapProp,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  time: number,
  isVisible = true,
  isExplored = true,
  occludedBehind?: OccluderBox[],
  occludedFloorTiles?: FloorCutawayDiamond[],
): void {
  const elev = getFootprintElev(map, prop.sx, prop.sy, prop.sw, prop.sh);
  const pos = footprintCenterToIso(prop.sx, prop.sy, prop.sw, prop.sh, elev);

  const spec = getPropRenderMetrics(prop, assets);
  const w = spec.drawW;
  const h = spec.drawH;
  const baseFogAlpha = isVisible ? 1 : isExplored ? 0.42 : 0.24;

  if (
    prop.kind === 'building' &&
    ((occludedBehind && occludedBehind.length > 0) ||
      (occludedFloorTiles && occludedFloorTiles.length > 0))
  ) {
    drawBuildingWithLocalizedCutaway(
      ctx,
      prop,
      pos,
      spec,
      assets,
      baseFogAlpha,
      occludedBehind ?? [],
      occludedFloorTiles ?? [],
    );
    return;
  }

  if (prop.kind === 'low_wall' || prop.kind === 'railing') {
    ctx.save();
    ctx.translate(pos.x, pos.y + 3);
    ctx.rotate(prop.flipped ? 0.46 : -0.46);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(12, w * 0.44), 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (prop.kind === 'lantern') {
    if (isVisible) {
      const poolFlicker = 0.88 + Math.sin(time * 8.5 + prop.sx * 0.8) * 0.1;
      ctx.save();
      ctx.translate(pos.x, pos.y + 2);
      ctx.scale(1, 0.5);
      const poolGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
      poolGrad.addColorStop(0, `rgba(240, 164, 72, ${0.2 * poolFlicker})`);
      poolGrad.addColorStop(1, 'rgba(240, 164, 72, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(10, 12, 18, 0.38)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 2, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.kind !== 'sewer_grate' && prop.kind !== 'building') {
    const rx =
      prop.kind === 'crate'
        ? 20
        : prop.kind === 'crates'
        ? 15
        : prop.kind === 'statue'
        ? 19
        : Math.max(8, w * 0.34);
    const ry = Math.max(4, rx * 0.48);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.38)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (baseFogAlpha < 0.999) {
    ctx.globalAlpha = baseFogAlpha;
  }
  ctx.translate(pos.x, pos.y + spec.yOff);
  if (prop.flipped) {
    ctx.scale(-1, 1);
  }
  drawAsset(
    ctx,
    assets[spec.assetKey],
    -spec.anchorX * w,
    -h,
    w,
    h,
    (fctx) => {
      fctx.fillStyle = prop.kind === 'building' ? '#2c3340' : '#4d535e';
      fctx.fillRect(-w * 0.35, -h * 0.75, w * 0.7, h * 0.75);
    },
  );
  ctx.restore();

  if (!isVisible) return;

  if (prop.kind === 'lantern') {
    const flicker =
      0.86 +
      Math.sin(time * 8.5 + prop.sx * 0.8) * 0.09 +
      Math.sin(time * 14.3 + prop.sy * 0.25) * 0.05;
    const lx = pos.x;
    const ly = pos.y + spec.yOff - h * 0.81;
    const r = Math.max(10, 42 * flicker);
    const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
    grad.addColorStop(0, `rgba(255, 210, 125, ${0.52 * flicker})`);
    grad.addColorStop(0.35, `rgba(240, 164, 72, ${0.26 * flicker})`);
    grad.addColorStop(1, 'rgba(240, 164, 72, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAuxiliary(
  ctx: CanvasRenderingContext2D,
  aux: BattleAuxiliary,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  time: number,
  isSelected = false,
  multiplayerPlayerIds?: {player1Id: string; player2Id: string},
): void {
  const def = AUXILIARY_DEFS[aux.kind];
  const elev = getFootprintVisualElev(map, aux.renderSx, aux.renderSy, aux.sw, aux.sh);
  const pos = getAuxAnchorWorldPos(aux, map);
  const m = getAuxSpriteMetrics(aux, pos, assets);
  const playerColor = aux.team !== 'player' || !multiplayerPlayerIds
    ? THEME.colors.playerTeal
    : aux.controllerId === multiplayerPlayerIds.player1Id ? '#72e87d' : '#7db5ff';
  const playerDark = !multiplayerPlayerIds
    ? THEME.colors.playerTealDark
    : aux.controllerId === multiplayerPlayerIds.player1Id ? '#1f5425' : '#273d5e';

  if (aux.sw > SUB) {
    // 8x4 (32 sub-square) Makeshift Barricade footprint outline
    traceSubRectDiamond(ctx, aux.renderSx, aux.renderSy, aux.sw, aux.sh, elev, 0.15);
    ctx.fillStyle = aux.team === 'player' ? 'rgba(29, 110, 92, 0.28)' : 'rgba(122, 37, 28, 0.32)';
    ctx.fill();
    ctx.strokeStyle = isSelected
      ? '#ffffff'
      : aux.team === 'player'
      ? playerColor
      : THEME.colors.enemyCrimson;
    ctx.lineWidth = isSelected ? 2.5 : 1.8;
    ctx.stroke();
  } else {
    // Exact 4x4 (16 sub-square) auxiliary footprint diamond border
    traceSubRectDiamond(ctx, aux.renderSx, aux.renderSy, aux.sw, aux.sh, elev, 0.14);
    ctx.strokeStyle =
      aux.team === 'player'
        ? 'rgba(78, 227, 193, 0.36)'
        : 'rgba(232, 93, 74, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    if (isSelected) {
      const pulse = 0.6 + Math.sin(time * 5.2) * 0.28;
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 4, 34, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (
      aux.kind === 'death_idol' ||
      aux.kind === 'rite_twilight' ||
      aux.kind === 'filth_pool' ||
      aux.kind === 'phylactery' ||
      aux.kind === 'holy_symbol' ||
      aux.kind === 'armor_cart'
    ) {
      const auraColor =
        aux.kind === 'death_idol'
          ? 'rgba(94, 224, 122,'
          : aux.kind === 'phylactery'
          ? 'rgba(16, 185, 129,'
          : aux.kind === 'filth_pool'
          ? 'rgba(163, 230, 53,'
          : aux.kind === 'holy_symbol'
          ? 'rgba(250, 204, 21,'
          : aux.kind === 'armor_cart'
          ? 'rgba(230, 184, 76,'
          : 'rgba(167, 139, 250,';
      const pulse = 0.28 + Math.sin(time * 2.8 + aux.sx * 0.25) * 0.1;
      ctx.strokeStyle = `${auraColor} ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        pos.x,
        pos.y + 3,
        Math.max(0, 34 + Math.sin(time * 2.2) * 3),
        Math.max(0, 16.5 + Math.sin(time * 2.2) * 1.5),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    ctx.fillStyle = aux.team === 'player' ? playerDark : 'rgba(122, 37, 28, 0.42)';
    ctx.strokeStyle = aux.team === 'player' ? playerColor : THEME.colors.enemyCrimson;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, 28, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(8, 10, 16, 0.36)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 6, Math.max(12, Math.min(24, m.drawW * 0.34)), 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pos.x, pos.y + m.footOffsetY);
  if (m.flipped) ctx.scale(-1, 1);
  drawAsset(ctx, assets[def.assetKey], -m.anchorX * m.drawW, -m.drawH, m.drawW, m.drawH, (fctx) => {
    fctx.fillStyle = '#78716c';
    fctx.fillRect(-20, -40, 40, 40);
  });
  ctx.restore();
}

function drawAuxOverheadUI(
  ctx: CanvasRenderingContext2D,
  aux: BattleAuxiliary,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  multiplayerPlayerIds?: {player1Id: string; player2Id: string},
): void {
  const def = AUXILIARY_DEFS[aux.kind];
  const pos = getAuxAnchorWorldPos(aux, map);
  const m = getAuxSpriteMetrics(aux, pos, assets);

  if (def.indestructible) {
    const turnsLeft = 3 - (aux.turnCounter % 3);
    const label = `RAT ${turnsLeft}t`;
    ctx.font = 'bold 8px "Press Start 2P", "Silkscreen", monospace';
    const bw = Math.max(52, Math.ceil(ctx.measureText(label).width) + 10);
    const bx = Math.round(pos.x - bw * 0.5);
    const by = Math.round(m.barTopY - 4);
    drawGothicPixelBox(ctx, bx, by, bw, 14, {
      borderColor: aux.team === 'player' ? '#9e8042' : '#9c2a2c',
      rivets: false,
      cracks: false,
    });
    ctx.fillStyle = '#e3d9c3';
    ctx.textAlign = 'center';
    ctx.fillText(label, Math.round(pos.x), by + 10);
  } else {
    const barW = aux.sw > SUB ? 52 : 38;
    const barX = Math.round(pos.x - barW * 0.5);
    const barY = Math.round(m.barTopY);
    ctx.fillStyle = '#120a1f';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
    ctx.fillStyle = aux.team === 'player'
      ? !multiplayerPlayerIds ? THEME.colors.playerTeal : aux.controllerId === multiplayerPlayerIds.player1Id ? '#72e87d' : '#7db5ff'
      : THEME.colors.enemyCrimson;
    ctx.fillRect(barX, barY, Math.round(barW * Math.max(0, Math.min(1, aux.hp / Math.max(1, aux.maxHp)))), 5);

    if (def.cooldown && def.cooldown > 0) {
      const cd = Math.max(0, aux.cooldownRemaining ?? 0);
      const shortPrefix =
        aux.kind === 'holy_symbol'
          ? 'HOLY'
          : aux.kind === 'armor_cart'
          ? 'ARM'
          : aux.kind === 'ballista'
          ? 'BOLT'
          : 'CD';
      const label = cd > 0 ? `CD ${cd}t` : `${shortPrefix} RDY`;
      const textColor =
        cd > 0
          ? '#bfb398'
          : aux.kind === 'holy_symbol'
          ? '#dec072'
          : aux.kind === 'armor_cart'
          ? '#557db5'
          : '#bd3c3c';
      ctx.font = 'bold 7px "Press Start 2P", "Silkscreen", monospace';
      const bw = Math.max(46, Math.ceil(ctx.measureText(label).width) + 10);
      const bx = Math.round(pos.x - bw * 0.5);
      const by = Math.round(barY - 14);
      drawGothicPixelBox(ctx, bx, by, bw, 12, {
        borderColor: cd > 0 ? '#6e582b' : aux.team === 'player' ? '#c7a75e' : '#9c2a2c',
        rivets: false,
        cracks: false,
      });
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.fillText(label, Math.round(pos.x), by + 8.5);
    }
  }
}

function drawUnitToken(
  ctx: CanvasRenderingContext2D,
  unit: BattleUnit,
  isActive: boolean,
  isInspected: boolean,
  isEngagedWithActive: boolean,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  time: number,
  multiplayerPlayerIds?: {player1Id: string; player2Id: string},
): void {
  const elev = getFootprintVisualElev(map, unit.renderSx, unit.renderSy, unit.sw, unit.sh);
  const pos = getUnitWorldPos(unit, map);
  const def = UNIT_DEFS[unit.kind];
  const m = getUnitSpriteMetrics(unit, pos, assets);

  const isPlayer = unit.team === 'player';
  const isPlayerOne = multiplayerPlayerIds && unit.controllerId === multiplayerPlayerIds.player1Id;
  const playerColor = !multiplayerPlayerIds ? THEME.colors.playerTeal : isPlayerOne ? '#72e87d' : '#7db5ff';
  const playerDark = !multiplayerPlayerIds ? THEME.colors.playerTealDark : isPlayerOne ? '#1f5425' : '#273d5e';
  const playerFootprint = !multiplayerPlayerIds
    ? 'rgba(78, 227, 193, 0.34)'
    : isPlayerOne ? 'rgba(114, 232, 125, 0.38)' : 'rgba(125, 181, 255, 0.38)';
  const playerFootprintActive = !multiplayerPlayerIds
    ? 'rgba(78, 227, 193, 0.85)'
    : isPlayerOne ? 'rgba(114, 232, 125, 0.88)' : 'rgba(125, 181, 255, 0.88)';
  const isLarge = unit.tier === 'monster' || Boolean(unit.isBoss);
  const ringColor = isPlayer ? playerColor : THEME.colors.enemyCrimson;
  const baseRx = isLarge ? 29 : 24;
  const baseRy = isLarge ? 13.5 : 11.5;

  // Exact 4x4 (16 sub-square) footprint border underneath every combatant (stronger when active/engaged)
  traceSubRectDiamond(ctx, unit.renderSx, unit.renderSy, unit.sw, unit.sh, elev, 0.08);
  ctx.fillStyle = isActive
    ? isPlayer
      ? (multiplayerPlayerIds ? isPlayerOne ? 'rgba(114, 232, 125, 0.18)' : 'rgba(125, 181, 255, 0.18)' : 'rgba(78, 227, 193, 0.16)')
      : 'rgba(232, 93, 74, 0.18)'
    : 'rgba(0, 0, 0, 0)';
  if (isActive) ctx.fill();
  ctx.strokeStyle = isEngagedWithActive
    ? 'rgba(240, 164, 72, 0.85)'
    : isActive
    ? isPlayer
      ? playerFootprintActive
      : 'rgba(232, 93, 74, 0.85)'
    : isPlayer
    ? playerFootprint
    : 'rgba(232, 93, 74, 0.34)';
  ctx.lineWidth = isActive || isEngagedWithActive ? 1.8 : 1.1;
  ctx.stroke();

  if (isActive) {
    const pulse = 0.68 + Math.sin(time * 5.2) * 0.24;
    const activeRingRx = baseRx + 6;
    const activeRingRy = baseRy + 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(10, 12, 18, 0.58)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, activeRingRx, activeRingRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, activeRingRx, activeRingRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Distinct Faction Base Shape (Ellipse for Ally, Diamond for Rival)
  ctx.fillStyle = isPlayer ? `${playerDark}cc` : 'rgba(122, 37, 28, 0.58)';
  ctx.strokeStyle = isEngagedWithActive ? THEME.colors.lanternAmber : isInspected ? '#ffffff' : ringColor;
  ctx.lineWidth = isActive || isInspected ? 2.6 : 1.8;

  if (isPlayer) {
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, baseRx, baseRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const dRx = baseRx + 2;
    const dRy = baseRy + 1.5;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y + 4 - dRy);
    ctx.lineTo(pos.x + dRx, pos.y + 4);
    ctx.lineTo(pos.x, pos.y + 4 + dRy);
    ctx.lineTo(pos.x - dRx, pos.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (unit.enragedTurns > 0) {
    const p = 0.5 + Math.sin(time * 7) * 0.3;
    ctx.strokeStyle = `rgba(244, 63, 94, ${p})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, baseRx + 5, baseRy + 2.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (unit.icyGraspTurns > 0) {
    const p = 0.55 + Math.sin(time * 5.2) * 0.25;
    ctx.strokeStyle = `rgba(52, 211, 153, ${p})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, baseRx + 6, baseRy + 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Rally golden ward glow
  if (unit.rallyActive) {
    const p = 0.55 + Math.sin(time * 4.5) * 0.25;
    ctx.strokeStyle = `rgba(250, 204, 21, ${p})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, baseRx + 7, baseRy + 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Mark Target crimson reticle ring around feet
  if (unit.markedTurns > 0) {
    const p = 0.72 + Math.sin(time * 6.0) * 0.22;
    ctx.strokeStyle = `rgba(239, 68, 68, ${p})`;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, baseRx + 6, baseRy + 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = 'rgba(8, 10, 16, 0.42)';
  ctx.beginPath();
  ctx.ellipse(
    pos.x,
    pos.y + 7,
    Math.max(10, Math.min(baseRx - 3, m.drawW * 0.32)),
    Math.max(4, baseRy * 0.48),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pos.x, pos.y + m.footOffsetY);
  if (m.flipped) ctx.scale(-1, 1);
  if (unit.hitFlashTimer > 0) {
    ctx.globalAlpha = 0.65;
  }
  drawAsset(ctx, assets[def.assetKey], -m.anchorX * m.drawW, -m.drawH, m.drawW, m.drawH, (fctx) => {
    fctx.fillStyle = ringColor;
    fctx.fillRect(-16, -46, 32, 46);
  });
  ctx.restore();

  if (unit.hitFlashTimer > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(m.centerX, m.centerY, Math.max(0, Math.min(22, m.drawH * 0.28)), 0, Math.PI * 2);
    ctx.fill();
  }

  // Overwatch ready reticle / eye indicator beside head
  if (unit.overwatchActive) {
    const rx = pos.x;
    const ry = m.minY - 18 + Math.sin(time * 4.5) * 1.5;
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - 10, ry);
    ctx.lineTo(rx + 10, ry);
    ctx.moveTo(rx, ry - 10);
    ctx.lineTo(rx, ry + 10);
    ctx.stroke();
    ctx.restore();
  }
}

function drawUnitOverheadUI(
  ctx: CanvasRenderingContext2D,
  unit: BattleUnit,
  map: TacticalMap,
  assets: Record<string, HTMLImageElement | null>,
  multiplayerPlayerIds?: {player1Id: string; player2Id: string},
): void {
  const pos = getUnitWorldPos(unit, map);
  const def = UNIT_DEFS[unit.kind];
  const m = getUnitSpriteMetrics(unit, pos, assets);
  const isPlayer = unit.team === 'player';
  const isLarge = unit.tier === 'monster' || Boolean(unit.isBoss);

  const hasSpells =
    unit.maxMana > 0 &&
    def.abilities.some(
      (abId) => ABILITY_DEFS[abId].isSpell && (unit.abilityRanks[abId] ?? 0) > 0,
    );
  const barW = unit.isBoss ? 54 : isLarge ? 48 : 42;
  const barX = pos.x - barW * 0.5;
  const barY = m.barTopY;
  const backingH = hasSpells ? 10 : 7;

  ctx.fillStyle = 'rgba(12, 14, 20, 0.92)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, backingH);
  const hpRatio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
  ctx.fillStyle = isPlayer
    ? !multiplayerPlayerIds ? THEME.colors.playerTeal : unit.controllerId === multiplayerPlayerIds.player1Id ? '#72e87d' : '#7db5ff'
    : THEME.colors.enemyCrimson;
  ctx.fillRect(barX, barY, barW * hpRatio, 5);

  if (hasSpells) {
    const mpRatio = Math.max(0, Math.min(1, unit.mana / Math.max(1, unit.maxMana)));
    ctx.fillStyle = '#312e81';
    ctx.fillRect(barX, barY + 6, barW, 2);
    ctx.fillStyle = '#818cf8';
    ctx.fillRect(barX, barY + 6, barW * mpRatio, 2);
  }

  let headerOffsetY = 5;
  if (unit.isBoss) {
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.fillText('BOSS', pos.x, barY - 4);
    headerOffsetY = 14;
  }

  for (let a = 0; a < unit.armor; a++) {
    ctx.fillStyle = '#93c5fd';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(barX + barW + 6 + a * 7, barY + 2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  let badgeX = barX;
  const badgeY = barY - headerOffsetY;
  const badges: Array<{t: string; c: string}> = [];
  if (unit.enragedTurns > 0) badges.push({t: 'RAGE', c: '#f43f5e'});
  if (unit.ratEnrageStacks.length > 0) badges.push({t: `ENR${unit.ratEnrageStacks.length}`, c: '#f43f5e'});
  if (unit.plaguedTurns > 0) badges.push({t: 'PLAG', c: '#a3e635'});
  if (unit.diseasedTurns > 0) badges.push({t: 'DIS', c: '#bef264'});
  if (unit.sewerRotTurns > 0) badges.push({t: 'ROT', c: '#84cc16'});
  if (unit.frenzyActive) badges.push({t: 'FRNZ', c: '#facc15'});
  if (unit.concealedTurns > 0) badges.push({t: 'CONC', c: '#cbd5e1'});
  if (unit.regenTurns > 0) badges.push({t: 'REGN', c: '#4ade80'});
  if (unit.guardingAllyId) badges.push({t: 'GRD', c: '#38bdf8'});
  if (unit.lifeBaneTurns > 0) badges.push({t: 'BANE', c: '#a78bfa'});
  if (unit.deathsGraspTurns > 0) badges.push({t: 'GRASP', c: '#c084fc'});
  if (unit.icyGraspTurns > 0) badges.push({t: `ICY${unit.icyGraspTurns}`, c: '#6ee7b7'});
  if (unit.siphonSoulTurns > 0) badges.push({t: 'SOUL', c: '#34d399'});
  if (unit.wailTurns > 0) badges.push({t: 'WAIL', c: '#10b981'});
  if (unit.siphonedPotencyBonus > 0) badges.push({t: `POT+${unit.siphonedPotencyBonus}`, c: '#6ee7b7'});
  if (unit.markedTurns > 0) badges.push({t: `MARK+${unit.markedBonusPct}`, c: '#f87171'});
  if (unit.overwatchActive) badges.push({t: 'OW', c: '#fde047'});
  if (unit.hamstringTurns > 0) badges.push({t: `HAM-${unit.hamstringPenalty}`, c: '#f59e0b'});
  if (unit.shieldSelfTurns > 0) badges.push({t: `SHLD+${unit.shieldSelfRangedDefBonus}`, c: '#93c5fd'});
  if (unit.rallyActive) badges.push({t: 'RALLY', c: '#fde047'});
  if (unit.inspireHitBonusPct > 0) badges.push({t: `INSP+${unit.inspireHitBonusPct}`, c: '#fde047'});
  if (unit.saveYourSkinActive) badges.push({t: 'FREE', c: '#38bdf8'});
  if (unit.endureInitStacks.length > 0) badges.push({t: `INIT+${unit.endureInitStacks.length}`, c: '#f59e0b'});
  if (unit.lustForWarDmgBonus > 0) badges.push({t: `LUST+${unit.lustForWarDmgBonus}`, c: '#ef4444'});
  if (unit.retributionStacks > 0) badges.push({t: `RET x${unit.retributionStacks}`, c: '#fde047'});
  if (unit.couchLanceActive) badges.push({t: 'LANCE', c: '#fde047'});
  if (unit.resolveDefTurns > 0) badges.push({t: `RSLV+${unit.resolveDefBonusPct}`, c: '#fca5a5'});
  if (unit.sickenedTurns > 0) badges.push({t: 'SICK', c: '#84cc16'});
  if (unit.paralyzedApDrain > 0) badges.push({t: '-AP', c: '#5ee07a'});
  if (unit.disengageGraceSubRemaining > 0) badges.push({t: `DISG:${unit.disengageGraceSubRemaining}`, c: '#5eead4'});
  if (unit.pullingAuxId) badges.push({t: 'PULL', c: '#f0a448'});

  if (badges.length > 0) {
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'left';
    for (const b of badges.slice(0, 2)) {
      ctx.fillStyle = b.c;
      ctx.fillText(b.t, badgeX, badgeY);
      badgeX += Math.max(26, ctx.measureText(b.t).width + 4);
    }
  }
}

/**
 * Renders the batched reachable sub-square movement grid in the top tactical overlay pass
 * (drawn AFTER ground tiles, elevation terraces/walls, map features/props, and characters/auxiliaries).
 * Conforms strictly to each tile's elevation height (`elev * isoElevationPx`), draws translucent fill +
 * subtle clean macro 4x4 grid lines (zero 1x1 inner grid lines) + crisp outer/elevation-step perimeter border.
 */
function drawReachableRegion(
  ctx: CanvasRenderingContext2D,
  map: TacticalMap,
  coveredMask: Uint8Array,
  disengageRisk: boolean,
): void {
  const subW = map.subWidth;
  const subH = map.subHeight;
  const elevs = map.subElevations;

  // 1. Translucent fill batched per elevation (0..3) with slight overlap so zero internal micro-seams show
  const pad = 0.025;
  for (let elev = 0; elev <= 3; elev++) {
    let anyAtElev = false;
    ctx.beginPath();
    for (let sy = 0; sy < subH; sy++) {
      const row = sy * subW;
      for (let sx = 0; sx < subW; sx++) {
        const idx = row + sx;
        if (coveredMask[idx] === 0 || elevs[idx] !== elev) continue;
        anyAtElev = true;
        const n = subCornerToIso(sx - pad, sy - pad, elev);
        const e = subCornerToIso(sx + 1 + pad, sy - pad, elev);
        const s = subCornerToIso(sx + 1 + pad, sy + 1 + pad, elev);
        const w = subCornerToIso(sx - pad, sy + 1 + pad, elev);
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(e.x, e.y);
        ctx.lineTo(s.x, s.y);
        ctx.lineTo(w.x, w.y);
        ctx.closePath();
      }
    }
    if (anyAtElev) {
      ctx.fillStyle = disengageRisk
        ? 'rgba(245, 168, 66, 0.24)'
        : 'rgba(56, 224, 200, 0.24)';
      ctx.fill();
    }
  }

  // 2. Subtle clean macro 2x2 grid lines inside the reachable region (NO 1x1 inner lines!)
  ctx.beginPath();
  for (let sy = 0; sy < subH; sy++) {
    const row = sy * subW;
    const onMacroY = sy % SUB === 0;
    for (let sx = 0; sx < subW; sx++) {
      const idx = row + sx;
      if (coveredMask[idx] === 0) continue;
      const elev = elevs[idx];
      if (onMacroY && sy > 0 && coveredMask[(sy - 1) * subW + sx] !== 0 && elevs[(sy - 1) * subW + sx] === elev) {
        const a = subCornerToIso(sx, sy, elev);
        const b = subCornerToIso(sx + 1, sy, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      if (sx % SUB === 0 && sx > 0 && coveredMask[row + sx - 1] !== 0 && elevs[row + sx - 1] === elev) {
        const a = subCornerToIso(sx, sy, elev);
        const b = subCornerToIso(sx, sy + 1, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
  }
  ctx.strokeStyle = disengageRisk
    ? 'rgba(253, 224, 71, 0.26)'
    : 'rgba(153, 246, 228, 0.28)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 3. Crisp outer perimeter & elevation-step border (subtle dark halo + bright cyan/amber line)
  ctx.beginPath();
  for (let sy = 0; sy < subH; sy++) {
    const row = sy * subW;
    for (let sx = 0; sx < subW; sx++) {
      const idx = row + sx;
      if (coveredMask[idx] === 0) continue;
      const elev = elevs[idx];
      // Top edge (sy - 1)
      if (sy === 0 || coveredMask[(sy - 1) * subW + sx] === 0 || elevs[(sy - 1) * subW + sx] !== elev) {
        const a = subCornerToIso(sx, sy, elev);
        const b = subCornerToIso(sx + 1, sy, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      // Bottom edge (sy + 1)
      if (sy === subH - 1 || coveredMask[(sy + 1) * subW + sx] === 0 || elevs[(sy + 1) * subW + sx] !== elev) {
        const a = subCornerToIso(sx, sy + 1, elev);
        const b = subCornerToIso(sx + 1, sy + 1, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      // Left edge (sx - 1)
      if (sx === 0 || coveredMask[row + sx - 1] === 0 || elevs[row + sx - 1] !== elev) {
        const a = subCornerToIso(sx, sy, elev);
        const b = subCornerToIso(sx, sy + 1, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      // Right edge (sx + 1)
      if (sx === subW - 1 || coveredMask[row + sx + 1] === 0 || elevs[row + sx + 1] !== elev) {
        const a = subCornerToIso(sx + 1, sy, elev);
        const b = subCornerToIso(sx + 1, sy + 1, elev);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8, 12, 20, 0.55)';
  ctx.lineWidth = 3.0;
  ctx.stroke();
  ctx.strokeStyle = disengageRisk
    ? 'rgba(251, 191, 36, 0.92)'
    : 'rgba(94, 242, 218, 0.92)';
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a clean outer sw x sh (typically 4x4 = 16 sub-square) footprint diamond preview
 * without internal 1x1 micro-grid lines.
 */
function drawFootprintPreview(
  ctx: CanvasRenderingContext2D,
  map: TacticalMap,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  fillColor: string,
  borderColor: string,
  label?: string,
): void {
  const elev = getFootprintElev(map, sx, sy, sw, sh);
  traceSubRectDiamond(ctx, sx, sy, sw, sh, elev, 0.04);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  if (label) {
    const center = footprintCenterToIso(sx, sy, sw, sh, elev);
    ctx.font = 'bold 8px "Press Start 2P", "Silkscreen", monospace';
    const bw = Math.max(60, Math.ceil(ctx.measureText(label).width) + 14);
    const bx = Math.round(center.x - bw * 0.5);
    const by = Math.round(center.y - 36);
    drawGothicPixelBox(ctx, bx, by, bw, 19, {
      borderColor: '#9e8042',
      rivets: true,
      cracks: false,
    });
    ctx.fillStyle = '#e3d9c3';
    ctx.textAlign = 'center';
    ctx.fillText(label, Math.round(center.x), by + 13);
  }
}

/**
 * Draws the hovered 4x4 movement shadow (footprint highlight + base shadow silhouette) in the top overlay pass.
 * Turns vivid RED when hovering a location that orthogonally engages any LOS-visible enemy in melee.
 */
function drawMoveDestinationShadow(
  ctx: CanvasRenderingContext2D,
  map: TacticalMap,
  dest: SubRect,
  unit: BattleUnit,
  engagesVisibleEnemy: boolean,
  disengageRisk: boolean,
  time: number,
): void {
  const elev = getFootprintElev(map, dest.sx, dest.sy, dest.sw, dest.sh);
  const center = footprintCenterToIso(dest.sx, dest.sy, dest.sw, dest.sh, elev);
  const isLarge = unit.tier === 'monster' || Boolean(unit.isBoss);
  const shadowRx = isLarge ? 27 : 22;
  const shadowRy = isLarge ? 12.5 : 10.5;

  const fillColor = engagesVisibleEnemy
    ? 'rgba(239, 68, 68, 0.42)'
    : disengageRisk
    ? 'rgba(240, 164, 72, 0.36)'
    : 'rgba(78, 227, 193, 0.36)';
  const outerBorder = engagesVisibleEnemy
    ? '#ff5c5c'
    : disengageRisk
    ? '#fbbf24'
    : '#7ef5dc';

  // 4x4 footprint diamond highlight with crisp dark backing + vivid border
  traceSubRectDiamond(ctx, dest.sx, dest.sy, dest.sw, dest.sh, elev, 0.04);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.65)';
  ctx.lineWidth = 4.0;
  ctx.stroke();
  ctx.strokeStyle = outerBorder;
  ctx.lineWidth = engagesVisibleEnemy ? 2.5 : 2.1;
  ctx.stroke();

  // Inner unit-base movement shadow silhouette (vivid crimson when engaging visible enemy!)
  const pulse = engagesVisibleEnemy ? 0.8 + Math.sin(time * 7.5) * 0.18 : 0.72;
  ctx.save();
  ctx.fillStyle = engagesVisibleEnemy
    ? `rgba(220, 38, 38, ${0.46 * pulse})`
    : disengageRisk
    ? 'rgba(180, 100, 20, 0.36)'
    : 'rgba(20, 148, 126, 0.38)';
  ctx.strokeStyle = engagesVisibleEnemy
    ? `rgba(255, 130, 130, ${0.95 * pulse})`
    : disengageRisk
    ? 'rgba(253, 224, 71, 0.85)'
    : 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = engagesVisibleEnemy ? 2.1 : 1.6;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 4, shadowRx, shadowRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a chunky flat 16-bit gothic carved-black-stone pixel box with dark purple outer outline,
 * dull gold inner border, optional flat pixel cracks, and 2x2 bone-white corner rivets.
 * ZERO gradients, ZERO glow, ZERO blur, ZERO rounded corners.
 */
function drawGothicPixelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: {
    borderColor?: string;
    outerColor?: string;
    fillColor?: string;
    rivets?: boolean;
    cracks?: boolean;
  },
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const bw = Math.max(8, Math.round(w));
  const bh = Math.max(8, Math.round(h));
  const outer = opts?.outerColor ?? '#120a1f';
  const border = opts?.borderColor ?? '#9e8042';
  const fill = opts?.fillColor ?? '#17151d';

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // Thin dark purple outer outline
  ctx.fillStyle = outer;
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  // Dull gold frame border
  ctx.fillStyle = border;
  ctx.fillRect(bx, by, bw, bh);
  // Inner dark purple bevel line
  ctx.fillStyle = '#341f4a';
  ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
  // Cracked black-stone flat fill
  ctx.fillStyle = fill;
  ctx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);

  if (opts?.cracks !== false && bw >= 40 && bh >= 22) {
    // Chunky flat pixel stone block highlights & crack pixels
    ctx.fillStyle = '#23202b';
    ctx.fillRect(bx + 4, by + 4, Math.min(18, bw - 10), 4);
    ctx.fillRect(bx + Math.max(6, bw - 22), by + bh - 8, Math.min(16, bw - 10), 4);
    ctx.fillStyle = '#1e1930';
    ctx.fillRect(bx + 4, by + bh - 9, 12, 4);
    ctx.fillStyle = '#120a1f';
    ctx.fillRect(bx + 12, by + 5, 2, 3);
    ctx.fillRect(bx + 14, by + 7, 3, 2);
    ctx.fillRect(bx + bw - 16, by + bh - 9, 2, 3);
    ctx.fillRect(bx + bw - 14, by + bh - 7, 3, 2);
  }

  if (opts?.rivets !== false) {
    ctx.fillStyle = '#bfb398';
    ctx.fillRect(bx + 1, by + 1, 2, 2);
    ctx.fillRect(bx + bw - 3, by + 1, 2, 2);
    ctx.fillRect(bx + 1, by + bh - 3, 2, 2);
    ctx.fillRect(bx + bw - 3, by + bh - 3, 2, 2);
  }
  ctx.restore();
}

/**
 * Draws the floating move preview badge in crisp 1:1 screen-space pixel gothic stone style.
 */
function drawMovePreviewBadgeScreen(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  canvasWidth: number,
  canvasHeight: number,
  preview: CombatPreview,
): void {
  const engages = Boolean(preview.engagesVisibleEnemy);
  const stepLabel = `${preview.apCost}AP • ${preview.subSteps ?? 0}SUB${
    preview.disengageRisk ? ' !' : ''
  }`;
  const engageTag = 'ENGAGE';

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.font = 'bold 8px "Press Start 2P", "Silkscreen", monospace';
  const mainTextW = Math.ceil(ctx.measureText(stepLabel).width);
  const tagPadW = engages ? Math.ceil(ctx.measureText(engageTag).width) + 10 : 0;
  const gapW = engages ? 6 : 0;
  const bw = Math.max(82, mainTextW + 18 + gapW + tagPadW);
  const bh = 22;
  const bx = Math.round(
    Math.max(8, Math.min(canvasWidth - bw - 8, screenX - bw * 0.5)),
  );
  const by = Math.round(
    Math.max(52, Math.min(canvasHeight - bh - 126, screenY - 38)),
  );

  drawGothicPixelBox(ctx, bx, by, bw, bh, {
    borderColor: engages
      ? '#bd3c3c'
      : preview.disengageRisk
      ? '#dec072'
      : '#9e8042',
    fillColor: engages ? '#241117' : '#17151d',
    rivets: true,
    cracks: false,
  });

  if (engages) {
    ctx.fillStyle = '#e3d9c3';
    ctx.textAlign = 'left';
    ctx.fillText(stepLabel, bx + 9, by + 15);

    const pillX = bx + 9 + mainTextW + gapW;
    ctx.fillStyle = '#9c2a2c';
    ctx.fillRect(pillX, by + 4, tagPadW, bh - 8);
    ctx.fillStyle = '#e3d9c3';
    ctx.textAlign = 'center';
    ctx.fillText(engageTag, pillX + Math.round(tagPadW * 0.5), by + 15);
  } else {
    ctx.fillStyle = preview.disengageRisk ? '#dec072' : '#e3d9c3';
    ctx.textAlign = 'center';
    ctx.fillText(stepLabel, bx + Math.round(bw * 0.5), by + 15);
  }
  ctx.restore();
}

/**
 * Draws the floating hit-chance combat tooltip in crisp 1:1 screen-space retro 16-bit gothic stone style:
 * blocky pale bone-white percentage + compact modifier breakdown chips (`BASE`, `COVER`, `ENGAGE`, `RESIST`, etc.).
 */
function drawGothicHitChanceTooltipScreen(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  canvasWidth: number,
  canvasHeight: number,
  preview: CombatPreview,
): void {
  const isBlocked = !preview.hasLOS;
  const isSpell = preview.kind === 'spell';
  const headline = isBlocked ? 'NO LOS' : `${preview.chance}%`;
  const kindTag =
    preview.kind === 'melee'
      ? 'MELEE'
      : preview.kind === 'ranged'
      ? 'RANGED'
      : 'SPELL';

  const metaParts: string[] = [];
  if (preview.damageRange) metaParts.push(`DMG ${preview.damageRange}`);
  metaParts.push(`${preview.apCost}AP`);
  const metaLine = metaParts.join(' • ');

  // Condense modifiers into crisp short lines (max 3 compact lines)
  const rawMods = preview.breakdown
    .map((m) =>
      m
        .replace(/High Ground/i, 'HIGH')
        .replace(/Engaged/i, 'ENGAGE')
        .replace(/Resistance/i, 'RESIST')
        .replace(/Cover/i, 'COVER')
        .replace(/Flank(ing)?/i, 'FLANK')
        .toUpperCase(),
    )
    .slice(0, 6);

  const modLines: string[] = [];
  let cur = '';
  for (const mod of rawMods) {
    const candidate = cur ? `${cur} • ${mod}` : mod;
    if (candidate.length > 26 && cur) {
      modLines.push(cur);
      cur = mod;
      if (modLines.length >= 2) break;
    } else {
      cur = candidate;
    }
  }
  if (cur && modLines.length < 3) modLines.push(cur);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  ctx.font = 'bold 12px "Press Start 2P", "Silkscreen", monospace';
  const headW = Math.ceil(ctx.measureText(headline).width);

  ctx.font = 'bold 7px "Press Start 2P", "Silkscreen", monospace';
  const tagW = Math.ceil(ctx.measureText(kindTag).width);
  const metaW = Math.ceil(ctx.measureText(metaLine).width);
  let maxModW = 0;
  for (const line of modLines) {
    maxModW = Math.max(maxModW, Math.ceil(ctx.measureText(line).width));
  }

  const contentW = Math.max(headW + tagW + 14, metaW, maxModW, 118);
  const bw = contentW + 20;
  const bh = 28 + 14 + modLines.length * 11 + 8;

  // Prefer positioned cleanly just above/beside target, clamped away from top header & bottom HUD dock
  let bx = Math.round(screenX - bw * 0.5);
  let by = Math.round(screenY - bh - 8);
  if (by < 54) {
    by = Math.round(screenY + 30);
  }
  bx = Math.max(8, Math.min(canvasWidth - bw - 8, bx));
  by = Math.max(54, Math.min(canvasHeight - bh - 134, by));

  const borderColor = isBlocked
    ? '#bd3c3c'
    : preview.coverPct > 0
    ? '#c7a75e'
    : isSpell
    ? '#557db5'
    : '#9e8042';

  drawGothicPixelBox(ctx, bx, by, bw, bh, {
    borderColor,
    fillColor: isBlocked ? '#221218' : '#17151d',
    rivets: true,
    cracks: true,
  });

  // Top header row: prominent blocky bone-white XX% + small flat type tag
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px "Press Start 2P", "Silkscreen", monospace';
  ctx.fillStyle = '#120a1f';
  ctx.fillText(headline, bx + 11, by + 21);
  ctx.fillStyle = isBlocked ? '#f05656' : '#e3d9c3';
  ctx.fillText(headline, bx + 10, by + 20);

  // Right-aligned flat kind badge
  const badgeW = tagW + 8;
  const badgeX = bx + bw - badgeW - 8;
  ctx.fillStyle = isBlocked
    ? '#6e1d1e'
    : isSpell
    ? '#273d5e'
    : '#23202b';
  ctx.fillRect(badgeX, by + 8, badgeW, 13);
  ctx.fillStyle = isBlocked
    ? '#e3d9c3'
    : isSpell
    ? '#9ad8f8'
    : '#c7a75e';
  ctx.font = 'bold 7px "Press Start 2P", "Silkscreen", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(kindTag, badgeX + Math.round(badgeW * 0.5), by + 17);

  // Divider bar
  ctx.fillStyle = '#6e582b';
  ctx.fillRect(bx + 8, by + 25, bw - 16, 2);

  // Meta row: DMG & AP
  ctx.textAlign = 'left';
  ctx.font = 'bold 7px "Press Start 2P", "Silkscreen", monospace';
  ctx.fillStyle = '#c7a75e';
  ctx.fillText(metaLine, bx + 10, by + 37);

  // Modifier breakdown rows
  let ly = by + 49;
  for (const line of modLines) {
    const isPenalty = line.includes('COVER') || line.includes('-');
    ctx.fillStyle = isPenalty ? '#bfb398' : '#e3d9c3';
    ctx.fillText(line, bx + 10, ly);
    ly += 11;
  }

  ctx.restore();
}

export function renderBattleCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: BattleState,
  cam: IsoCamera,
  assets: Record<string, HTMLImageElement | null>,
  ambient: AmbientParticle[],
  preview: CombatPreview | null,
  time: number,
  showFogOfWar = true,
  weatherPool?: WeatherPool,
  multiplayerPlayerIds?: {player1Id: string; player2Id: string},
): void {
  const weather: WeatherType = state.map.weather ?? 'none';

  // Cool dark slate backdrop (#121319) so the outer gothic city fades seamlessly into the horizon
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
  if (weather === 'rain') {
    bgGrad.addColorStop(0, '#0d1018');
    bgGrad.addColorStop(0.55, '#12151e');
    bgGrad.addColorStop(1, '#0b0e15');
  } else if (weather === 'mist') {
    bgGrad.addColorStop(0, '#12141b');
    bgGrad.addColorStop(0.55, '#191e27');
    bgGrad.addColorStop(1, '#101218');
  } else if (weather === 'snow') {
    bgGrad.addColorStop(0, '#0e111a');
    bgGrad.addColorStop(0.55, '#141824');
    bgGrad.addColorStop(1, '#0c0f17');
  } else {
    bgGrad.addColorStop(0, '#121319');
    bgGrad.addColorStop(0.55, '#14161e');
    bgGrad.addColorStop(1, '#101117');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const moonGrad = ctx.createRadialGradient(
    canvasWidth * 0.5,
    canvasHeight * 0.35,
    40,
    canvasWidth * 0.5,
    canvasHeight * 0.45,
    Math.max(canvasWidth, canvasHeight) * 0.72,
  );
  if (weather === 'rain') {
    moonGrad.addColorStop(0, 'rgba(104, 146, 198, 0.085)');
    moonGrad.addColorStop(1, 'rgba(4, 8, 16, 0.52)');
  } else if (weather === 'mist') {
    moonGrad.addColorStop(0, 'rgba(168, 184, 202, 0.11)');
    moonGrad.addColorStop(1, 'rgba(10, 14, 22, 0.42)');
  } else if (weather === 'snow') {
    moonGrad.addColorStop(0, 'rgba(198, 218, 248, 0.09)');
    moonGrad.addColorStop(1, 'rgba(6, 10, 22, 0.48)');
  } else {
    moonGrad.addColorStop(0, 'rgba(78, 227, 193, 0.05)');
    moonGrad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  }
  ctx.fillStyle = moonGrad;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  if (weatherPool && weather !== 'none') {
    drawBackgroundWeather(ctx, weather, weatherPool, cam, canvasWidth, canvasHeight, time);
  }

  const shakeX = state.cameraShake > 0 ? (Math.random() - 0.5) * state.cameraShake * 2 : 0;
  const shakeY = state.cameraShake > 0 ? (Math.random() - 0.5) * state.cameraShake * 2 : 0;

  ctx.save();
  ctx.translate(canvasWidth * 0.5 + shakeX, canvasHeight * 0.5 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const map = state.map;
  const activeUnit = getActiveUnit(state);
  const objectiveSet = new Set(
    map.objectiveZones.map((z) => tileKey(Math.floor(z.sx / SUB), Math.floor(z.sy / SUB))),
  );

  const isMacroAnyVis = (mx: number, my: number) =>
    !showFogOfWar || (state.visibleMacro[my * map.width + mx] ?? 0) > 0;

  const isRectVis = (r: SubRect) =>
    !showFogOfWar || isFootprintVisibleToPlayer(state, r);

  const isRectExp = (r: SubRect) => {
    if (!showFogOfWar) return true;
    const cx = Math.max(0, Math.min(map.subWidth - 1, Math.floor(r.sx + r.sw * 0.5)));
    const cy = Math.max(0, Math.min(map.subHeight - 1, Math.floor(r.sy + r.sh * 0.5)));
    return state.exploredSubs[cy * map.subWidth + cx] !== 0;
  };

  const buildingMacroKeys = new Set<string>();
  const sewerMacroKeys = new Set<string>();
  for (const prop of map.props) {
    const mk = tileKey(Math.floor(prop.sx / SUB), Math.floor(prop.sy / SUB));
    if (prop.kind === 'building') {
      buildingMacroKeys.add(mk);
    } else if (prop.kind === 'sewer_grate') {
      sewerMacroKeys.add(mk);
    }
  }

  // Viewport bounds in world space for fast outer-city culling every frame
  const halfViewW = (canvasWidth * 0.5) / Math.max(0.25, cam.zoom);
  const halfViewH = (canvasHeight * 0.5) / Math.max(0.25, cam.zoom);
  const viewMinX = cam.x - halfViewW;
  const viewMaxX = cam.x + halfViewW;
  const viewMinY = cam.y - halfViewH;
  const viewMaxY = cam.y + halfViewH;

  // 0. Render deterministic, desaturated, non-interactive outer gothic city surrounding all 4 edges
  // (back/side ground tiles first, then back-edge towering Guildhalls strictly behind the playable arena)
  if (map.outerCity) {
    drawOuterCityGround(
      ctx,
      map.outerCity,
      assets,
      viewMinX,
      viewMaxX,
      viewMinY,
      viewMaxY,
    );
    drawOuterCityProps(
      ctx,
      map.outerCity.backProps,
      assets,
      viewMinX,
      viewMaxX,
      viewMinY,
      viewMaxY,
    );
  }

  // 1. Render all isometric playable floor tiles back-to-front with clean 4x4 macro grid lines!
  for (let sum = 0; sum <= (map.width - 1) + (map.height - 1); sum++) {
    for (let mx = 0; mx < map.width; mx++) {
      const my = sum - mx;
      if (my < 0 || my >= map.height) continue;
      const k = tileKey(mx, my);
      const isObj = objectiveSet.has(k);
      const isEdge = mx === 0 || my === 0 || mx === map.width - 1 || my === map.height - 1;
      const mIdx = my * map.width + mx;
      drawTileBase(
        ctx,
        state,
        map,
        assets,
        mx,
        my,
        time,
        isObj,
        isEdge,
        state.visibleMacro[mIdx] ?? 0,
        state.exploredMacro[mIdx] ?? 0,
        showFogOfWar,
        buildingMacroKeys.has(k),
        sewerMacroKeys.has(k),
      );
    }
  }

  // 1.5 Unmistakable stepped dark-stone curb + thin muted bone/gold playable perimeter border
  drawPlayablePerimeterBorder(ctx, map);

  if (weatherPool && weather === 'rain') {
    drawWorldRainSplashes(ctx, map, weatherPool, isMacroAnyVis);
  }

  // Track ONLY active cursor-hovered destination/ability footprints & highlighted interactable targets
  // for localized building cutaways (NEVER blank floor tiles or the whole reachable cyan movement grid!).
  const cursorOccluderBoxes: OccluderBox[] = [];
  const registerCursorOccluderRect = (
    r: SubRect,
    padX = 8,
    padY = 8,
    depthBias = 0.2,
  ) => {
    const elev = getFootprintElev(map, r.sx, r.sy, r.sw, r.sh);
    const n = subCornerToIso(r.sx, r.sy, elev);
    const e = subCornerToIso(r.sx + r.sw, r.sy, elev);
    const s = subCornerToIso(r.sx + r.sw, r.sy + r.sh, elev);
    const w = subCornerToIso(r.sx, r.sy + r.sh, elev);
    cursorOccluderBoxes.push({
      minX: Math.min(n.x, e.x, s.x, w.x),
      maxX: Math.max(n.x, e.x, s.x, w.x),
      minY: Math.min(n.y, e.y, s.y, w.y) - 10,
      maxY: Math.max(n.y, e.y, s.y, w.y) + 4,
      depth: r.sx + r.sw * 0.5 + r.sy + r.sh * 0.5 + depthBias,
      padX,
      padY,
    });
  };

  // 2. Render Ground-Level Tactical Highlights (Deployment Zone & Non-Move Ability Range)
  // Note: Active Move grid + path + destination shadow render in Pass 5.5 ABOVE all characters,
  // elevation changes, and map features; only the hovered destination shadow triggers a localized building cutaway!
  let drewHoverFootprintPreview = false;
  const isMoveHighlightActive = Boolean(
    state.phase !== 'deployment' &&
      activeUnit &&
      activeUnit.team === 'player' &&
      !state.ended &&
      !state.pendingBattleEnd &&
      !state.delayPickerOpen &&
      state.selectedAction === 'move' &&
      state.reachable &&
      state.reachable.reachableCount > 0,
  );

  if (state.phase === 'deployment' && !state.ended) {
    const deployPulse = 0.2 + Math.sin(time * 3.2) * 0.05;
    const hasSelected = state.selectedDeployEntity !== null;
    for (const z of map.playerDeployZones) {
      const elev = getFootprintElev(map, z.sx, z.sy, SUB, SUB);
      traceSubRectDiamond(ctx, z.sx, z.sy, SUB, SUB, elev, 0.08);
      ctx.fillStyle = `rgba(45, 212, 191, ${hasSelected ? deployPulse + 0.06 : deployPulse})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(78, 227, 193, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Clean outer 2x2 (or 4x2) deployment placement footprint preview at hovered sub-square!
    if (state.hoveredSub && hasSelected) {
      const resolved = resolveDeploymentPlacement(state, state.hoveredSub);
      if (resolved) {
        drewHoverFootprintPreview = true;
        registerCursorOccluderRect(resolved, 8, 10, 0.2);
        drawFootprintPreview(
          ctx,
          map,
          resolved.sx,
          resolved.sy,
          resolved.sw,
          resolved.sh,
          'rgba(78, 227, 193, 0.36)',
          '#ffffff',
          `DEPLOY ${resolved.sw}×${resolved.sh}`,
        );
      }
    }
  } else if (
    activeUnit &&
    activeUnit.team === 'player' &&
    !state.ended &&
    !state.pendingBattleEnd &&
    state.delayPickerOpen
  ) {
    const delayAllies = getEligibleDelayAllies(state, activeUnit);
    const pulse = 0.34 + Math.sin(time * 5.2) * 0.14;
    for (const ally of delayAllies) {
      drawFootprintPreview(
        ctx,
        map,
        ally.sx,
        ally.sy,
        ally.sw,
        ally.sh,
        `rgba(56, 189, 248, ${pulse})`,
        '#7dd3fc',
      );
    }
  } else if (activeUnit && activeUnit.team === 'player' && !state.ended && !state.pendingBattleEnd) {
    if (isMoveHighlightActive && state.reachable) {
      if (preview && preview.kind === 'move') {
        drewHoverFootprintPreview = true;
        registerCursorOccluderRect(
          {
            sx: preview.targetSx,
            sy: preview.targetSy,
            sw: preview.targetSw,
            sh: preview.targetSh,
          },
          8,
          10,
          0.2,
        );
      }
    } else if (state.selectedAction !== 'consumable' && state.selectedAction !== 'move') {
      const action = state.selectedAction;
      const rngSpaces = getEffectiveActionRange(activeUnit, action);
      const rngSub = rngSpaces * SUB;
      const pulse = 0.22 + Math.sin(time * 4.2) * 0.08;
      const isMeleeAction =
        action === 'attack' ||
        action === 'profane_thrust' ||
        action === 'unholy_strength' ||
        action === 'marrow_cleave' ||
        action === 'vile_bite' ||
        action === 'inspire' ||
        action === 'divine_protection';
      const isCorpseAction =
        action === 'raise_dead' ||
        action === 'harvest_bone' ||
        action === 'death_eater' ||
        action === 'explode_corpse';
      const isAllyTargetAction =
        action === 'intercept_blow' ||
        action === 'swap' ||
        action === 'command_rat' ||
        action === 'heal' ||
        action === 'save_your_skin';
      const isSpell =
        action in ABILITY_DEFS && ABILITY_DEFS[action as keyof typeof ABILITY_DEFS].isSpell;

      // Range boundary ring around active unit for non-melee actions
      if (!isMeleeAction && action !== 'pull_aux' && rngSub > 0) {
        const minSx = Math.max(0, activeUnit.sx - rngSub);
        const minSy = Math.max(0, activeUnit.sy - rngSub);
        const maxSx = Math.min(map.subWidth, activeUnit.sx + activeUnit.sw + rngSub);
        const maxSy = Math.min(map.subHeight, activeUnit.sy + activeUnit.sh + rngSub);
        const activeElev = getFootprintElev(
          map,
          activeUnit.sx,
          activeUnit.sy,
          activeUnit.sw,
          activeUnit.sh,
        );
        traceSubRectDiamond(ctx, minSx, minSy, maxSx - minSx, maxSy - minSy, activeElev, 0);
        ctx.fillStyle = isSpell
          ? 'rgba(167, 139, 250, 0.07)'
          : action === 'wave'
          ? 'rgba(240, 164, 72, 0.09)'
          : 'rgba(232, 93, 74, 0.07)';
        ctx.fill();
        ctx.strokeStyle = isSpell
          ? 'rgba(167, 139, 250, 0.5)'
          : action === 'wave'
          ? 'rgba(240, 164, 72, 0.65)'
          : 'rgba(232, 93, 74, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Highlight valid target units/auxiliaries/corpses directly on their exact 4x4 (or 8x4) footprints!
      if (isAllyTargetAction) {
        for (const u of state.units) {
          if (
            !u.alive ||
            u.team !== 'player' ||
            (action !== 'heal' && u.id === activeUnit.id) ||
            subChebyshevDist(activeUnit, u) > rngSub ||
            (action === 'command_rat' && u.tier !== 'minion')
          ) {
            continue;
          }
          drawFootprintPreview(
            ctx,
            map,
            u.sx,
            u.sy,
            u.sw,
            u.sh,
            action === 'heal'
              ? `rgba(250, 204, 21, ${pulse + 0.12})`
              : `rgba(56, 189, 248, ${pulse + 0.14})`,
            action === 'heal' ? '#fde047' : 'rgba(56, 189, 248, 0.95)',
          );
        }
      } else if (action === 'pull_aux') {
        for (const a of state.auxiliaries) {
          if (
            !a.alive ||
            AUXILIARY_DEFS[a.kind].stationary ||
            a.team !== 'player' ||
            !areFootprintsOrthogonallyAdjacent(activeUnit, a)
          ) {
            continue;
          }
          drawFootprintPreview(
            ctx,
            map,
            a.sx,
            a.sy,
            a.sw,
            a.sh,
            `rgba(240, 164, 72, ${pulse + 0.12})`,
            'rgba(240, 164, 72, 0.95)',
          );
        }
      } else if (isCorpseAction) {
        for (const c of map.corpses) {
          if (!isRectVis(c) || subChebyshevDist(activeUnit, c) > rngSub) continue;
          drawFootprintPreview(
            ctx,
            map,
            c.sx,
            c.sy,
            c.sw,
            c.sh,
            `rgba(94, 224, 122, ${pulse + 0.14})`,
            'rgba(94, 224, 122, 0.95)',
          );
        }
      } else if (
        action !== 'spirit_gate' &&
        action !== 'call_lesser_kin' &&
        action !== 'subdue_spectre' &&
        action !== 'imbue_icy_grasp' &&
        action !== 'conjure_mist' &&
        action !== 'defile' &&
        action !== 'consecrate_ground' &&
        action !== 'charge' &&
        action !== 'wave'
      ) {
        // Highlight valid enemy units & enemy auxiliaries in range
        for (const foe of state.units) {
          if (!foe.alive || foe.team === 'player' || !isUnitVisibleToPlayer(state, foe)) continue;
          const valid = isMeleeAction
            ? areUnitsEngaged(activeUnit, foe, map)
            : subChebyshevDist(activeUnit, foe) <= rngSub;
          if (!valid) continue;
          drawFootprintPreview(
            ctx,
            map,
            foe.sx,
            foe.sy,
            foe.sw,
            foe.sh,
            isSpell ? `rgba(167, 139, 250, ${pulse + 0.1})` : `rgba(232, 93, 74, ${pulse + 0.12})`,
            isSpell ? '#c4b5fd' : '#f87171',
          );
        }
        if (action !== 'infected_blade' && action !== 'pounce' && action !== 'repel' && !isSpell) {
          for (const aux of state.auxiliaries) {
            if (
              !aux.alive ||
              AUXILIARY_DEFS[aux.kind].indestructible ||
              aux.team === 'player' ||
              !isAuxVisibleToPlayer(state, aux)
            ) {
              continue;
            }
            const valid = isMeleeAction
              ? areFootprintsOrthogonallyAdjacent(activeUnit, aux)
              : subChebyshevDist(activeUnit, aux) <= rngSub;
            if (!valid) continue;
            drawFootprintPreview(
              ctx,
              map,
              aux.sx,
              aux.sy,
              aux.sw,
              aux.sh,
              `rgba(232, 93, 74, ${pulse + 0.1})`,
              '#f87171',
            );
          }
        }
      }

      // Live hovered footprint previews for placement / AoE actions
      if (state.hoveredSub) {
        if (
          action === 'spirit_gate' ||
          action === 'call_lesser_kin' ||
          action === 'subdue_spectre'
        ) {
          const dest = resolveActionPlacementAnchor(state, activeUnit, action, state.hoveredSub);
          if (dest) {
            drewHoverFootprintPreview = true;
            registerCursorOccluderRect({sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB}, 8, 10);
            drawFootprintPreview(
              ctx,
              map,
              dest.sx,
              dest.sy,
              SUB,
              SUB,
              action === 'spirit_gate'
                ? 'rgba(167, 139, 250, 0.36)'
                : action === 'subdue_spectre'
                ? 'rgba(16, 185, 129, 0.38)'
                : 'rgba(94, 224, 122, 0.36)',
              '#ffffff',
              action === 'spirit_gate'
                ? `BLINK ${SUB}×${SUB}`
                : action === 'subdue_spectre'
                ? `SPECTRE ${SUB}×${SUB}`
                : `SUMMON ${SUB}×${SUB}`,
            );
          }
        } else if (action === 'conjure_mist') {
          const dest = resolveActionPlacementAnchor(state, activeUnit, action, state.hoveredSub);
          if (dest && subChebyshevDist(activeUnit, {sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB}) <= rngSub) {
            drewHoverFootprintPreview = true;
            const blocks = getConjureMistBlocks(activeUnit, dest.sx, dest.sy, map);
            for (const b of blocks) {
              registerCursorOccluderRect(b, 6, 8);
              drawFootprintPreview(
                ctx,
                map,
                b.sx,
                b.sy,
                b.sw,
                b.sh,
                'rgba(167, 139, 250, 0.35)',
                '#c4b5fd',
              );
            }
          }
        } else if (action === 'consecrate_ground') {
          const dest = getConsecratedAreaRect(
            Math.round(state.hoveredSub.subXFloat - SUB * 0.5),
            Math.round(state.hoveredSub.subYFloat - SUB * 0.5),
            map,
          );
          if (subChebyshevDist(activeUnit, dest) <= rngSub) {
            drewHoverFootprintPreview = true;
            registerCursorOccluderRect(dest, 8, 10);
            drawFootprintPreview(
              ctx,
              map,
              dest.sx,
              dest.sy,
              dest.sw,
              dest.sh,
              'rgba(250, 204, 21, 0.32)',
              '#fde047',
              'CONSECRATE 2×2',
            );
          }
        } else if (action === 'charge') {
          const dir = snapChargeDirection(
            activeUnit.sx,
            activeUnit.sy,
            state.hoveredSub.subXFloat - SUB * 0.5,
            state.hoveredSub.subYFloat - SUB * 0.5,
          );
          if (dir) {
            drewHoverFootprintPreview = true;
            const distSub = getEffectiveActionRange(activeUnit, 'charge') * SUB;
            const endSx = Math.max(0, Math.min(map.subWidth - SUB, activeUnit.sx + dir.dx * distSub));
            const endSy = Math.max(0, Math.min(map.subHeight - SUB, activeUnit.sy + dir.dy * distSub));
            drawFootprintPreview(
              ctx,
              map,
              endSx,
              endSy,
              SUB,
              SUB,
              'rgba(239, 68, 68, 0.3)',
              '#fca5a5',
              'CHARGE!',
            );
            const sp = footprintCenterToIso(
              activeUnit.sx,
              activeUnit.sy,
              SUB,
              SUB,
              getFootprintElev(map, activeUnit.sx, activeUnit.sy, SUB, SUB),
            );
            const ep = footprintCenterToIso(
              endSx,
              endSy,
              SUB,
              SUB,
              getFootprintElev(map, endSx, endSy, SUB, SUB),
            );
            ctx.save();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 4;
            ctx.setLineDash([8, 4]);
            ctx.lineDashOffset = -time * 32;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(ep.x, ep.y);
            ctx.stroke();
            ctx.restore();
          }
        } else if (action === 'defile') {
          const dest = resolveActionPlacementAnchor(state, activeUnit, action, state.hoveredSub);
          if (dest && subChebyshevDist(activeUnit, {sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB}) <= rngSub) {
            drewHoverFootprintPreview = true;
            const blocks = getDefileAreaBlocks(
              activeUnit,
              dest.sx,
              dest.sy,
              activeUnit.abilityRanks.defile ?? 1,
              map,
            );
            for (const b of blocks) {
              registerCursorOccluderRect(b, 6, 8);
              drawFootprintPreview(
                ctx,
                map,
                b.sx,
                b.sy,
                b.sw,
                b.sh,
                'rgba(132, 204, 22, 0.42)',
                '#bef264',
              );
            }
          }
        } else if (action === 'wave') {
          const dest = resolveActionPlacementAnchor(state, activeUnit, action, state.hoveredSub);
          if (dest) {
            const wp = getWavePathSubs(
              activeUnit.sx,
              activeUnit.sy,
              dest.sx,
              dest.sy,
              map,
              state.auxiliaries,
            );
            if (!wp.blocked) {
              drewHoverFootprintPreview = true;
              registerCursorOccluderRect({sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB}, 8, 10);
              // Highlight enemies struck (crimson) and friendly allies passed safely through (teal)
              for (const u of state.units) {
                if (!u.alive || u.id === activeUnit.id) continue;
                if (u.team !== activeUnit.team && !isUnitVisibleToPlayer(state, u)) continue;
                const onPath = wp.steps.some((st) =>
                  footprintsOverlap({sx: st.sx, sy: st.sy, sw: SUB, sh: SUB}, u),
                );
                if (!onPath) continue;
                if (u.team !== activeUnit.team) {
                  drawFootprintPreview(
                    ctx,
                    map,
                    u.sx,
                    u.sy,
                    u.sw,
                    u.sh,
                    'rgba(232, 93, 74, 0.34)',
                    '#f87171',
                  );
                } else {
                  drawFootprintPreview(
                    ctx,
                    map,
                    u.sx,
                    u.sy,
                    u.sw,
                    u.sh,
                    'rgba(78, 227, 193, 0.22)',
                    '#4ee3c1',
                  );
                }
              }
              drawFootprintPreview(
                ctx,
                map,
                dest.sx,
                dest.sy,
                SUB,
                SUB,
                'rgba(250, 204, 21, 0.32)',
                '#fde047',
                `WAVE ${SUB}×${SUB}`,
              );
              ctx.save();
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 3.5;
              ctx.setLineDash([7, 4]);
              ctx.lineDashOffset = -time * 28;
              ctx.beginPath();
              const sp = footprintCenterToIso(
                activeUnit.sx,
                activeUnit.sy,
                SUB,
                SUB,
                getFootprintElev(map, activeUnit.sx, activeUnit.sy, SUB, SUB),
              );
              ctx.moveTo(sp.x, sp.y);
              for (const step of wp.steps) {
                const tp = footprintCenterToIso(
                  step.sx,
                  step.sy,
                  SUB,
                  SUB,
                  getFootprintElev(map, step.sx, step.sy, SUB, SUB),
                );
                ctx.lineTo(tp.x, tp.y);
              }
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }
    }
  }

  // Subtle 4x4 macro hover outline on empty ground when no footprint preview is active
  // (Does NOT fade buildings over blank floor tiles!)
  if (state.hoveredSub && inSubBounds(state.hoveredSub.sx, state.hoveredSub.sy, map)) {
    const hs = state.hoveredSub;
    const hMx = Math.floor(hs.sx / SUB);
    const hMy = Math.floor(hs.sy / SUB);
    const isBuildingTile = buildingMacroKeys.has(tileKey(hMx, hMy));
    if (!isBuildingTile && !drewHoverFootprintPreview && (!preview || preview.kind === 'move')) {
      const hElev = getElevationAtMacro(map, hMx, hMy);
      traceSubRectDiamond(ctx, hMx * SUB, hMy * SUB, SUB, SUB, hElev, 0.06);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // 3. Draw flat floor VFX & grounded markers (Consecrated Ground, Sewer Grate glow/mist & Corpses)
  for (const z of map.consecratedZones) {
    const elev = getFootprintElev(map, z.sx, z.sy, z.sw, z.sh);
    const pulse = 0.2 + Math.sin(time * 3.0 + z.sx * 0.2) * 0.08;
    traceSubRectDiamond(ctx, z.sx, z.sy, z.sw, z.sh, elev, 0.08);
    ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
  for (const prop of map.props) {
    if (prop.kind === 'sewer_grate') {
      drawSewerGrateVfx(ctx, prop, map, time, isRectVis(prop));
    }
  }
  const corpseImg = assets['env_corpse_pile'];
  const {drawW: corpseW, drawH: corpseH} = computeAspectByWidth(
    corpseImg,
    getConfig('asset_env_corpse_pile_aspectRatio') as number,
    getConfig('asset_env_corpse_pile_width') as number,
  );
  for (const c of map.corpses) {
    if (!isRectVis(c)) continue;
    const cp = footprintCenterToIso(
      c.sx,
      c.sy,
      c.sw,
      c.sh,
      getFootprintElev(map, c.sx, c.sy, c.sw, c.sh),
    );
    ctx.fillStyle = 'rgba(10, 12, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y + 4, corpseW * 0.4, corpseH * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawAsset(
      ctx,
      corpseImg,
      cp.x - corpseW * 0.5,
      cp.y + 11 - corpseH,
      corpseW,
      corpseH,
      (fctx) => {
        fctx.fillStyle = '#d6d3d1';
        fctx.beginPath();
        fctx.ellipse(cp.x, cp.y, 14, 7, 0, 0, Math.PI * 2);
        fctx.fill();
      },
    );
    ctx.restore();
  }

  // 4. Localized Partial Building Cutaway Occluders (STRICTLY non-blank-floor items behind buildings!)
  const occludables: OccluderBox[] = [];

  // 4a. Visible Characters (allies & currently LOS-visible enemies)
  for (const u of state.units) {
    if (!u.alive) continue;
    if (showFogOfWar && !isUnitVisibleToPlayer(state, u)) continue;
    const uPos = getUnitWorldPos(u, map);
    const um = getUnitSpriteMetrics(u, uPos, assets);
    occludables.push({
      minX: Math.min(um.minX, uPos.x - 18),
      maxX: Math.max(um.maxX, uPos.x + 18),
      minY: Math.min(um.minY, um.barTopY) - 2,
      maxY: Math.max(um.maxY, uPos.y + 10),
      depth: u.renderSx + u.sw * 0.5 + u.renderSy + u.sh * 0.5 + 0.8,
      padX: 10,
      padY: 10,
    });
  }

  // 4b. Visible Auxiliaries (Corpse Cart, Death Idol, Rite of Twilight, Rat Warren, Barricade, Filth Pool)
  for (const aux of state.auxiliaries) {
    if (!aux.alive) continue;
    if (showFogOfWar && !isAuxVisibleToPlayer(state, aux)) continue;
    const aPos = getAuxAnchorWorldPos(aux, map);
    const am = getAuxSpriteMetrics(aux, aPos, assets);
    occludables.push({
      minX: Math.min(am.minX, aPos.x - 20),
      maxX: Math.max(am.maxX, aPos.x + 20),
      minY: Math.min(am.minY, am.barTopY) - 2,
      maxY: Math.max(am.maxY, aPos.y + 10),
      depth: aux.renderSx + aux.sw * 0.5 + aux.renderSy + aux.sh * 0.5 + 0.5,
      padX: 10,
      padY: 10,
    });
  }

  // 4c. Map Features / Non-Building Props (cover walls, crates, barrels, railings, statues, lanterns, sewer grates)
  for (const prop of map.props) {
    if (prop.kind === 'building') continue;
    if (showFogOfWar && !isRectVis(prop) && !isRectExp(prop)) continue;
    const pElev = getFootprintElev(map, prop.sx, prop.sy, prop.sw, prop.sh);
    const pPos = footprintCenterToIso(prop.sx, prop.sy, prop.sw, prop.sh, pElev);
    if (prop.kind === 'sewer_grate') {
      occludables.push({
        minX: pPos.x - 24,
        maxX: pPos.x + 24,
        minY: pPos.y - 12,
        maxY: pPos.y + 12,
        depth: prop.sx + prop.sw * 0.5 + prop.sy + prop.sh * 0.5 + 0.1,
        padX: 8,
        padY: 6,
      });
    } else {
      const pm = getPropRenderMetrics(prop, assets);
      occludables.push({
        minX: pPos.x - pm.anchorX * pm.drawW,
        maxX: pPos.x + (1 - pm.anchorX) * pm.drawW,
        minY: pPos.y + pm.yOff - pm.drawH,
        maxY: pPos.y + pm.yOff,
        depth: prop.sx + prop.sw * 0.5 + prop.sy + prop.sh * 0.5 + 0.3,
        padX: 8,
        padY: 8,
      });
    }
  }

  // 4d. Visible Fallen Corpses
  for (const c of map.corpses) {
    if (!isRectVis(c)) continue;
    const cp = footprintCenterToIso(
      c.sx,
      c.sy,
      c.sw,
      c.sh,
      getFootprintElev(map, c.sx, c.sy, c.sw, c.sh),
    );
    occludables.push({
      minX: cp.x - corpseW * 0.45,
      maxX: cp.x + corpseW * 0.45,
      minY: cp.y + 11 - corpseH,
      maxY: cp.y + 8,
      depth: c.sx + c.sw * 0.5 + c.sy + c.sh * 0.5 + 0.15,
      padX: 8,
      padY: 6,
    });
  }

  // 4e. Visible Conjure Mist Clouds & Disease Clouds
  for (const mist of map.mists) {
    const mistNearVis =
      !showFogOfWar ||
      isRectVis({
        sx: Math.max(0, mist.sx - SUB),
        sy: Math.max(0, mist.sy - SUB),
        sw: mist.sw + SUB * 2,
        sh: mist.sh + SUB * 2,
      });
    if (!mistNearVis) continue;
    const mp = footprintCenterToIso(
      mist.sx,
      mist.sy,
      mist.sw,
      mist.sh,
      getFootprintElev(map, mist.sx, mist.sy, mist.sw, mist.sh),
    );
    occludables.push({
      minX: mp.x - 28,
      maxX: mp.x + 28,
      minY: mp.y - 44,
      maxY: mp.y + 8,
      depth: mist.sx + mist.sw * 0.5 + mist.sy + mist.sh * 0.5 + 1.2,
      padX: 8,
      padY: 8,
    });
  }

  for (const dc of map.diseaseClouds) {
    if (showFogOfWar && !isRectVis(dc) && !isRectExp(dc)) continue;
    const dp = footprintCenterToIso(
      dc.sx,
      dc.sy,
      dc.sw,
      dc.sh,
      getFootprintElev(map, dc.sx, dc.sy, dc.sw, dc.sh),
    );
    occludables.push({
      minX: dp.x - 26,
      maxX: dp.x + 26,
      minY: dp.y - 34,
      maxY: dp.y + 12,
      depth: dc.sx + dc.sw * 0.5 + dc.sy + dc.sh * 0.5 + 1.1,
      padX: 8,
      padY: 8,
    });
  }

  // 4f. Dog Rat Scent '?' blips
  if (showFogOfWar && state.scentDetectedBlips.length > 0) {
    for (const st of state.scentDetectedBlips) {
      const sp = footprintCenterToIso(
        st.sx,
        st.sy,
        st.sw,
        st.sh,
        getFootprintElev(map, st.sx, st.sy, st.sw, st.sh),
      );
      occludables.push({
        minX: sp.x - 16,
        maxX: sp.x + 16,
        minY: sp.y - 38,
        maxY: sp.y + 8,
        depth: st.sx + st.sw * 0.5 + st.sy + st.sh * 0.5 + 0.6,
        padX: 8,
        padY: 8,
      });
    }
  }

  // 4g. Active cursor-hovered movement shadow / deployment / ability placement preview
  for (let i = 0; i < cursorOccluderBoxes.length; i++) {
    occludables.push(cursorOccluderBoxes[i]);
  }

  // Fast lookup of walkable non-building 4x4 macro floor tiles for Tier 1 building cutaway
  const walkableMacro = new Uint8Array(map.width * map.height);
  for (let my = 0; my < map.height; my++) {
    const subRow = my * SUB * map.subWidth;
    const macroRow = my * map.width;
    for (let mx = 0; mx < map.width; mx++) {
      if (
        !buildingMacroKeys.has(tileKey(mx, my)) &&
        map.subBlockMove[subRow + mx * SUB] === 0
      ) {
        walkableMacro[macroRow + mx] = 1;
      }
    }
  }
  const tileHalfW = getConfig('isoTileWidth') * 0.5;
  const tileHalfH = getConfig('isoTileHeight') * 0.5;

  // 5. Depth-sorted draw list (by exact sub-square center depth!)
  type DrawItem = {
    depth: number;
    draw: () => void;
  };
  const drawList: DrawItem[] = [];

  for (const prop of map.props) {
    if (prop.kind === 'sewer_grate') continue;
    const vis = isRectVis(prop);
    const exp = isRectExp(prop);
    const propDepth = prop.sx + prop.sw * 0.5 + prop.sy + prop.sh * 0.5 + 0.3;

    let occludedBehind: OccluderBox[] | undefined;
    let occludedFloorTiles: FloorCutawayDiamond[] | undefined;
    if (prop.kind === 'building') {
      const bElev = getFootprintElev(map, prop.sx, prop.sy, prop.sw, prop.sh);
      const bPos = footprintCenterToIso(prop.sx, prop.sy, prop.sw, prop.sh, bElev);
      const bm = getPropRenderMetrics(prop, assets);
      const fullBuildingBox = {
        minX: bPos.x - bm.anchorX * bm.drawW,
        maxX: bPos.x + (1 - bm.anchorX) * bm.drawW,
        minY: bPos.y + bm.yOff - bm.drawH,
        maxY: bPos.y + bm.yOff,
      };
      const buildingBox = {
        minX: fullBuildingBox.minX + 2,
        maxX: fullBuildingBox.maxX - 2,
        minY: fullBuildingBox.minY + 2,
        maxY: fullBuildingBox.maxY - 1,
      };
      for (let i = 0; i < occludables.length; i++) {
        const item = occludables[i];
        if (propDepth > item.depth && boxesOverlap(buildingBox, item)) {
          if (!occludedBehind) occludedBehind = [];
          occludedBehind.push(item);
        }
      }

      // Detect walkable non-building 4x4 macro floor tiles behind this building (tileDepth < buildingDepth)
      // in the tight local isometric neighborhood behind (bMx, bMy).
      const bMx = Math.floor(prop.sx / SUB);
      const bMy = Math.floor(prop.sy / SUB);
      for (let v = -1; v >= -9; v--) {
        for (let u = -2; u <= 2; u++) {
          if (((u + v) & 1) !== 0) continue;
          const mx = bMx + ((u + v) >> 1);
          const my = bMy + ((v - u) >> 1);
          if (mx < 0 || my < 0 || mx >= map.width || my >= map.height) continue;
          if (walkableMacro[my * map.width + mx] === 0) continue;

          const tElev = getElevationAtMacro(map, mx, my);
          const tPos = gridToIso(mx, my, tElev);
          // Exact isometric diamond vs building AABB intersection test
          const nearX = Math.max(
            fullBuildingBox.minX,
            Math.min(fullBuildingBox.maxX, tPos.x),
          );
          const nearY = Math.max(
            fullBuildingBox.minY,
            Math.min(fullBuildingBox.maxY, tPos.y),
          );
          if (
            Math.abs(nearX - tPos.x) / tileHalfW +
              Math.abs(nearY - tPos.y) / tileHalfH <=
            1.0
          ) {
            if (!occludedFloorTiles) occludedFloorTiles = [];
            occludedFloorTiles.push({cx: tPos.x, cy: tPos.y});
          }
        }
      }
    }

    drawList.push({
      depth: propDepth,
      draw: () =>
        drawProp(
          ctx,
          prop,
          map,
          assets,
          time,
          vis,
          exp,
          occludedBehind,
          occludedFloorTiles,
        ),
    });
  }

  for (const aux of state.auxiliaries) {
    if (!aux.alive) continue;
    if (showFogOfWar && !isAuxVisibleToPlayer(state, aux)) continue;
    const isAuxDeploySel =
      state.phase === 'deployment' &&
      state.selectedDeployEntity?.type === 'aux' &&
      state.selectedDeployEntity.id === aux.id;
    drawList.push({
      depth: aux.renderSx + aux.sw * 0.5 + aux.renderSy + aux.sh * 0.5 + 0.5,
      draw: () => drawAuxiliary(ctx, aux, map, assets, time, isAuxDeploySel, multiplayerPlayerIds),
    });
  }

  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (showFogOfWar && !isUnitVisibleToPlayer(state, unit)) continue;
    const isDeploySel =
      state.phase === 'deployment' &&
      state.selectedDeployEntity?.type === 'unit' &&
      state.selectedDeployEntity.id === unit.id;
    const isAct = activeUnit?.id === unit.id || isDeploySel;
    const isInsp = state.inspectedUnitId === unit.id || isDeploySel;
    const isEng = activeUnit ? areUnitsEngaged(activeUnit, unit, map) : false;
    drawList.push({
      depth: unit.renderSx + unit.sw * 0.5 + unit.renderSy + unit.sh * 0.5 + 0.8,
      draw: () => drawUnitToken(ctx, unit, isAct, isInsp, isEng, map, assets, time, multiplayerPlayerIds),
    });
  }

  for (const mist of map.mists) {
    const mistNearVis =
      !showFogOfWar ||
      isRectVis({
        sx: Math.max(0, mist.sx - SUB),
        sy: Math.max(0, mist.sy - SUB),
        sw: mist.sw + SUB * 2,
        sh: mist.sh + SUB * 2,
      });
    if (!mistNearVis) continue;
    drawList.push({
      depth: mist.sx + mist.sw * 0.5 + mist.sy + mist.sh * 0.5 + 1.2,
      draw: () => {
        const mp = footprintCenterToIso(
          mist.sx,
          mist.sy,
          mist.sw,
          mist.sh,
          getFootprintElev(map, mist.sx, mist.sy, mist.sw, mist.sh),
        );
        for (let i = 0; i < 3; i++) {
          const ox = Math.sin(time * 1.4 + i * 2.1 + mist.sx * 0.25) * 14;
          const oy = -18 - i * 8 + Math.cos(time * 1.2 + i) * 4;
          const grad = ctx.createRadialGradient(mp.x + ox, mp.y + oy, 4, mp.x + ox, mp.y + oy, 32);
          grad.addColorStop(0, 'rgba(167, 139, 250, 0.42)');
          grad.addColorStop(0.6, 'rgba(78, 227, 193, 0.20)');
          grad.addColorStop(1, 'rgba(167, 139, 250, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(mp.x + ox, mp.y + oy, 32, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }

  for (const dc of map.diseaseClouds) {
    if (showFogOfWar && !isRectVis(dc) && !isRectExp(dc)) continue;
    drawList.push({
      depth: dc.sx + dc.sw * 0.5 + dc.sy + dc.sh * 0.5 + 1.1,
      draw: () => {
        const elev = getFootprintElev(map, dc.sx, dc.sy, dc.sw, dc.sh);
        const dp = footprintCenterToIso(dc.sx, dc.sy, dc.sw, dc.sh, elev);
        traceSubRectDiamond(ctx, dc.sx, dc.sy, dc.sw, dc.sh, elev, 0.14);
        ctx.fillStyle = 'rgba(101, 163, 13, 0.24)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
          const ang = time * 1.9 + i * 2.1 + dc.sx * 0.35;
          const ox = Math.cos(ang) * 14;
          const oy = -12 - i * 6 + Math.sin(ang * 1.2) * 4;
          const grad = ctx.createRadialGradient(dp.x + ox, dp.y + oy, 3, dp.x + ox, dp.y + oy, 26);
          grad.addColorStop(0, 'rgba(163, 230, 53, 0.44)');
          grad.addColorStop(0.6, 'rgba(101, 163, 13, 0.22)');
          grad.addColorStop(1, 'rgba(77, 124, 15, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(dp.x + ox, dp.y + oy, 26, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }

  drawList.sort((a, b) => a.depth - b.depth);
  for (const item of drawList) {
    item.draw();
  }

  // 5.2 Low-profile / pushed-back desaturated foreground outer-city scenery
  // Drawn before top tactical movement overlay, overhead bars, tooltips, and floating combat VFX
  // so playable units, UI bars, and edge objectives always stay 100% crisp and legible!
  if (map.outerCity) {
    drawOuterCityProps(
      ctx,
      map.outerCity.frontProps,
      assets,
      viewMinX,
      viewMaxX,
      viewMinY,
      viewMaxY,
    );
  }

  // 5.5 TOP TACTICAL MOVEMENT OVERLAY PASS
  // Drawn AFTER ground tiles, elevation terraces/walls, corpses, map features/props, auxiliaries,
  // and characters so the movement grid, path, and destination shadow highlight cleanly OVER everything!
  if (isMoveHighlightActive && activeUnit && state.reachable) {
    drawReachableRegion(
      ctx,
      map,
      state.reachable.coveredMask,
      state.reachable.disengageRisk,
    );

    if (preview && preview.kind === 'move') {
      const destRect: SubRect = {
        sx: preview.targetSx,
        sy: preview.targetSy,
        sw: preview.targetSw,
        sh: preview.targetSh,
      };
      const engages = Boolean(preview.engagesVisibleEnemy);
      const path = getReachablePath(state.reachable, destRect.sx, destRect.sy);
      if (path.length > 0) {
        const pathColor = engages
          ? '#ef4444'
          : preview.disengageRisk
          ? THEME.colors.lanternAmber
          : THEME.colors.playerTeal;
        ctx.save();
        ctx.strokeStyle = 'rgba(10, 12, 18, 0.6)';
        ctx.lineWidth = 5;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -time * 24;
        ctx.beginPath();
        const startPos = footprintCenterToIso(
          activeUnit.sx,
          activeUnit.sy,
          activeUnit.sw,
          activeUnit.sh,
          getFootprintElev(map, activeUnit.sx, activeUnit.sy, activeUnit.sw, activeUnit.sh),
        );
        ctx.moveTo(startPos.x, startPos.y);
        let endPos = startPos;
        for (const step of path) {
          const sp = footprintCenterToIso(
            step.sx,
            step.sy,
            activeUnit.sw,
            activeUnit.sh,
            getFootprintElev(map, step.sx, step.sy, activeUnit.sw, activeUnit.sh),
          );
          ctx.lineTo(sp.x, sp.y);
          endPos = sp;
        }
        ctx.stroke();

        ctx.strokeStyle = pathColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Crisp path endpoint marker (red when engaging a visible enemy!)
        ctx.setLineDash([]);
        ctx.fillStyle = engages ? '#ef4444' : pathColor;
        ctx.strokeStyle = engages ? '#fecaca' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(endPos.x, endPos.y, engages ? 5.2 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      drawMoveDestinationShadow(
        ctx,
        map,
        destRect,
        activeUnit,
        engages,
        Boolean(preview.disengageRisk),
        time,
      );
    }
  }

  // 5.8 OVERHEAD UNIT & AUXILIARY BARS / STATUS BADGES PASS
  // Drawn AFTER the top movement grid overlay so HP, Mana, Armor pips, and status badges stay crisp & legible!
  for (const aux of state.auxiliaries) {
    if (!aux.alive) continue;
    if (showFogOfWar && !isAuxVisibleToPlayer(state, aux)) continue;
    drawAuxOverheadUI(ctx, aux, map, assets, multiplayerPlayerIds);
  }
  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (showFogOfWar && !isUnitVisibleToPlayer(state, unit)) continue;
    drawUnitOverheadUI(ctx, unit, map, assets, multiplayerPlayerIds);
  }

  // Overhead "ACT AFTER" badges for eligible Delay Turn allies so labels never hide behind sprites
  if (
    state.delayPickerOpen &&
    activeUnit &&
    activeUnit.team === 'player' &&
    !state.ended &&
    !state.pendingBattleEnd
  ) {
    const delayAllies = getEligibleDelayAllies(state, activeUnit);
    for (const ally of delayAllies) {
      const aPos = getUnitWorldPos(ally, map);
      const am = getUnitSpriteMetrics(ally, aPos, assets);
      const label = 'ACT AFTER';
      ctx.save();
      ctx.font = 'bold 7px "Press Start 2P", "Silkscreen", monospace';
      const bw = Math.max(66, Math.ceil(ctx.measureText(label).width) + 12);
      const bh = 16;
      const bx = Math.round(aPos.x - bw * 0.5);
      const by = Math.round(am.barTopY - 24);
      drawGothicPixelBox(ctx, bx, by, bw, bh, {
        borderColor: '#55a8db',
        fillColor: '#1e1930',
        rivets: false,
        cracks: false,
      });
      ctx.fillStyle = '#e3d9c3';
      ctx.textAlign = 'center';
      ctx.fillText(label, Math.round(aPos.x), by + 11);
      ctx.restore();
    }
  }

  // Rat Guard Intercept Blow shield tether
  for (const guard of state.units) {
    if (!guard.alive || !guard.guardingAllyId) continue;
    if (showFogOfWar && !isUnitVisibleToPlayer(state, guard)) continue;
    const ally = state.units.find((u) => u.alive && u.id === guard.guardingAllyId);
    if (!ally || subChebyshevDist(guard, ally) > SUB) continue;
    const gp = getUnitWorldPos(guard, map);
    const ap = getUnitWorldPos(ally, map);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(gp.x, gp.y - 22);
    ctx.lineTo(ap.x, ap.y - 22);
    ctx.stroke();
    ctx.restore();
  }

  // Spirit Binder <-> Phylactery soul tether
  for (const aux of state.auxiliaries) {
    if (!aux.alive || aux.kind !== 'phylactery' || !aux.ownerUnitId) continue;
    if (showFogOfWar && !isAuxVisibleToPlayer(state, aux)) continue;
    const owner = state.units.find((u) => u.alive && u.id === aux.ownerUnitId);
    if (!owner || (showFogOfWar && !isUnitVisibleToPlayer(state, owner))) continue;
    const ap = getAuxAnchorWorldPos(aux, map);
    const op = getUnitWorldPos(owner, map);
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(ap.x, ap.y - 24);
    ctx.lineTo(op.x, op.y - 28);
    ctx.stroke();
    ctx.restore();
  }

  // Dog Rat Passive: Scent '?' markers (7 spaces = 14 sub-squares outside squad LOS)
  if (showFogOfWar && state.scentDetectedBlips.length > 0) {
    for (const st of state.scentDetectedBlips) {
      const elev = getFootprintElev(map, st.sx, st.sy, st.sw, st.sh);
      const sp = footprintCenterToIso(st.sx, st.sy, st.sw, st.sh, elev);
      const pulse = 0.65 + Math.sin(time * 4.5 + st.sx * 0.4 + st.sy * 0.25) * 0.3;
      const bob = Math.sin(time * 3.2 + st.sx * 0.25) * 3.5;

      traceSubRectDiamond(ctx, st.sx, st.sy, st.sw, st.sh, elev, 0.35);
      ctx.fillStyle = `rgba(217, 119, 6, ${0.18 * pulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.78 * pulse})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      const cy = sp.y - 24 + bob;
      ctx.fillStyle = 'rgba(15, 18, 26, 0.88)';
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 17px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde047';
      ctx.fillText('?', sp.x, cy + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  // 6. Visual LOS Ray & Intervening Cover Badges (capture screen coords for crisp 1:1 pixel tooltips)
  let deferredMoveTooltip: {wx: number; wy: number; preview: CombatPreview} | null = null;
  let deferredCombatTooltip: {wx: number; wy: number; preview: CombatPreview} | null = null;

  if (isMoveHighlightActive && preview && preview.kind === 'move') {
    const mElev = getFootprintElev(
      map,
      preview.targetSx,
      preview.targetSy,
      preview.targetSw,
      preview.targetSh,
    );
    const mCenter = footprintCenterToIso(
      preview.targetSx,
      preview.targetSy,
      preview.targetSw,
      preview.targetSh,
      mElev,
    );
    deferredMoveTooltip = {wx: mCenter.x, wy: mCenter.y, preview};
  }

  if (
    activeUnit &&
    preview &&
    (preview.kind === 'ranged' || preview.kind === 'melee' || preview.kind === 'spell')
  ) {
    const aPos = getUnitWorldPos(activeUnit, map);
    const tElev = getFootprintElev(
      map,
      preview.targetSx,
      preview.targetSy,
      preview.targetSw,
      preview.targetSh,
    );
    const tPos = footprintCenterToIso(
      preview.targetSx,
      preview.targetSy,
      preview.targetSw,
      preview.targetSh,
      tElev,
    );

    ctx.save();
    ctx.strokeStyle = preview.hasLOS
      ? preview.kind === 'spell'
        ? '#557db5'
        : '#bd3c3c'
      : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(aPos.x, aPos.y - 26);
    ctx.lineTo(tPos.x, tPos.y - 26);
    ctx.stroke();
    ctx.restore();

    for (const cp of preview.interveningCoverProps) {
      const cElev = getFootprintElev(map, cp.sx, cp.sy, cp.sw, cp.sh);
      const cPos = footprintCenterToIso(cp.sx, cp.sy, cp.sw, cp.sh, cElev);
      traceSubRectDiamond(ctx, cp.sx, cp.sy, cp.sw, cp.sh, cElev, 0.08);
      ctx.strokeStyle = '#c7a75e';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawGothicPixelBox(ctx, Math.round(cPos.x - 24), Math.round(cPos.y - 29), 48, 16, {
        borderColor: '#9e8042',
        rivets: false,
        cracks: false,
      });
      ctx.font = 'bold 8px "Press Start 2P", "Silkscreen", monospace';
      ctx.fillStyle = '#dec072';
      ctx.textAlign = 'center';
      ctx.fillText(`-${cp.cover}%`, Math.round(cPos.x), Math.round(cPos.y - 17));
    }

    let badgeAnchorY = tPos.y - 84;
    const hoveredTargetUnit = state.units.find(
      (u) =>
        u.alive &&
        u.sx === preview.targetSx &&
        u.sy === preview.targetSy &&
        (!showFogOfWar || isUnitVisibleToPlayer(state, u)),
    );
    if (hoveredTargetUnit) {
      const tm = getUnitSpriteMetrics(hoveredTargetUnit, tPos, assets);
      badgeAnchorY = tm.barTopY - 12;
    } else {
      const hoveredTargetAux = state.auxiliaries.find(
        (a) =>
          a.alive &&
          a.sx === preview.targetSx &&
          a.sy === preview.targetSy &&
          (!showFogOfWar || isAuxVisibleToPlayer(state, a)),
      );
      if (hoveredTargetAux) {
        const am = getAuxSpriteMetrics(
          hoveredTargetAux,
          getAuxAnchorWorldPos(hoveredTargetAux, map),
          assets,
        );
        badgeAnchorY = am.barTopY - 12;
      }
    }

    deferredCombatTooltip = {wx: tPos.x, wy: badgeAnchorY, preview};
  }

  // 7. Combat Projectiles & Slash Arcs
  for (const p of state.projectiles) {
    const t = Math.min(1, p.age / Math.max(0.01, p.duration));
    const from = subCornerToIso(p.fromSx, p.fromSy, p.fromElev);
    const to = subCornerToIso(p.toSx, p.toSy, p.toElev);

    if (p.kind === 'slash') {
      ctx.save();
      ctx.strokeStyle = `rgba(248, 250, 252, ${1 - t})`;
      ctx.lineWidth = 4 * (1 - t * 0.5);
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.beginPath();
      ctx.arc(to.x, to.y - 24, Math.max(0, 22 + t * 10), ang - 0.9, ang + 0.9);
      ctx.stroke();
      ctx.restore();
    } else if (p.kind === 'grapple') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y - 26);
      ctx.lineTo(from.x + (to.x - from.x) * t, from.y - 26 + (to.y - from.y) * t);
      ctx.stroke();
    } else if (p.kind === 'iron_bolt') {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const arc = Math.sin(t * Math.PI) * 10;
      const px = from.x + dx * t;
      const py = from.y - 24 + dy * t - arc;
      const ang = Math.atan2(dy - Math.cos(t * Math.PI) * 10 * Math.PI, dx);
      ctx.save();
      // Faint wind/motion streak
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(ang) * 28, py - Math.sin(ang) * 28);
      ctx.lineTo(px, py);
      ctx.stroke();
      // Heavy wooden shaft & iron head
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(1, -3.5);
      ctx.lineTo(1, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      const px = from.x + (to.x - from.x) * t;
      const py = from.y - 26 + (to.y - from.y) * t - Math.sin(t * Math.PI) * 18;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.kind === 'bolt' ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - (to.x - from.x) * 0.14, py - (to.y - from.y) * 0.14);
      ctx.stroke();
    }
  }

  // 8. Combat Bursts
  for (const b of state.bursts) {
    const bx = Math.max(0, Math.min(map.subWidth - 1, Math.floor(b.sx)));
    const by = Math.max(0, Math.min(map.subHeight - 1, Math.floor(b.sy)));
    if (showFogOfWar && !isSubVisibleToPlayer(state, bx, by)) continue;
    const t = Math.min(1, b.age / Math.max(0.01, b.duration));
    const bp = subCornerToIso(b.sx, b.sy, b.elev);
    const alpha = Math.max(0, 1 - t);
    if (b.kind === 'ring') {
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.ellipse(bp.x, bp.y, Math.max(0, b.radius * t), Math.max(0, b.radius * 0.5 * t), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = b.color;
      ctx.globalAlpha = alpha * 0.85;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + t * 1.4;
        const dist = b.radius * t;
        const r = Math.max(0, (1 - t) * 5.5);
        ctx.beginPath();
        ctx.arc(bp.x + Math.cos(ang) * dist, bp.y - 18 + Math.sin(ang) * dist * 0.5, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // 9. Floating Combat Numbers
  for (const ft of state.floatingTexts) {
    const fx = Math.max(0, Math.min(map.subWidth - 1, Math.floor(ft.sx)));
    const fy = Math.max(0, Math.min(map.subHeight - 1, Math.floor(ft.sy)));
    if (showFogOfWar && !isSubVisibleToPlayer(state, fx, fy)) continue;
    const t = Math.min(1, ft.age / Math.max(0.01, ft.duration));
    const fp = subCornerToIso(ft.sx, ft.sy, ft.elev);
    let baseTopY = fp.y - 48;
    const occUnit = state.units.find(
      (u) => u.alive && footprintContainsSub(u, fx, fy),
    );
    if (occUnit) {
      baseTopY = getUnitSpriteMetrics(occUnit, fp, assets).barTopY - 8;
    } else {
      const occAux = state.auxiliaries.find(
        (a) => a.alive && footprintContainsSub(a, fx, fy),
      );
      if (occAux) {
        baseTopY = getAuxSpriteMetrics(occAux, fp, assets).barTopY - 8;
      }
    }
    const drawY = baseTopY - t * 36;
    const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${Math.round(13 * (ft.scale ?? 1))}px monospace`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 3.5;
    ctx.strokeText(ft.text, fp.x, drawY);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, fp.x, drawY);
    ctx.restore();
  }

  ctx.restore();

  // 10. Foreground Weather Veil / Default Gothic Motes
  if (weatherPool && weather !== 'none') {
    drawForegroundWeatherVeil(ctx, weather, weatherPool, cam, canvasWidth, canvasHeight, time);
  } else {
    for (const p of ambient) {
      if (p.kind === 'fog') {
        const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, Math.max(10, p.size));
        grad.addColorStop(0, `rgba(180, 196, 214, ${p.alpha})`);
        grad.addColorStop(1, 'rgba(180, 196, 214, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0, p.size), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(218, 224, 234, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0, p.size), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 11. Crisp 1:1 Screen-Space Gothic Pixel Hit-Chance Tooltip & Move Preview Badge
  if (deferredMoveTooltip) {
    const sx = (deferredMoveTooltip.wx - cam.x) * cam.zoom + canvasWidth * 0.5 + shakeX;
    const sy = (deferredMoveTooltip.wy - cam.y) * cam.zoom + canvasHeight * 0.5 + shakeY;
    drawMovePreviewBadgeScreen(
      ctx,
      sx,
      sy,
      canvasWidth,
      canvasHeight,
      deferredMoveTooltip.preview,
    );
  }
  if (deferredCombatTooltip) {
    const sx = (deferredCombatTooltip.wx - cam.x) * cam.zoom + canvasWidth * 0.5 + shakeX;
    const sy = (deferredCombatTooltip.wy - cam.y) * cam.zoom + canvasHeight * 0.5 + shakeY;
    drawGothicHitChanceTooltipScreen(
      ctx,
      sx,
      sy,
      canvasWidth,
      canvasHeight,
      deferredCombatTooltip.preview,
    );
  }
}
