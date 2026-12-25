import {getConfig} from '../constants';
import {gameAudio} from '../utils/helper';
import {
  areFootprintsOrthogonallyAdjacent,
  areUnitsEngaged,
  buildMistMaskForObserver,
  computeCoverAndLOS,
  computeReachableSubs,
  DISENGAGE_GRACE_SUB_SQUARES,
  footprintContainsSub,
  footprintsOverlap,
  generateTacticalMap,
  getApCostForSubSteps,
  getDisengageCheckState,
  getEffectiveSpeed,
  getEngagedEnemies,
  getFootprintElev,
  getMoveBudgetSubsForAp,
  getPropAtSub,
  getReachableMoveInfo,
  getReachablePath,
  getUnitEffectiveSpacesPerAp,
  getUnitSubSquaresPerAp,
  hasFootprintLOS,
  hasSubLOS,
  inFootprintBounds,
  inSubBounds,
  isFootprintInDeployZone,
  isFootprintOnMapEdge,
  isFootprintWalkable,
  resolveReachableAnchor,
  resolveValidPlacementAnchor,
  SUB,
  subCenterDist,
  subChebyshevDist,
} from './mapGen';
import {
  ABILITY_DEFS,
  applyDifficultyIncome,
  AUXILIARY_DEFS,
  CONSUMABLE_DEFS,
  createUnit,
  EQUIPMENT_DEFS,
  FACTION_INFO,
  generateEnemyWarband,
  getAuxiliariesForFaction,
  getDifficultyModifiers,
  getKillXpForTier,
  getUnitMaxHp,
  getUnitMaxMana,
  getUnitVisionSpaces,
  nextUid,
  UNIT_DEFS,
} from './roster';
import {
  AbilityId,
  AftermathReport,
  AuxiliaryKind,
  BattleAuxiliary,
  BattleState,
  BattleUnit,
  CampaignState,
  CombatPreview,
  ConsumableId,
  EquipmentId,
  HoveredSubCursor,
  MissionContract,
  RolledStats,
  RosterAuxiliary,
  RosterUnit,
  SelectedActionMode,
  SubRect,
  TacticalMap,
  UnitKind,
} from './types';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clampPct(val: number): number {
  return Math.max(5, Math.min(95, Math.round(val)));
}

export function addLog(state: BattleState, msg: string): void {
  state.combatLog = [msg, ...state.combatLog].slice(0, 32);
}

export function spawnFloatingText(
  state: BattleState,
  sx: number,
  sy: number,
  text: string,
  color: string,
  scale = 1,
  sw = SUB,
  sh = SUB,
): void {
  state.floatingTexts.push({
    id: nextUid('ft'),
    sx: sx + sw * 0.5,
    sy: sy + sh * 0.5,
    elev: getFootprintElev(state.map, sx, sy, sw, sh),
    text,
    color,
    age: 0,
    duration: 1.15,
    scale,
  });
}

export function spawnBurst(
  state: BattleState,
  sx: number,
  sy: number,
  color: string,
  kind: 'dust' | 'blood' | 'arcane' | 'bone' | 'mist' | 'ring' | 'toxic',
  radius = 34,
  sw = SUB,
  sh = SUB,
): void {
  state.bursts.push({
    id: nextUid('burst'),
    sx: sx + sw * 0.5,
    sy: sy + sh * 0.5,
    elev: getFootprintElev(state.map, sx, sy, sw, sh),
    color,
    kind,
    age: 0,
    duration: kind === 'ring' ? 0.65 : 0.45,
    radius,
  });
}

export function spawnProjectile(
  state: BattleState,
  from: SubRect,
  to: SubRect,
  color: string,
  kind: 'arrow' | 'knife' | 'bolt' | 'iron_bolt' | 'grapple' | 'slash' | 'sling',
): void {
  state.projectiles.push({
    id: nextUid('proj'),
    fromSx: from.sx + from.sw * 0.5,
    fromSy: from.sy + from.sh * 0.5,
    fromElev: getFootprintElev(state.map, from.sx, from.sy, from.sw, from.sh),
    toSx: to.sx + to.sw * 0.5,
    toSy: to.sy + to.sh * 0.5,
    toElev: getFootprintElev(state.map, to.sx, to.sy, to.sw, to.sh),
    color,
    kind,
    age: 0,
    duration: kind === 'iron_bolt' ? 0.18 : kind === 'slash' ? 0.22 : 0.28,
  });
}

function makeBattleUnit(
  ru: RosterUnit,
  team: 'player' | 'enemy',
  sx: number,
  sy: number,
  isBoss = false,
): BattleUnit {
  const canUseGear = UNIT_DEFS[ru.kind].canUseGear;
  const effEquipment = canUseGear ? ru.equipment : null;
  const effConsumable = canUseGear ? ru.consumable : null;
  const maxHp = getUnitMaxHp(ru) + (isBoss ? 8 : 0);
  const maxMana = getUnitMaxMana(ru);
  return {
    id: nextUid(team === 'player' ? 'pu' : 'eu'),
    rosterId: team === 'player' ? ru.id : null,
    name: ru.name,
    kind: ru.kind,
    tier: ru.tier,
    team,
    sx,
    sy,
    sw: SUB, // 2x2 = 4 sub-squares
    sh: SUB,
    renderSx: sx,
    renderSy: sy,
    facing: team === 'player' ? 'right' : 'left',
    level: ru.level,
    hp: maxHp,
    maxHp,
    mana: maxMana,
    maxMana,
    armor: effEquipment === 'cuirass' ? 1 : 0,
    ap: 0,
    apBank: 0,
    moveApSpentThisTurn: 0,
    moveSubUsedThisTurn: 0,
    disengagedFromIds: [],
    disengageGraceSubRemaining: 0,
    initiativeRoll: 0,
    hasActedThisRound: false,
    hasDelayedThisRound: false,
    deferredTurnState: null,
    stats: {...ru.stats},
    abilityRanks: {...ru.abilityRanks},
    cooldowns: {},
    equipment: effEquipment,
    consumable: effConsumable,
    throwingKnivesAmmo: effEquipment === 'throwing_knives' ? 3 : 0,
    paralyzedApDrain: 0,
    enragedTurns: 0,
    lifeBaneTurns: 0,
    lifeBaneDie: 3,
    deathsGraspTurns: 0,
    deathsGraspPenalty: 0,
    sickenedTurns: 0,
    guardingAllyId: null,
    ratEnrageStacks: [],
    plaguedTurns: 0,
    diseasedTurns: 0,
    sewerRotTurns: 0,
    sewerRotDie: 1,
    frenzyActive: false,
    concealedTurns: 0,
    concealedBonusPct: 0,
    feedBonusDmg: 0,
    regenTurns: 0,
    ownerUnitId: null,
    boundSpectreId: null,
    boundPhylacteryId: null,
    subdueSpectreRank: 1,
    siphonSoulTurns: 0,
    siphonSoulSourceUnitId: null,
    siphonedPotencyBonus: 0,
    icyGraspTurns: 0,
    icyGraspBonusDmg: 0,
    wailTurns: 0,
    wailHitPenaltyPct: 0,
    markedTurns: 0,
    markedBonusPct: 0,
    overwatchActive: false,
    overwatchRank: 0,
    overwatchTriggeredThisCycle: false,
    hamstringTurns: 0,
    hamstringPenalty: 0,
    shieldSelfTurns: 0,
    shieldSelfRangedDefBonus: 0,
    shieldSelfVisionBonus: 0,
    rallyActive: false,
    rallyCritTurns: 0,
    rallyCritBonusPct: 0,
    inspireHitBonusPct: 0,
    saveYourSkinActive: false,
    endureArmorCooldown: 0,
    endureInitStacks: [],
    lustForWarDmgBonus: 0,
    retributionStacks: 0,
    couchLanceActive: false,
    straightLineDirX: 0,
    straightLineDirY: 0,
    straightLineSteps: 0,
    resolveDefTurns: 0,
    resolveDefBonusPct: 0,
    pullingAuxId: null,
    knockbackToggle: (ru.stats?.knockback ?? 0) > 0,
    alive: true,
    fled: false,
    killsThisBattle: 0,
    personalKillXp: 0,
    summoned: ru.summoned,
    isBoss,
    lungeX: 0,
    lungeY: 0,
    lungeTimer: 0,
    hitFlashTimer: 0,
  };
}

function makeBattleAux(
  ra: RosterAuxiliary,
  team: 'player' | 'enemy',
  sx: number,
  sy: number,
): BattleAuxiliary {
  const def = AUXILIARY_DEFS[ra.kind];
  const sw = (def.footprintW ?? 1) * SUB; // 2 (4 sub-sq) or 4 (8 sub-sq for Barricade)
  return {
    id: nextUid('baux'),
    rosterAuxId: team === 'player' ? ra.id : null,
    kind: ra.kind,
    team,
    sx,
    sy,
    sw,
    sh: SUB,
    renderSx: sx,
    renderSy: sy,
    facing: team === 'player' ? 'right' : 'left',
    hp: def.maxHp,
    maxHp: def.maxHp,
    alive: true,
    turnCounter: 0,
    cooldownRemaining: def.startsOnCooldown && def.cooldown ? def.cooldown : 0,
  };
}

/**
 * Computes effective combat stats after active status debuffs & passives.
 */
export function getEffectiveStats(unit: BattleUnit): RolledStats {
  const strPen = unit.plaguedTurns > 0 ? 2 : 0;
  const dexPen = (unit.plaguedTurns > 0 ? 2 : 0) + (unit.diseasedTurns > 0 ? 1 : 0);
  const hamstringPen = unit.hamstringTurns > 0 ? unit.hamstringPenalty : 0;
  const intPen = unit.siphonSoulTurns > 0 ? 1 : 0;
  const rodentRef = unit.abilityRanks.rodent_reflexes ?? 0;
  const phylacteryRank = unit.abilityRanks.phylactery ?? 0;
  const shieldRangedDef = unit.shieldSelfTurns > 0 ? unit.shieldSelfRangedDefBonus : 0;
  const endureInit = unit.endureInitStacks.length;
  return {
    damage: unit.stats.damage - strPen,
    knockback: Math.max(0, unit.stats.knockback - strPen),
    meleeSkill: unit.stats.meleeSkill - strPen,
    hpBonus: unit.stats.hpBonus - strPen,
    speed: unit.stats.speed - dexPen - hamstringPen,
    apBonus: unit.stats.apBonus - dexPen,
    meleeDef: unit.stats.meleeDef + rodentRef - dexPen,
    rangedDef: unit.stats.rangedDef + shieldRangedDef - dexPen,
    initiative: unit.stats.initiative + endureInit - dexPen,
    rangedSkill: unit.stats.rangedSkill,
    vision: unit.stats.vision,
    critChance: unit.stats.critChance,
    critMod: unit.stats.critMod,
    power: unit.stats.power + phylacteryRank - intPen,
    manaBonus: unit.stats.manaBonus + phylacteryRank - intPen,
    resistance: unit.stats.resistance - intPen,
    potency: unit.stats.potency + unit.siphonedPotencyBonus - intPen,
  };
}

/**
 * Returns the 2x2 macro-tile (4x4 sub-square on SUB=2) consecrated ground rectangle centered on cursor.
 */
export function getConsecratedAreaRect(
  targetSx: number,
  targetSy: number,
  map: TacticalMap,
): SubRect {
  const size = 2 * SUB; // 4x4 sub-squares (2x2 macro tiles)
  const sx = Math.max(0, Math.min(map.subWidth - size, targetSx - Math.floor((size - SUB) / 2)));
  const sy = Math.max(0, Math.min(map.subHeight - size, targetSy - Math.floor((size - SUB) / 2)));
  return {sx, sy, sw: size, sh: size};
}

export function isUnitOnConsecratedGround(
  state: BattleState,
  unit: BattleUnit,
): boolean {
  return state.map.consecratedZones.some(
    (z) => z.casterTeam === unit.team && footprintsOverlap(unit, z),
  );
}

/**
 * Snaps an arbitrary delta vector to the nearest straight cardinal or diagonal direction.
 */
export function snapChargeDirection(
  fromSx: number,
  fromSy: number,
  toSx: number,
  toSy: number,
): {dx: number; dy: number} | null {
  const vx = toSx - fromSx;
  const vy = toSy - fromSy;
  if (Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01) return null;
  const ang = Math.atan2(vy, vx);
  const oct = Math.round(ang / (Math.PI / 4));
  const map: Record<number, {dx: number; dy: number}> = {
    0: {dx: 1, dy: 0},
    1: {dx: 1, dy: 1},
    2: {dx: 0, dy: 1},
    3: {dx: -1, dy: 1},
    4: {dx: -1, dy: 0},
    [-4]: {dx: -1, dy: 0},
    [-3]: {dx: -1, dy: -1},
    [-2]: {dx: 0, dy: -1},
    [-1]: {dx: 1, dy: -1},
  };
  return map[oct] ?? {dx: 1, dy: 0};
}

/**
 * Triggers Baron's Men passive damage reactions & Rally floor check:
 * - Rally: prevents dropping below 1 HP / dying
 * - Craven (Hired Muscle): when damaged down to 1 HP, 30% chance to flee cleanly (no corpse, survives battle!)
 * - Endure (Commander): 30% (+10%/rank) on >0 dmg -> +1 Init (2t, stacks) & +1 Armor (2t CD)
 * - Retribution (War Priest): 50% on >0 dmg -> +1 stack (+5% hit & +1 dmg next attack)
 * - Resolve of the Deserter (Knight): when dropping below half HP (CD 3) -> +1 Armor & +5%*rank Def (2*rank turns)
 */
function onUnitTookHpDamage(
  state: BattleState,
  defender: BattleUnit,
  damageDealt: number,
): void {
  if (damageDealt <= 0) return;

  if (defender.rallyActive && defender.hp < 1) {
    defender.hp = 1;
    spawnFloatingText(state, defender.sx, defender.sy, 'RALLIED (1 HP)', '#fde047', 1.05);
    addLog(state, `${defender.name} refuses to fall under Rally (holds at 1 HP)!`);
  }

  if (defender.alive && defender.hp > 0) {
    // Endure (Commander)
    if (defender.kind === 'commander') {
      const rank = defender.abilityRanks.endure ?? 0;
      if (rank > 0) {
        const chance = 30 + (rank - 1) * 10;
        if (Math.random() * 100 < chance) {
          defender.endureInitStacks.push(2);
          let armorMsg = '';
          if (defender.endureArmorCooldown <= 0) {
            defender.armor += 1;
            defender.endureArmorCooldown = 2;
            armorMsg = ' +1 Armor';
          }
          spawnFloatingText(state, defender.sx, defender.sy, `ENDURE!${armorMsg} +1 Init`, '#f59e0b', 1.05);
          spawnBurst(state, defender.sx, defender.sy, '#f59e0b', 'ring', 32);
          addLog(state, `${defender.name}'s Endure triggers:${armorMsg} +1 Initiative (2t)!`);
        }
      }
    }

    // Retribution (War Priest)
    if (defender.kind === 'war_priest') {
      const rank = defender.abilityRanks.retribution ?? 0;
      if (rank > 0 && Math.random() < 0.5) {
        defender.retributionStacks += 1;
        spawnFloatingText(
          state,
          defender.sx,
          defender.sy,
          `RETRIBUTION x${defender.retributionStacks}!`,
          '#fde047',
          1.0,
        );
        spawnBurst(state, defender.sx, defender.sy, '#fde047', 'ring', 28);
        addLog(
          state,
          `${defender.name} gains Retribution x${defender.retributionStacks} (+${defender.retributionStacks * 5}% hit, +${defender.retributionStacks} dmg next attack)!`,
        );
      }
    }

    // Resolve of the Deserter (Knight)
    if (defender.kind === 'knight') {
      const rank = defender.abilityRanks.resolve_of_the_deserter ?? 0;
      if (
        rank > 0 &&
        defender.hp < defender.maxHp / 2 &&
        (defender.cooldowns.resolve_of_the_deserter ?? 0) === 0
      ) {
        defender.cooldowns.resolve_of_the_deserter = 3;
        defender.armor += 1;
        defender.resolveDefTurns = 2 * rank;
        defender.resolveDefBonusPct = 5 * rank;
        spawnFloatingText(
          state,
          defender.sx,
          defender.sy,
          `RESOLVE! +1 ARM +${5 * rank}% DEF`,
          '#fca5a5',
          1.1,
        );
        spawnBurst(state, defender.sx, defender.sy, '#ef4444', 'ring', 40);
        addLog(
          state,
          `${defender.name}'s Resolve of the Deserter grants +1 Armor and +${5 * rank}% Def (${2 * rank}t)!`,
        );
      }
    }

    // Craven (Hired Muscle): when health reaches 1, 30% chance to flee cleanly (no corpse, survives campaign)
    if (defender.kind === 'hired_muscle' && defender.hp === 1 && Math.random() < 0.3) {
      defender.fled = true;
      defender.alive = false;
      defender.pullingAuxId = null;
      for (const u of state.units) {
        if (u.guardingAllyId === defender.id) u.guardingAllyId = null;
      }
      spawnBurst(state, defender.sx, defender.sy, '#e7e5e4', 'dust', 38);
      spawnFloatingText(state, defender.sx, defender.sy, 'FLED! (CRAVEN)', '#fde68a', 1.15);
      addLog(state, `${defender.name} panics (Craven) and flees the battlefield cleanly!`);
      recalculateBattleVisibility(state);
      checkBattleEndConditions(state);
    }
  }
}

function applyRawNonAttackDamage(
  state: BattleState,
  target: BattleUnit,
  dmg: number,
  killer: BattleUnit | null,
): void {
  if (!target.alive || dmg <= 0) return;
  const nextHp = target.rallyActive
    ? Math.max(1, target.hp - dmg)
    : Math.max(0, target.hp - dmg);
  const dealt = target.hp - nextHp;
  target.hp = nextHp;
  onUnitTookHpDamage(state, target, dealt);
  if (target.alive && target.hp <= 0) {
    handleUnitDeath(state, target, killer);
  }
}

/**
 * Checks if any enemy Shielded Crossbowman with Overwatch ready fires at `mover` after a step.
 * Returns true if `mover` is still alive and able to keep moving.
 */
function checkOverwatchTriggers(
  state: BattleState,
  mover: BattleUnit,
  assistOn: boolean,
): boolean {
  if (!mover.alive) return false;
  for (const ow of state.units) {
    if (!ow.alive || !ow.overwatchActive || ow.team === mover.team) continue;
    const rngSub = UNIT_DEFS[ow.kind].baseRange * SUB;
    if (subChebyshevDist(ow, mover) > rngSub) continue;
    if (!hasFootprintLOS(state.map, ow, mover, ow.id)) continue;

    // Trigger Overwatch once and clear it!
    ow.overwatchActive = false;
    ow.overwatchTriggeredThisCycle = true;
    const bonusDmg = Math.max(1, ow.overwatchRank || 1);
    const faceDx = (mover.sx - ow.sx) - (mover.sy - ow.sy);
    if (faceDx < 0) ow.facing = 'left';
    else if (faceDx > 0) ow.facing = 'right';

    const actualTarget = resolveInterceptBlow(state, mover);
    spawnFloatingText(state, ow.sx, ow.sy, 'OVERWATCH!', '#fde047', 1.15);
    spawnProjectile(state, ow, actualTarget, '#f8fafc', 'arrow');
    gameAudio.playArcadeLaser();

    const calc = computeRangedHitChance(ow, actualTarget, state, assistOn);
    if (Math.random() * 100 < calc.chance) {
      resolveHitDamage(state, ow, actualTarget, false, bonusDmg, 0);
      addLog(state, `${ow.name}'s Overwatch strikes ${actualTarget.name} (+${bonusDmg} dmg, ${calc.chance}%)!`);
    } else {
      spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS (OW)', '#94a3b8');
      addLog(state, `${ow.name}'s Overwatch misses ${actualTarget.name} (${calc.chance}%).`);
    }
    if (!mover.alive || state.ended || state.pendingBattleEnd) return false;
  }
  return mover.alive;
}

export function getBoundSpectre(
  state: BattleState,
  owner: BattleUnit,
): BattleUnit | null {
  if (!owner.boundSpectreId) return null;
  const spec = state.units.find(
    (u) => u.alive && u.id === owner.boundSpectreId && u.ownerUnitId === owner.id,
  );
  return spec ?? null;
}

export function getBoundPhylactery(
  state: BattleState,
  owner: BattleUnit,
): BattleAuxiliary | null {
  if (!owner.boundPhylacteryId) return null;
  const aux = state.auxiliaries.find(
    (a) =>
      a.alive &&
      a.kind === 'phylactery' &&
      a.id === owner.boundPhylacteryId &&
      a.ownerUnitId === owner.id,
  );
  return aux ?? null;
}

export function getImbueIcyGraspActiveTurns(
  state: BattleState,
  owner: BattleUnit,
): number {
  const spec = getBoundSpectre(state, owner);
  if (!spec) return 0;
  return spec.icyGraspTurns > 0 ? spec.icyGraspTurns : 0;
}

function findOpenTileNear(
  map: TacticalMap,
  anchor: SubRect,
  units: BattleUnit[],
  auxiliaries: BattleAuxiliary[],
  maxSpaces = 2,
  ignoreUnitId?: string,
  ignoreAuxId?: string,
): {sx: number; sy: number} | null {
  const offsets: Array<[number, number]> = [
    [SUB, 0], [-SUB, 0], [0, SUB], [0, -SUB],
    [SUB, SUB], [-SUB, SUB], [SUB, -SUB], [-SUB, -SUB],
  ];
  for (const [dx, dy] of offsets) {
    const nx = anchor.sx + dx;
    const ny = anchor.sy + dy;
    if (isFootprintWalkable(map, nx, ny, SUB, SUB, units, auxiliaries, ignoreUnitId, ignoreAuxId)) {
      return {sx: nx, sy: ny};
    }
  }
  if (maxSpaces >= 2) {
    const maxSub = maxSpaces * SUB;
    let best: {sx: number; sy: number; d: number} | null = null;
    for (let dy = -maxSub; dy <= maxSub; dy += 1) {
      for (let dx = -maxSub; dx <= maxSub; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = anchor.sx + dx;
        const ny = anchor.sy + dy;
        if (!isFootprintWalkable(map, nx, ny, SUB, SUB, units, auxiliaries, ignoreUnitId, ignoreAuxId)) {
          continue;
        }
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) {
          best = {sx: nx, sy: ny, d};
        }
      }
    }
    if (best) return {sx: best.sx, sy: best.sy};
  }
  return null;
}

function spawnOrReanchorPhylactery(
  state: BattleState,
  owner: BattleUnit,
): void {
  const phylRank = owner.abilityRanks.phylactery ?? 0;
  if (phylRank <= 0 || !owner.alive) return;

  const existing = getBoundPhylactery(state, owner);
  if (existing) {
    const adj = findOpenTileNear(
      state.map,
      owner,
      state.units,
      state.auxiliaries,
      2,
      undefined,
      existing.id,
    );
    if (adj) {
      existing.sx = adj.sx;
      existing.sy = adj.sy;
      existing.renderSx = adj.sx;
      existing.renderSy = adj.sy;
    }
    return;
  }

  const spawnPos = findOpenTileNear(state.map, owner, state.units, state.auxiliaries, 2);
  if (!spawnPos) return;
  const def = AUXILIARY_DEFS.phylactery;
  const phyl: BattleAuxiliary = {
    id: nextUid('phyl'),
    rosterAuxId: null,
    kind: 'phylactery',
    team: owner.team,
    sx: spawnPos.sx,
    sy: spawnPos.sy,
    sw: SUB,
    sh: SUB,
    renderSx: spawnPos.sx,
    renderSy: spawnPos.sy,
    facing: owner.team === 'player' ? 'right' : 'left',
    hp: def.maxHp,
    maxHp: def.maxHp,
    alive: true,
    turnCounter: 0,
    cooldownRemaining: 0,
    ownerUnitId: owner.id,
    spawnedByAbility: true,
  };
  owner.boundPhylacteryId = phyl.id;
  state.auxiliaries.push(phyl);
}

/**
 * Computes the Defile Disease Cloud 2x2 sub-square blocks for a given ability rank:
 * Rank 1: 1x2 spaces (2x4 sub-sq), Rank 2: 2x2 (4x4), Rank 3: 2x3 (4x6), etc.
 */
export function getDefileAreaBlocks(
  caster: SubRect,
  targetSx: number,
  targetSy: number,
  rank: number,
  map: TacticalMap,
): Array<SubRect> {
  const r = Math.max(1, rank);
  const shortDim = Math.floor(r / 2) + 1;
  const longDim = Math.floor((r + 1) / 2) + 1;
  const horizontalSpread = Math.abs(targetSy - caster.sy) >= Math.abs(targetSx - caster.sx);
  const wSpaces = horizontalSpread ? longDim : shortDim;
  const hSpaces = horizontalSpread ? shortDim : longDim;

  const totalW = wSpaces * SUB;
  const totalH = hSpaces * SUB;
  const baseSx = Math.max(
    0,
    Math.min(map.subWidth - totalW, targetSx - Math.floor((totalW - SUB) / 2)),
  );
  const baseSy = Math.max(
    0,
    Math.min(map.subHeight - totalH, targetSy - Math.floor((totalH - SUB) / 2)),
  );

  const blocks: SubRect[] = [];
  for (let by = 0; by < hSpaces; by++) {
    for (let bx = 0; bx < wSpaces; bx++) {
      const sx = baseSx + bx * SUB;
      const sy = baseSy + by * SUB;
      if (!inFootprintBounds(sx, sy, SUB, SUB, map)) continue;
      // Skip if solid building overlaps majority of block
      const cx = sx + (SUB >> 1);
      const cy = sy + (SUB >> 1);
      if (map.subBlockLOS[cy * map.subWidth + cx] !== 0) continue;
      blocks.push({sx, sy, sw: SUB, sh: SUB});
    }
  }
  return blocks;
}

/**
 * Computes Conjure Mist 3x1 spaces (6x2 or 2x6 sub-squares) perpendicular to caster->target.
 */
export function getConjureMistBlocks(
  caster: SubRect,
  targetSx: number,
  targetSy: number,
  map: TacticalMap,
): SubRect[] {
  const perpX = Math.abs(targetSx - caster.sx) >= Math.abs(targetSy - caster.sy) ? 0 : SUB;
  const perpY = perpX === 0 ? SUB : 0;
  const raw = [
    {sx: targetSx, sy: targetSy},
    {sx: targetSx + perpX, sy: targetSy + perpY},
    {sx: targetSx - perpX, sy: targetSy - perpY},
  ];
  const out: SubRect[] = [];
  for (const c of raw) {
    if (inFootprintBounds(c.sx, c.sy, SUB, SUB, map)) {
      out.push({sx: c.sx, sy: c.sy, sw: SUB, sh: SUB});
    }
  }
  return out;
}

/**
 * Computes 2x2 sub-square anchor path along Rat Swarm's Wave surge from (fromSx, fromSy) to (toSx, toSy).
 * Solid props/buildings, auxiliaries, or sheer cliffs block the surge.
 * Both friendly characters and enemies can be passed through along the path (allies are never attacked;
 * enemies passed through suffer a melee strike; final landing 2x2 tile must still be unoccupied and walkable).
 */
export function getWavePathSubs(
  fromSx: number,
  fromSy: number,
  toSx: number,
  toSy: number,
  map: TacticalMap,
  auxiliaries: BattleAuxiliary[],
): {blocked: boolean; steps: Array<{sx: number; sy: number}>} {
  const steps: Array<{sx: number; sy: number}> = [];
  const dist = Math.hypot(toSx - fromSx, toSy - fromSy);
  const n = Math.max(2, Math.ceil(dist * 2));
  let prevSx = fromSx;
  let prevSy = fromSy;
  let prevElev = getFootprintElev(map, fromSx, fromSy, SUB, SUB);

  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const sx = Math.round(fromSx + (toSx - fromSx) * t);
    const sy = Math.round(fromSy + (toSy - fromSy) * t);
    if (sx === prevSx && sy === prevSy) continue;
    prevSx = sx;
    prevSy = sy;

    if (!inFootprintBounds(sx, sy, SUB, SUB, map)) return {blocked: true, steps};
    // Check props & auxiliaries against the 4x4 footprint
    const subW = map.subWidth;
    let touchesStair = false;
    let minE = 99;
    let maxE = -1;
    for (let dy = 0; dy < SUB; dy++) {
      const row = (sy + dy) * subW + sx;
      for (let dx = 0; dx < SUB; dx++) {
        if (map.subBlockMove[row + dx] !== 0) return {blocked: true, steps};
        const e = map.subElevations[row + dx];
        if (e < minE) minE = e;
        if (e > maxE) maxE = e;
        if (map.subStairs[row + dx] !== 0) touchesStair = true;
      }
    }
    if (maxE - minE > 1 && !touchesStair) return {blocked: true, steps};
    const box: SubRect = {sx, sy, sw: SUB, sh: SUB};
    if (auxiliaries.some((a) => a.alive && footprintsOverlap(box, a))) {
      return {blocked: true, steps};
    }
    const elev = getFootprintElev(map, sx, sy, SUB, SUB);
    if (Math.abs(elev - prevElev) > 1 && !touchesStair) {
      return {blocked: true, steps};
    }
    prevElev = elev;
    steps.push({sx, sy});
  }
  return {blocked: false, steps};
}

function getOverlappingEnemyDiseaseCloud(
  state: BattleState,
  unit: BattleUnit,
  sx = unit.sx,
  sy = unit.sy,
) {
  const box: SubRect = {sx, sy, sw: unit.sw, sh: unit.sh};
  return state.map.diseaseClouds.find(
    (c) => c.casterTeam !== unit.team && footprintsOverlap(box, c),
  );
}

/**
 * Checks if entering an enemy Disease Cloud triggers 2 entry damage.
 * Caller passes whether the unit was ALREADY inside an enemy Disease Cloud before the step
 * so walking consecutive sub-squares across one cloud deals 2 damage cleanly once upon entry!
 */
function checkDiseaseCloudEntry(
  state: BattleState,
  unit: BattleUnit,
  wasInEnemyCloud: boolean,
): boolean {
  if (!unit.alive) return false;
  const cloud = getOverlappingEnemyDiseaseCloud(state, unit);
  if (!cloud) return false;
  if (wasInEnemyCloud) return true;

  unit.hitFlashTimer = 0.25;
  spawnFloatingText(state, unit.sx, unit.sy, '-2 CLOUD', '#84cc16', 1.05);
  spawnBurst(state, unit.sx, unit.sy, '#84cc16', 'toxic', 28);
  addLog(state, `${unit.name} enters a Disease Cloud (-2 HP)!`);
  const caster = state.units.find((u) => u.id === cloud.casterId) ?? null;
  applyRawNonAttackDamage(state, unit, 2, caster);
  return true;
}

/**
 * Checks if an allied Rat Guard within 1 space (2 sub-squares) is guarding `defender` via Intercept Blow.
 */
function resolveInterceptBlow(
  state: BattleState,
  defender: BattleUnit,
): BattleUnit {
  const guard = state.units.find(
    (u) =>
      u.alive &&
      u.team === defender.team &&
      u.id !== defender.id &&
      u.guardingAllyId === defender.id &&
      subChebyshevDist(u, defender) <= SUB,
  );
  if (!guard) return defender;
  guard.guardingAllyId = null;
  spawnFloatingText(state, guard.sx, guard.sy, 'INTERCEPTED!', '#38bdf8', 1.15);
  spawnBurst(state, guard.sx, guard.sy, '#38bdf8', 'ring', 36);
  addLog(state, `${guard.name} intercepts the blow meant for ${defender.name}!`);
  return guard;
}

export function rollRoundInitiative(state: BattleState): void {
  const aliveUnits = state.units.filter((u) => u.alive);
  for (const u of aliveUnits) {
    const eff = getEffectiveStats(u);
    u.initiativeRoll = randInt(1, 4) + eff.initiative;
    u.hasActedThisRound = false;
    u.hasDelayedThisRound = false;
    u.deferredTurnState = null;
  }
  aliveUnits.sort((a, b) => {
    if (b.initiativeRoll !== a.initiativeRoll) {
      return b.initiativeRoll - a.initiativeRoll;
    }
    const effA = getEffectiveStats(a);
    const effB = getEffectiveStats(b);
    if (effB.initiative !== effA.initiative) {
      return effB.initiative - effA.initiative;
    }
    return (randInt(1, 100) + effB.initiative) - (randInt(1, 100) + effA.initiative);
  });
  state.turnOrder = aliveUnits.map((u) => u.id);
  state.activeUnitIndex = 0;
}

export function getActiveUnit(state: BattleState): BattleUnit | null {
  if (state.phase === 'deployment') return null;
  const id = state.turnOrder[state.activeUnitIndex];
  if (!id) return null;
  const u = state.units.find((x) => x.id === id && x.alive);
  return u ?? null;
}

export function isUnitInFrontOfAuxiliary(unit: SubRect, aux: BattleAuxiliary): boolean {
  const screenDx =
    unit.sx + unit.sw * 0.5 - (aux.sx + aux.sw * 0.5) -
    (unit.sy + unit.sh * 0.5 - (aux.sy + aux.sh * 0.5));
  return aux.facing === 'right' ? screenDx > 0 : screenDx < 0;
}

export function beginUnitTurn(state: BattleState): void {
  const unit = getActiveUnit(state);
  if (!unit) return;

  state.delayPickerOpen = false;

  // If this unit deferred its turn earlier in the same round, restore its exact remaining
  // AP, movement progress, and disengage grace without double-ticking DoTs/cooldowns/AP regen!
  if (unit.deferredTurnState) {
    const saved = unit.deferredTurnState;
    unit.deferredTurnState = null;
    unit.ap = saved.ap;
    unit.moveApSpentThisTurn = saved.moveApSpentThisTurn;
    unit.moveSubUsedThisTurn = saved.moveSubUsedThisTurn;
    unit.disengagedFromIds = [...saved.disengagedFromIds];
    unit.disengageGraceSubRemaining = saved.disengageGraceSubRemaining;
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    state.aiActionTimer = unit.team === 'enemy' ? 0.52 : 0;
    return;
  }

  for (const ab of Object.keys(unit.cooldowns) as AbilityId[]) {
    const cd = unit.cooldowns[ab] ?? 0;
    if (cd > 0) unit.cooldowns[ab] = cd - 1;
  }

  // Start-of-turn Baron's Men resets & expirations
  if (unit.overwatchActive && !unit.overwatchTriggeredThisCycle) {
    unit.overwatchActive = false;
    unit.cooldowns.overwatch = 0;
    spawnFloatingText(state, unit.sx, unit.sy, 'OW RESET', '#fde047', 0.9);
    addLog(state, `${unit.name}'s Overwatch went untriggered — cooldown reset to 0!`);
  }
  unit.overwatchTriggeredThisCycle = false;
  unit.rallyActive = false;
  if (unit.rallyCritTurns > 0) {
    unit.rallyCritTurns -= 1;
    if (unit.rallyCritTurns === 0) unit.rallyCritBonusPct = 0;
  }
  if (unit.markedTurns > 0) {
    unit.markedTurns -= 1;
    if (unit.markedTurns === 0) unit.markedBonusPct = 0;
  }
  if (unit.hamstringTurns > 0) {
    unit.hamstringTurns -= 1;
    if (unit.hamstringTurns === 0) unit.hamstringPenalty = 0;
  }
  if (unit.shieldSelfTurns > 0) {
    unit.shieldSelfTurns -= 1;
    if (unit.shieldSelfTurns === 0) {
      unit.shieldSelfRangedDefBonus = 0;
      unit.shieldSelfVisionBonus = 0;
    }
  }
  if (unit.resolveDefTurns > 0) {
    unit.resolveDefTurns -= 1;
    if (unit.resolveDefTurns === 0) unit.resolveDefBonusPct = 0;
  }
  if (unit.endureArmorCooldown > 0) {
    unit.endureArmorCooldown -= 1;
  }
  if (unit.endureInitStacks.length > 0) {
    unit.endureInitStacks = unit.endureInitStacks.map((t) => t - 1).filter((t) => t > 0);
  }
  unit.couchLanceActive = false;
  unit.straightLineDirX = 0;
  unit.straightLineDirY = 0;
  unit.straightLineSteps = 0;

  // Consecrated Ground turn-start heal (+1 HP to allied units standing on it)
  if (isUnitOnConsecratedGround(state, unit) && unit.hp < unit.maxHp) {
    unit.hp = Math.min(unit.maxHp, unit.hp + 1);
    spawnFloatingText(state, unit.sx, unit.sy, '+1 HOLY', '#fde047', 0.95);
    spawnBurst(state, unit.sx, unit.sy, '#fde047', 'ring', 26);
  }

  if (unit.lifeBaneTurns > 0) {
    unit.lifeBaneTurns -= 1;
    const dmg = randInt(1, unit.lifeBaneDie);
    unit.hitFlashTimer = 0.25;
    spawnFloatingText(state, unit.sx, unit.sy, `-${dmg} BANE`, '#a78bfa');
    spawnBurst(state, unit.sx, unit.sy, '#a78bfa', 'arcane', 26);
    addLog(state, `${unit.name} suffers ${dmg} Life Bane damage.`);
    applyRawNonAttackDamage(state, unit, dmg, null);
    if (!unit.alive) {
      advanceTurn(state);
      return;
    }
  }

  if (unit.sewerRotTurns > 0) {
    unit.sewerRotTurns -= 1;
    const dmg = randInt(1, Math.max(1, unit.sewerRotDie));
    unit.hitFlashTimer = 0.25;
    spawnFloatingText(state, unit.sx, unit.sy, `-${dmg} ROT`, '#84cc16');
    spawnBurst(state, unit.sx, unit.sy, '#84cc16', 'toxic', 24);
    addLog(state, `${unit.name} suffers ${dmg} Sewer Rot damage.`);
    applyRawNonAttackDamage(state, unit, dmg, null);
    if (!unit.alive) {
      advanceTurn(state);
      return;
    }
  }

  const standingCloud = getOverlappingEnemyDiseaseCloud(state, unit);
  if (standingCloud) {
    unit.hitFlashTimer = 0.2;
    spawnFloatingText(state, unit.sx, unit.sy, '-1 CLOUD', '#84cc16');
    spawnBurst(state, unit.sx, unit.sy, '#84cc16', 'toxic', 22);
    addLog(state, `${unit.name} chokes in a Disease Cloud (-1 HP).`);
    const caster = state.units.find((u) => u.id === standingCloud.casterId) ?? null;
    applyRawNonAttackDamage(state, unit, 1, caster);
    if (!unit.alive) {
      advanceTurn(state);
      return;
    }
  }

  // Rat Swarm Constant Gnawing
  const engagedAtStart = getEngagedEnemies(unit, state.units, state.map);
  for (const foe of engagedAtStart) {
    if (foe.kind === 'rat_swarm') {
      const gnawRank = foe.abilityRanks.constant_gnawing ?? 0;
      if (gnawRank > 0) {
        const exact = 1 + (gnawRank - 1) * 0.5;
        const dmg = Math.floor(exact) + (Math.random() < (exact % 1) ? 1 : 0);
        unit.hitFlashTimer = 0.22;
        spawnFloatingText(state, unit.sx, unit.sy, `-${dmg} GNAW`, '#f87171');
        spawnBurst(state, unit.sx, unit.sy, '#e85d4a', 'blood', 22);
        addLog(state, `${foe.name}'s Constant Gnawing deals ${dmg} dmg to ${unit.name}!`);
        applyRawNonAttackDamage(state, unit, dmg, foe);
        if (!unit.alive) {
          advanceTurn(state);
          return;
        }
      }
    }
  }

  // Plague spread within 1 space (2 sub-squares)
  if (unit.plaguedTurns > 0) {
    for (const ally of state.units) {
      if (
        ally.alive &&
        ally.team === unit.team &&
        ally.id !== unit.id &&
        ally.plaguedTurns === 0 &&
        subChebyshevDist(unit, ally) <= SUB
      ) {
        ally.plaguedTurns = 3;
        spawnFloatingText(state, ally.sx, ally.sy, 'PLAGUE SPREAD!', '#a3e635');
        spawnBurst(state, ally.sx, ally.sy, '#a3e635', 'toxic', 28);
        addLog(state, `Plague spreads from ${unit.name} to ${ally.name}!`);
      }
    }
  }

  // Filth Pool aura within 3 spaces (6 sub-squares)
  for (const aux of state.auxiliaries) {
    if (
      aux.alive &&
      aux.kind === 'filth_pool' &&
      aux.team !== unit.team &&
      subChebyshevDist(aux, unit) <= 3 * SUB
    ) {
      if (Math.random() < 0.4) {
        unit.diseasedTurns = 3;
        spawnFloatingText(state, unit.sx, unit.sy, 'DISEASED!', '#a3e635');
        spawnBurst(state, unit.sx, unit.sy, '#a3e635', 'toxic', 26);
        addLog(state, `Filth Pool afflicts ${unit.name} with Disease (-1 DEX stats, 3t)!`);
        break;
      }
    }
  }

  if (unit.regenTurns > 0) {
    unit.regenTurns -= 1;
    if (unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + 1);
      spawnFloatingText(state, unit.sx, unit.sy, '+1 REGEN', '#4ade80');
    }
  }

  if (unit.deathsGraspTurns > 0) unit.deathsGraspTurns -= 1;
  if (unit.sickenedTurns > 0) unit.sickenedTurns -= 1;
  if (unit.enragedTurns > 0) unit.enragedTurns -= 1;
  if (unit.concealedTurns > 0) {
    unit.concealedTurns -= 1;
    if (unit.concealedTurns === 0) unit.concealedBonusPct = 0;
  }

  const def = UNIT_DEFS[unit.kind];
  const eff = getEffectiveStats(unit);
  const baseAp = getConfig('baseActionPoints') + def.baseApOffset;
  unit.apBank += eff.apBonus * 0.2;
  const bankedWhole = Math.trunc(unit.apBank);
  unit.apBank -= bankedWhole;

  let turnAp = baseAp + bankedWhole;
  if (unit.enragedTurns > 0) turnAp += 1;
  if (unit.paralyzedApDrain > 0) {
    turnAp -= unit.paralyzedApDrain;
    spawnFloatingText(state, unit.sx, unit.sy, `-${unit.paralyzedApDrain} AP`, '#5ee07a');
    unit.paralyzedApDrain = 0;
  }
  unit.ap = Math.max(1, turnAp);
  unit.moveApSpentThisTurn = 0;
  unit.moveSubUsedThisTurn = 0;
  unit.disengagedFromIds = [];
  unit.disengageGraceSubRemaining = 0;

  // Sickening Aroma from engaged Abominations
  const engaged = getEngagedEnemies(unit, state.units, state.map);
  for (const foe of engaged) {
    if (foe.kind === 'abomination') {
      const rank = foe.abilityRanks.sickening_aroma ?? 0;
      if (rank > 0) {
        const chance = 30 + (rank - 1) * 10;
        if (Math.random() * 100 < chance) {
          unit.sickenedTurns = 2;
          spawnFloatingText(state, unit.sx, unit.sy, 'SICKENED!', '#84cc16');
          addLog(state, `${foe.name}'s Sickening Aroma weakens ${unit.name}!`);
        }
      }
    }
  }

  state.selectedAction = 'move';
  state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
  state.aiActionTimer = unit.team === 'enemy' ? 0.52 : 0;
}

export function createBattleState(
  campaign: CampaignState,
  contract: MissionContract,
  skipDeployment = false,
  options: {mapWidthMultiplier?: number; enemyForceMultiplier?: number} = {},
): BattleState {
  const map = generateTacticalMap(
    contract.mapTemplate,
    contract.missionType,
    undefined,
    options.mapWidthMultiplier ?? 1,
  );
  const units: BattleUnit[] = [];
  const auxiliaries: BattleAuxiliary[] = [];

  const pZones = [...map.playerDeployZones];
  const playerUnitsToDeploy = campaign.roster.slice(
    0,
    Math.min(campaign.roster.length, pZones.length),
  );
  playerUnitsToDeploy.forEach((ru, i) => {
    const z = pZones[i] ?? {sx: (2 + (i % 10)) * SUB, sy: (map.height - 1) * SUB};
    units.push(makeBattleUnit(ru, 'player', z.sx, z.sy, false));
  });

  const isOccupiedInitial = (box: SubRect) =>
    units.some((u) => footprintsOverlap(box, u)) ||
    auxiliaries.some((a) => footprintsOverlap(box, a));

  const findAuxSpawn = (
    zones: Array<{sx: number; sy: number}>,
    kind: AuxiliaryKind,
    forPlayer: boolean,
  ): {sx: number; sy: number} | null => {
    const sw = (AUXILIARY_DEFS[kind].footprintW ?? 1) * SUB;
    for (const z of zones) {
      const box: SubRect = {sx: z.sx, sy: z.sy, sw, sh: SUB};
      if (!inFootprintBounds(box.sx, box.sy, box.sw, box.sh, map)) continue;
      if (forPlayer && !isFootprintInDeployZone(map, box.sx, box.sy, box.sw, box.sh)) continue;
      if (
        !isOccupiedInitial(box) &&
        isFootprintWalkable(map, box.sx, box.sy, box.sw, box.sh, units, auxiliaries)
      ) {
        return z;
      }
    }
    return null;
  };

  const activePlayerAux = campaign.auxiliaries.filter((a) => !a.broken);
  for (const ra of activePlayerAux) {
    const z = findAuxSpawn(pZones, ra.kind, true);
    if (z) {
      auxiliaries.push(makeBattleAux(ra, 'player', z.sx, z.sy));
    }
  }

  const enemyForceMultiplier = Math.max(
    1,
    Math.floor(options.enemyForceMultiplier ?? 1),
  );
  const enemyForces = Array.from({length: enemyForceMultiplier}, () =>
    generateEnemyWarband(contract, campaign.difficulty),
  );
  const eZones = [...map.enemyDeployZones];
  let enemyIndex = 0;
  for (const enemyForce of enemyForces) {
    enemyForce.units.forEach((ru) => {
      const i = enemyIndex++;
      const z = eZones[i % eZones.length] ?? {sx: (2 + (i % 10)) * SUB, sy: 0};
      const isBoss = (contract.isFinalBoss || contract.isMiniBoss) && i === 0;
      units.push(makeBattleUnit(ru, 'enemy', z.sx, z.sy, isBoss));
    });

    for (const ra of enemyForce.auxiliaries) {
      const z = findAuxSpawn(eZones, ra.kind, false);
      if (z) {
        auxiliaries.push(makeBattleAux(ra, 'enemy', z.sx, z.sy));
      }
    }
  }

  const useDeploymentPhase = !skipDeployment && contract.missionType !== 'ambush';
  const weatherLogLine =
    map.weather === 'rain'
      ? 'Weather: Cold rain sweeps across Trelvark.'
      : map.weather === 'mist'
      ? 'Weather: Pale gothic mist rolls through Trelvark.'
      : map.weather === 'snow'
      ? 'Weather: Ash-pale snow drifts over Trelvark.'
      : null;

  const totalSubs = map.subWidth * map.subHeight;
  const totalMacro = map.width * map.height;

  const state: BattleState = {
    phase: useDeploymentPhase ? 'deployment' : 'combat',
    difficulty: campaign.difficulty,
    focusTargetId: null,
    selectedDeployEntity: null,
    contract,
    map,
    weather: map.weather,
    units,
    auxiliaries,
    turnOrder: [],
    activeUnitIndex: 0,
    round: 1,
    selectedAction: 'move',
    hoveredSub: null,
    inspectedUnitId: null,
    combatLog: [
      `Mission ${contract.missionNumber}: ${contract.rivalCellName} (${formatMissionType(contract.missionType)})`,
      ...(weatherLogLine ? [weatherLogLine] : []),
      ...(useDeploymentPhase
        ? [`Deployment Phase: position your warband anywhere in the 2-space (${2 * SUB}-sub-square) south zone, then Begin Battle.`]
        : []),
    ],
    reachable: null,
    visibleSubs: new Uint8Array(totalSubs),
    exploredSubs: new Uint8Array(totalSubs),
    visibleMacro: new Uint8Array(totalMacro),
    exploredMacro: new Uint8Array(totalMacro),
    visibleEnemyIds: new Set<string>(),
    visibleEnemyAuxIds: new Set<string>(),
    scentDetectedBlips: [],
    lastKnownPlayerPositions: {},
    aiActionTimer: 0,
    hitStopTimer: 0,
    cameraShake: 0,
    floatingTexts: [],
    projectiles: [],
    bursts: [],
    bannerText: useDeploymentPhase
      ? `DEPLOYMENT PHASE — ${formatMissionType(contract.missionType).toUpperCase()}`
      : `ROUND 1 — ${formatMissionType(contract.missionType).toUpperCase()}`,
    bannerTimer: 2.2,
    delayPickerOpen: false,
    pendingBattleEnd: false,
    pendingBattleEndTimer: 0,
    pendingOutcome: null,
    ended: false,
    result: null,
  };

  // Mission-start Phylactery auxiliary spawn for all Spirit Binders with Phylactery Rank 1+
  for (const u of state.units) {
    if (u.alive && (u.abilityRanks.phylactery ?? 0) > 0) {
      spawnOrReanchorPhylactery(state, u);
    }
  }

  recalculateBattleVisibility(state);
  if (!useDeploymentPhase) {
    rollRoundInitiative(state);
    beginUnitTurn(state);
  }
  return state;
}

export function createCooperativeBattleState(
  participants: Array<{playerId: string; campaign: CampaignState}>,
  contract: MissionContract,
): BattleState {
  const rosterOwners = new Map<string, {playerId: string; rosterId: string}>();
  const auxiliaryOwners = new Map<string, {playerId: string; auxiliaryId: string}>();
  const roster = participants.flatMap(({playerId, campaign: participantCampaign}) =>
    participantCampaign.roster.map((unit) => {
      const id = `${playerId}:${unit.id}`;
      rosterOwners.set(id, {playerId, rosterId: unit.id});
      return {...unit, id};
    }),
  );
  const auxiliaries = participants.flatMap(({playerId, campaign: participantCampaign}) =>
    participantCampaign.auxiliaries.map((auxiliary) => {
      const id = `${playerId}:${auxiliary.id}`;
      auxiliaryOwners.set(id, {playerId, auxiliaryId: auxiliary.id});
      return {...auxiliary, id};
    }),
  );
  const combinedCampaign: CampaignState = {
    ...participants[0].campaign,
    roster,
    auxiliaries,
  };
  const battle = createBattleState(combinedCampaign, contract, false, {
    mapWidthMultiplier: 2,
    enemyForceMultiplier: 2,
  });

  for (const unit of battle.units) {
    if (unit.team !== 'player' || !unit.rosterId) continue;
    const owner = rosterOwners.get(unit.rosterId);
    if (!owner) continue;
    unit.controllerId = owner.playerId;
  }
  for (const auxiliary of battle.auxiliaries) {
    if (auxiliary.team !== 'player' || !auxiliary.rosterAuxId) continue;
    const owner = auxiliaryOwners.get(auxiliary.rosterAuxId);
    if (!owner) continue;
    auxiliary.controllerId = owner.playerId;
  }

  return battle;
}

/**
 * Checks whether a single sub-square (sx, sy) lies inside the player's 2-space (4-sub-square) deployment zone.
 */
export function isValidDeploymentSub(
  state: BattleState,
  sx: number,
  sy: number,
): boolean {
  if (state.phase !== 'deployment') return false;
  if (!inSubBounds(sx, sy, state.map)) return false;
  return state.map.subDeployPlayer[sy * state.map.subWidth + sx] !== 0;
}

/**
 * Resolves the target placement anchor for the currently selected deployment entity at cursor.
 */
export function resolveDeploymentPlacement(
  state: BattleState,
  cursor: HoveredSubCursor,
): {sx: number; sy: number; sw: number; sh: number} | null {
  if (state.phase !== 'deployment' || !state.selectedDeployEntity) return null;
  const sel = state.selectedDeployEntity;
  const mover =
    sel.type === 'unit'
      ? state.units.find((u) => u.alive && u.team === 'player' && u.id === sel.id)
      : state.auxiliaries.find((a) => a.alive && a.team === 'player' && a.id === sel.id);
  if (!mover) return null;

  const anchor = resolveValidPlacementAnchor(
    state.map,
    cursor.sx,
    cursor.sy,
    cursor.subXFloat,
    cursor.subYFloat,
    mover.sw,
    mover.sh,
    (ax, ay) =>
      isFootprintInDeployZone(state.map, ax, ay, mover.sw, mover.sh) &&
      isFootprintWalkable(
        state.map,
        ax,
        ay,
        mover.sw,
        mover.sh,
        state.units,
        state.auxiliaries,
        sel.type === 'unit' ? sel.id : undefined,
        sel.type === 'aux' ? sel.id : undefined,
      ),
  );
  if (!anchor) return null;
  return {sx: anchor.sx, sy: anchor.sy, sw: mover.sw, sh: mover.sh};
}

/**
 * Handles selecting, moving (at 1-sub-square precision!), or swapping deployed player units and auxiliaries
 * during the pre-mission Deployment Phase.
 */
export function handleDeploymentSubClick(
  state: BattleState,
  cursor: HoveredSubCursor,
  controllerId?: string,
): boolean {
  if (state.phase !== 'deployment' || state.ended) return false;

  const clickedPlayerUnit = state.units.find(
    (u) =>
      u.alive &&
      u.team === 'player' &&
      footprintContainsSub(u, cursor.sx, cursor.sy),
  );
  const clickedPlayerAux = !clickedPlayerUnit
    ? state.auxiliaries.find(
        (a) =>
          a.alive &&
          a.team === 'player' &&
          footprintContainsSub(a, cursor.sx, cursor.sy),
      )
    : undefined;

  if (
    controllerId &&
    ((clickedPlayerUnit && clickedPlayerUnit.controllerId !== controllerId) ||
      (clickedPlayerAux && clickedPlayerAux.controllerId !== controllerId))
  ) {
    return false;
  }

  // Spawned Phylactery auxiliaries stay tethered to their Spirit Binder during deployment
  if (clickedPlayerAux?.spawnedByAbility && clickedPlayerAux.ownerUnitId) {
    const owner = state.units.find((u) => u.alive && u.id === clickedPlayerAux.ownerUnitId);
    if (owner) {
      state.inspectedUnitId = owner.id;
      state.selectedDeployEntity = {type: 'unit', id: owner.id};
      gameAudio.playCrispClick();
      return true;
    }
  }

  const clickedEntity = clickedPlayerUnit
    ? ({type: 'unit', id: clickedPlayerUnit.id} as const)
    : clickedPlayerAux
    ? ({type: 'aux', id: clickedPlayerAux.id} as const)
    : null;

  if (clickedEntity) {
    if (clickedPlayerUnit) {
      state.inspectedUnitId = clickedPlayerUnit.id;
    }

    const sel = state.selectedDeployEntity;
    if (controllerId && sel) {
      const selectedUnit =
        sel.type === 'unit'
          ? state.units.find((unit) => unit.id === sel.id)
          : undefined;
      const selectedAuxiliary =
        sel.type === 'aux'
          ? state.auxiliaries.find((auxiliary) => auxiliary.id === sel.id)
          : undefined;
      if (
        (selectedUnit && selectedUnit.controllerId !== controllerId) ||
        (selectedAuxiliary && selectedAuxiliary.controllerId !== controllerId)
      ) {
        return false;
      }
    }
    if (!sel) {
      state.selectedDeployEntity = clickedEntity;
      gameAudio.playCrispClick();
      return true;
    }

    if (sel.type === clickedEntity.type && sel.id === clickedEntity.id) {
      // Allow 1-2 sub-square micro-nudges when cursor is off-center from the selected entity
      const nudged = resolveDeploymentPlacement(state, cursor);
      const curEnt =
        sel.type === 'unit'
          ? state.units.find((u) => u.alive && u.team === 'player' && u.id === sel.id)
          : state.auxiliaries.find((a) => a.alive && a.team === 'player' && a.id === sel.id);
      if (
        nudged &&
        curEnt &&
        (nudged.sx !== curEnt.sx || nudged.sy !== curEnt.sy) &&
        (Math.round(cursor.subXFloat - curEnt.sw * 0.5) !== curEnt.sx ||
          Math.round(cursor.subYFloat - curEnt.sh * 0.5) !== curEnt.sy)
      ) {
        curEnt.sx = nudged.sx;
        curEnt.sy = nudged.sy;
        curEnt.renderSx = nudged.sx;
        curEnt.renderSy = nudged.sy;
        if (sel.type === 'unit') {
          spawnOrReanchorPhylactery(state, curEnt as BattleUnit);
        }
        state.selectedDeployEntity = null;
        recalculateBattleVisibility(state);
        spawnBurst(state, nudged.sx, nudged.sy, '#4ee3c1', 'ring', 28, curEnt.sw, curEnt.sh);
        gameAudio.playFootstepStone();
        return true;
      }
      state.selectedDeployEntity = null;
      gameAudio.playCrispClick();
      return true;
    }

    const entA =
      sel.type === 'unit'
        ? state.units.find((u) => u.alive && u.team === 'player' && u.id === sel.id)
        : state.auxiliaries.find((a) => a.alive && a.team === 'player' && a.id === sel.id);
    const entB = clickedPlayerUnit ?? clickedPlayerAux;

    if (entA && entB && entA.sw === entB.sw && entA.sh === entB.sh) {
      const ax = entA.sx;
      const ay = entA.sy;
      const bx = entB.sx;
      const by = entB.sy;
      entA.sx = bx;
      entA.sy = by;
      entA.renderSx = bx;
      entA.renderSy = by;
      entB.sx = ax;
      entB.sy = ay;
      entB.renderSx = ax;
      entB.renderSy = ay;
      if (sel.type === 'unit') spawnOrReanchorPhylactery(state, entA as BattleUnit);
      if (clickedPlayerUnit) spawnOrReanchorPhylactery(state, clickedPlayerUnit);
      state.selectedDeployEntity = null;
      recalculateBattleVisibility(state);
      spawnBurst(state, ax, ay, '#4ee3c1', 'ring', 28, entA.sw, entA.sh);
      spawnBurst(state, bx, by, '#4ee3c1', 'ring', 28, entB.sw, entB.sh);
      gameAudio.playFootstepStone();
      return true;
    }

    state.selectedDeployEntity = clickedEntity;
    gameAudio.playCrispClick();
    return true;
  }

  // Empty sub-square clicked while an entity is selected
  const sel = state.selectedDeployEntity;
  if (!sel) return false;

  if (!isValidDeploymentSub(state, cursor.sx, cursor.sy)) {
    gameAudio.playErrorBuzz();
    spawnFloatingText(state, cursor.sx, cursor.sy, 'DEPLOY ZONE ONLY', '#f0a448', 0.9, 1, 1);
    return false;
  }

  const resolved = resolveDeploymentPlacement(state, cursor);
  if (!resolved) {
    gameAudio.playErrorBuzz();
    spawnFloatingText(state, cursor.sx, cursor.sy, 'NO FIT', '#f0a448', 0.9, 1, 1);
    return false;
  }

  const mover =
    sel.type === 'unit'
      ? state.units.find((u) => u.alive && u.team === 'player' && u.id === sel.id)
      : state.auxiliaries.find((a) => a.alive && a.team === 'player' && a.id === sel.id);
  if (!mover) {
    state.selectedDeployEntity = null;
    return false;
  }

  mover.sx = resolved.sx;
  mover.sy = resolved.sy;
  mover.renderSx = resolved.sx;
  mover.renderSy = resolved.sy;
  if (sel.type === 'unit') {
    spawnOrReanchorPhylactery(state, mover as BattleUnit);
  }
  state.selectedDeployEntity = null;
  recalculateBattleVisibility(state);
  spawnBurst(state, resolved.sx, resolved.sy, '#4ee3c1', 'ring', 28, mover.sw, mover.sh);
  gameAudio.playFootstepStone();
  return true;
}

export function confirmDeployment(state: BattleState): void {
  if (state.phase !== 'deployment' || state.ended) return;
  state.phase = 'combat';
  state.selectedDeployEntity = null;
  state.bannerText = `ROUND 1 — ${formatMissionType(state.contract.missionType).toUpperCase()}`;
  state.bannerTimer = 2.0;
  addLog(state, 'Formation locked — Round 1 Initiative rolled!');
  // Ensure every player Spirit Binder with Phylactery Rank 1+ has its vessel adjacent at battle start
  for (const u of state.units) {
    if (u.alive && u.team === 'player' && (u.abilityRanks.phylactery ?? 0) > 0) {
      spawnOrReanchorPhylactery(state, u);
    }
  }
  recalculateBattleVisibility(state);
  rollRoundInitiative(state);
  beginUnitTurn(state);
  gameAudio.playConfirmSelect();
}

/**
 * Recomputes combined player-squad Line of Sight & Fog of War at sub-square precision
 * using flat typed arrays (60 FPS friendly on desktop & mobile!).
 */
export function recalculateBattleVisibility(state: BattleState): void {
  const {map} = state;
  const subW = map.subWidth;
  const subH = map.subHeight;
  const totalSubs = subW * subH;
  const totalMacro = map.width * map.height;

  if (state.visibleSubs.length !== totalSubs) {
    state.visibleSubs = new Uint8Array(totalSubs);
  } else {
    state.visibleSubs.fill(0);
  }
  if (state.exploredSubs.length !== totalSubs) {
    state.exploredSubs = new Uint8Array(totalSubs);
  }
  if (state.visibleMacro.length !== totalMacro) {
    state.visibleMacro = new Uint8Array(totalMacro);
  }
  if (state.exploredMacro.length !== totalMacro) {
    state.exploredMacro = new Uint8Array(totalMacro);
  }

  const vis = state.visibleSubs;
  const exp = state.exploredSubs;

  const livingPlayers = state.units.filter((u) => u.alive && u.team === 'player');
  const playerMistMasks = new Map<string, Uint8Array | null>();

  for (let pi = 0; pi < livingPlayers.length; pi++) {
    const p = livingPlayers[pi];
    const mistMask = buildMistMaskForObserver(map, p.id);
    playerMistMasks.set(p.id, mistMask);

    const visionSpaces = getUnitVision(p);
    const visionSub = visionSpaces * SUB;
    const rCeil = Math.ceil(visionSub);
    const cx = Math.floor(p.sx + p.sw * 0.5);
    const cy = Math.floor(p.sy + p.sh * 0.5);
    const minX = Math.max(0, cx - rCeil);
    const maxX = Math.min(subW - 1, cx + rCeil);
    const minY = Math.max(0, cy - rCeil);
    const maxY = Math.min(subH - 1, cy + rCeil);

    for (let ty = minY; ty <= maxY; ty++) {
      const rowOff = ty * subW;
      for (let tx = minX; tx <= maxX; tx++) {
        const idx = rowOff + tx;
        if (vis[idx] !== 0) continue;
        if (hasSubLOS(map, p, tx, ty, p.id, visionSub, mistMask)) {
          vis[idx] = 1;
          exp[idx] = 1;
        }
      }
    }
  }

  // Summarize per-macro-tile visibility (0 = hidden, 1 = partial, 2 = full) for ultra-fast rendering
  for (let my = 0; my < map.height; my++) {
    for (let mx = 0; mx < map.width; mx++) {
      let vCount = 0;
      let eCount = 0;
      const baseSy = my * SUB;
      const baseSx = mx * SUB;
      for (let dy = 0; dy < SUB; dy++) {
        const row = (baseSy + dy) * subW + baseSx;
        for (let dx = 0; dx < SUB; dx++) {
          vCount += vis[row + dx];
          eCount += exp[row + dx];
        }
      }
      const mIdx = my * map.width + mx;
      const fullCount = SUB * SUB;
      state.visibleMacro[mIdx] = vCount === 0 ? 0 : vCount === fullCount ? 2 : 1;
      state.exploredMacro[mIdx] = eCount === 0 ? 0 : eCount === fullCount ? 2 : 1;
    }
  }

  // Visible enemies via multi-angle footprint LOS
  const visEnemies = new Set<string>();
  for (const e of state.units) {
    if (!e.alive || e.team !== 'enemy') continue;
    for (const p of livingPlayers) {
      if (
        hasFootprintLOS(
          map,
          p,
          e,
          p.id,
          getUnitVision(p),
          playerMistMasks.get(p.id) ?? null,
        )
      ) {
        visEnemies.add(e.id);
        break;
      }
    }
  }
  state.visibleEnemyIds = visEnemies;

  const visAux = new Set<string>();
  for (const a of state.auxiliaries) {
    if (!a.alive || a.team !== 'enemy') continue;
    if (isFootprintVisibleToPlayer(state, a)) {
      visAux.add(a.id);
    }
  }
  state.visibleEnemyAuxIds = visAux;

  // Dog Rat Passive: Scent (7 spaces = 14 sub-squares outside normal squad LOS)
  const scentBlips: Array<{sx: number; sy: number; sw: number; sh: number}> = [];
  const dogRats = livingPlayers.filter((p) => (UNIT_DEFS[p.kind].scentRange ?? 0) > 0);
  if (dogRats.length > 0) {
    for (const e of state.units) {
      if (!e.alive || e.team !== 'enemy' || visEnemies.has(e.id)) continue;
      for (const dr of dogRats) {
        const scentSpaces = UNIT_DEFS[dr.kind].scentRange ?? 7;
        if (subCenterDist(e, dr) <= scentSpaces * SUB + 0.05) {
          scentBlips.push({sx: e.sx, sy: e.sy, sw: e.sw, sh: e.sh});
          break;
        }
      }
    }
  }
  state.scentDetectedBlips = scentBlips;

  if (state.inspectedUnitId) {
    const insp = state.units.find((u) => u.id === state.inspectedUnitId);
    if (insp && insp.team === 'enemy' && (!insp.alive || !visEnemies.has(insp.id))) {
      state.inspectedUnitId = null;
    }
  }
}

export function isSubVisibleToPlayer(state: BattleState, sx: number, sy: number): boolean {
  if (!inSubBounds(sx, sy, state.map)) return false;
  return state.visibleSubs[sy * state.map.subWidth + sx] !== 0;
}

export function isFootprintVisibleToPlayer(state: BattleState, rect: SubRect): boolean {
  const subW = state.map.subWidth;
  const subH = state.map.subHeight;
  const vis = state.visibleSubs;
  for (let dy = 0; dy < rect.sh; dy++) {
    const y = rect.sy + dy;
    if (y < 0 || y >= subH) continue;
    const row = y * subW;
    for (let dx = 0; dx < rect.sw; dx++) {
      const x = rect.sx + dx;
      if (x >= 0 && x < subW && vis[row + x] !== 0) return true;
    }
  }
  return false;
}

export function isUnitVisibleToPlayer(state: BattleState, unit: BattleUnit): boolean {
  if (!unit.alive) return false;
  if (unit.team === 'player') return true;
  return state.visibleEnemyIds.has(unit.id);
}

export function isAuxVisibleToPlayer(state: BattleState, aux: BattleAuxiliary): boolean {
  if (!aux.alive) return false;
  if (aux.team === 'player') return true;
  return state.visibleEnemyAuxIds.has(aux.id);
}

export function formatMissionType(mt: MissionContract['missionType']): string {
  switch (mt) {
    case 'take_ground':
      return 'Take Ground';
    case 'break_through':
      return 'Break Through';
    case 'repel_foe':
      return 'Repel Foe';
    case 'root_out':
      return 'Root Out';
    case 'ambush':
      return 'Ambush';
  }
}

export function getMissionObjectiveHint(state: BattleState): string {
  const limit = getConfig('missionTurnLimit');
  const rem = Math.max(0, limit - state.round + 1);
  switch (state.contract.missionType) {
    case 'take_ground':
      return `Hold plaza by Turn ${limit} (${rem} left) or wipe foes`;
    case 'break_through':
      return `Reach north edge by Turn ${limit} (${rem} left) or wipe foes`;
    case 'repel_foe':
      return `Block south edge through Turn ${limit} (${rem} left) or wipe foes`;
    case 'ambush':
      return `Survive through Turn ${limit} (${rem} left) or wipe foes`;
    case 'root_out': {
      const fName = FACTION_INFO[state.contract.enemyFaction ?? 'necromortis'].name;
      return `Eliminate all rival ${fName} units`;
    }
  }
}

/**
 * Returns living friendly units strictly AFTER the active player unit in the current
 * round's turnOrder when the active unit has not yet delayed this round.
 */
export function getEligibleDelayAllies(
  state: BattleState,
  activeUnit: BattleUnit | null,
): BattleUnit[] {
  if (!activeUnit || !activeUnit.alive || activeUnit.team !== 'player') return [];
  if (state.phase !== 'combat' || state.ended || state.pendingBattleEnd) return [];
  if (activeUnit.hasDelayedThisRound) return [];

  const out: BattleUnit[] = [];
  for (let i = state.activeUnitIndex + 1; i < state.turnOrder.length; i++) {
    const u = state.units.find(
      (x) =>
        x.id === state.turnOrder[i] &&
        x.alive &&
        x.team === activeUnit.team &&
        x.id !== activeUnit.id,
    );
    if (u) out.push(u);
  }
  return out;
}

export function canActiveUnitDelay(state: BattleState): boolean {
  const active = getActiveUnit(state);
  if (!active || active.team !== 'player' || !active.alive) return false;
  return getEligibleDelayAllies(state, active).length > 0;
}

/**
 * Defers the active friendly unit's turn to immediately after the chosen later friendly unit
 * in the current round's initiative order, once per round, preserving remaining AP/state.
 */
export function executeDelayTurn(
  state: BattleState,
  targetAllyId: string,
): boolean {
  const active = getActiveUnit(state);
  if (!active || active.team !== 'player' || !active.alive) return false;
  if (state.phase !== 'combat' || state.ended || state.pendingBattleEnd) return false;
  if (active.hasDelayedThisRound) {
    gameAudio.playErrorBuzz();
    return false;
  }

  const eligible = getEligibleDelayAllies(state, active);
  const ally = eligible.find((u) => u.id === targetAllyId);
  if (!ally) {
    gameAudio.playErrorBuzz();
    return false;
  }

  const curIdx = state.activeUnitIndex;
  const allyIdx = state.turnOrder.indexOf(ally.id);
  if (curIdx < 0 || allyIdx <= curIdx) {
    gameAudio.playErrorBuzz();
    return false;
  }

  // Save current AP, move progress, and disengage grace window untouched for when its turn arrives
  active.hasDelayedThisRound = true;
  active.deferredTurnState = {
    ap: active.ap,
    moveApSpentThisTurn: active.moveApSpentThisTurn,
    moveSubUsedThisTurn: active.moveSubUsedThisTurn,
    disengagedFromIds: [...active.disengagedFromIds],
    disengageGraceSubRemaining: active.disengageGraceSubRemaining,
  };

  // Remove from current slot and re-insert immediately after the selected friendly unit
  state.turnOrder.splice(curIdx, 1);
  const newAllyIdx = state.turnOrder.indexOf(ally.id);
  state.turnOrder.splice(newAllyIdx + 1, 0, active.id);

  state.delayPickerOpen = false;
  state.selectedAction = 'move';
  state.hoveredSub = null;
  state.reachable = null;

  gameAudio.playConfirmSelect();
  spawnFloatingText(state, active.sx, active.sy, 'DELAYED', '#38bdf8', 1.0);
  spawnBurst(state, ally.sx, ally.sy, '#38bdf8', 'ring', 36);
  addLog(state, `${active.name} defers turn to act after ${ally.name}.`);

  // Immediately advance to the next living unit now sitting at/after curIdx
  let nextIdx = curIdx;
  while (nextIdx < state.turnOrder.length) {
    const candidate = state.units.find(
      (u) => u.id === state.turnOrder[nextIdx] && u.alive,
    );
    if (candidate) {
      state.activeUnitIndex = nextIdx;
      beginUnitTurn(state);
      return true;
    }
    nextIdx += 1;
  }

  // Fallback safeguard (should never hit since ally is living and later in queue)
  processEndOfRoundEffects(state);
  if (checkBattleEndConditions(state, true)) return true;
  state.round += 1;
  state.bannerText = `ROUND ${state.round}`;
  state.bannerTimer = 1.4;
  rollRoundInitiative(state);
  beginUnitTurn(state);
  return true;
}

export function getUnitVision(unit: BattleUnit): number {
  return (
    getUnitVisionSpaces(unit) +
    (unit.shieldSelfTurns > 0 ? unit.shieldSelfVisionBonus : 0)
  );
}

export function getEffectiveActionRange(unit: BattleUnit, action: SelectedActionMode): number {
  if (action === 'attack') return 1;
  if (action === 'ranged') return UNIT_DEFS[unit.kind].baseRange;
  if (action === 'throwing_knives') return 4;
  if (action === 'pull_aux') return 1;
  if (action === 'consumable') return 0;
  if (action in ABILITY_DEFS) {
    const ab = ABILITY_DEFS[action as AbilityId];
    const rank = unit.abilityRanks[action as AbilityId] ?? 1;
    if (action === 'spirit_gate') return 1 + (rank - 1);
    if (action === 'grapple') return 2 + (rank - 1);
    if (action === 'repel') return 1 + (rank - 1);
    if (action === 'ignite_frenzy') return 1 + (rank - 1);
    if (action === 'wave') return 3 + (rank - 1);
    if (action === 'inspire') return 1 + (rank - 1);
    if (action === 'heal') return 1 + (rank - 1);
    if (action === 'charge') return 2 + (rank - 1);
    return ab.range;
  }
  return 1;
}

export function getEffectiveAbilityManaCost(unit: BattleUnit, abId: AbilityId): number {
  const def = ABILITY_DEFS[abId];
  if (abId === 'harvest_bone') {
    const rank = unit.abilityRanks.harvest_bone ?? 1;
    return Math.max(1, 5 - Math.min(4, rank - 1));
  }
  return def.manaCost;
}

export function getEffectiveAbilityApCost(unit: BattleUnit, abId: AbilityId): number {
  const def = ABILITY_DEFS[abId];
  const rank = unit.abilityRanks[abId] ?? 1;
  if (abId === 'swap') {
    return 3 - (rank - 1);
  }
  return def.apCost;
}

export function getEffectiveAbilityCooldown(unit: BattleUnit, abId: AbilityId): number {
  const def = ABILITY_DEFS[abId];
  const rank = unit.abilityRanks[abId] ?? 1;
  if (abId === 'intercept_blow') return Math.max(1, 4 - (rank - 1));
  if (abId === 'call_lesser_kin') return Math.max(1, 5 - (rank - 1));
  if (abId === 'rearm') return Math.max(1, 6 - (rank - 1));
  return def.cooldown;
}

export function computeMeleeHitChance(
  attacker: BattleUnit,
  defender: BattleUnit,
  state: BattleState,
  assistOn: boolean,
  extraHitBonus = 0,
): {chance: number; breakdown: string[]} {
  const base = getConfig('baseMeleeHitChance');
  const breakdown: string[] = [`Base ${base}%`];
  let total = base;

  const effA = getEffectiveStats(attacker);
  const effD = getEffectiveStats(defender);
  const enrageSkillBonus = attacker.ratEnrageStacks.length * 2;

  const skillMod =
    effA.meleeSkill +
    enrageSkillBonus -
    (attacker.deathsGraspTurns > 0 ? attacker.deathsGraspPenalty : 0) -
    (attacker.sickenedTurns > 0 ? 2 : 0);
  if (skillMod !== 0) {
    total += skillMod * 5;
    breakdown.push(`Skill ${skillMod > 0 ? '+' : ''}${skillMod * 5}%`);
  }

  if (attacker.frenzyActive) {
    total += 10;
    breakdown.push('Frenzy +10%');
  }

  if (attacker.inspireHitBonusPct > 0) {
    total += attacker.inspireHitBonusPct;
    breakdown.push(`Inspire +${attacker.inspireHitBonusPct}%`);
  }

  if (attacker.retributionStacks > 0) {
    const retBonus = attacker.retributionStacks * 5;
    total += retBonus;
    breakdown.push(`Retribution +${retBonus}%`);
  }

  if (attacker.icyGraspTurns > 0) {
    total += 10;
    breakdown.push('Icy Grasp +10%');
  }

  if (defender.markedTurns > 0 && defender.markedBonusPct > 0) {
    total += defender.markedBonusPct;
    breakdown.push(`Marked +${defender.markedBonusPct}%`);
  }

  if (attacker.wailTurns > 0 && attacker.wailHitPenaltyPct > 0) {
    total -= attacker.wailHitPenaltyPct;
    breakdown.push(`Wail -${attacker.wailHitPenaltyPct}%`);
  }

  const defMod =
    effD.meleeDef - (defender.deathsGraspTurns > 0 ? defender.deathsGraspPenalty : 0);
  if (defMod !== 0) {
    total -= defMod * 3;
    breakdown.push(`Def ${defMod > 0 ? '-' : '+'}${Math.abs(defMod * 3)}%`);
  }

  if (defender.resolveDefTurns > 0 && defender.resolveDefBonusPct > 0) {
    total -= defender.resolveDefBonusPct;
    breakdown.push(`Resolve -${defender.resolveDefBonusPct}%`);
  }

  if (isUnitOnConsecratedGround(state, defender)) {
    total -= 5;
    breakdown.push('Consecrated -5%');
  }

  const aElev = getFootprintElev(state.map, attacker.sx, attacker.sy, attacker.sw, attacker.sh);
  const dElev = getFootprintElev(state.map, defender.sx, defender.sy, defender.sw, defender.sh);
  if (aElev > dElev) {
    total += 10;
    breakdown.push('High Ground +10%');
  }

  const engagedAllies = state.units.filter(
    (u) =>
      u.alive &&
      u.team === attacker.team &&
      u.id !== attacker.id &&
      areUnitsEngaged(u, defender, state.map),
  ).length;
  if (engagedAllies > 0) {
    total += engagedAllies * 10;
    breakdown.push(`Flank +${engagedAllies * 10}%`);
  }

  if (extraHitBonus !== 0) {
    total += extraHitBonus;
    breakdown.push(`Ability +${extraHitBonus}%`);
  }

  if (assistOn && attacker.team === 'player') {
    total += 10;
    breakdown.push('Assist +10%');
  }

  return {chance: clampPct(total), breakdown};
}

export function computeRangedHitChance(
  attacker: BattleUnit,
  defender: BattleUnit,
  state: BattleState,
  assistOn: boolean,
): {
  chance: number;
  coverPct: number;
  hasLOS: boolean;
  breakdown: string[];
  interveningProps: Array<{sx: number; sy: number; sw: number; sh: number; cover: number}>;
} {
  const los = computeCoverAndLOS(
    state.map,
    attacker,
    defender,
    attacker.id,
    defender.team,
    state.auxiliaries,
  );
  if (!los.hasLOS) {
    return {
      chance: 0,
      coverPct: 0,
      hasLOS: false,
      breakdown: ['NO LINE OF SIGHT'],
      interveningProps: [],
    };
  }

  const base = getConfig('baseRangedHitChance');
  const breakdown: string[] = [`Base ${base}%`];
  let total = base;

  const effD = getEffectiveStats(defender);
  if (attacker.stats.rangedSkill !== 0) {
    total += attacker.stats.rangedSkill * 5;
    breakdown.push(
      `Skill ${attacker.stats.rangedSkill > 0 ? '+' : ''}${attacker.stats.rangedSkill * 5}%`,
    );
  }
  if (effD.rangedDef !== 0) {
    total -= effD.rangedDef * 3;
    breakdown.push(`Def ${effD.rangedDef > 0 ? '-' : '+'}${Math.abs(effD.rangedDef * 3)}%`);
  }
  if (defender.concealedTurns > 0 && defender.concealedBonusPct > 0) {
    total -= defender.concealedBonusPct;
    breakdown.push(`Concealed -${defender.concealedBonusPct}%`);
  }

  if (defender.resolveDefTurns > 0 && defender.resolveDefBonusPct > 0) {
    total -= defender.resolveDefBonusPct;
    breakdown.push(`Resolve -${defender.resolveDefBonusPct}%`);
  }

  if (isUnitOnConsecratedGround(state, defender)) {
    total -= 5;
    breakdown.push('Consecrated -5%');
  }

  const aElev = getFootprintElev(state.map, attacker.sx, attacker.sy, attacker.sw, attacker.sh);
  const dElev = getFootprintElev(state.map, defender.sx, defender.sy, defender.sw, defender.sh);
  if (aElev > dElev) {
    total += 10;
    breakdown.push('High Ground +10%');
  }

  if (los.coverPct > 0) {
    total -= los.coverPct;
    breakdown.push(`Cover -${los.coverPct}%`);
  }

  if (attacker.inspireHitBonusPct > 0) {
    total += attacker.inspireHitBonusPct;
    breakdown.push(`Inspire +${attacker.inspireHitBonusPct}%`);
  }

  if (attacker.retributionStacks > 0) {
    const retBonus = attacker.retributionStacks * 5;
    total += retBonus;
    breakdown.push(`Retribution +${retBonus}%`);
  }

  if (defender.markedTurns > 0 && defender.markedBonusPct > 0) {
    total += defender.markedBonusPct;
    breakdown.push(`Marked +${defender.markedBonusPct}%`);
  }

  if (attacker.icyGraspTurns > 0) {
    total += 10;
    breakdown.push('Icy Grasp +10%');
  }

  if (attacker.wailTurns > 0 && attacker.wailHitPenaltyPct > 0) {
    total -= attacker.wailHitPenaltyPct;
    breakdown.push(`Wail -${attacker.wailHitPenaltyPct}%`);
  }

  if (assistOn && attacker.team === 'player') {
    total += 10;
    breakdown.push('Assist +10%');
  }

  return {
    chance: clampPct(total),
    coverPct: los.coverPct,
    hasLOS: true,
    breakdown,
    interveningProps: los.interveningProps,
  };
}

/**
 * Ranged hit calculation specifically for the Baron's Men Ballista auxiliary:
 * 65% base chance to hit, applying target Ranged Defense (-3%/pt), Concealed,
 * Resolve of the Deserter, Consecrated Ground, Marked, High Ground, and full
 * sub-square LOS/cover raycasts (ignoring physical cover within 1 space / 2 sub-squares
 * of the Ballista, including Rite of Twilight aura), clamped 5%-95%.
 */
export function computeBallistaHitChance(
  ballista: BattleAuxiliary,
  defender: BattleUnit,
  state: BattleState,
  assistOn = false,
): {
  chance: number;
  coverPct: number;
  hasLOS: boolean;
  breakdown: string[];
} {
  const los = computeCoverAndLOS(
    state.map,
    ballista,
    defender,
    ballista.id,
    defender.team,
    state.auxiliaries,
  );
  if (!los.hasLOS) {
    return {
      chance: 0,
      coverPct: 0,
      hasLOS: false,
      breakdown: ['NO LINE OF SIGHT'],
    };
  }

  const base = 65;
  const breakdown: string[] = [`Base ${base}%`];
  let total = base;

  const effD = getEffectiveStats(defender);
  if (effD.rangedDef !== 0) {
    total -= effD.rangedDef * 3;
    breakdown.push(`Def ${effD.rangedDef > 0 ? '-' : '+'}${Math.abs(effD.rangedDef * 3)}%`);
  }
  if (defender.concealedTurns > 0 && defender.concealedBonusPct > 0) {
    total -= defender.concealedBonusPct;
    breakdown.push(`Concealed -${defender.concealedBonusPct}%`);
  }
  if (defender.resolveDefTurns > 0 && defender.resolveDefBonusPct > 0) {
    total -= defender.resolveDefBonusPct;
    breakdown.push(`Resolve -${defender.resolveDefBonusPct}%`);
  }
  if (isUnitOnConsecratedGround(state, defender)) {
    total -= 5;
    breakdown.push('Consecrated -5%');
  }
  if (defender.markedTurns > 0 && defender.markedBonusPct > 0) {
    total += defender.markedBonusPct;
    breakdown.push(`Marked +${defender.markedBonusPct}%`);
  }

  const aElev = getFootprintElev(state.map, ballista.sx, ballista.sy, ballista.sw, ballista.sh);
  const dElev = getFootprintElev(state.map, defender.sx, defender.sy, defender.sw, defender.sh);
  if (aElev > dElev) {
    total += 10;
    breakdown.push('High Ground +10%');
  }
  if (los.coverPct > 0) {
    total -= los.coverPct;
    breakdown.push(`Cover -${los.coverPct}%`);
  }
  if (assistOn && ballista.team === 'player') {
    total += 10;
    breakdown.push('Assist +10%');
  }

  return {
    chance: clampPct(total),
    coverPct: los.coverPct,
    hasLOS: true,
    breakdown,
  };
}

export function computeSpellCastChance(
  caster: BattleUnit,
  abId: AbilityId,
  state: BattleState,
  assistOn: boolean,
): {chance: number; breakdown: string[]} {
  const def = ABILITY_DEFS[abId];
  const base = getConfig('baseSpellCastChance');
  const breakdown: string[] = [`Base ${base}%`];
  let total = base;

  if (def.difficulty > 0) {
    total -= def.difficulty * 5;
    breakdown.push(`Diff -${def.difficulty * 5}%`);
  }

  const effCaster = getEffectiveStats(caster);
  const powerTotal = effCaster.power + (caster.equipment === 'arcane_staff' ? 2 : 0);
  if (powerTotal !== 0) {
    total += powerTotal * 5;
    breakdown.push(`Power ${powerTotal > 0 ? '+' : ''}${powerTotal * 5}%`);
  }

  const engaged = getEngagedEnemies(caster, state.units, state.map).length > 0;
  if (engaged && abId !== 'heal') {
    total -= 20;
    breakdown.push('Engaged -20%');
  } else if (engaged && abId === 'heal') {
    breakdown.push('Combat Cast (0%)');
  }

  if (assistOn && caster.team === 'player') {
    total += 10;
    breakdown.push('Assist +10%');
  }

  return {chance: clampPct(total), breakdown};
}

export function getMagicResistChance(
  caster: BattleUnit,
  defender: BattleUnit,
): number {
  const effCaster = getEffectiveStats(caster);
  const effDefender = getEffectiveStats(defender);
  const net = effDefender.resistance * 10 - effCaster.potency * 10;
  return Math.max(0, Math.min(95, Math.round(net)));
}

export function checkMagicResist(
  caster: BattleUnit,
  defender: BattleUnit,
): boolean {
  const resistChance = getMagicResistChance(caster, defender);
  return resistChance > 0 && Math.random() * 100 < resistChance;
}

/**
 * Helper to resolve a hovered sub-square cursor to a 4x4 anchor for placement actions
 * (Move, Spirit Gate, Call Lesser Kin, Wave, Conjure Mist, Defile).
 */
export function resolveActionPlacementAnchor(
  state: BattleState,
  unit: BattleUnit,
  action: SelectedActionMode,
  cursor: HoveredSubCursor,
): {sx: number; sy: number} | null {
  const rngSub = getEffectiveActionRange(unit, action) * SUB;
  if (action === 'move') {
    const r = resolveReachableAnchor(
      state.reachable,
      cursor.sx,
      cursor.sy,
      cursor.subXFloat,
      cursor.subYFloat,
      unit.sw,
      unit.sh,
    );
    return r ? {sx: r.sx, sy: r.sy} : null;
  }

  if (
    action === 'spirit_gate' ||
    action === 'call_lesser_kin' ||
    action === 'subdue_spectre' ||
    action === 'wave'
  ) {
    return resolveValidPlacementAnchor(
      state.map,
      cursor.sx,
      cursor.sy,
      cursor.subXFloat,
      cursor.subYFloat,
      SUB,
      SUB,
      (ax, ay) => {
        const box: SubRect = {sx: ax, sy: ay, sw: SUB, sh: SUB};
        const dist = subChebyshevDist(unit, box);
        if (dist <= 0 || dist > rngSub) return false;
        if (
          action === 'spirit_gate' &&
          !isFootprintVisibleToPlayer(state, box)
        ) {
          return false;
        }
        if (
          !isFootprintWalkable(
            state.map,
            ax,
            ay,
            SUB,
            SUB,
            state.units,
            state.auxiliaries,
            action === 'wave' ? unit.id : undefined,
          )
        ) {
          return false;
        }
        if (
          action === 'wave' &&
          getWavePathSubs(unit.sx, unit.sy, ax, ay, state.map, state.auxiliaries).blocked
        ) {
          return false;
        }
        return true;
      },
    );
  }

  // Conjure Mist / Defile free ground targeting centered at cursor
  const sx = Math.max(0, Math.min(state.map.subWidth - SUB, Math.round(cursor.subXFloat - SUB * 0.5)));
  const sy = Math.max(0, Math.min(state.map.subHeight - SUB, Math.round(cursor.subYFloat - SUB * 0.5)));
  return {sx, sy};
}

/**
 * Returns all currently player-LOS-visible living enemies that would be engaged in melee
 * if a player unit's 4x4 footprint were placed at `dest`:
 * - Exact orthogonal sub-square face contact (no diagonal corner-only contact)
 * - Elevation difference |elevA - elevB| <= 1
 * - Strictly checks player squad LOS (`isUnitVisibleToPlayer`), never revealing hidden
 *   enemies in Fog of War or unseen '?' scent markers.
 */
export function getVisibleEnemiesEngagedAtFootprint(
  state: BattleState,
  dest: SubRect,
): BattleUnit[] {
  const destElev = getFootprintElev(state.map, dest.sx, dest.sy, dest.sw, dest.sh);
  return state.units.filter((foe) => {
    if (!foe.alive || foe.team !== 'enemy') return false;
    if (!isUnitVisibleToPlayer(state, foe)) return false;
    if (!areFootprintsOrthogonallyAdjacent(dest, foe)) return false;
    const foeElev = getFootprintElev(state.map, foe.sx, foe.sy, foe.sw, foe.sh);
    return Math.abs(destElev - foeElev) <= 1;
  });
}

/**
 * Generates exact transparent hover/tap preview for Fairness Tools on the 4x4 sub-square grid.
 */
export function buildCombatPreview(
  state: BattleState,
  cursor: HoveredSubCursor,
  assistOn: boolean,
): CombatPreview | null {
  const active = getActiveUnit(state);
  if (!active || active.team !== 'player') return null;
  const action = state.selectedAction;

  if (action === 'move') {
    const resolved = resolveReachableAnchor(
      state.reachable,
      cursor.sx,
      cursor.sy,
      cursor.subXFloat,
      cursor.subYFloat,
      active.sw,
      active.sh,
    );
    if (!resolved) return null;
    const effSpd = getEffectiveSpeed(active);
    const spacesPerAp = getUnitEffectiveSpacesPerAp(active);
    const scurryBonus = UNIT_DEFS[active.kind].scurry ? 2 : 0;
    const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
    const destRect: SubRect = {
      sx: resolved.sx,
      sy: resolved.sy,
      sw: active.sw,
      sh: active.sh,
    };
    const disengageState = getDisengageCheckState(active, state.units, state.map);
    const graceRemaining = Math.max(0, active.disengageGraceSubRemaining ?? 0);
    const isGraceExemptMove =
      disengageState.engagedEnemies.length > 0 &&
      !disengageState.needsDisengageCheck &&
      graceRemaining > 0;
    const engagedVisibleEnemies = getVisibleEnemiesEngagedAtFootprint(state, destRect);
    const engagesVisibleEnemy = engagedVisibleEnemies.length > 0;
    const breakdown: string[] = [
      `Move: ${resolved.steps} sub-sq (${(resolved.steps / SUB).toFixed(2)} sp) • ${resolved.apCost} AP`,
      `Speed ${effSpd} (${spacesPerAp.toFixed(2).replace(/\.?0+$/, '')} sp/AP${active.pullingAuxId ? ', ½ Pull' : ''})`,
    ];
    if (engagesVisibleEnemy) {
      const breaksGrace =
        graceRemaining > 0 &&
        engagedVisibleEnemies.some(
          (foe) => !(active.disengagedFromIds ?? []).includes(foe.id),
        );
      breakdown.push(
        `ENGAGE: Enters melee with ${engagedVisibleEnemies.length} visible foe${engagedVisibleEnemies.length > 1 ? 's' : ''}${breaksGrace ? ' (ends grace)' : ''}`,
      );
    }
    if (resolved.disengageRisk) {
      breakdown.push(
        `WARNING: Disengage 1d8${fmtMod(effSpd + scurryBonus)} vs foe (+${getConfig('disengagePenaltyAp')} AP on fail)`,
      );
    } else if (isGraceExemptMove) {
      breakdown.push(
        `Disengage Grace: ${graceRemaining}/${DISENGAGE_GRACE_SUB_SQUARES} sub-sq free`,
      );
    } else if (!engagesVisibleEnemy) {
      breakdown.push(`${SUB}×${SUB} Footprint Clear`);
    }
    return {
      kind: 'move',
      chance: 100,
      coverPct: 0,
      breakdown,
      hasLOS: true,
      disengageRisk: resolved.disengageRisk,
      engagesVisibleEnemy,
      engagedEnemyCount: engagedVisibleEnemies.length,
      apCost: resolved.apCost,
      subSteps: resolved.steps,
      targetSx: resolved.sx,
      targetSy: resolved.sy,
      targetSw: active.sw,
      targetSh: active.sh,
      interveningCoverProps: [],
    };
  }

  const targetUnit = state.units.find(
    (u) =>
      u.alive &&
      u.team !== active.team &&
      isUnitVisibleToPlayer(state, u) &&
      footprintContainsSub(u, cursor.sx, cursor.sy),
  );
  const targetAux = state.auxiliaries.find(
    (a) =>
      a.alive &&
      !AUXILIARY_DEFS[a.kind].indestructible &&
      a.team !== active.team &&
      isAuxVisibleToPlayer(state, a) &&
      footprintContainsSub(a, cursor.sx, cursor.sy),
  );

  if (
    action === 'attack' ||
    action === 'profane_thrust' ||
    action === 'marrow_cleave' ||
    action === 'unholy_strength' ||
    action === 'vile_bite' ||
    action === 'repel' ||
    action === 'pounce' ||
    action === 'inspire' ||
    action === 'cleave' ||
    action === 'thrust' ||
    action === 'divine_protection'
  ) {
    if (!targetUnit && !targetAux) return null;

    if (action === 'pounce') {
      if (!targetUnit) return null;
      const rngSub = getEffectiveActionRange(active, 'pounce') * SUB;
      if (subChebyshevDist(active, targetUnit) > rngSub) return null;
      const hasLOS = hasFootprintLOS(state.map, active, targetUnit, active.id);
      const rank = active.abilityRanks.pounce ?? 1;
      const threshold = Math.max(10, 35 - (rank - 1) * 5);
      const missingPct =
        ((targetUnit.maxHp - targetUnit.hp) / Math.max(1, targetUnit.maxHp)) * 100;
      const pounceBonus = Math.floor(missingPct / threshold);
      const calc = computeMeleeHitChance(active, targetUnit, state, assistOn, 0);
      const eff = getEffectiveStats(active);
      const udef = UNIT_DEFS[active.kind];
      const dmgBonus =
        Math.floor(eff.damage * 0.5) +
        active.feedBonusDmg +
        active.ratEnrageStacks.length * 2 +
        (active.enragedTurns > 0 ? 2 : 0) -
        (active.sickenedTurns > 0 ? 2 : 0) +
        pounceBonus;
      const kbLine =
        eff.knockback > 0
          ? active.knockbackToggle
            ? `Knockback ${Math.min(90, eff.knockback * 10)}%`
            : 'Knockback OFF'
          : null;
      return {
        kind: 'melee',
        chance: hasLOS ? calc.chance : 0,
        coverPct: 0,
        breakdown: hasLOS
          ? [
              ...calc.breakdown,
              `Pounce +${pounceBonus} dmg (${Math.round(missingPct)}% missing / ${threshold}%)`,
              ...(kbLine ? [kbLine] : []),
            ]
          : ['NO LINE OF SIGHT'],
        hasLOS,
        apCost: ABILITY_DEFS.pounce.apCost,
        damageRange: `${Math.max(1, udef.minDmg + dmgBonus)}-${Math.max(1, udef.maxDmg + dmgBonus)}`,
        targetSx: targetUnit.sx,
        targetSy: targetUnit.sy,
        targetSw: targetUnit.sw,
        targetSh: targetUnit.sh,
        interveningCoverProps: [],
      };
    }

    if (action === 'repel' || action === 'thrust') {
      if (!targetUnit) return null;
      const rngSub = getEffectiveActionRange(active, action) * SUB;
      const d = subChebyshevDist(active, targetUnit);
      if (d <= 0 || d > rngSub) return null;
      const hasLOS = hasFootprintLOS(state.map, active, targetUnit, active.id);
      const extraHit = action === 'thrust' ? 10 * (active.abilityRanks.thrust ?? 1) : 0;
      const calc = computeMeleeHitChance(active, targetUnit, state, assistOn, extraHit);
      const eff = getEffectiveStats(active);
      const udef = UNIT_DEFS[active.kind];
      const dmgBonus =
        Math.floor(eff.damage * 0.5) +
        active.lustForWarDmgBonus +
        active.retributionStacks +
        (active.couchLanceActive ? 2 + ((active.abilityRanks.couch_lance ?? 1) - 1) : 0) +
        active.ratEnrageStacks.length * 2 +
        (active.enragedTurns > 0 ? 2 : 0) -
        (active.sickenedTurns > 0 ? 2 : 0);
      const extraLines =
        action === 'repel'
          ? [`Knockback 2 spaces (${2 * SUB} sub-sq)`]
          : ['Melee attack at Range 2', ...(eff.knockback > 0 ? [active.knockbackToggle ? `Knockback ${Math.min(90, eff.knockback * 10)}%` : 'Knockback OFF'] : [])];
      return {
        kind: 'melee',
        chance: hasLOS ? calc.chance : 0,
        coverPct: 0,
        breakdown: hasLOS ? [...calc.breakdown, ...extraLines] : ['NO LINE OF SIGHT'],
        hasLOS,
        apCost: ABILITY_DEFS[action].apCost,
        damageRange:
          action === 'repel'
            ? `${Math.max(1, udef.minDmg + dmgBonus)}-${Math.max(1, udef.maxDmg + dmgBonus)} + KB 2`
            : `${Math.max(1, udef.minDmg + dmgBonus)}-${Math.max(1, udef.maxDmg + dmgBonus)}`,
        targetSx: targetUnit.sx,
        targetSy: targetUnit.sy,
        targetSw: targetUnit.sw,
        targetSh: targetUnit.sh,
        interveningCoverProps: [],
      };
    }

    if (targetAux) {
      if (!areFootprintsOrthogonallyAdjacent(active, targetAux)) return null;
      const elevDiff = Math.abs(
        getFootprintElev(state.map, active.sx, active.sy, active.sw, active.sh) -
          getFootprintElev(state.map, targetAux.sx, targetAux.sy, targetAux.sw, targetAux.sh),
      );
      if (elevDiff > 1) return null;
      return {
        kind: 'melee',
        chance: 90,
        coverPct: 0,
        breakdown: ['Attack Auxiliary 90%'],
        hasLOS: true,
        apCost: getConfig('attackApCost'),
        damageRange: `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg}`,
        targetSx: targetAux.sx,
        targetSy: targetAux.sy,
        targetSw: targetAux.sw,
        targetSh: targetAux.sh,
        interveningCoverProps: [],
      };
    }

    if (!targetUnit || !areUnitsEngaged(active, targetUnit, state.map)) return null;
    const hasLOS = hasFootprintLOS(state.map, active, targetUnit, active.id);

    let extraBonus = 0;
    if (action === 'profane_thrust' && targetUnit.hp >= targetUnit.maxHp) extraBonus += 25;
    if (action === 'marrow_cleave') extraBonus += ((active.abilityRanks.marrow_cleave ?? 1) - 1) * 3;
    if (action === 'vile_bite') extraBonus += 10;
    if (action === 'divine_protection') extraBonus += 5 * (active.abilityRanks.divine_protection ?? 1);
    const calc = computeMeleeHitChance(active, targetUnit, state, assistOn, extraBonus);
    const udef = UNIT_DEFS[active.kind];
    const eff = getEffectiveStats(active);
    const backstabBonus =
      active.kind === 'pickpocket' &&
      state.units.some(
        (u) => u.alive && u.id !== active.id && u.team === active.team && areUnitsEngaged(u, targetUnit, state.map),
      )
        ? 1
        : 0;
    const cleaveBonus = action === 'cleave' ? (active.abilityRanks.cleave ?? 1) : 0;
    const couchBonus = active.couchLanceActive ? 2 + ((active.abilityRanks.couch_lance ?? 1) - 1) : 0;
    const dmgBonus =
      Math.floor(eff.damage * 0.5) +
      active.feedBonusDmg +
      active.lustForWarDmgBonus +
      active.retributionStacks +
      backstabBonus +
      cleaveBonus +
      couchBonus +
      active.ratEnrageStacks.length * 2 +
      (active.icyGraspTurns > 0 ? active.icyGraspBonusDmg : 0) +
      (active.enragedTurns > 0 ? 2 : 0) -
      (active.sickenedTurns > 0 ? 2 : 0);
    const rotNote =
      action === 'vile_bite'
        ? ` + Rot (${(active.abilityRanks.vile_bite ?? 1) === 1 ? '1' : `1d${active.abilityRanks.vile_bite}`}/t)`
        : active.icyGraspTurns > 0
        ? ' + (-2 AP)'
        : '';
    const extraBreakdown: string[] = [...calc.breakdown];
    if (backstabBonus > 0) extraBreakdown.push('Backstab +1 dmg');
    if (couchBonus > 0) extraBreakdown.push(`Couch Lance +${couchBonus} dmg`);
    if (action === 'cleave') extraBreakdown.push(`Cleave all engaged (+${cleaveBonus} dmg)`);
    if (action === 'inspire') extraBreakdown.push('On hit: allies +10% (+20% on kill)');
    if (action === 'divine_protection') extraBreakdown.push('On hit: +1 Armor');
    if (action === 'vile_bite') {
      extraBreakdown.push('Inflicts Sewer Rot (3t)');
    } else if (active.icyGraspTurns > 0) {
      extraBreakdown.push(`Icy Grasp +${active.icyGraspBonusDmg} dmg & -2 AP`);
    }
    if (action === 'unholy_strength') {
      const kbSp = 1 + ((active.abilityRanks.unholy_strength ?? 1) - 1);
      extraBreakdown.push(`Guaranteed KB ${kbSp} sp`);
    } else if (eff.knockback > 0) {
      extraBreakdown.push(
        active.knockbackToggle
          ? `Knockback ${Math.min(90, eff.knockback * 10)}%`
          : 'Knockback OFF',
      );
    }
    const previewAp = action === 'attack' ? getConfig('attackApCost') : ABILITY_DEFS[action].apCost;
    return {
      kind: 'melee',
      chance: hasLOS ? calc.chance : 0,
      coverPct: 0,
      breakdown: hasLOS ? extraBreakdown : ['NO LINE OF SIGHT'],
      hasLOS,
      apCost: previewAp,
      damageRange: `${Math.max(1, udef.minDmg + dmgBonus)}-${Math.max(1, udef.maxDmg + dmgBonus)}${rotNote}`,
      targetSx: targetUnit.sx,
      targetSy: targetUnit.sy,
      targetSw: targetUnit.sw,
      targetSh: targetUnit.sh,
      interveningCoverProps: [],
    };
  }

  if (
    action === 'ranged' ||
    action === 'throwing_knives' ||
    action === 'grapple' ||
    action === 'infected_blade' ||
    action === 'hamstring'
  ) {
    if (!targetUnit && !targetAux) return null;
    const rngSub = getEffectiveActionRange(active, action) * SUB;
    const tgtRect: SubRect = targetUnit ?? targetAux!;
    if (subChebyshevDist(active, tgtRect) > rngSub) return null;

    if (targetAux) {
      if (action === 'infected_blade' || action === 'hamstring') return null;
      const auxHasLOS = hasFootprintLOS(state.map, active, targetAux, active.id);
      return {
        kind: 'ranged',
        chance: auxHasLOS ? 80 : 0,
        coverPct: 0,
        breakdown: auxHasLOS ? ['Ranged vs Auxiliary 80%'] : ['NO LINE OF SIGHT'],
        hasLOS: auxHasLOS,
        apCost: getConfig('attackApCost'),
        damageRange:
          action === 'throwing_knives'
            ? '1-4'
            : `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg}`,
        targetSx: targetAux.sx,
        targetSy: targetAux.sy,
        targetSw: targetAux.sw,
        targetSh: targetAux.sh,
        interveningCoverProps: [],
      };
    }

    const calc = computeRangedHitChance(active, targetUnit!, state, assistOn);
    const ibRank = active.abilityRanks.infected_blade ?? 1;
    const hamPen = 2 + ((active.abilityRanks.hamstring ?? 1) - 1);
    return {
      kind: 'ranged',
      chance: calc.chance,
      coverPct: calc.coverPct,
      breakdown:
        action === 'infected_blade'
          ? [...calc.breakdown, 'Inflicts Sewer Rot (3t)']
          : action === 'hamstring'
          ? [...calc.breakdown, `Inflicts -${hamPen} Speed (3t)`]
          : calc.breakdown,
      hasLOS: calc.hasLOS,
      apCost: getConfig('attackApCost'),
      damageRange:
        action === 'grapple'
          ? '1 + Pull'
          : action === 'infected_blade'
          ? `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg} + Rot (${ibRank === 1 ? '1' : `1d${ibRank}`}/t)`
          : action === 'hamstring'
          ? `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg} (-${hamPen} Spd)`
          : action === 'throwing_knives'
          ? '1-4'
          : `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg}`,
      targetSx: targetUnit!.sx,
      targetSy: targetUnit!.sy,
      targetSw: targetUnit!.sw,
      targetSh: targetUnit!.sh,
      interveningCoverProps: calc.interveningProps,
    };
  }

  if (action === 'mark_target') {
    if (!targetUnit) return null;
    const rngSub = getEffectiveActionRange(active, 'mark_target') * SUB;
    if (subChebyshevDist(active, targetUnit) > rngSub) return null;
    const hasLOS = hasFootprintLOS(state.map, active, targetUnit, active.id);
    const rank = active.abilityRanks.mark_target ?? 1;
    return {
      kind: 'ranged',
      chance: hasLOS ? 100 : 0,
      coverPct: 0,
      breakdown: hasLOS ? [`Marks foe for 3t (+${5 * rank}% hit vs target)`] : ['NO LINE OF SIGHT'],
      hasLOS,
      apCost: ABILITY_DEFS.mark_target.apCost,
      targetSx: targetUnit.sx,
      targetSy: targetUnit.sy,
      targetSw: targetUnit.sw,
      targetSh: targetUnit.sh,
      interveningCoverProps: [],
    };
  }

  if (action === 'charge') {
    const dir = snapChargeDirection(active.sx, active.sy, cursor.subXFloat - SUB * 0.5, cursor.subYFloat - SUB * 0.5);
    if (!dir) return null;
    const chargeSpaces = getEffectiveActionRange(active, 'charge');
    return {
      kind: 'melee',
      chance: 100,
      coverPct: 0,
      breakdown: [`Surge ${chargeSpaces} spaces straight`, `Knocks allies & foes ${chargeSpaces} spaces sideways`],
      hasLOS: true,
      apCost: ABILITY_DEFS.charge.apCost,
      targetSx: Math.max(0, Math.min(state.map.subWidth - SUB, active.sx + dir.dx * chargeSpaces * SUB)),
      targetSy: Math.max(0, Math.min(state.map.subHeight - SUB, active.sy + dir.dy * chargeSpaces * SUB)),
      targetSw: SUB,
      targetSh: SUB,
      interveningCoverProps: [],
    };
  }

  if (action === 'wave') {
    const dest = resolveActionPlacementAnchor(state, active, 'wave', cursor);
    if (!dest) return null;
    const wavePath = getWavePathSubs(
      active.sx,
      active.sy,
      dest.sx,
      dest.sy,
      state.map,
      state.auxiliaries,
    );
    const valid = !wavePath.blocked;
    const hitFoes = valid
      ? state.units.filter(
          (u) =>
            u.alive &&
            u.team !== active.team &&
            isUnitVisibleToPlayer(state, u) &&
            wavePath.steps.some((st) =>
              footprintsOverlap({sx: st.sx, sy: st.sy, sw: SUB, sh: SUB}, u),
            ),
        ).length
      : 0;
    const passedAllies = valid
      ? state.units.filter(
          (u) =>
            u.alive &&
            u.team === active.team &&
            u.id !== active.id &&
            wavePath.steps.some((st) =>
              footprintsOverlap({sx: st.sx, sy: st.sy, sw: SUB, sh: SUB}, u),
            ),
        ).length
      : 0;
    const waveBreakdown = valid
      ? [
          `Surge ${SUB}×${SUB} path & strike ${hitFoes} foe${hitFoes === 1 ? '' : 's'}`,
          ...(passedAllies > 0
            ? [
                `Passes safely through ${passedAllies} ${passedAllies === 1 ? 'ally' : 'allies'} (no damage)`,
              ]
            : []),
        ]
      : ['PATH BLOCKED / UNWALKABLE'];
    return {
      kind: 'melee',
      chance: valid ? 100 : 0,
      coverPct: 0,
      breakdown: waveBreakdown,
      hasLOS: valid,
      apCost: ABILITY_DEFS.wave.apCost,
      damageRange: `${UNIT_DEFS[active.kind].minDmg}-${UNIT_DEFS[active.kind].maxDmg} each`,
      targetSx: dest.sx,
      targetSy: dest.sy,
      targetSw: SUB,
      targetSh: SUB,
      interveningCoverProps: [],
    };
  }

  if (action in ABILITY_DEFS && ABILITY_DEFS[action as AbilityId].isSpell) {
    const abId = action as AbilityId;
    const abDef = ABILITY_DEFS[abId];
    const rngSub = getEffectiveActionRange(active, abId) * SUB;

    let tgtRect: SubRect;
    if (abId === 'heal') {
      const ally = state.units.find(
        (u) => u.alive && u.team === active.team && footprintContainsSub(u, cursor.sx, cursor.sy),
      );
      if (!ally) return null;
      tgtRect = ally;
    } else if (
      targetUnit &&
      (abId === 'life_bane' || abId === 'deaths_grasp' || abId === 'plague' || abId === 'siphon_soul')
    ) {
      tgtRect = targetUnit;
    } else if (
      abId === 'harvest_bone' ||
      abId === 'raise_dead' ||
      abId === 'explode_corpse'
    ) {
      const corpse = state.map.corpses.find((c) => footprintContainsSub(c, cursor.sx, cursor.sy));
      if (corpse) {
        tgtRect = corpse;
      } else {
        const sx = Math.max(0, Math.min(state.map.subWidth - SUB, Math.round(cursor.subXFloat - SUB * 0.5)));
        const sy = Math.max(0, Math.min(state.map.subHeight - SUB, Math.round(cursor.subYFloat - SUB * 0.5)));
        tgtRect = {sx, sy, sw: SUB, sh: SUB};
      }
    } else if (abId === 'spirit_gate' || abId === 'subdue_spectre') {
      if (abId === 'subdue_spectre' && getBoundSpectre(state, active)) return null;
      const placed = resolveActionPlacementAnchor(state, active, abId, cursor);
      if (!placed) return null;
      tgtRect = {sx: placed.sx, sy: placed.sy, sw: SUB, sh: SUB};
    } else if (abId === 'imbue_icy_grasp') {
      const spec = getBoundSpectre(state, active);
      if (!spec) return null;
      tgtRect = spec;
    } else {
      const sx = Math.max(0, Math.min(state.map.subWidth - SUB, Math.round(cursor.subXFloat - SUB * 0.5)));
      const sy = Math.max(0, Math.min(state.map.subHeight - SUB, Math.round(cursor.subYFloat - SUB * 0.5)));
      tgtRect = {sx, sy, sw: SUB, sh: SUB};
    }

    if (abId !== 'imbue_icy_grasp' && subChebyshevDist(active, tgtRect) > rngSub) return null;
    const visible = isFootprintVisibleToPlayer(state, tgtRect);
    const hasLOS =
      abId === 'blood_for_mortar' || abId === 'imbue_icy_grasp' || (abId === 'heal' && tgtRect === active)
        ? true
        : abId === 'spirit_gate'
        ? visible && hasFootprintLOS(state.map, active, tgtRect, active.id)
        : hasFootprintLOS(state.map, active, tgtRect, active.id);
    const calc = computeSpellCastChance(active, abId, state, assistOn);
    const spellBreakdown = [
      ...calc.breakdown,
      `Mana: ${getEffectiveAbilityManaCost(active, abId)}`,
    ];

    let spellDamageRange: string | undefined;
    if (
      hasLOS &&
      (abId === 'life_bane' || abId === 'deaths_grasp' || abId === 'plague' || abId === 'siphon_soul') &&
      targetUnit
    ) {
      const resistPct = getMagicResistChance(active, targetUnit);
      const effDef = getEffectiveStats(targetUnit);
      const effAct = getEffectiveStats(active);
      spellBreakdown.push(
        `Resist ${resistPct}% (Res ${effDef.resistance * 10}% vs Pot ${effAct.potency * 10}%)`,
      );
      if (abId === 'siphon_soul') {
        const rk = active.abilityRanks.siphon_soul ?? 1;
        spellDamageRange = `${2 + rk}-${5 + rk} (1d4+${1 + rk}) • -1 INT (3t)`;
        spellBreakdown.push('Kill/Debuff Death: +1 Potency');
      }
    } else if (hasLOS && abId === 'explode_corpse') {
      const corpse = state.map.corpses.find((c) => footprintContainsSub(c, cursor.sx, cursor.sy));
      if (corpse) {
        const aoeSub = (1 + ((active.abilityRanks.explode_corpse ?? 1) - 1)) * SUB;
        const blastFoes = state.units.filter(
          (u) =>
            u.alive &&
            u.team !== active.team &&
            isUnitVisibleToPlayer(state, u) &&
            subChebyshevDist(corpse, u) <= aoeSub,
        );
        if (blastFoes.length === 1) {
          const resistPct = getMagicResistChance(active, blastFoes[0]);
          spellBreakdown.push(`1 foe in blast (Resist ${resistPct}%)`);
        } else if (blastFoes.length > 1) {
          const resists = blastFoes.map((f) => getMagicResistChance(active, f));
          const minR = Math.min(...resists);
          const maxR = Math.max(...resists);
          spellBreakdown.push(
            `${blastFoes.length} foes in blast (Resist ${minR === maxR ? `${minR}%` : `${minR}-${maxR}%`})`,
          );
        }
      }
    }

    return {
      kind: 'spell',
      chance: hasLOS ? calc.chance : 0,
      coverPct: 0,
      breakdown: hasLOS
        ? spellBreakdown
        : [abId === 'spirit_gate' && !visible ? 'NOT VISIBLE' : 'NO LINE OF SIGHT'],
      hasLOS,
      apCost: abDef.apCost,
      ...(spellDamageRange ? {damageRange: spellDamageRange} : {}),
      targetSx: tgtRect.sx,
      targetSy: tgtRect.sy,
      targetSw: tgtRect.sw,
      targetSh: tgtRect.sh,
      interveningCoverProps: [],
    };
  }

  return null;
}

/**
 * Applies Knockback push along vector away from (fromCenterSx, fromCenterSy) for `spaces` distance
 * (`spaces * 4` sub-squares pushed 1 sub-square at a time!) with GDD collision and elevation drop physics.
 */
export function applyDirectionalKnockback(
  state: BattleState,
  target: BattleUnit,
  dirX: number,
  dirY: number,
  spaces = 1,
): void {
  if (!target.alive) return;
  const len = Math.hypot(dirX, dirY);
  if (len < 0.001) return;

  const ux = dirX / len;
  const uy = dirY / len;
  const totalSubSteps = Math.max(1, Math.round(spaces * SUB));
  const impactDmg = getConfig('knockbackCollisionDmg'); // 3

  let accX = target.sx;
  let accY = target.sy;
  let inEnemyCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, target));

  for (let s = 0; s < totalSubSteps; s++) {
    if (!target.alive) break;
    accX += ux;
    accY += uy;
    const nx = Math.round(accX);
    const ny = Math.round(accY);
    if (nx === target.sx && ny === target.sy) continue;

    const nextBox: SubRect = {sx: nx, sy: ny, sw: target.sw, sh: target.sh};

    let hitStatic = !inFootprintBounds(nx, ny, target.sw, target.sh, state.map);
    if (!hitStatic) {
      const subW = state.map.subWidth;
      for (let dy = 0; dy < target.sh && !hitStatic; dy++) {
        const row = (ny + dy) * subW + nx;
        for (let dx = 0; dx < target.sw; dx++) {
          if (state.map.subBlockMove[row + dx] !== 0) {
            hitStatic = true;
            break;
          }
        }
      }
    }
    const blockingAux = !hitStatic
      ? state.auxiliaries.find((a) => a.alive && footprintsOverlap(nextBox, a))
      : undefined;

    if (hitStatic || blockingAux) {
      target.hitFlashTimer = 0.25;
      state.cameraShake = Math.max(state.cameraShake, 7);
      gameAudio.playMeleePunch();
      spawnFloatingText(state, target.sx, target.sy, `-${impactDmg} SLAM!`, '#f0a448', 1.1);
      spawnBurst(state, target.sx, target.sy, '#d1d5db', 'dust', 36);
      addLog(state, `${target.name} slammed into cover for ${impactDmg} dmg!`);
      applyRawNonAttackDamage(state, target, impactDmg, null);
      break;
    }

    const blockingUnit = state.units.find(
      (u) => u.alive && u.id !== target.id && footprintsOverlap(nextBox, u),
    );
    if (blockingUnit) {
      target.hitFlashTimer = 0.25;
      blockingUnit.hitFlashTimer = 0.25;
      state.cameraShake = Math.max(state.cameraShake, 8);
      gameAudio.playMeleePunch();
      spawnFloatingText(state, target.sx, target.sy, `-${impactDmg} CRASH`, '#f0a448');
      spawnFloatingText(state, blockingUnit.sx, blockingUnit.sy, `-${impactDmg} CRASH`, '#f0a448');
      spawnBurst(state, nx, ny, '#e5e7eb', 'dust', 40);
      addLog(state, `${target.name} crashes into ${blockingUnit.name} (both -${impactDmg} HP)!`);
      applyRawNonAttackDamage(state, target, impactDmg, null);
      applyRawNonAttackDamage(state, blockingUnit, impactDmg, null);
      break;
    }

    const isTargetFlying = Boolean(UNIT_DEFS[target.kind].flying);
    const oldElev = getFootprintElev(state.map, target.sx, target.sy, target.sw, target.sh);
    const newElev = getFootprintElev(state.map, nx, ny, target.sw, target.sh);
    if (!isTargetFlying && newElev - oldElev > 1) {
      target.hitFlashTimer = 0.25;
      state.cameraShake = Math.max(state.cameraShake, 6);
      gameAudio.playMeleePunch();
      spawnFloatingText(state, target.sx, target.sy, `-${impactDmg} CLIFF`, '#f0a448');
      applyRawNonAttackDamage(state, target, impactDmg, null);
      break;
    }

    target.sx = nx;
    target.sy = ny;
    if (s % 2 === 0) {
      spawnBurst(state, nx, ny, '#9ca3af', 'dust', 18);
    }

    inEnemyCloud = checkDiseaseCloudEntry(state, target, inEnemyCloud);
    if (!target.alive) break;

    const drop = oldElev - newElev;
    if (!isTargetFlying && drop > 1) {
      const fallDmg = 3 * (drop - 1);
      target.hitFlashTimer = 0.3;
      state.cameraShake = Math.max(state.cameraShake, 9);
      gameAudio.playMeleePunch();
      spawnFloatingText(state, target.sx, target.sy, `-${fallDmg} FALL!`, '#ef4444', 1.15);
      addLog(state, `${target.name} falls ${drop} tiers for ${fallDmg} dmg!`);
      applyRawNonAttackDamage(state, target, fallDmg, null);
    }
  }
  recalculateBattleVisibility(state);
}

export function applyKnockback(
  state: BattleState,
  target: BattleUnit,
  fromCenterSx: number,
  fromCenterSy: number,
  spaces = 1,
): void {
  if (!target.alive) return;
  const tgtCx = target.sx + target.sw * 0.5;
  const tgtCy = target.sy + target.sh * 0.5;
  applyDirectionalKnockback(state, target, tgtCx - fromCenterSx, tgtCy - fromCenterSy, spaces);
}

export function handleUnitDeath(
  state: BattleState,
  victim: BattleUnit,
  killer: BattleUnit | null,
): void {
  if (!victim.alive) return;

  // Rally prevents death / dropping below 1 HP until start of next turn!
  if (victim.rallyActive) {
    victim.hp = 1;
    spawnFloatingText(state, victim.sx, victim.sy, 'RALLIED!', '#fde047', 1.1);
    addLog(state, `${victim.name} cannot die under Rally (holds at 1 HP)!`);
    return;
  }

  // CRITICAL: Spirit Binder Phylactery Death Respawn Check!
  // Prevents permanent death, drops NO corpse, preserves turn order, and prevents Mission End / Defeat.
  const linkedPhyl = getBoundPhylactery(state, victim);
  if (linkedPhyl) {
    const px = linkedPhyl.sx;
    const py = linkedPhyl.sy;
    linkedPhyl.alive = false;
    linkedPhyl.hp = 0;
    victim.boundPhylacteryId = null;
    victim.pullingAuxId = null;

    state.hitStopTimer = 0.1;
    state.cameraShake = Math.max(state.cameraShake, 10);
    gameAudio.playPowerupChime();

    spawnBurst(state, victim.sx, victim.sy, '#10b981', 'arcane', 44);
    spawnBurst(state, px, py, '#34d399', 'ring', 56);
    spawnBurst(state, px, py, '#10b981', 'arcane', 48);

    const adjRespawn = findOpenTileNear(
      state.map,
      {sx: px, sy: py, sw: SUB, sh: SUB},
      state.units,
      state.auxiliaries,
      1,
      victim.id,
    );
    const dest = adjRespawn
      ? adjRespawn
      : isFootprintWalkable(state.map, px, py, SUB, SUB, state.units, state.auxiliaries, victim.id)
      ? {sx: px, sy: py}
      : findOpenTileNear(
          state.map,
          {sx: px, sy: py, sw: SUB, sh: SUB},
          state.units,
          state.auxiliaries,
          2,
          victim.id,
        ) ?? {sx: px, sy: py};

    victim.sx = dest.sx;
    victim.sy = dest.sy;
    victim.renderSx = dest.sx;
    victim.renderSy = dest.sy;
    victim.alive = true;
    victim.killedByAux = false;
    victim.hp = Math.max(4, Math.ceil(victim.maxHp * 0.5));
    victim.hitFlashTimer = 0.35;

    spawnFloatingText(state, dest.sx, dest.sy, 'RESPAWNED!', '#34d399', 1.25);
    addLog(
      state,
      `${victim.name} returns from death via Phylactery! (Phylactery shattered)`,
    );
    recalculateBattleVisibility(state);
    if (getActiveUnit(state)?.id === victim.id) {
      state.reachable = computeReachableSubs(victim, state.map, state.units, state.auxiliaries);
    }
    return;
  }

  victim.alive = false;
  victim.hp = 0;
  state.hitStopTimer = 0.08;
  state.cameraShake = Math.max(state.cameraShake, 6);
  gameAudio.playChiptuneExplosion();

  // If a Spirit Binder's bound Spectre dies, unlink it & trigger delayed Icy Grasp cooldown if active!
  if (victim.ownerUnitId) {
    const owner = state.units.find((u) => u.id === victim.ownerUnitId);
    if (owner) {
      if (owner.boundSpectreId === victim.id) {
        owner.boundSpectreId = null;
      }
      if (victim.icyGraspTurns > 0) {
        victim.icyGraspTurns = 0;
        victim.icyGraspBonusDmg = 0;
        owner.cooldowns.imbue_icy_grasp = ABILITY_DEFS.imbue_icy_grasp.cooldown;
        addLog(
          state,
          `${victim.name} perished while imbued — ${owner.name}'s Imbue Icy Grasp enters ${ABILITY_DEFS.imbue_icy_grasp.cooldown}-turn cooldown.`,
        );
      }
    }
  }

  // Soul Harvest Bonus: dying from or while afflicted by Siphon Soul grants +1 Potency to caster for rest of battle
  if (victim.siphonSoulTurns > 0 && victim.siphonSoulSourceUnitId) {
    const sourceBinder = state.units.find(
      (u) => u.alive && u.id === victim.siphonSoulSourceUnitId,
    );
    victim.siphonSoulTurns = 0;
    victim.siphonSoulSourceUnitId = null;
    if (sourceBinder) {
      sourceBinder.siphonedPotencyBonus += 1;
      spawnFloatingText(
        state,
        sourceBinder.sx,
        sourceBinder.sy,
        '+1 POTENCY!',
        '#34d399',
        1.15,
      );
      spawnBurst(state, sourceBinder.sx, sourceBinder.sy, '#10b981', 'ring', 38);
      addLog(
        state,
        `${sourceBinder.name} gains +1 Potency (Soul Siphoned) [Total +${sourceBinder.siphonedPotencyBonus}]!`,
      );
    }
  }

  // Spawn 2x2 Corpse Marker at victim's exact sub-square footprint
  state.map.corpses.push({
    id: nextUid('corpse'),
    sx: victim.sx,
    sy: victim.sy,
    sw: victim.sw,
    sh: victim.sh,
  });
  spawnBurst(state, victim.sx, victim.sy, '#e85d4a', 'blood', 42);
  spawnFloatingText(state, victim.sx, victim.sy, 'SLAIN!', '#ef4444', 1.2);

  for (const u of state.units) {
    if (u.guardingAllyId === victim.id) u.guardingAllyId = null;
  }

  if (killer) {
    killer.killsThisBattle += 1;
    if (victim.team === 'enemy') {
      const personalXp = Math.round(getKillXpForTier(victim.tier) * 0.5);
      const creditedKiller = killer.kind === 'spectre' && killer.summoned && killer.ownerUnitId
        ? state.units.find((unit) => unit.id === killer.ownerUnitId) ?? killer
        : killer;
      creditedKiller.personalKillXp += personalXp;
    }
    addLog(state, `${killer.name} slew ${victim.name}!`);

    if (killer.alive && killer.kind === 'rat_swarm') {
      const feedRank = killer.abilityRanks.feed_them ?? 0;
      if (feedRank > 0) {
        const hpGain = 5 + (feedRank - 1);
        const regenDur = 5 + (feedRank - 1);
        killer.maxHp += hpGain;
        killer.hp += hpGain;
        killer.feedBonusDmg += 1;
        killer.regenTurns = Math.max(killer.regenTurns, regenDur);
        spawnFloatingText(
          state,
          killer.sx,
          killer.sy,
          `FEED! +${hpGain} HP +1 DMG`,
          '#84cc16',
          1.15,
        );
        spawnBurst(state, killer.sx, killer.sy, '#84cc16', 'ring', 40);
        addLog(
          state,
          `${killer.name}'s Feed Them! grants +${hpGain} Max HP, +1 Dmg & Regen (${regenDur}t)!`,
        );
      }
    }

    // Greatsword passive: Lust for War (every 2nd kill grants +rank dmg for rest of mission!)
    if (killer.alive && killer.kind === 'greatsword') {
      const lfwRank = killer.abilityRanks.lust_for_war ?? 0;
      if (lfwRank > 0 && killer.killsThisBattle % 2 === 0) {
        killer.lustForWarDmgBonus += lfwRank;
        spawnFloatingText(
          state,
          killer.sx,
          killer.sy,
          `LUST +${lfwRank} DMG!`,
          '#ef4444',
          1.15,
        );
        spawnBurst(state, killer.sx, killer.sy, '#ef4444', 'ring', 36);
        addLog(
          state,
          `${killer.name}'s Lust for War stacks to +${killer.lustForWarDmgBonus} dmg!`,
        );
      }
    }
  } else {
    addLog(state, `${victim.name} fell in Trelvark!`);
  }
  recalculateBattleVisibility(state);

  // Rat Guard passive: Enrage within 6 spaces (12 sub-squares)
  for (const guard of state.units) {
    if (!guard.alive || guard.kind !== 'rat_guard' || guard.team !== victim.team) continue;
    const rank = guard.abilityRanks.enrage ?? 0;
    if (rank <= 0) continue;
    if (subChebyshevDist(guard, victim) <= 6 * SUB) {
      const chance = 30 + (rank - 1) * 10;
      if (Math.random() * 100 < chance) {
        guard.ratEnrageStacks.push(3);
        spawnFloatingText(
          state,
          guard.sx,
          guard.sy,
          `ENRAGE x${guard.ratEnrageStacks.length}!`,
          '#f43f5e',
          1.1,
        );
        spawnBurst(state, guard.sx, guard.sy, '#f43f5e', 'ring', 34);
        addLog(
          state,
          `${guard.name} is Enraged (x${guard.ratEnrageStacks.length}: +${guard.ratEnrageStacks.length * 2} Dmg/Melee)!`,
        );
      }
    }
  }

  // Necromancer passive: Mortal Coil (8 spaces = 16 sub-sq; enrage undead in 3 spaces = 6 sub-sq)
  for (const necro of state.units) {
    if (!necro.alive || necro.kind !== 'necromancer') continue;
    const rank = necro.abilityRanks.mortal_coil ?? 0;
    if (rank <= 0) continue;
    if (subChebyshevDist(necro, victim) <= 8 * SUB) {
      const chance = 30 + (rank - 1) * 10;
      if (Math.random() * 100 < chance) {
        for (const ally of state.units) {
          if (
            ally.alive &&
            ally.team === necro.team &&
            UNIT_DEFS[ally.kind].undead &&
            subChebyshevDist(necro, ally) <= 3 * SUB
          ) {
            ally.enragedTurns = Math.max(ally.enragedTurns, 2);
            spawnFloatingText(state, ally.sx, ally.sy, 'ENRAGED!', '#f43f5e');
            spawnBurst(state, ally.sx, ally.sy, '#f43f5e', 'ring', 32);
          }
        }
        addLog(state, `${necro.name}'s Mortal Coil enrages nearby undead!`);
      }
    }
  }
}

function resolveHitDamage(
  state: BattleState,
  attacker: BattleUnit,
  defender: BattleUnit,
  isMelee: boolean,
  bonusDmg = 0,
  forceKnockbackSpaces = 0,
  inflictSewerRotDie = 0,
): void {
  if (defender.armor > 0) {
    defender.armor -= 1;
    defender.hitFlashTimer = 0.2;
    gameAudio.playShieldBlock();
    spawnFloatingText(state, defender.sx, defender.sy, 'ARMOR BLOCKED!', '#93c5fd', 1.05);
    spawnBurst(state, defender.sx, defender.sy, '#93c5fd', 'ring', 32);
    addLog(state, `${defender.name}'s Armor negates ${attacker.name}'s strike!`);
    return;
  }

  const udef = UNIT_DEFS[attacker.kind];
  const effA = getEffectiveStats(attacker);
  let raw = randInt(udef.minDmg, udef.maxDmg) + bonusDmg;
  // Pickpocket Backstab: +1 dmg if target engaged with at least 1 other ally
  if (
    attacker.kind === 'pickpocket' &&
    state.units.some(
      (u) =>
        u.alive &&
        u.id !== attacker.id &&
        u.team === attacker.team &&
        areUnitsEngaged(u, defender, state.map),
    )
  ) {
    raw += 1;
    spawnFloatingText(state, defender.sx, defender.sy, 'BACKSTAB +1', '#fde047', 0.9);
  }
  raw += attacker.lustForWarDmgBonus;
  raw += attacker.retributionStacks;
  if (attacker.couchLanceActive) {
    raw += 2 + ((attacker.abilityRanks.couch_lance ?? 1) - 1);
  }
  if (isMelee) {
    raw += Math.floor(effA.damage * 0.5);
    raw += attacker.feedBonusDmg;
    raw += attacker.ratEnrageStacks.length * 2;
    if (attacker.icyGraspTurns > 0) raw += attacker.icyGraspBonusDmg;
    if (attacker.enragedTurns > 0) raw += 2;
    if (attacker.sickenedTurns > 0) raw -= 2;
  } else if (attacker.icyGraspTurns > 0) {
    raw += attacker.icyGraspBonusDmg;
  }
  raw = Math.max(1, raw);

  const critChance =
    10 +
    attacker.stats.critChance * 5 +
    (attacker.equipment === 'enchanted_cowl' ? 10 : 0) +
    (attacker.abilityRanks.spectral_eyes ?? 0) * 5 +
    (attacker.rallyCritTurns > 0 ? attacker.rallyCritBonusPct : 0);
  const isCrit = Math.random() * 100 < critChance;
  if (isCrit) {
    const mult = 1.5 + attacker.stats.critMod * 0.1;
    raw = Math.max(raw + 1, Math.round(raw * mult));
    state.hitStopTimer = 0.06;
    state.cameraShake = Math.max(state.cameraShake, 6);
  }

  const nextHp = defender.rallyActive
    ? Math.max(1, defender.hp - raw)
    : Math.max(0, defender.hp - raw);
  const dealt = defender.hp - nextHp;
  defender.hp = nextHp;
  defender.hitFlashTimer = 0.25;
  spawnFloatingText(
    state,
    defender.sx,
    defender.sy,
    isCrit ? `CRIT -${raw}!` : `-${raw}`,
    isCrit ? '#facc15' : '#f87171',
    isCrit ? 1.25 : 1.0,
  );
  spawnBurst(
    state,
    defender.sx,
    defender.sy,
    isCrit ? '#facc15' : '#e85d4a',
    'blood',
    isCrit ? 40 : 28,
  );
  addLog(
    state,
    `${attacker.name} ${isCrit ? 'CRITS' : 'hits'} ${defender.name} for ${raw} dmg!`,
  );

  if (defender.hp <= 0) {
    handleUnitDeath(state, defender, attacker);
    return;
  }

  onUnitTookHpDamage(state, defender, dealt);
  if (!defender.alive) {
    return;
  }

  if (isMelee && attacker.kind === 'ghoul' && defender.alive && defender.hp > 0) {
    if (Math.random() < 0.25) {
      defender.paralyzedApDrain = Math.max(defender.paralyzedApDrain, 2);
      spawnFloatingText(state, defender.sx, defender.sy, 'PARALYZED -2 AP', '#5ee07a');
      addLog(state, `${attacker.name}'s Paralyzing Saliva saps ${defender.name}'s AP!`);
    }
  }

  if (attacker.icyGraspTurns > 0 && defender.alive && defender.hp > 0) {
    defender.paralyzedApDrain = Math.max(defender.paralyzedApDrain, 2);
    spawnFloatingText(state, defender.sx, defender.sy, 'ICY GRASP -2 AP', '#34d399');
    spawnBurst(state, defender.sx, defender.sy, '#10b981', 'arcane', 26);
    addLog(state, `${attacker.name}'s Icy Grasp chills ${defender.name} (-2 AP next turn)!`);
  }

  if (inflictSewerRotDie > 0 && defender.alive && defender.hp > 0) {
    defender.sewerRotTurns = 3;
    defender.sewerRotDie = Math.max(defender.sewerRotDie, inflictSewerRotDie);
    spawnFloatingText(state, defender.sx, defender.sy, 'SEWER ROT!', '#84cc16');
    spawnBurst(state, defender.sx, defender.sy, '#84cc16', 'toxic', 26);
    addLog(
      state,
      `${defender.name} contracts Sewer Rot (${inflictSewerRotDie === 1 ? '1' : `1d${inflictSewerRotDie}`} dmg/t for 3t)!`,
    );
  }

  if (defender.hp <= 0) {
    handleUnitDeath(state, defender, attacker);
    return;
  }

  const attCx = attacker.sx + attacker.sw * 0.5;
  const attCy = attacker.sy + attacker.sh * 0.5;
  if (forceKnockbackSpaces > 0) {
    applyKnockback(state, defender, attCx, attCy, forceKnockbackSpaces);
  } else if (isMelee && attacker.knockbackToggle && effA.knockback > 0) {
    const kbChance = Math.min(90, effA.knockback * 10);
    if (Math.random() * 100 < kbChance) {
      applyKnockback(state, defender, attCx, attCy, 1);
    }
  }
}

export function executeMoveAction(
  state: BattleState,
  unit: BattleUnit,
  destSx: number,
  destSy: number,
): boolean {
  const reachInfo = getReachableMoveInfo(state.reachable, destSx, destSy);
  if (!reachInfo || !state.reachable) {
    gameAudio.playErrorBuzz();
    return false;
  }

  const baseMoveAp = reachInfo.apCost;
  let totalCost = baseMoveAp;
  const udef = UNIT_DEFS[unit.kind];
  const disengageState = getDisengageCheckState(unit, state.units, state.map);
  if (disengageState.needsDisengageCheck) {
    const engaged = disengageState.engagedEnemies;
    const engagedNames = engaged.map((foe) => foe.name).join(', ');
    // Record disengage grace window for all currently engaged enemies whether the roll passes or fails
    unit.disengagedFromIds = engaged.map((foe) => foe.id);
    unit.disengageGraceSubRemaining = DISENGAGE_GRACE_SUB_SQUARES;

    if (unit.saveYourSkinActive) {
      unit.saveYourSkinActive = false;
      spawnFloatingText(state, unit.sx, unit.sy, 'SAVED SKIN!', '#38bdf8');
      addLog(state, `${unit.name} auto-succeeds disengage via Save Your Skin (0 AP penalty)!`);
    } else {
      const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
      const effSelf = getEffectiveStats(unit);
      const scurryBonus = udef.scurry ? 2 : 0;
      const myDie = randInt(1, 8);
      const myRoll = myDie + effSelf.speed + scurryBonus;
      let bestFoeRoll = -Infinity;
      let bestFoeName = 'Foe';
      let bestFoeDie = 0;
      let bestFoeSpeed = 0;
      for (const foe of engaged) {
        const fDie = randInt(1, 8);
        const fSpeed = getEffectiveStats(foe).speed;
        const fRoll = fDie + fSpeed;
        if (fRoll > bestFoeRoll) {
          bestFoeRoll = fRoll;
          bestFoeName = foe.name;
          bestFoeDie = fDie;
          bestFoeSpeed = fSpeed;
        }
      }
      const myDetail = `${myRoll} [1d8:${myDie} Spd ${fmtMod(effSelf.speed)}${
        scurryBonus > 0 ? ` Scurry +${scurryBonus}` : ''
      }]`;
      const foeDetail = `${bestFoeRoll} [${bestFoeName} 1d8:${bestFoeDie} Spd ${fmtMod(bestFoeSpeed)}]`;

      if (myRoll < bestFoeRoll) {
        const pen = getConfig('disengagePenaltyAp');
        if (unit.ap < totalCost + pen) {
          unit.ap = Math.max(0, unit.ap - pen);
          unit.moveSubUsedThisTurn = Math.max(
            unit.moveSubUsedThisTurn,
            getMoveBudgetSubsForAp(unit.moveApSpentThisTurn, getUnitSubSquaresPerAp(unit)),
          );
          gameAudio.playErrorBuzz();
          spawnFloatingText(state, unit.sx, unit.sy, `DISENGAGE FAILED (-${pen} AP)`, '#f0a448');
          addLog(
            state,
            `${unit.name} failed to disengage: ${myDetail} vs ${foeDetail} (-${pen} AP)! Disengaged — ${DISENGAGE_GRACE_SUB_SQUARES} sub-sq free from ${engagedNames}.`,
          );
          state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
          return false;
        }
        totalCost += pen;
        spawnFloatingText(state, unit.sx, unit.sy, `SLIPPED (-${pen} AP)`, '#f0a448');
        addLog(
          state,
          `${unit.name} lost disengage roll: ${myDetail} vs ${foeDetail} (+${pen} AP penalty)! Disengaged — ${DISENGAGE_GRACE_SUB_SQUARES} sub-sq free from ${engagedNames}.`,
        );
      } else {
        spawnFloatingText(state, unit.sx, unit.sy, udef.scurry ? 'SCURRIED!' : 'DISENGAGED!', '#4ee3c1');
        addLog(
          state,
          `${unit.name} ${udef.scurry ? 'scurried' : 'disengaged'}: ${myDetail} vs ${foeDetail}! Disengaged — ${DISENGAGE_GRACE_SUB_SQUARES} sub-sq free from ${engagedNames}.`,
        );
      }
    }
  }

  const moveScreenDx = (destSx - unit.sx) - (destSy - unit.sy);
  if (moveScreenDx < 0) unit.facing = 'left';
  else if (moveScreenDx > 0) unit.facing = 'right';

  const prevSx = unit.sx;
  const prevSy = unit.sy;
  const path = getReachablePath(state.reachable, destSx, destSy);
  unit.ap = Math.max(0, unit.ap - totalCost);
  // Track only actual movement AP (excluding disengage penalties) and exact sub-squares traversed
  unit.moveApSpentThisTurn += baseMoveAp;
  unit.moveSubUsedThisTurn += reachInfo.steps;
  gameAudio.playFootstepStone();

  let inEnemyCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
  const exemptedCheckSet = new Set(unit.disengagedFromIds ?? []);
  let brokeGraceByNewFoeName: string | null = null;
  let lastStepX = prevSx;
  let lastStepY = prevSy;
  for (const step of path) {
    const sdx = Math.sign(step.sx - lastStepX);
    const sdy = Math.sign(step.sy - lastStepY);
    lastStepX = step.sx;
    lastStepY = step.sy;
    if (sdx === unit.straightLineDirX && sdy === unit.straightLineDirY) {
      unit.straightLineSteps += 1;
    } else {
      unit.straightLineDirX = sdx;
      unit.straightLineDirY = sdy;
      unit.straightLineSteps = 1;
    }

    // Knight Passive: Couch Lance (2 macro spaces = 4 sub-squares straight line!)
    if (
      unit.kind === 'knight' &&
      !unit.couchLanceActive &&
      (unit.abilityRanks.couch_lance ?? 0) > 0 &&
      (unit.cooldowns.couch_lance ?? 0) === 0 &&
      unit.straightLineSteps >= 2 * SUB
    ) {
      unit.couchLanceActive = true;
      unit.cooldowns.couch_lance = 2;
      const rank = unit.abilityRanks.couch_lance ?? 1;
      spawnFloatingText(state, unit.sx, unit.sy, `COUCH LANCE (+${2 + (rank - 1)})`, '#fde047', 1.1);
      spawnBurst(state, unit.sx, unit.sy, '#fde047', 'ring', 36);
      addLog(state, `${unit.name} couches lance (+${2 + (rank - 1)} dmg on attacks this turn)!`);
    }

    unit.sx = step.sx;
    unit.sy = step.sy;
    if (unit.disengageGraceSubRemaining > 0) {
      unit.disengageGraceSubRemaining = Math.max(0, unit.disengageGraceSubRemaining - 1);
      if (unit.disengageGraceSubRemaining === 0) {
        unit.disengagedFromIds = [];
        exemptedCheckSet.clear();
      } else {
        const nowEngaged = getEngagedEnemies(unit, state.units, state.map);
        const newEnemy = nowEngaged.find((foe) => !exemptedCheckSet.has(foe.id));
        if (newEnemy) {
          unit.disengageGraceSubRemaining = 0;
          unit.disengagedFromIds = [];
          exemptedCheckSet.clear();
          brokeGraceByNewFoeName = newEnemy.name;
        }
      }
    }
    inEnemyCloud = checkDiseaseCloudEntry(state, unit, inEnemyCloud);
    if (!unit.alive) break;
    if (!checkOverwatchTriggers(state, unit, false)) break;
  }

  if (brokeGraceByNewFoeName && unit.alive) {
    spawnFloatingText(state, unit.sx, unit.sy, 'GRACE ENDED', '#f0a448', 0.9);
    addLog(
      state,
      `${unit.name} engaged ${brokeGraceByNewFoeName} — disengage grace ended!`,
    );
  }

  // If pulling an auxiliary, trail it smoothly behind the unit along the sub-square path
  if (unit.pullingAuxId) {
    const aux = state.auxiliaries.find((a) => a.id === unit.pullingAuxId && a.alive);
    if (aux) {
      aux.facing = unit.facing;
      const fullSeq = [{sx: prevSx, sy: prevSy}, ...path];
      // Find the furthest-forward position along fullSeq that doesn't overlap unit's new 4x4 footprint
      let placedTrail: {sx: number; sy: number} | null = null;
      for (let i = fullSeq.length - 1; i >= 0; i--) {
        const cand: SubRect = {sx: fullSeq[i].sx, sy: fullSeq[i].sy, sw: aux.sw, sh: aux.sh};
        if (
          !footprintsOverlap(cand, unit) &&
          isFootprintWalkable(
            state.map,
            cand.sx,
            cand.sy,
            cand.sw,
            cand.sh,
            state.units,
            state.auxiliaries,
            undefined,
            aux.id,
          )
        ) {
          placedTrail = fullSeq[i];
          break;
        }
      }
      if (placedTrail) {
        aux.sx = placedTrail.sx;
        aux.sy = placedTrail.sy;
      }
    } else {
      unit.pullingAuxId = null;
      unit.moveApSpentThisTurn = 0;
      unit.moveSubUsedThisTurn = 0;
    }
  }

  recalculateBattleVisibility(state);
  if (checkBattleEndConditions(state)) return true;
  if (!unit.alive) {
    advanceTurn(state);
    return true;
  }
  state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
  return true;
}

export function executeCombatAction(
  state: BattleState,
  unit: BattleUnit,
  action: SelectedActionMode,
  cursor: HoveredSubCursor,
  assistOn: boolean,
): boolean {
  if (!unit.alive || state.ended || state.pendingBattleEnd) return false;

  if (action === 'move') {
    const resolved = resolveReachableAnchor(
      state.reachable,
      cursor.sx,
      cursor.sy,
      cursor.subXFloat,
      cursor.subYFloat,
      unit.sw,
      unit.sh,
    );
    if (!resolved) {
      gameAudio.playErrorBuzz();
      return false;
    }
    return executeMoveAction(state, unit, resolved.sx, resolved.sy);
  }

  if (action === 'consumable') {
    const cost = getConfig('consumableApCost');
    if (!UNIT_DEFS[unit.kind].canUseGear || !unit.consumable || unit.ap < cost) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const cid = unit.consumable;
    unit.ap -= cost;
    unit.consumable = null;
    gameAudio.playPotionGulp();

    if (cid === 'health_potion') {
      const healed = Math.min(unit.maxHp - unit.hp, 5);
      unit.hp += healed;
      spawnFloatingText(state, unit.sx, unit.sy, `+${healed} HP`, '#4ade80');
      addLog(state, `${unit.name} drinks Health Potion (+${healed} HP).`);
    } else if (cid === 'mana_potion') {
      const gained = Math.min(unit.maxMana - unit.mana, 3);
      unit.mana += gained;
      spawnFloatingText(state, unit.sx, unit.sy, `+${gained} MANA`, '#38bdf8');
      addLog(state, `${unit.name} drinks Mana Potion (+${gained} Mana).`);
    } else if (cid === 'quickness_potion') {
      unit.ap += 3;
      spawnFloatingText(state, unit.sx, unit.sy, '+3 AP!', '#facc15');
      addLog(state, `${unit.name} drinks Potion of Quickness (+3 AP)!`);
    }
    spawnBurst(state, unit.sx, unit.sy, '#4ee3c1', 'ring', 30);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'pull_aux') {
    if (unit.pullingAuxId) {
      unit.pullingAuxId = null;
      unit.moveApSpentThisTurn = 0;
      unit.moveSubUsedThisTurn = 0;
      spawnFloatingText(state, unit.sx, unit.sy, 'RELEASED AUX', '#cbd5e1');
      gameAudio.playCrispClick();
      state.selectedAction = 'move';
      state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
      return true;
    }
    const aux = state.auxiliaries.find(
      (a) =>
        a.alive &&
        !AUXILIARY_DEFS[a.kind].stationary &&
        a.team === unit.team &&
        areFootprintsOrthogonallyAdjacent(unit, a) &&
        (a.kind !== 'death_idol' || isUnitInFrontOfAuxiliary(unit, a)) &&
        footprintContainsSub(a, cursor.sx, cursor.sy),
    );
    if (!aux) {
      gameAudio.playErrorBuzz();
      return false;
    }
    unit.pullingAuxId = aux.id;
    unit.moveApSpentThisTurn = 0;
    unit.moveSubUsedThisTurn = 0;
    spawnFloatingText(
      state,
      unit.sx,
      unit.sy,
      `PULLING ${AUXILIARY_DEFS[aux.kind].name.toUpperCase()}`,
      '#f0a448',
    );
    gameAudio.playConfirmSelect();
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  const faceScreenDx =
    (cursor.sx - (unit.sx + unit.sw * 0.5)) - (cursor.sy - (unit.sy + unit.sh * 0.5));
  if (faceScreenDx < 0) unit.facing = 'left';
  else if (faceScreenDx > 0) unit.facing = 'right';

  const targetUnit = state.units.find(
    (u) =>
      u.alive &&
      u.team !== unit.team &&
      (unit.team === 'enemy' || isUnitVisibleToPlayer(state, u)) &&
      footprintContainsSub(u, cursor.sx, cursor.sy),
  );
  const targetAux = state.auxiliaries.find(
    (a) =>
      a.alive &&
      !AUXILIARY_DEFS[a.kind].indestructible &&
      a.team !== unit.team &&
      (unit.team === 'enemy' || isAuxVisibleToPlayer(state, a)) &&
      footprintContainsSub(a, cursor.sx, cursor.sy),
  );

  // --- BARON'S MEN NON-SPELL ACTIVE ABILITIES ---

  if (action === 'mark_target') {
    const apCost = ABILITY_DEFS.mark_target.apCost;
    if (unit.ap < apCost || (unit.cooldowns.mark_target ?? 0) > 0 || !targetUnit) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (subChebyshevDist(unit, targetUnit) > 8 * SUB || !hasFootprintLOS(state.map, unit, targetUnit, unit.id)) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'NO LOS / RANGE', '#f87171', 0.9);
      return false;
    }
    const rank = unit.abilityRanks.mark_target ?? 1;
    unit.ap -= apCost;
    unit.cooldowns.mark_target = ABILITY_DEFS.mark_target.cooldown;
    targetUnit.markedTurns = 3;
    targetUnit.markedBonusPct = Math.max(targetUnit.markedBonusPct, 5 * rank);
    gameAudio.playConfirmSelect();
    spawnFloatingText(state, targetUnit.sx, targetUnit.sy, `MARKED (+${5 * rank}%)`, '#f87171', 1.1);
    spawnBurst(state, targetUnit.sx, targetUnit.sy, '#ef4444', 'ring', 36);
    addLog(state, `${unit.name} marks ${targetUnit.name} (+${5 * rank}% hit vs target, 3t)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'overwatch') {
    const apCost = ABILITY_DEFS.overwatch.apCost;
    if (unit.ap < apCost || (unit.cooldowns.overwatch ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rank = unit.abilityRanks.overwatch ?? 1;
    unit.ap = 0;
    unit.cooldowns.overwatch = ABILITY_DEFS.overwatch.cooldown;
    unit.overwatchActive = true;
    unit.overwatchRank = rank;
    unit.overwatchTriggeredThisCycle = false;
    gameAudio.playConfirmSelect();
    spawnFloatingText(state, unit.sx, unit.sy, 'OVERWATCH!', '#fde047', 1.15);
    spawnBurst(state, unit.sx, unit.sy, '#fde047', 'ring', 40);
    addLog(state, `${unit.name} enters Overwatch (Rng 6, +${rank} dmg). Turn ends!`);
    advanceTurn(state);
    return true;
  }

  if (action === 'shield_self') {
    if ((unit.cooldowns.shield_self ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rank = unit.abilityRanks.shield_self ?? 1;
    unit.cooldowns.shield_self = ABILITY_DEFS.shield_self.cooldown;
    unit.shieldSelfTurns = 2;
    unit.shieldSelfRangedDefBonus = 3 + (rank - 1);
    unit.shieldSelfVisionBonus = rank;
    gameAudio.playShieldBlock();
    spawnFloatingText(
      state,
      unit.sx,
      unit.sy,
      `+${unit.shieldSelfRangedDefBonus} RDEF +${rank} VIS`,
      '#93c5fd',
      1.05,
    );
    spawnBurst(state, unit.sx, unit.sy, '#93c5fd', 'ring', 36);
    addLog(
      state,
      `${unit.name} raises pavise shield (+${unit.shieldSelfRangedDefBonus} Ranged Def, +${rank} Vision, 2t)!`,
    );
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'rally') {
    const apCost = ABILITY_DEFS.rally.apCost;
    if (unit.ap < apCost || (unit.cooldowns.rally ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rank = unit.abilityRanks.rally ?? 1;
    unit.ap -= apCost;
    unit.cooldowns.rally = ABILITY_DEFS.rally.cooldown;
    let count = 0;
    for (const ally of state.units) {
      if (ally.alive && ally.team === unit.team && subChebyshevDist(unit, ally) <= 2 * SUB) {
        ally.rallyActive = true;
        ally.rallyCritTurns = 3;
        ally.rallyCritBonusPct = Math.max(ally.rallyCritBonusPct, 5 * rank);
        count++;
        spawnFloatingText(state, ally.sx, ally.sy, `RALLY (+${5 * rank}% CRIT)`, '#fde047', 1.0);
        spawnBurst(state, ally.sx, ally.sy, '#fde047', 'ring', 38);
      }
    }
    gameAudio.playPowerupChime();
    addLog(state, `${unit.name} rallies ${count} ally/allies (cannot die till next turn, +${5 * rank}% Crit 3t)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'save_your_skin') {
    const apCost = ABILITY_DEFS.save_your_skin.apCost;
    if (unit.ap < apCost || (unit.cooldowns.save_your_skin ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const ally = state.units.find(
      (u) =>
        u.alive &&
        u.team === unit.team &&
        footprintContainsSub(u, cursor.sx, cursor.sy) &&
        subChebyshevDist(unit, u) <= 3 * SUB &&
        getEngagedEnemies(u, state.units, state.map).length > 0,
    );
    if (!ally) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PICK ENGAGED ALLY', '#f0a448', 0.9, 1, 1);
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.save_your_skin = ABILITY_DEFS.save_your_skin.cooldown;
    ally.saveYourSkinActive = true;
    gameAudio.playConfirmSelect();
    spawnFloatingText(state, ally.sx, ally.sy, 'SAVE YOUR SKIN!', '#38bdf8', 1.05);
    spawnBurst(state, ally.sx, ally.sy, '#38bdf8', 'ring', 32);
    addLog(state, `${unit.name} signals ${ally.name} to slip free (auto-succeed next disengage)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'rearm') {
    const apCost = ABILITY_DEFS.rearm.apCost;
    if (unit.ap < apCost || (unit.cooldowns.rearm ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.rearm = getEffectiveAbilityCooldown(unit, 'rearm');
    unit.armor += 1;
    gameAudio.playShieldBlock();
    spawnFloatingText(state, unit.sx, unit.sy, '+1 ARMOR!', '#93c5fd', 1.1);
    spawnBurst(state, unit.sx, unit.sy, '#93c5fd', 'ring', 34);
    addLog(state, `${unit.name} rearms (+1 Armor)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'charge') {
    const apCost = ABILITY_DEFS.charge.apCost;
    if (unit.ap < apCost || (unit.cooldowns.charge ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const dir = snapChargeDirection(unit.sx, unit.sy, cursor.subXFloat - SUB * 0.5, cursor.subYFloat - SUB * 0.5);
    if (!dir) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rank = unit.abilityRanks.charge ?? 1;
    const chargeSpaces = 2 + (rank - 1);
    const totalSteps = chargeSpaces * SUB;
    const startCx = unit.sx + unit.sw * 0.5;
    const startCy = unit.sy + unit.sh * 0.5;
    const hitUnitIds = new Set<string>();
    const faceDx = dir.dx - dir.dy;
    if (faceDx < 0) unit.facing = 'left';
    else if (faceDx > 0) unit.facing = 'right';

    unit.ap -= apCost;
    unit.cooldowns.charge = ABILITY_DEFS.charge.cooldown;
    // Automatically disengages units with 0 penalty
    unit.disengagedFromIds = getEngagedEnemies(unit, state.units, state.map).map((f) => f.id);
    unit.disengageGraceSubRemaining = DISENGAGE_GRACE_SUB_SQUARES;

    gameAudio.playMeleePunch();
    spawnFloatingText(state, unit.sx, unit.sy, 'CHARGE!', '#fca5a5', 1.2);
    let inCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
    let movedAny = 0;

    for (let s = 0; s < totalSteps; s++) {
      if (!unit.alive) break;
      const nx = unit.sx + dir.dx;
      const ny = unit.sy + dir.dy;
      if (!inFootprintBounds(nx, ny, unit.sw, unit.sh, state.map)) break;
      let blockedStatic = false;
      const subW = state.map.subWidth;
      for (let dy = 0; dy < unit.sh && !blockedStatic; dy++) {
        const row = (ny + dy) * subW + nx;
        for (let dx = 0; dx < unit.sw; dx++) {
          if (state.map.subBlockMove[row + dx] !== 0) {
            blockedStatic = true;
            break;
          }
        }
      }
      if (blockedStatic) break;
      const nextBox: SubRect = {sx: nx, sy: ny, sw: unit.sw, sh: unit.sh};
      if (state.auxiliaries.some((a) => a.alive && footprintsOverlap(nextBox, a))) break;
      const oldElev = getFootprintElev(state.map, unit.sx, unit.sy, unit.sw, unit.sh);
      const newElev = getFootprintElev(state.map, nx, ny, unit.sw, unit.sh);
      if (Math.abs(newElev - oldElev) > 1) break;

      // Knock ANY allies OR enemies in the path sideways left/right!
      const overlapping = state.units.filter(
        (u) => u.alive && u.id !== unit.id && footprintsOverlap(nextBox, u),
      );
      let pinned = false;
      for (const other of overlapping) {
        if (!hitUnitIds.has(other.id)) {
          hitUnitIds.add(other.id);
          const uCx = other.sx + other.sw * 0.5;
          const uCy = other.sy + other.sh * 0.5;
          const cross = dir.dx * (uCy - startCy) - dir.dy * (uCx - startCx);
          const sideSign = Math.abs(cross) <= 0.1 ? (Math.random() < 0.5 ? 1 : -1) : cross > 0 ? 1 : -1;
          const perpX = -dir.dy * sideSign;
          const perpY = dir.dx * sideSign;
          spawnFloatingText(state, other.sx, other.sy, 'RAMMED!', '#fbbf24', 1.0);
          applyDirectionalKnockback(state, other, perpX, perpY, chargeSpaces);
        }
        if (other.alive && footprintsOverlap(nextBox, other)) {
          pinned = true;
        }
      }
      if (pinned) break;

      unit.sx = nx;
      unit.sy = ny;
      movedAny += 1;
      spawnBurst(state, nx, ny, '#d6d3d1', 'dust', 24);
      inCloud = checkDiseaseCloudEntry(state, unit, inCloud);
      if (!unit.alive) break;
      if (!checkOverwatchTriggers(state, unit, assistOn)) break;
    }

    addLog(state, `${unit.name} charges ${movedAny} sub-sq, knocking ${hitUnitIds.size} unit(s) aside!`);
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    if (checkBattleEndConditions(state)) return true;
    if (!unit.alive) {
      advanceTurn(state);
      return true;
    }
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  // --- SPECTRE & WERERAT NON-SPELL ACTIVE ABILITIES ---

  if (action === 'wail') {
    const apCost = ABILITY_DEFS.wail.apCost;
    if (unit.ap < apCost || (unit.cooldowns.wail ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.wail = ABILITY_DEFS.wail.cooldown;
    const rank = Math.max(1, unit.subdueSpectreRank || 1);
    const penaltyPct = rank * 5;
    const rngSub = 3 * SUB; // 3 spaces = 6 sub-squares
    spawnBurst(state, unit.sx, unit.sy, '#10b981', 'ring', 130);
    spawnBurst(state, unit.sx, unit.sy, '#34d399', 'arcane', 44);
    gameAudio.playArcadeLaser();

    let hitCount = 0;
    for (const foe of state.units) {
      if (foe.alive && foe.team !== unit.team && subChebyshevDist(unit, foe) <= rngSub) {
        foe.wailTurns = 2;
        foe.wailHitPenaltyPct = Math.max(foe.wailHitPenaltyPct, penaltyPct);
        hitCount += 1;
        spawnFloatingText(state, foe.sx, foe.sy, `-${penaltyPct}% HIT`, '#34d399', 1.05);
        spawnBurst(state, foe.sx, foe.sy, '#10b981', 'arcane', 26);
      }
    }
    spawnFloatingText(state, unit.sx, unit.sy, 'WAIL!', '#6ee7b7', 1.2);
    addLog(
      state,
      `${unit.name} unleashes a spectral Wail (-${penaltyPct}% hit for 2t) hitting ${hitCount} foe(s)!`,
    );
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'intercept_blow') {
    const apCost = ABILITY_DEFS.intercept_blow.apCost;
    if (unit.ap < apCost || (unit.cooldowns.intercept_blow ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const ally = state.units.find(
      (u) =>
        u.alive &&
        u.team === unit.team &&
        u.id !== unit.id &&
        footprintContainsSub(u, cursor.sx, cursor.sy) &&
        subChebyshevDist(unit, u) <= SUB,
    );
    if (!ally) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PICK ADJACENT ALLY', '#f0a448', 0.9, 1, 1);
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.intercept_blow = getEffectiveAbilityCooldown(unit, 'intercept_blow');
    unit.guardingAllyId = ally.id;
    gameAudio.playConfirmSelect();
    spawnFloatingText(state, ally.sx, ally.sy, 'GUARDED!', '#38bdf8');
    spawnBurst(state, ally.sx, ally.sy, '#38bdf8', 'ring', 32);
    addLog(state, `${unit.name} guards ${ally.name} with Intercept Blow!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'death_eater') {
    const apCost = ABILITY_DEFS.death_eater.apCost;
    if (unit.ap < apCost || (unit.cooldowns.death_eater ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const cIdx = state.map.corpses.findIndex(
      (c) => footprintContainsSub(c, cursor.sx, cursor.sy) && subChebyshevDist(unit, c) <= SUB,
    );
    if (cIdx < 0) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'NEEDS CORPSE', '#f87171', 0.9, 1, 1);
      return false;
    }
    state.map.corpses.splice(cIdx, 1);
    unit.ap -= apCost;
    unit.cooldowns.death_eater = ABILITY_DEFS.death_eater.cooldown;
    const rank = unit.abilityRanks.death_eater ?? 1;
    const healAmt = 3 + (rank - 1);
    const actual = Math.min(unit.maxHp - unit.hp, healAmt);
    unit.hp += actual;
    gameAudio.playPotionGulp();
    spawnFloatingText(state, unit.sx, unit.sy, `+${actual} HP`, '#4ade80', 1.1);
    spawnBurst(state, unit.sx, unit.sy, '#4ade80', 'blood', 30);
    addLog(state, `${unit.name} devours a corpse with Death Eater (+${actual} HP)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'call_lesser_kin') {
    const apCost = ABILITY_DEFS.call_lesser_kin.apCost;
    if (unit.ap < apCost || (unit.cooldowns.call_lesser_kin ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const dest = resolveActionPlacementAnchor(state, unit, 'call_lesser_kin', cursor);
    if (!dest) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, `NEED ${SUB}×${SUB} SPACE`, '#f87171', 0.9, 1, 1);
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.call_lesser_kin = getEffectiveAbilityCooldown(unit, 'call_lesser_kin');
    const ratRoster = createUnit('giant_rat', 0, 'Summoned Giant Rat');
    ratRoster.summoned = true;
    const rat = makeBattleUnit(ratRoster, unit.team, dest.sx, dest.sy, false);
    rat.controllerId = unit.controllerId;
    rat.initiativeRoll = 1;
    state.units.push(rat);
    state.turnOrder.push(rat.id);
    gameAudio.playPowerupChime();
    spawnBurst(state, dest.sx, dest.sy, '#84cc16', 'dust', 36);
    spawnFloatingText(state, dest.sx, dest.sy, 'GIANT RAT!', '#a3e635', 1.1);
    addLog(state, `${unit.name} calls forth a Giant Rat!`);
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'ignite_frenzy') {
    const apCost = ABILITY_DEFS.ignite_frenzy.apCost;
    if (unit.ap < apCost || (unit.cooldowns.ignite_frenzy ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    unit.ap -= apCost;
    unit.cooldowns.ignite_frenzy = ABILITY_DEFS.ignite_frenzy.cooldown;
    const rngSub = getEffectiveActionRange(unit, 'ignite_frenzy') * SUB;
    let count = 0;
    for (const ally of state.units) {
      if (ally.alive && ally.team === unit.team && subChebyshevDist(unit, ally) <= rngSub) {
        ally.frenzyActive = true;
        count++;
        spawnFloatingText(state, ally.sx, ally.sy, 'FRENZY +10%', '#facc15');
        spawnBurst(state, ally.sx, ally.sy, '#facc15', 'ring', 28);
      }
    }
    gameAudio.playPowerupChime();
    addLog(state, `${unit.name} ignites Frenzy across ${count} ally/allies (+10% melee hit)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'command_rat') {
    const apCost = ABILITY_DEFS.command_rat.apCost;
    if (unit.ap < apCost || (unit.cooldowns.command_rat ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const minion = state.units.find(
      (u) =>
        u.alive &&
        u.team === unit.team &&
        u.tier === 'minion' &&
        footprintContainsSub(u, cursor.sx, cursor.sy) &&
        subChebyshevDist(unit, u) <= 3 * SUB,
    );
    if (!minion) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PICK ALLIED MINION', '#f0a448', 0.9, 1, 1);
      return false;
    }
    const mDef = UNIT_DEFS[minion.kind];
    const adjFoes = state.units.filter(
      (f) => f.alive && f.team !== minion.team && areUnitsEngaged(minion, f, state.map),
    );
    let chosenFoe: BattleUnit | null = null;
    let isRangedStrike = false;
    if (adjFoes.length > 0) {
      adjFoes.sort((a, b) => a.hp - b.hp);
      chosenFoe = adjFoes[0];
    } else if (mDef.baseRange > 1) {
      const rangedCandidates = state.units
        .filter(
          (f) =>
            f.alive &&
            f.team !== minion.team &&
            (minion.team === 'enemy' || isUnitVisibleToPlayer(state, f)) &&
            subChebyshevDist(minion, f) <= mDef.baseRange * SUB,
        )
        .map((f) => ({
          foe: f,
          calc: computeRangedHitChance(minion, f, state, assistOn),
        }))
        .filter((c) => c.calc.hasLOS);
      if (rangedCandidates.length > 0) {
        rangedCandidates.sort(
          (a, b) => (b.calc.chance - b.foe.hp * 3) - (a.calc.chance - a.foe.hp * 3),
        );
        chosenFoe = rangedCandidates[0].foe;
        isRangedStrike = true;
      }
    }
    if (!chosenFoe) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, minion.sx, minion.sy, 'NO FOE IN RANGE', '#f87171', 0.9);
      return false;
    }

    unit.ap -= apCost;
    unit.cooldowns.command_rat = ABILITY_DEFS.command_rat.cooldown;
    const rank = unit.abilityRanks.command_rat ?? 1;
    const bonusDmg = rank;
    const bonusHit = rank * 5;
    const actualTarget = resolveInterceptBlow(state, chosenFoe);
    const faceDx = (actualTarget.sx - minion.sx) - (actualTarget.sy - minion.sy);
    if (faceDx < 0) minion.facing = 'left';
    else if (faceDx > 0) minion.facing = 'right';

    spawnFloatingText(state, minion.sx, minion.sy, 'COMMANDED!', '#facc15');
    if (isRangedStrike) {
      spawnProjectile(state, minion, actualTarget, '#e2e8f0', 'sling');
      gameAudio.playArcadeLaser();
      const calc = computeRangedHitChance(minion, actualTarget, state, assistOn);
      const hitChance = clampPct(calc.chance + bonusHit);
      if (Math.random() * 100 < hitChance) {
        resolveHitDamage(state, minion, actualTarget, false, bonusDmg, 0);
      } else {
        spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
      }
    } else {
      const lungeDist = 0.35 * SUB;
      minion.lungeX = Math.sign(actualTarget.sx - minion.sx) * lungeDist;
      minion.lungeY = Math.sign(actualTarget.sy - minion.sy) * lungeDist;
      minion.lungeTimer = 0.18;
      spawnProjectile(state, minion, actualTarget, '#facc15', 'slash');
      gameAudio.playSwordClash();
      const calc = computeMeleeHitChance(minion, actualTarget, state, assistOn, bonusHit);
      if (Math.random() * 100 < calc.chance) {
        resolveHitDamage(state, minion, actualTarget, true, bonusDmg, 0);
      } else {
        spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
      }
    }
    addLog(state, `${unit.name} commands ${minion.name} to strike (+${bonusDmg} dmg, +${bonusHit}% hit)!`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  if (action === 'swap') {
    const effAp = getEffectiveAbilityApCost(unit, 'swap');
    if ((effAp > 0 && unit.ap < effAp) || (unit.cooldowns.swap ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const ally = state.units.find(
      (u) =>
        u.alive &&
        u.team === unit.team &&
        u.id !== unit.id &&
        footprintContainsSub(u, cursor.sx, cursor.sy) &&
        subChebyshevDist(unit, u) <= SUB,
    );
    if (!ally) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PICK ADJACENT ALLY', '#f0a448', 0.9, 1, 1);
      return false;
    }
    const unitWasInCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
    const allyWasInCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, ally));

    unit.ap -= effAp;
    unit.cooldowns.swap = ABILITY_DEFS.swap.cooldown;
    const ux = unit.sx;
    const uy = unit.sy;
    unit.sx = ally.sx;
    unit.sy = ally.sy;
    ally.sx = ux;
    ally.sy = uy;
    gameAudio.playFootstepStone();
    spawnBurst(state, unit.sx, unit.sy, '#4ee3c1', 'ring', 28);
    spawnBurst(state, ally.sx, ally.sy, '#4ee3c1', 'ring', 28);
    spawnFloatingText(
      state,
      unit.sx,
      unit.sy,
      effAp < 0 ? `SWAP (+${-effAp} AP!)` : 'SWAP!',
      '#4ee3c1',
    );
    addLog(
      state,
      `${unit.name} swaps places with ${ally.name}${effAp < 0 ? ` (+${-effAp} AP gained!)` : ''}!`,
    );
    checkDiseaseCloudEntry(state, unit, unitWasInCloud);
    checkDiseaseCloudEntry(state, ally, allyWasInCloud);
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  if (action === 'conceal_form') {
    const apCost = ABILITY_DEFS.conceal_form.apCost;
    if (unit.ap < apCost || (unit.cooldowns.conceal_form ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rank = unit.abilityRanks.conceal_form ?? 1;
    unit.ap -= apCost;
    unit.cooldowns.conceal_form = ABILITY_DEFS.conceal_form.cooldown;
    unit.concealedTurns = 2;
    unit.concealedBonusPct = 10 + (rank - 1) * 5;
    gameAudio.playPowerupChime();
    spawnBurst(state, unit.sx, unit.sy, '#94a3b8', 'mist', 34);
    spawnFloatingText(state, unit.sx, unit.sy, `CONCEALED +${unit.concealedBonusPct}%`, '#cbd5e1');
    addLog(state, `${unit.name} conceals their form (+${unit.concealedBonusPct}% Ranged Def, 2t).`);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  if (action === 'pounce') {
    const apCost = ABILITY_DEFS.pounce.apCost;
    if (unit.ap < apCost || (unit.cooldowns.pounce ?? 0) > 0 || !targetUnit) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (subChebyshevDist(unit, targetUnit) > 3 * SUB) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (!hasFootprintLOS(state.map, unit, targetUnit, unit.id)) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'NO LOS', '#f87171');
      return false;
    }

    let landing: {sx: number; sy: number} | null = null;
    if (areUnitsEngaged(unit, targetUnit, state.map)) {
      landing = {sx: unit.sx, sy: unit.sy};
    } else {
      const targetElev = getFootprintElev(
        state.map,
        targetUnit.sx,
        targetUnit.sy,
        targetUnit.sw,
        targetUnit.sh,
      );
      let bestDist = Infinity;
      const tryLanding = (lx: number, ly: number) => {
        if (
          !isFootprintWalkable(
            state.map,
            lx,
            ly,
            unit.sw,
            unit.sh,
            state.units,
            state.auxiliaries,
            unit.id,
          )
        ) {
          return;
        }
        if (Math.abs(getFootprintElev(state.map, lx, ly, unit.sw, unit.sh) - targetElev) > 1) {
          return;
        }
        const d = Math.hypot(lx - unit.sx, ly - unit.sy);
        if (d < bestDist) {
          bestDist = d;
          landing = {sx: lx, sy: ly};
        }
      };
      for (let ly = targetUnit.sy - unit.sh + 1; ly <= targetUnit.sy + targetUnit.sh - 1; ly++) {
        tryLanding(targetUnit.sx - unit.sw, ly);
        tryLanding(targetUnit.sx + targetUnit.sw, ly);
      }
      for (let lx = targetUnit.sx - unit.sw + 1; lx <= targetUnit.sx + targetUnit.sw - 1; lx++) {
        tryLanding(lx, targetUnit.sy - unit.sh);
        tryLanding(lx, targetUnit.sy + targetUnit.sh);
      }
    }
    if (!landing) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'NO LANDING SPACE', '#f87171', 0.9);
      return false;
    }

    const wasInCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
    unit.ap -= apCost;
    unit.cooldowns.pounce = ABILITY_DEFS.pounce.cooldown;
    spawnBurst(state, unit.sx, unit.sy, '#cbd5e1', 'dust', 26);
    unit.sx = landing.sx;
    unit.sy = landing.sy;
    checkDiseaseCloudEntry(state, unit, wasInCloud);
    if (unit.alive) {
      checkOverwatchTriggers(state, unit, assistOn);
    }
    if (unit.alive) {
      const actualTarget = resolveInterceptBlow(state, targetUnit);
      const lungeDist = 0.35 * SUB;
      unit.lungeX = Math.sign(actualTarget.sx - unit.sx) * lungeDist;
      unit.lungeY = Math.sign(actualTarget.sy - unit.sy) * lungeDist;
      unit.lungeTimer = 0.18;
      spawnProjectile(state, unit, actualTarget, '#f8fafc', 'slash');
      gameAudio.playSwordClash();
      const rank = unit.abilityRanks.pounce ?? 1;
      const threshold = Math.max(10, 35 - (rank - 1) * 5);
      const missingPct =
        ((actualTarget.maxHp - actualTarget.hp) / Math.max(1, actualTarget.maxHp)) * 100;
      const bonusDmg = Math.floor(missingPct / threshold);
      const {chance} = computeMeleeHitChance(unit, actualTarget, state, assistOn, 0);
      if (Math.random() * 100 < chance) {
        resolveHitDamage(state, unit, actualTarget, true, bonusDmg, 0);
      } else {
        spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
        addLog(state, `${unit.name}'s Pounce missed ${actualTarget.name} (${chance}%).`);
      }
    }
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  if (action === 'wave') {
    const apCost = ABILITY_DEFS.wave.apCost;
    if (unit.ap < apCost || (unit.cooldowns.wave ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const dest = resolveActionPlacementAnchor(state, unit, 'wave', cursor);
    if (!dest) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PATH BLOCKED', '#f87171', 0.9, 1, 1);
      return false;
    }
    const wavePath = getWavePathSubs(
      unit.sx,
      unit.sy,
      dest.sx,
      dest.sy,
      state.map,
      state.auxiliaries,
    );
    if (wavePath.blocked) {
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, cursor.sx, cursor.sy, 'PATH BLOCKED', '#f87171', 0.9, 1, 1);
      return false;
    }

    unit.ap -= apCost;
    unit.cooldowns.wave = ABILITY_DEFS.wave.cooldown;
    const struckIds = new Set<string>();
    const passedAllyIds = new Set<string>();
    gameAudio.playMeleePunch();
    spawnFloatingText(state, unit.sx, unit.sy, 'RAT WAVE!', '#f0a448', 1.15);

    let inCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
    for (let i = 0; i < wavePath.steps.length; i++) {
      const st = wavePath.steps[i];
      if (i % 2 === 0) spawnBurst(state, st.sx, st.sy, '#a8a29e', 'dust', 22);
      const stepBox: SubRect = {sx: st.sx, sy: st.sy, sw: SUB, sh: SUB};
      for (const other of state.units) {
        if (!other.alive || other.id === unit.id || !footprintsOverlap(stepBox, other)) {
          continue;
        }
        // Pass cleanly through friendly allies without attacking or damaging them!
        if (other.team === unit.team) {
          passedAllyIds.add(other.id);
          continue;
        }
        if (!struckIds.has(other.id)) {
          struckIds.add(other.id);
          const actualTarget = resolveInterceptBlow(state, other);
          const {chance} = computeMeleeHitChance(unit, actualTarget, state, assistOn, 0);
          if (Math.random() * 100 < chance) {
            resolveHitDamage(state, unit, actualTarget, true, 0, 0);
          } else {
            spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
          }
        }
      }
      unit.sx = st.sx;
      unit.sy = st.sy;
      inCloud = checkDiseaseCloudEntry(state, unit, inCloud);
      if (!unit.alive) break;
      if (!checkOverwatchTriggers(state, unit, assistOn)) break;
    }

    if (unit.alive) {
      unit.sx = dest.sx;
      unit.sy = dest.sy;
      const allyNote =
        passedAllyIds.size > 0
          ? ` (passed harmlessly through ${passedAllyIds.size} ${passedAllyIds.size === 1 ? 'ally' : 'allies'})`
          : '';
      addLog(
        state,
        `${unit.name} surges in a Wave, striking ${struckIds.size} ${struckIds.size === 1 ? 'enemy' : 'enemies'}${allyNote}!`,
      );
    }
    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    if (checkBattleEndConditions(state)) return true;
    if (!unit.alive) {
      advanceTurn(state);
      return true;
    }
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    return true;
  }

  // Basic Melee, Profane Thrust, Unholy Strength, Marrow Cleave, Vile Bite, Repel, Inspire, Cleave, Thrust, Divine Protection
  if (
    action === 'attack' ||
    action === 'profane_thrust' ||
    action === 'unholy_strength' ||
    action === 'marrow_cleave' ||
    action === 'vile_bite' ||
    action === 'repel' ||
    action === 'inspire' ||
    action === 'cleave' ||
    action === 'thrust' ||
    action === 'divine_protection'
  ) {
    const apCost = action === 'attack' ? getConfig('attackApCost') : ABILITY_DEFS[action].apCost;
    if (unit.ap < apCost) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (action !== 'attack' && (unit.cooldowns[action] ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }

    if (action === 'cleave') {
      const engagedFoes = getEngagedEnemies(unit, state.units, state.map).filter((foe) =>
        hasFootprintLOS(state.map, unit, foe, unit.id),
      );
      if (engagedFoes.length === 0) {
        gameAudio.playErrorBuzz();
        return false;
      }
      unit.ap -= apCost;
      unit.cooldowns.cleave = ABILITY_DEFS.cleave.cooldown;
      const rank = unit.abilityRanks.cleave ?? 1;
      gameAudio.playSwordClash();
      spawnBurst(state, unit.sx, unit.sy, '#ef4444', 'ring', 48);
      for (const foe of engagedFoes) {
        const actualTarget = resolveInterceptBlow(state, foe);
        spawnProjectile(state, unit, actualTarget, '#f8fafc', 'slash');
        const {chance} = computeMeleeHitChance(unit, actualTarget, state, assistOn, 0);
        if (Math.random() * 100 < chance) {
          resolveHitDamage(state, unit, actualTarget, true, rank, 0);
        } else {
          spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
        }
      }
      unit.retributionStacks = 0;
      addLog(state, `${unit.name} executes Cleave (+${rank} dmg) against ${engagedFoes.length} foe(s)!`);
      state.selectedAction = 'move';
      state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
      checkBattleEndConditions(state);
      return true;
    }

    if (action === 'repel' || action === 'thrust') {
      if (!targetUnit) {
        gameAudio.playErrorBuzz();
        return false;
      }
      const rngSub = getEffectiveActionRange(unit, action) * SUB;
      const d = subChebyshevDist(unit, targetUnit);
      if (d <= 0 || d > rngSub) {
        gameAudio.playErrorBuzz();
        return false;
      }
      if (!hasFootprintLOS(state.map, unit, targetUnit, unit.id)) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'NO LOS', '#f87171');
        return false;
      }
    } else {
      const validUnitTarget = targetUnit && areUnitsEngaged(unit, targetUnit, state.map);
      const validAuxTarget =
        targetAux &&
        areFootprintsOrthogonallyAdjacent(unit, targetAux) &&
        Math.abs(
          getFootprintElev(state.map, unit.sx, unit.sy, unit.sw, unit.sh) -
            getFootprintElev(state.map, targetAux.sx, targetAux.sy, targetAux.sw, targetAux.sh),
        ) <= 1;
      if (!validUnitTarget && !validAuxTarget) {
        gameAudio.playErrorBuzz();
        return false;
      }
      if (validUnitTarget && !hasFootprintLOS(state.map, unit, targetUnit!, unit.id)) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, targetUnit!.sx, targetUnit!.sy, 'NO LOS', '#f87171');
        return false;
      }
    }

    const tgtRect: SubRect = targetUnit ?? targetAux!;
    const lungeDist = 0.35 * SUB;
    unit.ap -= apCost;
    unit.lungeX = Math.sign((tgtRect.sx + tgtRect.sw * 0.5) - (unit.sx + unit.sw * 0.5)) * lungeDist;
    unit.lungeY = Math.sign((tgtRect.sy + tgtRect.sh * 0.5) - (unit.sy + unit.sh * 0.5)) * lungeDist;
    unit.lungeTimer = 0.18;
    spawnProjectile(
      state,
      unit,
      tgtRect,
      action === 'vile_bite' ? '#84cc16' : '#e2e8f0',
      'slash',
    );
    gameAudio.playSwordClash();

    if (action !== 'attack') {
      unit.cooldowns[action] = ABILITY_DEFS[action].cooldown;
    }

    if (targetAux && action !== 'repel') {
      const dmg = randInt(UNIT_DEFS[unit.kind].minDmg, UNIT_DEFS[unit.kind].maxDmg);
      targetAux.hp = Math.max(0, targetAux.hp - dmg);
      spawnFloatingText(state, targetAux.sx, targetAux.sy, `-${dmg}`, '#f0a448', 1, targetAux.sw, targetAux.sh);
      if (targetAux.hp <= 0) {
        targetAux.alive = false;
        if (targetAux.kind === 'phylactery' && targetAux.ownerUnitId) {
          const owner = state.units.find((u) => u.id === targetAux.ownerUnitId);
          if (owner && owner.boundPhylacteryId === targetAux.id) {
            owner.boundPhylacteryId = null;
          }
          spawnBurst(state, targetAux.sx, targetAux.sy, '#10b981', 'arcane', 44);
          spawnBurst(state, targetAux.sx, targetAux.sy, '#34d399', 'ring', 52);
        }
        gameAudio.playChiptuneExplosion();
        spawnFloatingText(
          state,
          targetAux.sx,
          targetAux.sy,
          targetAux.kind === 'phylactery' ? 'SHATTERED!' : 'DESTROYED!',
          targetAux.kind === 'phylactery' ? '#34d399' : '#ef4444',
          1.1,
          targetAux.sw,
          targetAux.sh,
        );
        addLog(state, `${unit.name} shattered ${AUXILIARY_DEFS[targetAux.kind].name}!`);
      }
    } else if (action === 'marrow_cleave' && targetUnit) {
      // Sweep target 4x4 box and 2 perpendicular flanking 4x4 spaces (±4 sub-squares)
      const dx = Math.abs(targetUnit.sx - unit.sx) >= Math.abs(targetUnit.sy - unit.sy) ? SUB : 0;
      const dy = dx === 0 ? SUB : 0;
      const perpX = dy;
      const perpY = dx;
      const rank = unit.abilityRanks.marrow_cleave ?? 1;
      const cleaveBoxes: SubRect[] = [
        {sx: targetUnit.sx, sy: targetUnit.sy, sw: SUB, sh: SUB},
        {sx: targetUnit.sx + perpX, sy: targetUnit.sy + perpY, sw: SUB, sh: SUB},
        {sx: targetUnit.sx - perpX, sy: targetUnit.sy - perpY, sw: SUB, sh: SUB},
      ];
      const hitIds = new Set<string>();
      for (const box of cleaveBoxes) {
        for (const foe of state.units) {
          if (
            foe.alive &&
            foe.team !== unit.team &&
            !hitIds.has(foe.id) &&
            footprintsOverlap(box, foe)
          ) {
            hitIds.add(foe.id);
            const actualTarget = resolveInterceptBlow(state, foe);
            const {chance} = computeMeleeHitChance(unit, actualTarget, state, assistOn, (rank - 1) * 3);
            if (Math.random() * 100 < chance) {
              resolveHitDamage(state, unit, actualTarget, true, 0, 0);
            } else {
              spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
            }
          }
        }
      }
    } else if (targetUnit) {
      const actualTarget = resolveInterceptBlow(state, targetUnit);
      let bonusHit = 0;
      let bonusDmg = 0;
      let forceKb = 0;
      let rotDie = 0;
      if (action === 'profane_thrust') {
        const rank = unit.abilityRanks.profane_thrust ?? 1;
        bonusDmg = 2 + (rank - 1);
        if (actualTarget.hp >= actualTarget.maxHp) bonusHit = 25;
      } else if (action === 'unholy_strength') {
        const rank = unit.abilityRanks.unholy_strength ?? 1;
        bonusDmg = 1;
        forceKb = 1 + (rank - 1);
      } else if (action === 'vile_bite') {
        bonusHit = 10;
        rotDie = unit.abilityRanks.vile_bite ?? 1;
      } else if (action === 'repel') {
        forceKb = 2;
      } else if (action === 'thrust') {
        bonusHit = 10 * (unit.abilityRanks.thrust ?? 1);
      } else if (action === 'divine_protection') {
        bonusHit = 5 * (unit.abilityRanks.divine_protection ?? 1);
      }

      const {chance} = computeMeleeHitChance(unit, actualTarget, state, assistOn, bonusHit);
      if (Math.random() * 100 < chance) {
        resolveHitDamage(state, unit, actualTarget, true, bonusDmg, forceKb, rotDie);
        if (action === 'inspire') {
          const rank = unit.abilityRanks.inspire ?? 1;
          const auraSub = (1 + (rank - 1)) * SUB;
          const buffPct = !actualTarget.alive ? 20 : 10;
          for (const ally of state.units) {
            if (ally.alive && ally.team === unit.team && subChebyshevDist(unit, ally) <= auraSub) {
              ally.inspireHitBonusPct = Math.max(ally.inspireHitBonusPct, buffPct);
              spawnFloatingText(state, ally.sx, ally.sy, `INSPIRE +${buffPct}%`, '#fde047', 0.95);
              spawnBurst(state, ally.sx, ally.sy, '#fde047', 'ring', 28);
            }
          }
          addLog(
            state,
            `${unit.name}'s Inspire grants +${buffPct}% hit to allies within ${1 + (rank - 1)} range!`,
          );
        } else if (action === 'divine_protection' && unit.alive) {
          unit.armor += 1;
          spawnFloatingText(state, unit.sx, unit.sy, '+1 ARMOR!', '#93c5fd', 1.05);
          spawnBurst(state, unit.sx, unit.sy, '#93c5fd', 'ring', 30);
          addLog(state, `${unit.name} gains +1 Armor from Divine Protection!`);
        }
      } else {
        spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
        addLog(state, `${unit.name} missed ${actualTarget.name} (${chance}%).`);
      }
      unit.retributionStacks = 0;
    }

    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  // Ranged Attack, Throwing Knives, Grapple, Infected Blade, Hamstring
  if (
    action === 'ranged' ||
    action === 'throwing_knives' ||
    action === 'grapple' ||
    action === 'infected_blade' ||
    action === 'hamstring'
  ) {
    const apCost = getConfig('attackApCost');
    if (unit.ap < apCost) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (
      action === 'throwing_knives' &&
      (!UNIT_DEFS[unit.kind].canUseGear || unit.throwingKnivesAmmo <= 0)
    ) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (action === 'grapple' && (unit.cooldowns.grapple ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (action === 'infected_blade' && (unit.cooldowns.infected_blade ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    if (action === 'hamstring' && (unit.cooldowns.hamstring ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }
    const rngSub = getEffectiveActionRange(unit, action) * SUB;
    const tgtRect: SubRect | undefined = targetUnit ?? targetAux;
    if (!tgtRect || subChebyshevDist(unit, tgtRect) > rngSub) {
      gameAudio.playErrorBuzz();
      return false;
    }

    if (targetUnit) {
      const calc = computeRangedHitChance(unit, targetUnit, state, assistOn);
      if (!calc.hasLOS) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'NO LOS', '#f87171');
        return false;
      }
      unit.ap -= apCost;
      if (action === 'throwing_knives') unit.throwingKnivesAmmo -= 1;
      if (action === 'grapple') unit.cooldowns.grapple = ABILITY_DEFS.grapple.cooldown;
      if (action === 'infected_blade') unit.cooldowns.infected_blade = ABILITY_DEFS.infected_blade.cooldown;
      if (action === 'hamstring') unit.cooldowns.hamstring = ABILITY_DEFS.hamstring.cooldown;

      const actualTarget = resolveInterceptBlow(state, targetUnit);
      const projKind =
        action === 'grapple'
          ? 'grapple'
          : action === 'throwing_knives' || action === 'infected_blade'
          ? 'knife'
          : unit.kind === 'wererat_slinger' || unit.kind === 'rat_speaker'
          ? 'sling'
          : 'arrow';
      spawnProjectile(
        state,
        unit,
        actualTarget,
        action === 'infected_blade' ? '#84cc16' : action === 'grapple' ? '#cbd5e1' : '#e2e8f0',
        projKind,
      );
      gameAudio.playArcadeLaser();

      if (Math.random() * 100 < calc.chance) {
        if (action === 'grapple') {
          if (actualTarget.armor > 0) {
            actualTarget.armor -= 1;
            gameAudio.playShieldBlock();
            spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'ARMOR BLOCKED!', '#93c5fd');
          } else {
            actualTarget.hp = Math.max(0, actualTarget.hp - 1);
            spawnFloatingText(state, actualTarget.sx, actualTarget.sy, '-1 GRAPPLED!', '#f0a448');
            if (actualTarget.hp <= 0) {
              handleUnitDeath(state, actualTarget, unit);
            } else {
              const pullSpaces = randInt(1, 3);
              // Mirror caster center across target so applyKnockback pulls TOWARD caster!
              const tCx = actualTarget.sx + actualTarget.sw * 0.5;
              const tCy = actualTarget.sy + actualTarget.sh * 0.5;
              const uCx = unit.sx + unit.sw * 0.5;
              const uCy = unit.sy + unit.sh * 0.5;
              applyKnockback(state, actualTarget, tCx + (tCx - uCx), tCy + (tCy - uCy), pullSpaces);
            }
          }
        } else {
          const rotDie = action === 'infected_blade' ? (unit.abilityRanks.infected_blade ?? 1) : 0;
          resolveHitDamage(state, unit, actualTarget, false, 0, 0, rotDie);
          if (action === 'hamstring' && actualTarget.alive) {
            const hamPen = 2 + ((unit.abilityRanks.hamstring ?? 1) - 1);
            actualTarget.hamstringTurns = 3;
            actualTarget.hamstringPenalty = Math.max(actualTarget.hamstringPenalty, hamPen);
            spawnFloatingText(state, actualTarget.sx, actualTarget.sy, `HAMSTRUNG -${hamPen} SPD`, '#f59e0b', 1.0);
            addLog(state, `${actualTarget.name} is Hamstrung (-${hamPen} Speed for 3t)!`);
          }
        }
      } else {
        spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
        addLog(state, `${unit.name}'s shot missed ${actualTarget.name} (${calc.chance}%).`);
      }
      unit.retributionStacks = 0;
    } else if (targetAux && action !== 'infected_blade' && action !== 'hamstring') {
      const auxLos = hasFootprintLOS(state.map, unit, targetAux, unit.id);
      if (!auxLos) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, targetAux.sx, targetAux.sy, 'NO LOS', '#f87171', 1, targetAux.sw, targetAux.sh);
        return false;
      }
      unit.ap -= apCost;
      if (action === 'throwing_knives') unit.throwingKnivesAmmo -= 1;
      spawnProjectile(state, unit, targetAux, '#e2e8f0', 'arrow');
      gameAudio.playArcadeLaser();
      const dmg =
        action === 'throwing_knives'
          ? randInt(1, 4)
          : randInt(UNIT_DEFS[unit.kind].minDmg, UNIT_DEFS[unit.kind].maxDmg);
      targetAux.hp = Math.max(0, targetAux.hp - dmg);
      spawnFloatingText(state, targetAux.sx, targetAux.sy, `-${dmg}`, '#f0a448', 1, targetAux.sw, targetAux.sh);
      if (targetAux.hp <= 0) {
        targetAux.alive = false;
        if (targetAux.kind === 'phylactery' && targetAux.ownerUnitId) {
          const owner = state.units.find((u) => u.id === targetAux.ownerUnitId);
          if (owner && owner.boundPhylacteryId === targetAux.id) {
            owner.boundPhylacteryId = null;
          }
          spawnBurst(state, targetAux.sx, targetAux.sy, '#10b981', 'arcane', 44);
          spawnBurst(state, targetAux.sx, targetAux.sy, '#34d399', 'ring', 52);
        }
        gameAudio.playChiptuneExplosion();
        spawnFloatingText(
          state,
          targetAux.sx,
          targetAux.sy,
          targetAux.kind === 'phylactery' ? 'SHATTERED!' : 'DESTROYED!',
          targetAux.kind === 'phylactery' ? '#34d399' : '#ef4444',
          1.1,
          targetAux.sw,
          targetAux.sh,
        );
        addLog(state, `${unit.name} shattered ${AUXILIARY_DEFS[targetAux.kind].name}!`);
      }
    }

    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  // Spells
  if (action in ABILITY_DEFS && ABILITY_DEFS[action as AbilityId].isSpell) {
    const abId = action as AbilityId;
    const abDef = ABILITY_DEFS[abId];
    const manaCost = getEffectiveAbilityManaCost(unit, abId);
    if (unit.ap < abDef.apCost || unit.mana < manaCost || (unit.cooldowns[abId] ?? 0) > 0) {
      gameAudio.playErrorBuzz();
      return false;
    }

    const rngSub = getEffectiveActionRange(unit, abId) * SUB;
    let tgtRect: SubRect;
    let corpseIdx = -1;

    let boundSpectreRef: BattleUnit | null = null;
    let healTargetRef: BattleUnit | null = null;
    if (abId === 'blood_for_mortar') {
      tgtRect = unit;
    } else if (abId === 'heal') {
      healTargetRef =
        state.units.find(
          (u) =>
            u.alive &&
            u.team === unit.team &&
            footprintContainsSub(u, cursor.sx, cursor.sy),
        ) ?? null;
      if (!healTargetRef) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, cursor.sx, cursor.sy, 'PICK ALLY / SELF', '#fde047', 0.9, 1, 1);
        return false;
      }
      tgtRect = healTargetRef;
    } else if (abId === 'consecrate_ground') {
      const area = getConsecratedAreaRect(
        Math.round(cursor.subXFloat - SUB * 0.5),
        Math.round(cursor.subYFloat - SUB * 0.5),
        state.map,
      );
      tgtRect = area;
    } else if (abId === 'subdue_spectre') {
      if (getBoundSpectre(state, unit)) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, unit.sx, unit.sy, 'MAX 1 SPECTRE', '#34d399', 0.95);
        return false;
      }
      const dest = resolveActionPlacementAnchor(state, unit, 'subdue_spectre', cursor);
      if (!dest) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, cursor.sx, cursor.sy, `NEED ${SUB}×${SUB} SPACE`, '#f87171', 0.9, 1, 1);
        return false;
      }
      tgtRect = {sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB};
    } else if (abId === 'imbue_icy_grasp') {
      boundSpectreRef = getBoundSpectre(state, unit);
      if (!boundSpectreRef) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, unit.sx, unit.sy, 'NEEDS SPECTRE', '#34d399', 0.95);
        return false;
      }
      if (boundSpectreRef.icyGraspTurns > 0) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(
          state,
          unit.sx,
          unit.sy,
          `ACTIVE (${boundSpectreRef.icyGraspTurns}t)`,
          '#34d399',
          0.95,
        );
        return false;
      }
      tgtRect = boundSpectreRef;
    } else if (abId === 'spirit_gate') {
      const dest = resolveActionPlacementAnchor(state, unit, 'spirit_gate', cursor);
      if (!dest) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, cursor.sx, cursor.sy, 'INVALID DEST', '#f87171', 0.9, 1, 1);
        return false;
      }
      tgtRect = {sx: dest.sx, sy: dest.sy, sw: SUB, sh: SUB};
    } else if (abId === 'harvest_bone' || abId === 'raise_dead' || abId === 'explode_corpse') {
      corpseIdx = state.map.corpses.findIndex(
        (c) => footprintContainsSub(c, cursor.sx, cursor.sy) && subChebyshevDist(unit, c) <= rngSub,
      );
      if (corpseIdx < 0) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, cursor.sx, cursor.sy, 'NEEDS CORPSE', '#f87171', 0.9, 1, 1);
        return false;
      }
      tgtRect = state.map.corpses[corpseIdx];
      if (
        abId === 'raise_dead' &&
        !isFootprintWalkable(
          state.map,
          tgtRect.sx,
          tgtRect.sy,
          SUB,
          SUB,
          state.units,
          state.auxiliaries,
        )
      ) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'CORPSE BLOCKED', '#f87171', 0.9);
        return false;
      }
    } else if (
      abId === 'life_bane' ||
      abId === 'deaths_grasp' ||
      abId === 'plague' ||
      abId === 'siphon_soul'
    ) {
      if (!targetUnit) {
        gameAudio.playErrorBuzz();
        return false;
      }
      tgtRect = targetUnit;
    } else {
      const sx = Math.max(0, Math.min(state.map.subWidth - SUB, Math.round(cursor.subXFloat - SUB * 0.5)));
      const sy = Math.max(0, Math.min(state.map.subHeight - SUB, Math.round(cursor.subYFloat - SUB * 0.5)));
      tgtRect = {sx, sy, sw: SUB, sh: SUB};
    }

    if (
      abId !== 'blood_for_mortar' &&
      abId !== 'imbue_icy_grasp' &&
      subChebyshevDist(unit, tgtRect) > rngSub
    ) {
      gameAudio.playErrorBuzz();
      return false;
    }

    if (abId !== 'blood_for_mortar' && abId !== 'imbue_icy_grasp') {
      const hasSpellLOS = hasFootprintLOS(state.map, unit, tgtRect, unit.id);
      if (!hasSpellLOS) {
        gameAudio.playErrorBuzz();
        spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'NO LOS', '#f87171');
        return false;
      }
    }

    unit.ap -= abDef.apCost;
    unit.mana -= manaCost;
    // CRITICAL: Imbue Icy Grasp & Consecrate Ground cooldowns are DELAYED until effect ends (or on miscast)!
    if (abId !== 'imbue_icy_grasp' && abId !== 'consecrate_ground') {
      unit.cooldowns[abId] = abDef.cooldown;
    }

    const {chance} = computeSpellCastChance(unit, abId, state, assistOn);
    if (Math.random() * 100 >= chance) {
      if (abId === 'imbue_icy_grasp' || abId === 'consecrate_ground') {
        unit.cooldowns[abId] = abDef.cooldown;
      }
      gameAudio.playErrorBuzz();
      spawnFloatingText(state, unit.sx, unit.sy, `MISCAST (${chance}%)`, '#f87171');
      addLog(state, `${unit.name} miscast ${abDef.name} (${chance}%)!`);
      state.selectedAction = 'move';
      state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
      return true;
    }

    gameAudio.playPowerupChime();
    const rank = unit.abilityRanks[abId] ?? 1;

    if (abId === 'blood_for_mortar') {
      const heal = 3 + (rank - 1);
      const actual = Math.min(unit.maxHp - unit.hp, heal);
      unit.hp += actual;
      spawnFloatingText(state, unit.sx, unit.sy, `+${actual} HP`, '#4ade80');
      spawnBurst(state, unit.sx, unit.sy, '#4ade80', 'bone', 32);
      addLog(state, `${unit.name} casts Blood for Mortar (+${actual} HP).`);
    } else if (abId === 'harvest_bone') {
      if (corpseIdx >= 0) state.map.corpses.splice(corpseIdx, 1);
      unit.armor += 1;
      spawnFloatingText(state, unit.sx, unit.sy, '+1 ARMOR!', '#93c5fd', 1.1);
      spawnBurst(state, unit.sx, unit.sy, '#e2e8f0', 'bone', 36);
      addLog(state, `${unit.name} harvests bone plates (+1 Armor)!`);
    } else if (abId === 'spirit_gate') {
      const wasInCloud = Boolean(getOverlappingEnemyDiseaseCloud(state, unit));
      spawnBurst(state, unit.sx, unit.sy, '#4ee3c1', 'mist', 32);
      unit.sx = tgtRect.sx;
      unit.sy = tgtRect.sy;
      unit.renderSx = tgtRect.sx;
      unit.renderSy = tgtRect.sy;
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#4ee3c1', 'ring', 36);
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'SPIRIT GATE!', '#4ee3c1');
      addLog(state, `${unit.name} blinks through a Spirit Gate!`);
      checkDiseaseCloudEntry(state, unit, wasInCloud);
    } else if (abId === 'conjure_mist') {
      const dur = 2 + (rank - 1);
      const blocks = getConjureMistBlocks(unit, tgtRect.sx, tgtRect.sy, state.map);
      for (const b of blocks) {
        state.map.mists.push({
          id: nextUid('mist'),
          sx: b.sx,
          sy: b.sy,
          sw: b.sw,
          sh: b.sh,
          casterId: unit.id,
          turnsRemaining: dur,
        });
        spawnBurst(state, b.sx, b.sy, '#a78bfa', 'mist', 38);
      }
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'MIST VEIL!', '#a78bfa');
      addLog(state, `${unit.name} conjures a 3×1 (${3 * SUB}×${SUB} sub-sq) mist wall for ${dur} turns.`);
    } else if (abId === 'raise_dead') {
      if (corpseIdx >= 0) state.map.corpses.splice(corpseIdx, 1);
      const zRoster = createUnit('zombie', 0, 'Risen Zombie');
      zRoster.summoned = true;
      for (let i = 0; i < (rank - 1) * 2; i++) {
        zRoster.stats.damage += 1;
      }
      const zombie = makeBattleUnit(zRoster, unit.team, tgtRect.sx, tgtRect.sy, false);
      zombie.controllerId = unit.controllerId;
      zombie.initiativeRoll = 1;
      state.units.push(zombie);
      state.turnOrder.push(zombie.id);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#5ee07a', 'arcane', 40);
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'RAISED ZOMBIE!', '#5ee07a', 1.1);
      addLog(state, `${unit.name} raises a Zombie from the fallen!`);
    } else if (abId === 'life_bane' && targetUnit) {
      const targets = [targetUnit];
      const second = state.units.find(
        (u) =>
          u.alive &&
          u.team !== unit.team &&
          u.id !== targetUnit.id &&
          subChebyshevDist(u, targetUnit) <= 2 * SUB,
      );
      if (second) targets.push(second);
      let resistedCount = 0;
      for (const t of targets) {
        spawnProjectile(state, unit, t, '#a78bfa', 'bolt');
        if (checkMagicResist(unit, t)) {
          resistedCount++;
          spawnFloatingText(state, t.sx, t.sy, 'RESISTED!', '#cbd5e1');
        } else {
          t.lifeBaneTurns = 3;
          t.lifeBaneDie = 3 + (rank - 1);
          spawnFloatingText(state, t.sx, t.sy, 'LIFE BANE!', '#a78bfa');
          spawnBurst(state, t.sx, t.sy, '#a78bfa', 'arcane', 30);
        }
      }
      addLog(
        state,
        `${unit.name} weaves Life Bane across ${targets.length} foe(s)${resistedCount > 0 ? ` (${resistedCount} resisted)` : ''}!`,
      );
    } else if (abId === 'deaths_grasp' && targetUnit) {
      spawnProjectile(state, unit, targetUnit, '#c084fc', 'bolt');
      if (checkMagicResist(unit, targetUnit)) {
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'RESISTED!', '#cbd5e1');
        addLog(state, `${targetUnit.name} resisted ${unit.name}'s Death's Grasp!`);
      } else {
        targetUnit.deathsGraspTurns = 3;
        targetUnit.deathsGraspPenalty = 2 + (rank - 1);
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, "DEATH'S GRASP!", '#c084fc');
        spawnBurst(state, targetUnit.sx, targetUnit.sy, '#c084fc', 'arcane', 32);
        addLog(state, `${unit.name} binds ${targetUnit.name} with Death's Grasp!`);
      }
    } else if (abId === 'plague' && targetUnit) {
      spawnProjectile(state, unit, targetUnit, '#84cc16', 'bolt');
      if (checkMagicResist(unit, targetUnit)) {
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'RESISTED!', '#cbd5e1');
        addLog(state, `${targetUnit.name} resisted ${unit.name}'s Plague!`);
      } else {
        const dur = 3 + (rank - 1);
        targetUnit.plaguedTurns = Math.max(targetUnit.plaguedTurns, dur);
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'PLAGUED!', '#a3e635', 1.1);
        spawnBurst(state, targetUnit.sx, targetUnit.sy, '#84cc16', 'toxic', 36);
        addLog(state, `${unit.name} afflicts ${targetUnit.name} with Plague (${dur}t, -2 STR & DEX)!`);
      }
    } else if (abId === 'explode_corpse') {
      if (corpseIdx >= 0) state.map.corpses.splice(corpseIdx, 1);
      const aoeSpaces = 1 + (rank - 1);
      const aoeSub = aoeSpaces * SUB;
      gameAudio.playChiptuneExplosion();
      state.cameraShake = Math.max(state.cameraShake, 7);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#84cc16', 'toxic', 48);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#e85d4a', 'blood', 44);
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'CORPSE BLAST!', '#a3e635', 1.15);
      let hits = 0;
      let resistedCount = 0;
      for (const foe of state.units) {
        if (foe.alive && foe.team !== unit.team && subChebyshevDist(tgtRect, foe) <= aoeSub) {
          if (checkMagicResist(unit, foe)) {
            resistedCount++;
            spawnFloatingText(state, foe.sx, foe.sy, 'RESISTED!', '#cbd5e1');
            continue;
          }
          hits++;
          const dmg = randInt(1, 4);
          foe.hp = Math.max(0, foe.hp - dmg);
          foe.hitFlashTimer = 0.25;
          spawnFloatingText(state, foe.sx, foe.sy, `-${dmg} BLAST`, '#f87171');
          if (foe.hp <= 0) handleUnitDeath(state, foe, unit);
        }
      }
      addLog(
        state,
        `${unit.name} detonates a corpse (radius ${aoeSpaces}), blasting ${hits} foe(s)${resistedCount > 0 ? ` (${resistedCount} resisted)` : ''}!`,
      );
    } else if (abId === 'subdue_spectre') {
      const specRoster = createUnit('spectre', 0, 'Bound Spectre');
      specRoster.summoned = true;
      specRoster.abilityRanks = {wail: 1};
      const spec = makeBattleUnit(specRoster, unit.team, tgtRect.sx, tgtRect.sy, false);
      spec.controllerId = unit.controllerId;
      spec.ownerUnitId = unit.id;
      spec.subdueSpectreRank = rank;
      spec.initiativeRoll = 1;
      unit.boundSpectreId = spec.id;
      state.units.push(spec);
      state.turnOrder.push(spec.id);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#10b981', 'arcane', 44);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#34d399', 'ring', 42);
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'SPECTRE BOUND!', '#34d399', 1.15);
      addLog(
        state,
        `${unit.name} subdues a Spectre (Wail -${rank * 5}% hit)!`,
      );
    } else if (abId === 'siphon_soul' && targetUnit) {
      spawnProjectile(state, unit, targetUnit, '#10b981', 'bolt');
      if (checkMagicResist(unit, targetUnit)) {
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, 'RESISTED!', '#cbd5e1');
        addLog(state, `${targetUnit.name} resisted ${unit.name}'s Siphon Soul!`);
      } else {
        const dmg = randInt(1, 4) + 1 + rank; // Rank 1 = 1d4+2, Rank 2 = 1d4+3, Rank 3 = 1d4+4...
        targetUnit.siphonSoulTurns = 3;
        targetUnit.siphonSoulSourceUnitId = unit.id;
        targetUnit.hp = Math.max(0, targetUnit.hp - dmg);
        targetUnit.hitFlashTimer = 0.28;
        spawnBurst(state, targetUnit.sx, targetUnit.sy, '#10b981', 'arcane', 38);
        spawnBurst(state, targetUnit.sx, targetUnit.sy, '#34d399', 'ring', 34);
        spawnFloatingText(state, targetUnit.sx, targetUnit.sy, `-${dmg} SOUL`, '#34d399', 1.15);
        addLog(
          state,
          `${unit.name}'s Siphon Soul deals ${dmg} dmg to ${targetUnit.name} (-1 all INT, 3t)!`,
        );
        if (targetUnit.hp <= 0) {
          handleUnitDeath(state, targetUnit, unit);
        }
      }
    } else if (abId === 'imbue_icy_grasp' && boundSpectreRef) {
      boundSpectreRef.icyGraspTurns = 3;
      boundSpectreRef.icyGraspBonusDmg = rank;
      spawnBurst(state, unit.sx, unit.sy, '#10b981', 'ring', 32);
      spawnBurst(state, boundSpectreRef.sx, boundSpectreRef.sy, '#34d399', 'ring', 44);
      spawnBurst(state, boundSpectreRef.sx, boundSpectreRef.sy, '#6ee7b7', 'arcane', 38);
      spawnFloatingText(
        state,
        boundSpectreRef.sx,
        boundSpectreRef.sy,
        `ICY GRASP +${rank}!`,
        '#6ee7b7',
        1.15,
      );
      addLog(
        state,
        `${unit.name} imbues ${boundSpectreRef.name} with Icy Grasp (+10% hit, +${rank} dmg, -2 AP on hit, 3t; CD starts when buff ends)!`,
      );
    } else if (abId === 'heal' && healTargetRef) {
      const actual = Math.min(healTargetRef.maxHp - healTargetRef.hp, 5);
      healTargetRef.hp += actual;
      spawnFloatingText(state, healTargetRef.sx, healTargetRef.sy, `+${actual} HP`, '#fde047', 1.15);
      spawnBurst(state, healTargetRef.sx, healTargetRef.sy, '#fde047', 'ring', 36);
      addLog(state, `${unit.name} heals ${healTargetRef.name} for ${actual} HP!`);
    } else if (abId === 'consecrate_ground') {
      const dur = 1 + (rank - 1);
      state.map.consecratedZones.push({
        id: nextUid('holy'),
        sx: tgtRect.sx,
        sy: tgtRect.sy,
        sw: tgtRect.sw,
        sh: tgtRect.sh,
        casterId: unit.id,
        casterTeam: unit.team,
        turnsRemaining: dur,
      });
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'CONSECRATED!', '#fde047', 1.15, tgtRect.sw, tgtRect.sh);
      spawnBurst(state, tgtRect.sx, tgtRect.sy, '#fde047', 'ring', 64, tgtRect.sw, tgtRect.sh);
      addLog(state, `${unit.name} consecrates a 2×2 area for ${dur} round(s) (CD starts when effect ends)!`);
    } else if (abId === 'defile') {
      const blocks = getDefileAreaBlocks(unit, tgtRect.sx, tgtRect.sy, rank, state.map);
      for (const b of blocks) {
        const existing = state.map.diseaseClouds.find(
          (c) => c.sx === b.sx && c.sy === b.sy && c.casterTeam === unit.team,
        );
        if (existing) {
          existing.turnsRemaining = 3;
        } else {
          state.map.diseaseClouds.push({
            id: nextUid('dcloud'),
            sx: b.sx,
            sy: b.sy,
            sw: b.sw,
            sh: b.sh,
            casterId: unit.id,
            casterTeam: unit.team,
            turnsRemaining: 3,
          });
        }
        spawnBurst(state, b.sx, b.sy, '#84cc16', 'toxic', 34);
      }
      spawnFloatingText(state, tgtRect.sx, tgtRect.sy, 'DISEASE CLOUD!', '#84cc16', 1.1);
      addLog(state, `${unit.name} defiles ${blocks.length} space(s) with a toxic Disease Cloud (3t)!`);
    }

    recalculateBattleVisibility(state);
    state.selectedAction = 'move';
    state.reachable = computeReachableSubs(unit, state.map, state.units, state.auxiliaries);
    checkBattleEndConditions(state);
    return true;
  }

  return false;
}

function processEndOfRoundEffects(state: BattleState): void {
  state.map.mists = state.map.mists
    .map((m) => ({...m, turnsRemaining: m.turnsRemaining - 1}))
    .filter((m) => m.turnsRemaining > 0);
  state.map.diseaseClouds = state.map.diseaseClouds
    .map((c) => ({...c, turnsRemaining: c.turnsRemaining - 1}))
    .filter((c) => c.turnsRemaining > 0);

  const nextConsecrated: TacticalMap['consecratedZones'] = [];
  for (const z of state.map.consecratedZones) {
    const rem = z.turnsRemaining - 1;
    if (rem > 0) {
      nextConsecrated.push({...z, turnsRemaining: rem});
    } else {
      const caster = state.units.find((u) => u.alive && u.id === z.casterId);
      if (caster) {
        caster.cooldowns.consecrate_ground = ABILITY_DEFS.consecrate_ground.cooldown;
        addLog(state, `${caster.name}'s Consecrated Ground fades — 2-turn cooldown begins.`);
      } else {
        const casterAux = state.auxiliaries.find((a) => a.id === z.casterId);
        if (casterAux) {
          addLog(state, `${AUXILIARY_DEFS[casterAux.kind].name}'s Consecrated Ground fades.`);
        }
      }
    }
  }
  state.map.consecratedZones = nextConsecrated;
  recalculateBattleVisibility(state);

  for (const aux of state.auxiliaries) {
    if (!aux.alive) continue;
    // Stop firing remaining auxiliaries if a mission-ending kill just occurred
    if (
      !state.units.some((u) => u.alive && u.team === 'enemy') ||
      !state.units.some((u) => u.alive && u.team === 'player')
    ) {
      break;
    }
    aux.turnCounter += 1;

    if (aux.kind === 'corpse_cart' && aux.turnCounter % 2 === 0) {
      const dirs = [
        [SUB, 0], [-SUB, 0], [0, SUB], [0, -SUB],
      ];
      for (const [dx, dy] of dirs) {
        const nx = aux.sx + dx;
        const ny = aux.sy + dy;
        if (
          inFootprintBounds(nx, ny, SUB, SUB, state.map) &&
          !getPropAtSub(state.map, nx + (SUB >> 1), ny + (SUB >> 1))
        ) {
          state.map.corpses.push({id: nextUid('corpse'), sx: nx, sy: ny, sw: SUB, sh: SUB});
          spawnFloatingText(state, nx, ny, '+CORPSE', '#cbd5e1');
          spawnBurst(state, nx, ny, '#cbd5e1', 'bone', 26);
          break;
        }
      }
    } else if (aux.kind === 'death_idol' && aux.turnCounter % 2 === 0) {
      let hitAny = false;
      for (const u of state.units) {
        const isHostileTarget = u.alive && u.team !== aux.team;
        if (isHostileTarget && subChebyshevDist(aux, u) <= 5 * SUB) {
          hitAny = true;
          u.hp = Math.max(0, u.hp - 1);
          u.hitFlashTimer = 0.2;
          spawnFloatingText(state, u.sx, u.sy, '-1 IDOL', '#5ee07a');
          if (u.hp <= 0) handleUnitDeath(state, u, null);
        }
      }
      if (hitAny) {
        spawnBurst(state, aux.sx, aux.sy, '#5ee07a', 'ring', 52);
        addLog(state, `Death Idol pulses necrotic agony across opposing foes!`);
      }
    } else if (aux.kind === 'rat_warren' && aux.turnCounter % 3 === 0) {
      const dirs = [
        [0, -SUB], [0, SUB], [SUB, 0], [-SUB, 0],
        [SUB, -SUB], [-SUB, -SUB], [SUB, SUB], [-SUB, SUB],
      ];
      for (const [dx, dy] of dirs) {
        const nx = aux.sx + dx;
        const ny = aux.sy + dy;
        if (isFootprintWalkable(state.map, nx, ny, SUB, SUB, state.units, state.auxiliaries)) {
          const ratRoster = createUnit('giant_rat', 0, 'Warren Giant Rat');
          ratRoster.summoned = true;
          const rat = makeBattleUnit(ratRoster, aux.team, nx, ny, false);
          rat.controllerId = aux.controllerId;
          rat.initiativeRoll = 1;
          state.units.push(rat);
          spawnBurst(state, nx, ny, '#a3e635', 'dust', 32);
          spawnFloatingText(state, nx, ny, '+GIANT RAT', '#a3e635');
          addLog(state, `Rat Warren spawns a Giant Rat!`);
          recalculateBattleVisibility(state);
          break;
        }
      }
    } else if (aux.kind === 'holy_symbol') {
      if (aux.cooldownRemaining > 0) {
        aux.cooldownRemaining -= 1;
      }
      if (aux.cooldownRemaining <= 0) {
        const rngSub = (AUXILIARY_DEFS.holy_symbol.range ?? 3) * SUB;
        const size = 2 * SUB; // 2x2 macro tiles = 4x4 sub-squares
        const goodCandidates: Array<{sx: number; sy: number}> = [];
        const fallbackCandidates: Array<{sx: number; sy: number}> = [];
        for (let my = 0; my <= state.map.height - 2; my++) {
          for (let mx = 0; mx <= state.map.width - 2; mx++) {
            const sx = mx * SUB;
            const sy = my * SUB;
            const zone: SubRect = {sx, sy, sw: size, sh: size};
            if (subChebyshevDist(aux, zone) > rngSub) continue;
            // Count walkable non-building macro tiles inside this 2x2 macro zone
            let walkableMacros = 0;
            for (let by = 0; by < 2; by++) {
              for (let bx = 0; bx < 2; bx++) {
                const subX = (mx + bx) * SUB;
                const subY = (my + by) * SUB;
                let hasBuilding = false;
                let blocked = false;
                for (let dy = 0; dy < SUB && !hasBuilding; dy++) {
                  const row = (subY + dy) * state.map.subWidth + subX;
                  for (let dx = 0; dx < SUB; dx++) {
                    if (state.map.subBlockLOS[row + dx] !== 0) {
                      hasBuilding = true;
                      break;
                    }
                    if (state.map.subBlockMove[row + dx] !== 0) {
                      blocked = true;
                    }
                  }
                }
                if (!hasBuilding && !blocked) walkableMacros += 1;
              }
            }
            if (walkableMacros <= 0) continue;
            const overlapsExisting = state.map.consecratedZones.some(
              (z) => z.casterTeam === aux.team && footprintsOverlap(zone, z),
            );
            if (walkableMacros >= 2 && !overlapsExisting) {
              goodCandidates.push({sx, sy});
            } else {
              fallbackCandidates.push({sx, sy});
            }
          }
        }
        const pool = goodCandidates.length > 0 ? goodCandidates : fallbackCandidates;
        if (pool.length > 0) {
          const pick = pool[Math.floor(Math.random() * pool.length)];
          state.map.consecratedZones.push({
            id: nextUid('holy'),
            sx: pick.sx,
            sy: pick.sy,
            sw: size,
            sh: size,
            casterId: aux.id,
            casterTeam: aux.team,
            turnsRemaining: 2,
          });
          aux.cooldownRemaining = AUXILIARY_DEFS.holy_symbol.cooldown ?? 4;
          gameAudio.playPowerupChime();
          spawnBurst(state, aux.sx, aux.sy, '#fde047', 'ring', 44);
          spawnBurst(state, pick.sx, pick.sy, '#fde047', 'ring', 70, size, size);
          spawnBurst(state, pick.sx, pick.sy, '#fef08a', 'arcane', 48, size, size);
          spawnFloatingText(state, pick.sx, pick.sy, 'CONSECRATED!', '#fde047', 1.1, size, size);
          addLog(state, `Holy Symbol consecrates the ground nearby (2t).`);
        }
      }
    } else if (aux.kind === 'armor_cart') {
      if (aux.cooldownRemaining > 0) {
        aux.cooldownRemaining -= 1;
      }
      if (aux.cooldownRemaining <= 0) {
        const rngSub = (AUXILIARY_DEFS.armor_cart.range ?? 2) * SUB;
        const allies = state.units.filter(
          (u) => u.alive && u.team === aux.team && subChebyshevDist(aux, u) <= rngSub,
        );
        if (allies.length > 0) {
          const target = allies[Math.floor(Math.random() * allies.length)];
          target.armor += 1;
          aux.cooldownRemaining = AUXILIARY_DEFS.armor_cart.cooldown ?? 4;
          gameAudio.playShieldBlock();
          spawnBurst(state, aux.sx, aux.sy, '#e6b84c', 'ring', 36);
          spawnBurst(state, target.sx, target.sy, '#93c5fd', 'ring', 38);
          spawnBurst(state, target.sx, target.sy, '#fde047', 'bone', 26);
          spawnFloatingText(state, target.sx, target.sy, '+1 ARMOR', '#fde68a', 1.1);
          addLog(state, `Armor Cart outfits ${target.name} (+1 Armor).`);
        }
      }
    } else if (aux.kind === 'ballista') {
      if (aux.cooldownRemaining > 0) {
        aux.cooldownRemaining -= 1;
      }
      if (aux.cooldownRemaining <= 0) {
        const rngSub = (AUXILIARY_DEFS.ballista.range ?? 4) * SUB;
        const candidates = state.units
          .filter(
            (u) =>
              u.alive &&
              u.team !== aux.team &&
              (aux.team === 'enemy' || isUnitVisibleToPlayer(state, u)) &&
              subChebyshevDist(aux, u) <= rngSub &&
              hasFootprintLOS(state.map, aux, u, aux.id),
          )
          .sort((a, b) => subCenterDist(aux, a) - subCenterDist(aux, b));

        if (candidates.length > 0) {
          const target = candidates[0];
          const faceDx = (target.sx - aux.sx) - (target.sy - aux.sy);
          if (faceDx < 0) aux.facing = 'left';
          else if (faceDx > 0) aux.facing = 'right';

          const actualTarget = resolveInterceptBlow(state, target);
          const calc = computeBallistaHitChance(aux, actualTarget, state, false);
          aux.cooldownRemaining = AUXILIARY_DEFS.ballista.cooldown ?? 2;

          spawnProjectile(state, aux, actualTarget, '#cbd5e1', 'iron_bolt');
          gameAudio.playArcadeLaser();

          if (Math.random() * 100 < calc.chance) {
            if (actualTarget.armor > 0) {
              actualTarget.armor -= 1;
              actualTarget.hitFlashTimer = 0.2;
              gameAudio.playShieldBlock();
              spawnBurst(state, actualTarget.sx, actualTarget.sy, '#93c5fd', 'ring', 32);
              spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'ARMOR BLOCKED!', '#93c5fd', 1.05);
              addLog(
                state,
                `Ballista fires at ${actualTarget.name} (65% base, ${calc.chance}% final): ARMOR BLOCKED!`,
              );
            } else {
              const raw = randInt(1, 4);
              const nextHp = actualTarget.rallyActive
                ? Math.max(1, actualTarget.hp - raw)
                : Math.max(0, actualTarget.hp - raw);
              const dealt = actualTarget.hp - nextHp;
              actualTarget.hp = nextHp;
              actualTarget.hitFlashTimer = 0.25;
              spawnBurst(state, actualTarget.sx, actualTarget.sy, '#d6d3d1', 'dust', 28);
              spawnBurst(state, actualTarget.sx, actualTarget.sy, '#e85d4a', 'blood', 24);
              spawnFloatingText(state, actualTarget.sx, actualTarget.sy, `-${raw}`, '#f87171', 1.1);
              addLog(
                state,
                `Ballista fires at ${actualTarget.name} (65% base, ${calc.chance}% final): ${raw} dmg!`,
              );

              if (actualTarget.hp <= 0) {
                if (actualTarget.team === 'enemy' && aux.team === 'player') {
                  actualTarget.killedByAux = true;
                }
                handleUnitDeath(state, actualTarget, null);
              } else {
                onUnitTookHpDamage(state, actualTarget, dealt);
              }
            }
          } else {
            spawnBurst(state, actualTarget.sx, actualTarget.sy, '#94a3b8', 'dust', 18);
            spawnFloatingText(state, actualTarget.sx, actualTarget.sy, 'MISS', '#94a3b8');
            addLog(
              state,
              `Ballista fires at ${actualTarget.name} (65% base, ${calc.chance}% final): MISS.`,
            );
          }
        }
      }
    }
  }
}

export function advanceTurn(state: BattleState): void {
  if (state.ended || state.pendingBattleEnd) return;
  if (checkBattleEndConditions(state)) return;

  state.delayPickerOpen = false;
  const cur = getActiveUnit(state);
  if (cur) {
    cur.hasActedThisRound = true;
    cur.frenzyActive = false;
    cur.inspireHitBonusPct = 0;
    cur.disengagedFromIds = [];
    cur.disengageGraceSubRemaining = 0;
    if (cur.plaguedTurns > 0) cur.plaguedTurns -= 1;
    if (cur.diseasedTurns > 0) cur.diseasedTurns -= 1;
    if (cur.siphonSoulTurns > 0) {
      cur.siphonSoulTurns -= 1;
      if (cur.siphonSoulTurns === 0) cur.siphonSoulSourceUnitId = null;
    }
    if (cur.wailTurns > 0) {
      cur.wailTurns -= 1;
      if (cur.wailTurns === 0) cur.wailHitPenaltyPct = 0;
    }
    if (cur.icyGraspTurns > 0) {
      cur.icyGraspTurns -= 1;
      if (cur.icyGraspTurns === 0) {
        cur.icyGraspBonusDmg = 0;
        if (cur.ownerUnitId) {
          const owner = state.units.find((u) => u.alive && u.id === cur.ownerUnitId);
          if (owner) {
            owner.cooldowns.imbue_icy_grasp = ABILITY_DEFS.imbue_icy_grasp.cooldown;
            addLog(
              state,
              `${cur.name}'s Icy Grasp fades — ${owner.name}'s Imbue Icy Grasp enters ${ABILITY_DEFS.imbue_icy_grasp.cooldown}-turn cooldown.`,
            );
          }
        }
      }
    }
    if (cur.ratEnrageStacks.length > 0) {
      cur.ratEnrageStacks = cur.ratEnrageStacks
        .map((t) => t - 1)
        .filter((t) => t > 0);
    }
  }

  let nextIdx = state.activeUnitIndex + 1;
  while (nextIdx < state.turnOrder.length) {
    const candidate = state.units.find((u) => u.id === state.turnOrder[nextIdx] && u.alive);
    if (candidate) {
      state.activeUnitIndex = nextIdx;
      beginUnitTurn(state);
      return;
    }
    nextIdx += 1;
  }

  processEndOfRoundEffects(state);
  if (checkBattleEndConditions(state, true)) return;

  state.round += 1;
  state.bannerText = `ROUND ${state.round}`;
  state.bannerTimer = 1.4;
  rollRoundInitiative(state);
  beginUnitTurn(state);
}

export function checkBattleEndConditions(
  state: BattleState,
  isEndOfRound = false,
): boolean {
  if (state.ended || state.pendingBattleEnd) return true;

  const alivePlayers = state.units.filter((u) => u.alive && u.team === 'player' && !u.summoned);
  const alivePlayersAll = state.units.filter((u) => u.alive && u.team === 'player');
  const aliveEnemies = state.units.filter((u) => u.alive && u.team === 'enemy');
  const limit = getConfig('missionTurnLimit');

  if (alivePlayersAll.length === 0) {
    finalizeBattle(state, 'defeat', 'All warband combatants were eliminated.');
    return true;
  }

  if (aliveEnemies.length === 0) {
    finalizeBattle(state, 'victory');
    return true;
  }

  const mt = state.contract.missionType;

  if (mt === 'break_through') {
    if (alivePlayersAll.some((u) => u.sy === 0)) {
      finalizeBattle(state, 'victory');
      return true;
    }
    if (isEndOfRound && state.round >= limit) {
      finalizeBattle(
        state,
        alivePlayers.length > 0 ? 'failed' : 'defeat',
        `Failed to break through to the northern edge within ${limit} turns.`,
      );
      return true;
    }
  } else if (mt === 'repel_foe') {
    if (aliveEnemies.some((u) => u.sy + u.sh >= state.map.subHeight)) {
      finalizeBattle(
        state,
        alivePlayers.length > 0 ? 'failed' : 'defeat',
        'Rival forces breached your southern perimeter.',
      );
      return true;
    }
    if (isEndOfRound && state.round >= limit) {
      finalizeBattle(state, 'victory');
      return true;
    }
  } else if (mt === 'take_ground') {
    if (isEndOfRound && state.round >= limit) {
      const subW = state.map.subWidth;
      const inObj = (u: BattleUnit) => {
        const cx = Math.floor(u.sx + u.sw * 0.5);
        const cy = Math.floor(u.sy + u.sh * 0.5);
        return state.map.subObjective[cy * subW + cx] !== 0;
      };
      const pCount = alivePlayersAll.filter(inObj).length;
      const eCount = aliveEnemies.filter(inObj).length;
      if (pCount > eCount) {
        finalizeBattle(state, 'victory');
      } else {
        finalizeBattle(
          state,
          alivePlayers.length > 0 ? 'failed' : 'defeat',
          `Failed to control the central plaza by Turn ${limit} (${pCount} vs ${eCount}).`,
        );
      }
      return true;
    }
  } else if (mt === 'ambush') {
    if (isEndOfRound && state.round >= limit) {
      if (alivePlayers.length > 0) {
        finalizeBattle(state, 'victory');
      } else {
        finalizeBattle(state, 'defeat', 'No warband combatants survived the ambush.');
      }
      return true;
    }
  }

  return false;
}

export function executeTacticalRetreat(state: BattleState): void {
  if (state.ended || state.pendingBattleEnd) return;
  for (const u of state.units) {
    if (u.team !== 'player' || !u.alive) continue;
    if (isFootprintOnMapEdge(u, state.map)) {
      u.fled = true;
    } else {
      u.alive = false;
    }
  }
  const anyEscaped = state.units.some((u) => u.team === 'player' && u.fled && !u.summoned);
  finalizeBattle(
    state,
    anyEscaped ? 'retreat' : 'defeat',
    anyEscaped
      ? 'Warband withdrew from the contract via the map edge.'
      : 'No warband combatants reached the map edge to escape.',
    true,
  );
}

export function debugWinBattle(state: BattleState): void {
  if (state.ended) return;
  if (state.phase === 'deployment') confirmDeployment(state);
  for (const enemy of state.units) {
    if (enemy.team === 'enemy') enemy.alive = false;
  }
  finalizeBattle(state, 'victory', undefined, true);
}

export function completePendingBattleEnd(state: BattleState): void {
  if (state.ended || !state.pendingOutcome) return;
  const outcome = state.pendingOutcome;
  const reason = state.pendingFailureReason;
  state.pendingBattleEnd = false;
  state.pendingBattleEndTimer = 0;
  state.pendingOutcome = null;
  state.pendingFailureReason = undefined;
  finalizeBattle(state, outcome, reason, true);
}

function finalizeBattle(
  state: BattleState,
  requestedOutcome: 'victory' | 'failed' | 'retreat' | 'defeat',
  failureReason?: string,
  immediate = false,
): void {
  if (state.ended) return;

  if (!immediate) {
    if (state.pendingBattleEnd) return;
    state.pendingBattleEnd = true;
    state.pendingBattleEndTimer = 1.0; // Full 1000ms after final kill/VFX trigger
    state.pendingOutcome = requestedOutcome;
    state.pendingFailureReason = failureReason;
    state.delayPickerOpen = false;
    state.selectedAction = 'move';
    state.hoveredSub = null;
    state.reachable = null;
    state.aiActionTimer = 0;
    state.bannerText =
      requestedOutcome === 'victory'
        ? 'VICTORY!'
        : requestedOutcome === 'failed'
        ? 'MISSION FAILED'
        : 'WARBAND FALLEN';
    state.bannerTimer = 1.2;
    return;
  }

  state.ended = true;
  state.delayPickerOpen = false;

  const survivors = state.units.filter(
    (u) => u.team === 'player' && !u.summoned && (u.alive || u.fled),
  );
  const fallen = state.units.filter(
    (u) => u.team === 'player' && !u.summoned && !u.alive && !u.fled,
  );

  // Strict campaign survival invariant:
  // - Campaign Defeat ('defeat') ONLY occurs when 0 surviving warband combatants remain.
  // - Any mission failure/retreat with >= 1 surviving combatant continues the campaign with 0 XP & 0 rewards.
  let outcome: 'victory' | 'failed' | 'retreat' | 'defeat' = requestedOutcome;
  if (outcome !== 'victory' && survivors.length === 0) {
    outcome = 'defeat';
  } else if (outcome === 'defeat' && survivors.length > 0) {
    outcome = 'failed';
  }

  let sharedPool = 0;
  const killXpMap: Record<string, number> = {};

  if (outcome === 'victory') {
    const deadEnemies = state.units.filter((u) => u.team === 'enemy' && !u.alive);
    const livingEnemies = state.units.filter((u) => u.team === 'enemy' && u.alive);

    for (const de of deadEnemies) {
      const totalXp = getKillXpForTier(de.tier);
      sharedPool += de.killedByAux ? totalXp : Math.round(totalXp * 0.5);
    }
    for (const le of livingEnemies) {
      sharedPool += getKillXpForTier(le.tier);
    }

    for (const s of survivors) {
      if (s.rosterId && s.personalKillXp > 0) {
        killXpMap[s.rosterId] = s.personalKillXp;
      }
    }
  }

  const xpPerSurvivor =
    outcome === 'victory' && survivors.length > 0
      ? Math.round(sharedPool / survivors.length)
      : 0;

  let guildersEarned = 0;
  let bonusLootText: string | null = null;
  let scoreEarned = 0;

  if (outcome === 'victory') {
    const minG = getConfig('missionRewardMin'); // 8
    const maxG = getConfig('missionRewardMax'); // 12
    const baseRoll = randInt(minG, maxG); // 8, 9, 10, 11, or 12 Guilders
    const bossBonus = state.contract.isFinalBoss
      ? 8
      : state.contract.isMiniBoss
      ? 4
      : 0;
    guildersEarned = applyDifficultyIncome(baseRoll + bossBonus, state.difficulty);

    scoreEarned =
      250 +
      state.contract.missionNumber * 60 +
      survivors.length * 40 +
      state.units.filter((u) => u.team === 'enemy' && !u.alive).length * 35;

    if (state.contract.rewardCategory === 'equipment') {
      bonusLootText = 'Bonus Equipment';
    } else if (state.contract.rewardCategory === 'consumables') {
      bonusLootText = 'Apothecary Satchel';
    } else if (state.contract.rewardCategory === 'recruit') {
      bonusLootText = 'Bonus Recruit';
    } else if (state.contract.rewardCategory === 'auxiliary') {
      bonusLootText = 'Bonus Auxiliary';
    }
  }

  state.result = {
    outcome,
    ...(failureReason ? {failureReason} : {}),
    missionNumber: state.contract.missionNumber,
    missionType: state.contract.missionType,
    enemyFaction: state.contract.enemyFaction ?? 'necromortis',
    rivalCellName: state.contract.rivalCellName,
    guildersEarned,
    bonusLootText,
    xpPerSurvivor,
    killXpMap,
    survivors: survivors.map((s) => s.name),
    fallenNames: fallen.map((f) => f.name),
    survivorEntries: survivors.map((s) => ({name: s.name, kind: s.kind})),
    fallenEntries: fallen.map((f) => ({name: f.name, kind: f.kind})),
    corpsesLeft: state.map.corpses.length,
    scoreEarned,
    campaignComplete: outcome === 'victory' && state.contract.isFinalBoss,
  };
}

export function applyAftermathToCampaign(
  campaign: CampaignState,
  battle: BattleState,
  controllerId?: string,
): CampaignState {
  const report = battle.result;
  if (!report) return campaign;

  const isVictory = report.outcome === 'victory';
  const battleRosterId = (rosterId: string) =>
    controllerId ? `${controllerId}:${rosterId}` : rosterId;
  const battleAuxiliaryId = (auxiliaryId: string) =>
    controllerId ? `${controllerId}:${auxiliaryId}` : auxiliaryId;
  const deployedIds = new Set(
    battle.units
      .filter((u) =>
        u.team === 'player' &&
        (!controllerId || u.controllerId === controllerId) &&
        !u.summoned &&
        u.rosterId,
      )
      .map((u) => u.rosterId!),
  );
  const survivorIds = new Set(
    battle.units
      .filter((u) =>
        u.team === 'player' &&
        (!controllerId || u.controllerId === controllerId) &&
        !u.summoned &&
        (u.alive || u.fled) &&
        u.rosterId,
      )
      .map((u) => u.rosterId!),
  );

  // Preserve undeployed reserves (if any) plus all surviving deployed combatants; dead units remain permanently dead.
  // Failed/retreated missions strictly award 0 XP (no personal kill XP, no shared XP).
  const updatedRoster: RosterUnit[] = campaign.roster
    .filter((ru) => {
      const id = battleRosterId(ru.id);
      return !deployedIds.has(id) || survivorIds.has(id);
    })
    .map((ru) => {
      const id = battleRosterId(ru.id);
      const bu = battle.units.find((u) => u.rosterId === id);
      const xpGain = isVictory
        ? report.xpPerSurvivor + (report.killXpMap[id] ?? 0)
        : 0;
      return {
        ...ru,
        xp: ru.xp + xpGain,
        kills: ru.kills + (bu?.killsThisBattle ?? 0),
        consumable: bu ? bu.consumable : ru.consumable,
      };
    });

  const destroyedAuxIds = new Set(
    battle.auxiliaries
      .filter((a) =>
        a.team === 'player' &&
        (!controllerId || a.controllerId === controllerId) &&
        !a.alive &&
        a.rosterAuxId,
      )
      .map((a) => a.rosterAuxId!),
  );
  const updatedAux = campaign.auxiliaries.map((a) =>
    destroyedAuxIds.has(battleAuxiliaryId(a.id)) ? {...a, broken: true} : a,
  );

  const equipmentStash = [...campaign.equipmentStash];
  const consumableStash = [...campaign.consumableStash];

  if (report.outcome === 'victory' && report.bonusLootText) {
    const equipKeys = Object.keys(EQUIPMENT_DEFS) as EquipmentId[];
    const consKeys = Object.keys(CONSUMABLE_DEFS) as ConsumableId[];
    const auxKeys = getAuxiliariesForFaction(campaign.faction);
    const cat = battle.contract.rewardCategory;

    if (cat === 'equipment') {
      const eq = equipKeys[Math.floor(Math.random() * equipKeys.length)];
      equipmentStash.push(eq);
      report.bonusLootText = `Bonus Equipment: ${EQUIPMENT_DEFS[eq].name}`;
    } else if (cat === 'consumables') {
      const c1 = consKeys[Math.floor(Math.random() * consKeys.length)];
      const c2 = consKeys[Math.floor(Math.random() * consKeys.length)];
      consumableStash.push(c1, c2);
      report.bonusLootText = `Bonus Supplies: ${CONSUMABLE_DEFS[c1].name} & ${CONSUMABLE_DEFS[c2].name}`;
    } else if (cat === 'recruit') {
      if (updatedRoster.length < getConfig('maxRosterSize')) {
        const pool: UnitKind[] =
          campaign.faction === 'wererats'
            ? ['dog_rat', 'giant_rat', 'wererat_slinger']
            : campaign.faction === 'barons_men'
            ? ['hired_muscle', 'hound', 'pickpocket']
            : ['ghoul', 'skeleton_warrior', 'skeletal_archer'];
        const rk = pool[Math.floor(Math.random() * pool.length)];
        const newcomer = createUnit(rk, 0);
        updatedRoster.push(newcomer);
        report.bonusLootText = `Bonus Recruit: ${newcomer.name}`;
      } else {
        report.bonusLootText = 'Bonus Recruit: Warband full (no free slot)';
      }
    } else if (cat === 'auxiliary') {
      const ak = auxKeys[Math.floor(Math.random() * auxKeys.length)];
      updatedAux.push({id: nextUid('aux'), kind: ak, broken: false});
      report.bonusLootText = `Bonus Auxiliary: ${AUXILIARY_DEFS[ak].name}`;
    }
  }

  const nextMission =
    report.outcome === 'victory'
      ? Math.min(30, campaign.missionIndex + 1)
      : campaign.missionIndex;

  let highestUnlocked = campaign.highestUnlockedDifficulty;
  if (report.campaignComplete && campaign.difficulty >= highestUnlocked && highestUnlocked < 9) {
    highestUnlocked = campaign.difficulty + 1;
    report.unlockedDifficulty = highestUnlocked;
  }

  return {
    ...campaign,
    highestUnlockedDifficulty: highestUnlocked,
    missionIndex: nextMission,
    guilders: campaign.guilders + report.guildersEarned,
    totalCorpsesAcrossCampaign: campaign.totalCorpsesAcrossCampaign + report.corpsesLeft,
    roster: updatedRoster,
    auxiliaries: updatedAux,
    equipmentStash,
    consumableStash,
    missionsWon: campaign.missionsWon + (report.outcome === 'victory' ? 1 : 0),
    totalKills:
      campaign.totalKills +
      battle.units.filter((u) => u.team === 'enemy' && !u.alive).length,
    score: campaign.score + report.scoreEarned,
    storeOpen: report.outcome === 'victory' && battle.contract.hasStoreAfter,
  };
}

function makeCursorForRect(r: SubRect): HoveredSubCursor {
  const cx = r.sx + Math.floor(r.sw * 0.5);
  const cy = r.sy + Math.floor(r.sh * 0.5);
  return {sx: cx, sy: cy, subXFloat: r.sx + r.sw * 0.5, subYFloat: r.sy + r.sh * 0.5};
}

const PRIMARY_CASTER_SUPPORT_KINDS: ReadonlySet<UnitKind> = new Set<UnitKind>([
  'necromancer',
  'spirit_binder',
  'pestilent_one',
  'war_priest',
]);

/**
 * Classifies an AI unit as ranged/caster (innate range > 1 or primary caster/support Core)
 * vs melee frontline for Difficulty 3+ tactical positioning.
 */
function isRangedOrCasterUnit(unit: BattleUnit): boolean {
  return (
    UNIT_DEFS[unit.kind].baseRange > 1 ||
    PRIMARY_CASTER_SUPPORT_KINDS.has(unit.kind)
  );
}

/**
 * Computes all living player units currently visible to at least one living enemy unit
 * strictly obeying enemy LOS, Vision distance, and Conjure Mist masks.
 */
function getEnemyTeamVisiblePlayerUnits(state: BattleState): BattleUnit[] {
  const livingPlayers = state.units.filter((u) => u.alive && u.team === 'player');
  const livingEnemies = state.units.filter((u) => u.alive && u.team === 'enemy');
  if (livingPlayers.length === 0 || livingEnemies.length === 0) return [];

  const visibleIds = new Set<string>();
  const mistMasks = livingEnemies.map((e) => ({
    enemy: e,
    vision: getUnitVision(e),
    mask: buildMistMaskForObserver(state.map, e.id),
  }));
  for (const pf of livingPlayers) {
    for (const {enemy, vision, mask} of mistMasks) {
      if (hasFootprintLOS(state.map, enemy, pf, enemy.id, vision, mask)) {
        visibleIds.add(pf.id);
        break;
      }
    }
  }
  return livingPlayers.filter((p) => visibleIds.has(p.id));
}

/**
 * Difficulty 7+ coordinated focus-fire target selector:
 * Keeps sticking to state.focusTargetId while alive and visible to at least one enemy.
 * Otherwise picks the highest-priority visible player target (wounded / low HP / threat / debuffed).
 */
function resolveEnemyFocusTarget(
  state: BattleState,
  spottedByActive: BattleUnit[],
): BattleUnit | null {
  const teamVisible = getEnemyTeamVisiblePlayerUnits(state);
  if (teamVisible.length === 0) {
    state.focusTargetId = null;
    return null;
  }

  if (state.focusTargetId) {
    const existing = teamVisible.find((f) => f.id === state.focusTargetId);
    if (existing) return existing;
  }

  const candidatePool = spottedByActive.length > 0 ? spottedByActive : teamVisible;
  let best: BattleUnit = candidatePool[0];
  let bestScore = -Infinity;
  for (const f of candidatePool) {
    const missingRatio = (f.maxHp - f.hp) / Math.max(1, f.maxHp);
    let score = missingRatio * 25 + (20 - f.hp) * 1.5;
    if (f.tier === 'monster') score += 8;
    else if (f.tier === 'core') score += 6;
    if (isRangedOrCasterUnit(f)) score += 5;
    if (f.markedTurns > 0) score += 8;
    if (f.lifeBaneTurns > 0 || f.deathsGraspTurns > 0 || f.sewerRotTurns > 0) score += 3;
    if (f.armor === 0) score += 4;
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  state.focusTargetId = best.id;
  return best;
}

/**
 * Fast Sub-Grid Enemy AI: navigates seamlessly across the 36x36..40x40 sub-square grid
 * using the precomputed typed-array ReachableSubGrid so AI turns stay instant and lag-free!
 * Applies cumulative Difficulty 3 (ranged/casters behind melee) and Difficulty 7 (focus fire).
 */
export function stepEnemyAi(state: BattleState, assistOn: boolean): void {
  const unit = getActiveUnit(state);
  if (!unit || unit.team !== 'enemy' || state.ended || state.pendingBattleEnd) return;

  const mods = getDifficultyModifiers(state.difficulty);
  const allPlayerFoes = state.units.filter((u) => u.alive && u.team === 'player');
  if (allPlayerFoes.length === 0) {
    advanceTurn(state);
    return;
  }

  const myVision = getUnitVision(unit);
  const myMistMask = buildMistMaskForObserver(state.map, unit.id);
  const spottedFoes = allPlayerFoes.filter((f) =>
    hasFootprintLOS(state.map, unit, f, unit.id, myVision, myMistMask),
  );

  // Difficulty 7+: coordinate all enemy attacks & offensive spells around one focusTargetId
  const focusTarget = mods.focusFire ? resolveEnemyFocusTarget(state, spottedFoes) : null;
  const focusBonus = (f: BattleUnit) => (focusTarget && f.id === focusTarget.id ? 60 : 0);

  for (const sf of spottedFoes) {
    state.lastKnownPlayerPositions[sf.id] = {sx: sf.sx, sy: sf.sy};
  }

  const scentRng = UNIT_DEFS[unit.kind].scentRange ?? 0;
  if (scentRng > 0) {
    for (const pf of allPlayerFoes) {
      if (subCenterDist(pf, unit) <= scentRng * SUB + 0.05) {
        state.lastKnownPlayerPositions[pf.id] = {sx: pf.sx, sy: pf.sy};
      }
    }
  }

  for (const pid of Object.keys(state.lastKnownPlayerPositions)) {
    const alive = allPlayerFoes.some((f) => f.id === pid);
    const pos = state.lastKnownPlayerPositions[pid];
    if (
      !alive ||
      (pos &&
        subChebyshevDist(unit, {sx: pos.sx, sy: pos.sy, sw: SUB, sh: SUB}) <= SUB &&
        !spottedFoes.some((f) => f.id === pid))
    ) {
      delete state.lastKnownPlayerPositions[pid];
    }
  }

  // 1. Heal if low HP
  if (
    UNIT_DEFS[unit.kind].canUseGear &&
    unit.consumable === 'health_potion' &&
    unit.hp <= unit.maxHp * 0.45 &&
    unit.ap >= 2
  ) {
    executeCombatAction(state, unit, 'consumable', makeCursorForRect(unit), assistOn);
    return;
  }

  // 2. High-value Spells & Class Abilities
  if (
    unit.kind === 'bonelord' &&
    (unit.abilityRanks.blood_for_mortar ?? 0) > 0 &&
    unit.hp <= unit.maxHp - 3 &&
    unit.ap >= 4 &&
    unit.mana >= 2 &&
    (unit.cooldowns.blood_for_mortar ?? 0) === 0
  ) {
    executeCombatAction(state, unit, 'blood_for_mortar', makeCursorForRect(unit), assistOn);
    return;
  }

  if (
    unit.kind === 'necromancer' &&
    (unit.abilityRanks.raise_dead ?? 0) > 0 &&
    unit.ap >= 4 &&
    unit.mana >= 2 &&
    (unit.cooldowns.raise_dead ?? 0) === 0
  ) {
    const corpse = state.map.corpses.find(
      (c) =>
        subChebyshevDist(unit, c) <= 3 * SUB &&
        hasFootprintLOS(state.map, unit, c, unit.id, myVision, myMistMask) &&
        isFootprintWalkable(state.map, c.sx, c.sy, SUB, SUB, state.units, state.auxiliaries),
    );
    if (corpse) {
      executeCombatAction(state, unit, 'raise_dead', makeCursorForRect(corpse), assistOn);
      return;
    }
  }

  if (
    unit.kind === 'necromancer' &&
    (unit.abilityRanks.life_bane ?? 0) > 0 &&
    unit.ap >= 4 &&
    unit.mana >= 3 &&
    (unit.cooldowns.life_bane ?? 0) === 0
  ) {
    const target = spottedFoes
      .filter((f) => subChebyshevDist(unit, f) <= 4 * SUB && f.lifeBaneTurns === 0)
      .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
    if (target) {
      executeCombatAction(state, unit, 'life_bane', makeCursorForRect(target), assistOn);
      return;
    }
  }

  if (unit.kind === 'spirit_binder') {
    const boundSpec = getBoundSpectre(state, unit);
    if (
      !boundSpec &&
      (unit.abilityRanks.subdue_spectre ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 3
    ) {
      const dirs = [[0, SUB], [SUB, 0], [-SUB, 0], [0, -SUB], [SUB, SUB], [-SUB, SUB]];
      for (const [dx, dy] of dirs) {
        const nx = unit.sx + dx;
        const ny = unit.sy + dy;
        const cand: SubRect = {sx: nx, sy: ny, sw: SUB, sh: SUB};
        if (
          isFootprintWalkable(state.map, nx, ny, SUB, SUB, state.units, state.auxiliaries) &&
          hasFootprintLOS(state.map, unit, cand, unit.id, myVision, myMistMask)
        ) {
          executeCombatAction(
            state,
            unit,
            'subdue_spectre',
            makeCursorForRect(cand),
            assistOn,
          );
          return;
        }
      }
    }
    if (
      boundSpec &&
      boundSpec.icyGraspTurns === 0 &&
      (unit.abilityRanks.imbue_icy_grasp ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 1 &&
      (unit.cooldowns.imbue_icy_grasp ?? 0) === 0
    ) {
      executeCombatAction(
        state,
        unit,
        'imbue_icy_grasp',
        makeCursorForRect(boundSpec),
        assistOn,
      );
      return;
    }
    if (
      (unit.abilityRanks.siphon_soul ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 2
    ) {
      const candidates = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 4 * SUB)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp);
      if (candidates.length > 0) {
        executeCombatAction(
          state,
          unit,
          'siphon_soul',
          makeCursorForRect(candidates[0]),
          assistOn,
        );
        return;
      }
    }
  }

  if (
    unit.kind === 'spectre' &&
    (unit.abilityRanks.wail ?? 0) > 0 &&
    unit.ap >= 2 &&
    (unit.cooldowns.wail ?? 0) === 0
  ) {
    const foesInWail = spottedFoes.filter((f) => subChebyshevDist(unit, f) <= 3 * SUB);
    if (foesInWail.length > 0) {
      executeCombatAction(state, unit, 'wail', makeCursorForRect(unit), assistOn);
      return;
    }
  }

  if (
    unit.kind === 'rat_guard' &&
    (unit.abilityRanks.death_eater ?? 0) > 0 &&
    unit.hp <= unit.maxHp - 3 &&
    unit.ap >= 2 &&
    (unit.cooldowns.death_eater ?? 0) === 0
  ) {
    const corpse = state.map.corpses.find((c) => subChebyshevDist(unit, c) <= SUB);
    if (corpse) {
      executeCombatAction(state, unit, 'death_eater', makeCursorForRect(corpse), assistOn);
      return;
    }
  }

  if (
    unit.kind === 'rat_guard' &&
    (unit.abilityRanks.intercept_blow ?? 0) > 0 &&
    !unit.guardingAllyId &&
    unit.ap >= 1 &&
    (unit.cooldowns.intercept_blow ?? 0) === 0 &&
    spottedFoes.length > 0
  ) {
    const ally = state.units.find(
      (a) =>
        a.alive &&
        a.team === 'enemy' &&
        a.id !== unit.id &&
        subChebyshevDist(unit, a) <= SUB,
    );
    if (ally) {
      executeCombatAction(state, unit, 'intercept_blow', makeCursorForRect(ally), assistOn);
      return;
    }
  }

  if (unit.kind === 'pestilent_one') {
    if (
      (unit.abilityRanks.explode_corpse ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 3 &&
      (unit.cooldowns.explode_corpse ?? 0) === 0
    ) {
      const aoeSub = (1 + ((unit.abilityRanks.explode_corpse ?? 1) - 1)) * SUB;
      const corpse = state.map.corpses.find(
        (c) =>
          subChebyshevDist(unit, c) <= 4 * SUB &&
          hasFootprintLOS(state.map, unit, c, unit.id, myVision, myMistMask) &&
          spottedFoes.some((f) => subChebyshevDist(c, f) <= aoeSub),
      );
      if (corpse) {
        executeCombatAction(state, unit, 'explode_corpse', makeCursorForRect(corpse), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.plague ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 3 &&
      (unit.cooldowns.plague ?? 0) === 0
    ) {
      const target = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 4 * SUB && f.plaguedTurns === 0)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (target) {
        executeCombatAction(state, unit, 'plague', makeCursorForRect(target), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.defile ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 2 &&
      (unit.cooldowns.defile ?? 0) === 0
    ) {
      const target = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 3 * SUB)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (target) {
        executeCombatAction(state, unit, 'defile', makeCursorForRect(target), assistOn);
        return;
      }
    }
  }

  if (unit.kind === 'rat_speaker') {
    if (
      (unit.abilityRanks.call_lesser_kin ?? 0) > 0 &&
      unit.ap >= 3 &&
      (unit.cooldowns.call_lesser_kin ?? 0) === 0 &&
      spottedFoes.length > 0
    ) {
      const dirs = [[0, SUB], [SUB, 0], [-SUB, 0], [0, -SUB]];
      for (const [dx, dy] of dirs) {
        const nx = unit.sx + dx;
        const ny = unit.sy + dy;
        if (isFootprintWalkable(state.map, nx, ny, SUB, SUB, state.units, state.auxiliaries)) {
          executeCombatAction(
            state,
            unit,
            'call_lesser_kin',
            makeCursorForRect({sx: nx, sy: ny, sw: SUB, sh: SUB}),
            assistOn,
          );
          return;
        }
      }
    }
    if (
      (unit.abilityRanks.command_rat ?? 0) > 0 &&
      unit.ap >= 2 &&
      (unit.cooldowns.command_rat ?? 0) === 0
    ) {
      const minion = state.units.find(
        (m) =>
          m.alive &&
          m.team === 'enemy' &&
          m.tier === 'minion' &&
          subChebyshevDist(unit, m) <= 3 * SUB &&
          spottedFoes.some((f) => areUnitsEngaged(m, f, state.map)),
      );
      if (minion) {
        executeCombatAction(state, unit, 'command_rat', makeCursorForRect(minion), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.ignite_frenzy ?? 0) > 0 &&
      unit.ap >= 2 &&
      (unit.cooldowns.ignite_frenzy ?? 0) === 0
    ) {
      const rngSub = getEffectiveActionRange(unit, 'ignite_frenzy') * SUB;
      const nearAllies = state.units.filter(
        (a) =>
          a.alive &&
          a.team === 'enemy' &&
          !a.frenzyActive &&
          subChebyshevDist(unit, a) <= rngSub,
      );
      if (nearAllies.length >= 2 && spottedFoes.length > 0) {
        executeCombatAction(state, unit, 'ignite_frenzy', makeCursorForRect(unit), assistOn);
        return;
      }
    }
  }

  if (
    unit.kind === 'ratman_sneak' &&
    (unit.abilityRanks.conceal_form ?? 0) > 0 &&
    unit.concealedTurns === 0 &&
    unit.ap >= 2 &&
    (unit.cooldowns.conceal_form ?? 0) === 0 &&
    spottedFoes.length > 0 &&
    !spottedFoes.some((f) => areUnitsEngaged(unit, f, state.map))
  ) {
    executeCombatAction(state, unit, 'conceal_form', makeCursorForRect(unit), assistOn);
    return;
  }

  // --- THE BARON'S MEN AI ---
  if (unit.kind === 'shielded_crossbowman') {
    if (
      (unit.abilityRanks.shield_self ?? 0) > 0 &&
      unit.shieldSelfTurns === 0 &&
      (unit.cooldowns.shield_self ?? 0) === 0 &&
      spottedFoes.length > 0
    ) {
      executeCombatAction(state, unit, 'shield_self', makeCursorForRect(unit), assistOn);
      return;
    }
    if (
      (unit.abilityRanks.mark_target ?? 0) > 0 &&
      unit.ap >= 2 &&
      (unit.cooldowns.mark_target ?? 0) === 0 &&
      spottedFoes.length > 0
    ) {
      const target = spottedFoes
        .filter((f) => f.markedTurns === 0 && subChebyshevDist(unit, f) <= 8 * SUB)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (target) {
        executeCombatAction(state, unit, 'mark_target', makeCursorForRect(target), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.hamstring ?? 0) > 0 &&
      unit.ap >= 3 &&
      (unit.cooldowns.hamstring ?? 0) === 0
    ) {
      const target = spottedFoes
        .filter(
          (f) =>
            f.hamstringTurns === 0 &&
            subChebyshevDist(unit, f) <= 6 * SUB &&
            computeRangedHitChance(unit, f, state, assistOn).hasLOS,
        )
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (target) {
        executeCombatAction(state, unit, 'hamstring', makeCursorForRect(target), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.overwatch ?? 0) > 0 &&
      unit.ap >= 2 &&
      unit.ap < 3 &&
      !unit.overwatchActive &&
      (unit.cooldowns.overwatch ?? 0) === 0 &&
      spottedFoes.length > 0
    ) {
      executeCombatAction(state, unit, 'overwatch', makeCursorForRect(unit), assistOn);
      return;
    }
  }

  if (unit.kind === 'commander') {
    if (
      (unit.abilityRanks.rally ?? 0) > 0 &&
      unit.ap >= 2 &&
      (unit.cooldowns.rally ?? 0) === 0 &&
      spottedFoes.length > 0
    ) {
      const lowAlly = state.units.find(
        (a) => a.alive && a.team === 'enemy' && a.hp <= a.maxHp * 0.5 && subChebyshevDist(unit, a) <= 2 * SUB,
      );
      if (lowAlly) {
        executeCombatAction(state, unit, 'rally', makeCursorForRect(unit), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.save_your_skin ?? 0) > 0 &&
      unit.ap >= 1 &&
      (unit.cooldowns.save_your_skin ?? 0) === 0
    ) {
      const pinnedAlly = state.units.find(
        (a) =>
          a.alive &&
          a.team === 'enemy' &&
          !a.saveYourSkinActive &&
          subChebyshevDist(unit, a) <= 3 * SUB &&
          a.hp <= a.maxHp * 0.5 &&
          getEngagedEnemies(a, state.units, state.map).length > 0,
      );
      if (pinnedAlly) {
        executeCombatAction(state, unit, 'save_your_skin', makeCursorForRect(pinnedAlly), assistOn);
        return;
      }
    }
  }

  if (
    unit.kind === 'greatsword' &&
    (unit.abilityRanks.rearm ?? 0) > 0 &&
    unit.armor === 0 &&
    unit.hp <= unit.maxHp * 0.6 &&
    unit.ap >= 3 &&
    (unit.cooldowns.rearm ?? 0) === 0
  ) {
    executeCombatAction(state, unit, 'rearm', makeCursorForRect(unit), assistOn);
    return;
  }

  if (unit.kind === 'war_priest') {
    if (
      (unit.abilityRanks.heal ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 2 &&
      (unit.cooldowns.heal ?? 0) === 0
    ) {
      const rngSub = getEffectiveActionRange(unit, 'heal') * SUB;
      const injuredAlly = state.units
        .filter(
          (a) =>
            a.alive &&
            a.team === 'enemy' &&
            a.hp <= a.maxHp - 3 &&
            subChebyshevDist(unit, a) <= rngSub,
        )
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (injuredAlly) {
        executeCombatAction(state, unit, 'heal', makeCursorForRect(injuredAlly), assistOn);
        return;
      }
    }
    if (
      (unit.abilityRanks.consecrate_ground ?? 0) > 0 &&
      unit.ap >= 4 &&
      unit.mana >= 3 &&
      (unit.cooldowns.consecrate_ground ?? 0) === 0 &&
      !state.map.consecratedZones.some((z) => z.casterId === unit.id) &&
      spottedFoes.length > 0
    ) {
      executeCombatAction(state, unit, 'consecrate_ground', makeCursorForRect(unit), assistOn);
      return;
    }
  }

  if (
    unit.kind === 'knight' &&
    (unit.abilityRanks.charge ?? 0) > 0 &&
    unit.ap >= 3 &&
    (unit.cooldowns.charge ?? 0) === 0 &&
    spottedFoes.length > 0
  ) {
    const tgt = spottedFoes.find((f) => {
      const d = subChebyshevDist(unit, f);
      return d > SUB && d <= getEffectiveActionRange(unit, 'charge') * SUB;
    });
    if (tgt && executeCombatAction(state, unit, 'charge', makeCursorForRect(tgt), assistOn)) {
      return;
    }
  }

  if (
    unit.kind === 'rat_swarm' &&
    (unit.abilityRanks.wave ?? 0) > 0 &&
    unit.ap >= 3 &&
    (unit.cooldowns.wave ?? 0) === 0 &&
    spottedFoes.length > 0
  ) {
    const rngSpaces = getEffectiveActionRange(unit, 'wave');
    const rngSub = rngSpaces * SUB;
    let bestWave: {sx: number; sy: number; hits: number} | null = null;
    for (let dy = -rngSpaces; dy <= rngSpaces; dy++) {
      for (let dx = -rngSpaces; dx <= rngSpaces; dx++) {
        const tx = unit.sx + dx * SUB;
        const ty = unit.sy + dy * SUB;
        const box: SubRect = {sx: tx, sy: ty, sw: SUB, sh: SUB};
        const d = subChebyshevDist(unit, box);
        if (d <= 0 || d > rngSub) continue;
        // Final landing tile must be unoccupied by any other ally/enemy/aux/prop; intermediate allies are passed through harmlessly
        if (
          !isFootprintWalkable(
            state.map,
            tx,
            ty,
            SUB,
            SUB,
            state.units,
            state.auxiliaries,
            unit.id,
          )
        ) {
          continue;
        }
        const wp = getWavePathSubs(unit.sx, unit.sy, tx, ty, state.map, state.auxiliaries);
        if (wp.blocked) continue;
        const hits = spottedFoes.filter((f) =>
          wp.steps.some((st) => footprintsOverlap({sx: st.sx, sy: st.sy, sw: SUB, sh: SUB}, f)),
        ).length;
        if (hits > 0 && (!bestWave || hits > bestWave.hits)) {
          bestWave = {sx: tx, sy: ty, hits};
        }
      }
    }
    if (bestWave) {
      executeCombatAction(
        state,
        unit,
        'wave',
        makeCursorForRect({sx: bestWave.sx, sy: bestWave.sy, sw: SUB, sh: SUB}),
        assistOn,
      );
      return;
    }
  }

  // 2.5 Opportunistic Phylactery destruction if adjacent or in ranged LOS
  if (unit.ap >= getConfig('attackApCost')) {
    const visiblePhyls = state.auxiliaries.filter(
      (a) =>
        a.alive &&
        a.kind === 'phylactery' &&
        a.team !== unit.team &&
        hasFootprintLOS(state.map, unit, a, unit.id, myVision, myMistMask),
    );
    const adjPhyl = visiblePhyls.find(
      (a) =>
        areFootprintsOrthogonallyAdjacent(unit, a) &&
        Math.abs(
          getFootprintElev(state.map, unit.sx, unit.sy, unit.sw, unit.sh) -
            getFootprintElev(state.map, a.sx, a.sy, a.sw, a.sh),
        ) <= 1,
    );
    if (adjPhyl) {
      executeCombatAction(state, unit, 'attack', makeCursorForRect(adjPhyl), assistOn);
      return;
    }
    const baseRng = UNIT_DEFS[unit.kind].baseRange;
    if (baseRng > 1) {
      const rngPhyl = visiblePhyls.find((a) => subChebyshevDist(unit, a) <= baseRng * SUB);
      if (rngPhyl) {
        executeCombatAction(state, unit, 'ranged', makeCursorForRect(rngPhyl), assistOn);
        return;
      }
    }
  }

  // 3. Melee attack / melee ability if engaged
  const adjacentFoes = spottedFoes.filter((f) => areUnitsEngaged(unit, f, state.map));
  if (adjacentFoes.length > 0 && unit.ap >= getConfig('attackApCost')) {
    adjacentFoes.sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp);
    const target = adjacentFoes[0];
    let meleeAction: SelectedActionMode = 'attack';
    if (
      unit.kind === 'abomination' &&
      (unit.abilityRanks.unholy_strength ?? 0) > 0 &&
      (unit.cooldowns.unholy_strength ?? 0) === 0
    ) {
      meleeAction = 'unholy_strength';
    } else if (
      unit.kind === 'bonelord' &&
      (unit.abilityRanks.marrow_cleave ?? 0) > 0 &&
      (unit.cooldowns.marrow_cleave ?? 0) === 0
    ) {
      meleeAction = 'marrow_cleave';
    } else if (
      unit.kind === 'reaver' &&
      (unit.abilityRanks.profane_thrust ?? 0) > 0 &&
      (unit.cooldowns.profane_thrust ?? 0) === 0
    ) {
      meleeAction = 'profane_thrust';
    } else if (
      unit.kind === 'rat_guard' &&
      (unit.abilityRanks.repel ?? 0) > 0 &&
      (unit.cooldowns.repel ?? 0) === 0
    ) {
      meleeAction = 'repel';
    } else if (
      unit.kind === 'pestilent_one' &&
      (unit.abilityRanks.vile_bite ?? 0) > 0 &&
      (unit.cooldowns.vile_bite ?? 0) === 0
    ) {
      meleeAction = 'vile_bite';
    } else if (
      unit.kind === 'greatsword' &&
      adjacentFoes.length >= 2 &&
      unit.ap >= 4 &&
      (unit.abilityRanks.cleave ?? 0) > 0 &&
      (unit.cooldowns.cleave ?? 0) === 0
    ) {
      meleeAction = 'cleave';
    } else if (
      unit.kind === 'commander' &&
      (unit.abilityRanks.inspire ?? 0) > 0 &&
      (unit.cooldowns.inspire ?? 0) === 0
    ) {
      meleeAction = 'inspire';
    } else if (
      unit.kind === 'war_priest' &&
      (unit.abilityRanks.divine_protection ?? 0) > 0 &&
      (unit.cooldowns.divine_protection ?? 0) === 0
    ) {
      meleeAction = 'divine_protection';
    }
    executeCombatAction(state, unit, meleeAction, makeCursorForRect(target), assistOn);
    return;
  }

  // 4. Ranged / Pounce / Grapple / Repel R2+ / Knives
  const baseRange = UNIT_DEFS[unit.kind].baseRange;
  if (unit.ap >= getConfig('attackApCost') && spottedFoes.length > 0) {
    if (
      unit.kind === 'ratman_sneak' &&
      (unit.abilityRanks.pounce ?? 0) > 0 &&
      (unit.cooldowns.pounce ?? 0) === 0
    ) {
      const wounded = [...spottedFoes]
        .filter((f) => subChebyshevDist(unit, f) <= 3 * SUB)
        .sort(
          (a, b) =>
            focusBonus(b) - focusBonus(a) || a.hp / a.maxHp - b.hp / b.maxHp,
        );
      for (const pTarget of wounded) {
        if (executeCombatAction(state, unit, 'pounce', makeCursorForRect(pTarget), assistOn)) {
          return;
        }
      }
    }

    if (
      unit.kind === 'ratman_sneak' &&
      (unit.abilityRanks.infected_blade ?? 0) > 0 &&
      (unit.cooldowns.infected_blade ?? 0) === 0
    ) {
      const ibCandidates = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 3 * SUB)
        .map((f) => ({foe: f, calc: computeRangedHitChance(unit, f, state, assistOn)}))
        .filter((c) => c.calc.hasLOS);
      if (ibCandidates.length > 0) {
        ibCandidates.sort((a, b) => {
          const scoreA =
            a.calc.chance -
            a.foe.hp * 2.5 +
            (a.foe.sewerRotTurns === 0 ? 10 : 0) +
            focusBonus(a.foe);
          const scoreB =
            b.calc.chance -
            b.foe.hp * 2.5 +
            (b.foe.sewerRotTurns === 0 ? 10 : 0) +
            focusBonus(b.foe);
          return scoreB - scoreA;
        });
        executeCombatAction(
          state,
          unit,
          'infected_blade',
          makeCursorForRect(ibCandidates[0].foe),
          assistOn,
        );
        return;
      }
    }

    if (
      unit.kind === 'greatsword' &&
      (unit.abilityRanks.thrust ?? 0) > 0 &&
      (unit.cooldowns.thrust ?? 0) === 0
    ) {
      const tTarget = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 2 * SUB)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (
        tTarget &&
        executeCombatAction(state, unit, 'thrust', makeCursorForRect(tTarget), assistOn)
      ) {
        return;
      }
    }

    if (
      unit.kind === 'rat_guard' &&
      (unit.abilityRanks.repel ?? 0) > 1 &&
      (unit.cooldowns.repel ?? 0) === 0
    ) {
      const rRngSub = getEffectiveActionRange(unit, 'repel') * SUB;
      const rTarget = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= rRngSub)
        .sort((a, b) => focusBonus(b) - focusBonus(a) || a.hp - b.hp)[0];
      if (
        rTarget &&
        executeCombatAction(state, unit, 'repel', makeCursorForRect(rTarget), assistOn)
      ) {
        return;
      }
    }

    if (
      unit.kind === 'abomination' &&
      (unit.abilityRanks.grapple ?? 0) > 0 &&
      (unit.cooldowns.grapple ?? 0) === 0
    ) {
      const gRngSub = getEffectiveActionRange(unit, 'grapple') * SUB;
      const gCandidates = spottedFoes
        .filter(
          (f) => subChebyshevDist(unit, f) <= gRngSub && !areUnitsEngaged(unit, f, state.map),
        )
        .map((f) => ({foe: f, calc: computeRangedHitChance(unit, f, state, assistOn)}))
        .filter((c) => c.calc.hasLOS);
      if (gCandidates.length > 0) {
        gCandidates.sort(
          (a, b) =>
            (b.calc.chance - b.foe.hp * 2 + focusBonus(b.foe)) -
            (a.calc.chance - a.foe.hp * 2 + focusBonus(a.foe)),
        );
        executeCombatAction(
          state,
          unit,
          'grapple',
          makeCursorForRect(gCandidates[0].foe),
          assistOn,
        );
        return;
      }
    }

    if (baseRange > 1) {
      const rangedCandidates = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= baseRange * SUB)
        .map((f) => ({foe: f, calc: computeRangedHitChance(unit, f, state, assistOn)}))
        .filter((c) => c.calc.hasLOS);
      if (rangedCandidates.length > 0) {
        rangedCandidates.sort(
          (a, b) =>
            (b.calc.chance - b.foe.hp * 3 + focusBonus(b.foe)) -
            (a.calc.chance - a.foe.hp * 3 + focusBonus(a.foe)),
        );
        executeCombatAction(
          state,
          unit,
          'ranged',
          makeCursorForRect(rangedCandidates[0].foe),
          assistOn,
        );
        return;
      }
    } else if (unit.throwingKnivesAmmo > 0) {
      const knifeCandidates = spottedFoes
        .filter((f) => subChebyshevDist(unit, f) <= 4 * SUB)
        .map((f) => ({foe: f, calc: computeRangedHitChance(unit, f, state, assistOn)}))
        .filter((c) => c.calc.hasLOS);
      if (knifeCandidates.length > 0) {
        knifeCandidates.sort(
          (a, b) =>
            (b.calc.chance - b.foe.hp * 3 + focusBonus(b.foe)) -
            (a.calc.chance - a.foe.hp * 3 + focusBonus(a.foe)),
        );
        executeCombatAction(
          state,
          unit,
          'throwing_knives',
          makeCursorForRect(knifeCandidates[0].foe),
          assistOn,
        );
        return;
      }
    }
  }

  // 5. Fast Typed-Array Sub-Grid Movement AI
  const reach = state.reachable;
  if (unit.ap >= 1 && reach && reach.reachableCount > 0 && adjacentFoes.length === 0 && !reach.disengageRisk) {
    const mapCx = Math.floor(state.map.subWidth * 0.5) - Math.floor(SUB * 0.5);
    const mapCy = Math.floor(state.map.subHeight * 0.5) - Math.floor(SUB * 0.5);
    let goalSx = mapCx;
    let goalSy = mapCy;
    let hasSpottedTarget = false;
    let bestFoeDist = Infinity;
    let closestSpottedFoe: BattleUnit | null = null;

    if (spottedFoes.length > 0) {
      hasSpottedTarget = true;
      for (const f of spottedFoes) {
        const d = Math.hypot(f.sx - unit.sx, f.sy - unit.sy);
        if (d < bestFoeDist) {
          bestFoeDist = d;
          goalSx = f.sx;
          goalSy = f.sy;
          closestSpottedFoe = f;
        }
      }
      // Difficulty 7+: prioritize closing onto/into LOS of the team focus target when spotted
      if (focusTarget && spottedFoes.some((f) => f.id === focusTarget.id)) {
        goalSx = focusTarget.sx;
        goalSy = focusTarget.sy;
        closestSpottedFoe = focusTarget;
        bestFoeDist = Math.hypot(focusTarget.sx - unit.sx, focusTarget.sy - unit.sy);
      }
    } else if (focusTarget) {
      // Focus target is visible to another enemy ally — converge on its position
      goalSx = focusTarget.sx;
      goalSy = focusTarget.sy;
      bestFoeDist = Math.hypot(focusTarget.sx - unit.sx, focusTarget.sy - unit.sy);
    } else {
      const knownPositions = Object.values(state.lastKnownPlayerPositions);
      if (knownPositions.length > 0) {
        for (const kp of knownPositions) {
          const d = Math.hypot(kp.sx - unit.sx, kp.sy - unit.sy);
          if (d < bestFoeDist) {
            bestFoeDist = d;
            goalSx = kp.sx;
            goalSy = kp.sy;
          }
        }
      } else if (state.contract.missionType === 'repel_foe') {
        goalSx = unit.sx;
        goalSy = state.map.subHeight - SUB;
      } else if (state.contract.missionType === 'take_ground' || state.contract.missionType === 'ambush') {
        goalSx = mapCx;
        goalSy = mapCy;
      } else {
        goalSx = mapCx;
        goalSy = Math.min(state.map.subHeight - 2 * SUB, unit.sy + 5 * SUB);
      }
    }

    if (
      state.contract.missionType === 'repel_foe' &&
      !focusTarget &&
      Math.random() < (assistOn ? 0.35 : 0.6)
    ) {
      goalSx = unit.sx;
      goalSy = state.map.subHeight - SUB;
    } else if (
      state.contract.missionType === 'take_ground' &&
      state.map.objectiveZones.length > 0 &&
      (!hasSpottedTarget || bestFoeDist > 4 * SUB) &&
      !focusTarget
    ) {
      goalSx = mapCx;
      goalSy = mapCy;
    }

    const isCasterOrRanged = isRangedOrCasterUnit(unit);
    const useRangedKiting = isCasterOrRanged && hasSpottedTarget;

    // Difficulty 3+: compute allied melee frontline centroid & threat direction for rear positioning
    const alliedMelee =
      mods.rangedBehindMelee && isCasterOrRanged
        ? state.units.filter(
            (u) => u.alive && u.team === 'enemy' && u.id !== unit.id && !isRangedOrCasterUnit(u),
          )
        : [];
    const useBehindMeleeRule = mods.rangedBehindMelee && isCasterOrRanged && alliedMelee.length > 0;
    let meleeCx = 0;
    let meleeCy = 0;
    let threatDirX = 0;
    let threatDirY = 1;
    let idealBehindSx = goalSx;
    let idealBehindSy = goalSy;
    if (useBehindMeleeRule) {
      meleeCx = alliedMelee.reduce((s, m) => s + m.sx, 0) / alliedMelee.length;
      meleeCy = alliedMelee.reduce((s, m) => s + m.sy, 0) / alliedMelee.length;
      const vx = goalSx - meleeCx;
      const vy = goalSy - meleeCy;
      const vLen = Math.hypot(vx, vy);
      if (vLen > 0.5) {
        threatDirX = vx / vLen;
        threatDirY = vy / vLen;
      }
      // Target pocket ~2 macro spaces (4 sub-squares) safely behind allied melee centroid
      idealBehindSx = meleeCx - threatDirX * (2 * SUB);
      idealBehindSy = meleeCy - threatDirY * (2 * SUB);
    }

    const scoreBehindMeleePosition = (sx: number, sy: number): number => {
      if (!useBehindMeleeRule) return 0;
      const fwdFromCentroid = (sx - meleeCx) * threatDirX + (sy - meleeCy) * threatDirY;
      let nearestM = alliedMelee[0];
      let nearestMDist = Infinity;
      for (const m of alliedMelee) {
        const d = Math.hypot(sx - m.sx, sy - m.sy);
        if (d < nearestMDist) {
          nearestMDist = d;
          nearestM = m;
        }
      }
      const fwdFromNearest =
        (sx - nearestM.sx) * threatDirX + (sy - nearestM.sy) * threatDirY;
      // Reward staying inside the safe rear band: 1-3 macro spaces (2-6 sub-sq) behind melee centroid
      let s = 0;
      if (fwdFromCentroid >= -6 && fwdFromCentroid <= -2) {
        s += 10 - Math.abs(fwdFromCentroid + 4) * 0.8;
      } else if (fwdFromCentroid > -2) {
        // Penalize stepping level with or ahead of the allied melee frontline
        s -= (fwdFromCentroid + 2) * 3.8 + 4;
      } else {
        // Gentle pull forward so ranged/casters advance behind the squad instead of stalling at spawn
        s += 6 - (-6 - fwdFromCentroid) * 0.9;
      }
      if (fwdFromNearest > -0.5) {
        s -= 6 + (fwdFromNearest + 0.5) * 1.8;
      }
      // Avoid ending up orthogonally engaged in melee with a spotted player unit
      const testBox: SubRect = {sx, sy, sw: unit.sw, sh: unit.sh};
      if (
        spottedFoes.some(
          (f) =>
            areFootprintsOrthogonallyAdjacent(testBox, f) &&
            Math.abs(
              getFootprintElev(state.map, sx, sy, unit.sw, unit.sh) -
                getFootprintElev(state.map, f.sx, f.sy, f.sw, f.sh),
            ) <= 1,
        )
      ) {
        s -= 14;
      }
      // Slight cohesion bonus so unit hugs near the rear pocket (4 sub-sq behind centroid)
      const distToPocket = Math.hypot(sx - idealBehindSx, sy - idealBehindSy);
      s -= distToPocket * 0.25;
      return s;
    };

    // Fast shortcut for melee units: if we can reach ANY orthogonal engagement anchor around
    // focusTarget (D7+) or closestSpottedFoe, charge straight in!
    if (!isCasterOrRanged && closestSpottedFoe) {
      const tryEngageTarget = (f: BattleUnit): {sx: number; sy: number; steps: number} | null => {
        let bestEngage: {sx: number; sy: number; steps: number} | null = null;
        const fElev = getFootprintElev(state.map, f.sx, f.sy, f.sw, f.sh);
        const testEng = (ax: number, ay: number) => {
          const info = getReachableMoveInfo(reach, ax, ay);
          if (!info) return;
          if (Math.abs(getFootprintElev(state.map, ax, ay, SUB, SUB) - fElev) > 1) return;
          if (!bestEngage || info.steps < bestEngage.steps) {
            bestEngage = {sx: ax, sy: ay, steps: info.steps};
          }
        };
        for (let ay = f.sy - SUB + 1; ay <= f.sy + f.sh - 1; ay++) {
          testEng(f.sx - SUB, ay);
          testEng(f.sx + f.sw, ay);
        }
        for (let ax = f.sx - SUB + 1; ax <= f.sx + f.sw - 1; ax++) {
          testEng(ax, f.sy - SUB);
          testEng(ax, f.sy + f.sh);
        }
        return bestEngage;
      };

      const priorityEngage =
        tryEngageTarget(closestSpottedFoe) ??
        (focusTarget && focusTarget.id !== closestSpottedFoe.id
          ? tryEngageTarget(focusTarget)
          : null);
      if (priorityEngage) {
        if (executeMoveAction(state, unit, priorityEngage.sx, priorityEngage.sy)) return;
      }
    }

    // Score reachable sub-square anchors cleanly in O(reachableCount)
    const subW = reach.subWidth;
    const curDist = Math.hypot(goalSx - unit.sx, goalSy - unit.sy);
    const idealDistSub =
      Math.min(baseRange > 1 ? baseRange - 1 : 4, Math.max(3, Math.floor(myVision))) * SUB;

    const stayBehindBase = scoreBehindMeleePosition(unit.sx, unit.sy);
    const stayScoreBase =
      (useRangedKiting ? -Math.abs(curDist - idealDistSub) * 0.75 : 0) +
      getFootprintElev(state.map, unit.sx, unit.sy, unit.sw, unit.sh) * (useRangedKiting || useBehindMeleeRule ? 2.5 : 1.2) +
      stayBehindBase;

    let bestSx = -1;
    let bestSy = -1;
    let bestScore = useBehindMeleeRule ? stayScoreBase + 0.35 : 0.35;
    const rangedTopCandidates: Array<{sx: number; sy: number; baseScore: number}> = [];

    for (let i = 0; i < reach.reachableCount; i++) {
      const idx = reach.reachableList[i];
      const sx = idx % subW;
      const sy = (idx - sx) / subW;
      const steps = reach.dist[idx];
      const apCost =
        getApCostForSubSteps(
          steps,
          reach.subSquaresPerAp,
          reach.moveApSpentBefore,
          reach.moveSubUsedBefore,
          reach.availableAp,
        ) ?? reach.availableAp;
      const distToGoal = Math.hypot(goalSx - sx, goalSy - sy);
      const elev = getFootprintElev(state.map, sx, sy, SUB, SUB);

      let score = 0;
      if (useBehindMeleeRule) {
        const rangeBias = hasSpottedTarget
          ? -Math.abs(distToGoal - idealDistSub) * 0.45
          : (curDist - distToGoal) * 0.35;
        score = rangeBias + scoreBehindMeleePosition(sx, sy) + elev * 2.0 - apCost * 0.35;
        if (baseRange > 1 && closestSpottedFoe) {
          if (rangedTopCandidates.length < 14) {
            rangedTopCandidates.push({sx, sy, baseScore: score});
          } else {
            let minIdx = 0;
            for (let c = 1; c < rangedTopCandidates.length; c++) {
              if (rangedTopCandidates[c].baseScore < rangedTopCandidates[minIdx].baseScore) {
                minIdx = c;
              }
            }
            if (score > rangedTopCandidates[minIdx].baseScore) {
              rangedTopCandidates[minIdx] = {sx, sy, baseScore: score};
            }
          }
        }
      } else if (useRangedKiting) {
        score = -Math.abs(distToGoal - idealDistSub) * 0.75 + elev * 2.5 - apCost * 0.4;
        if (baseRange > 1 && closestSpottedFoe) {
          if (rangedTopCandidates.length < 12) {
            rangedTopCandidates.push({sx, sy, baseScore: score});
          } else {
            let minIdx = 0;
            for (let c = 1; c < rangedTopCandidates.length; c++) {
              if (rangedTopCandidates[c].baseScore < rangedTopCandidates[minIdx].baseScore) {
                minIdx = c;
              }
            }
            if (score > rangedTopCandidates[minIdx].baseScore) {
              rangedTopCandidates[minIdx] = {sx, sy, baseScore: score};
            }
          }
        }
      } else {
        score = (curDist - distToGoal) * 1.0 + elev * 1.2 - apCost * 0.3;
      }

      if (score > bestScore) {
        bestScore = score;
        bestSx = sx;
        bestSy = sy;
      }
    }

    // Refine ranged attacker positioning using the shared cover/LOS model (rewards clear outgoing
    // shots — automatically ignoring cover within 1 space of the shooter — and defensive cover).
    // On Difficulty 7+, prioritizes bringing focusTarget into range/LOS if reachable!
    const losTarget =
      focusTarget && spottedFoes.some((f) => f.id === focusTarget.id)
        ? focusTarget
        : closestSpottedFoe;
    if (isCasterOrRanged && baseRange > 1 && losTarget && rangedTopCandidates.length > 0) {
      const tgt = losTarget;
      const rngSub = baseRange * SUB;
      const focusSightBonus = focusTarget && tgt.id === focusTarget.id ? 6 : 0;
      let refinedBestScore = -Infinity;
      let refinedSx = -1;
      let refinedSy = -1;

      const curOut = computeCoverAndLOS(
        state.map,
        unit,
        tgt,
        unit.id,
        tgt.team,
        state.auxiliaries,
      );
      const curIn = computeCoverAndLOS(
        state.map,
        tgt,
        unit,
        tgt.id,
        unit.team,
        state.auxiliaries,
      );
      const curInRange = subChebyshevDist(unit, tgt) <= rngSub;
      const stayScore =
        stayScoreBase +
        (curInRange && curOut.hasLOS ? 6 + focusSightBonus - curOut.coverPct * 0.12 : 0) +
        (curIn.hasLOS ? curIn.coverPct * 0.08 : 2);

      for (const cand of rangedTopCandidates) {
        const candRect: SubRect = {sx: cand.sx, sy: cand.sy, sw: unit.sw, sh: unit.sh};
        const inRange = subChebyshevDist(candRect, tgt) <= rngSub;
        const outLos = computeCoverAndLOS(
          state.map,
          candRect,
          tgt,
          unit.id,
          tgt.team,
          state.auxiliaries,
        );
        const inLos = computeCoverAndLOS(
          state.map,
          tgt,
          candRect,
          tgt.id,
          unit.team,
          state.auxiliaries,
        );
        const totalScore =
          cand.baseScore +
          (inRange && outLos.hasLOS ? 6 + focusSightBonus - outLos.coverPct * 0.12 : 0) +
          (inLos.hasLOS ? inLos.coverPct * 0.08 : 2);
        if (totalScore > refinedBestScore) {
          refinedBestScore = totalScore;
          refinedSx = cand.sx;
          refinedSy = cand.sy;
        }
      }

      if (refinedSx >= 0 && refinedBestScore > stayScore + 0.35) {
        bestSx = refinedSx;
        bestSy = refinedSy;
      } else if (curInRange && curOut.hasLOS && !useBehindMeleeRule) {
        bestSx = -1;
        bestSy = -1;
      }
    }

    if (bestSx >= 0 && executeMoveAction(state, unit, bestSx, bestSy)) {
      return;
    }
  }

  advanceTurn(state);
}
