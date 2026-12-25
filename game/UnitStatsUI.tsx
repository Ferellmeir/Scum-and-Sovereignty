import {Shield, Sparkles, X, Zap} from 'lucide-react';
import React from 'react';
import {ASSETS_MANIFEST, getConfig, THEME} from '../constants';
import {gameAudio, MenuOverlay} from '../utils/helper';
import {
  getEffectiveAbilityApCost,
  getEffectiveAbilityCooldown,
  getEffectiveAbilityManaCost,
  getEffectiveStats,
} from './combat';
import {getUnitEffectiveSpacesPerAp, SUB} from './mapGen';
import {
  ABILITY_DEFS,
  AUXILIARY_DEFS,
  CONSUMABLE_DEFS,
  EQUIPMENT_DEFS,
  FACTION_INFO,
  getUnitMaxHp,
  getUnitMaxMana,
  getUnitVisionSpaces,
  getXpToNextLevel,
  UNIT_DEFS,
} from './roster';
import {
  AbilityId,
  BattleAuxiliary,
  BattleUnit,
  EquipmentId,
  RolledStats,
  RosterUnit,
  UnitKind,
} from './types';

function MiniSprite({assetKey, size = 48}: {assetKey: string; size?: number}) {
  const src = ASSETS_MANIFEST[assetKey];
  const padClass = size >= 52 ? 'p-1.5' : 'p-1';
  return (
    <div
      className={`shrink-0 flex items-center justify-center rounded-lg bg-slate-950/90 border border-slate-700/80 overflow-hidden ${padClass}`}
      style={{width: size, height: size}}>
      {src ? (
        <img
          src={src}
          alt={assetKey}
          className="w-full h-full object-contain"
          style={{imageRendering: 'pixelated'}}
        />
      ) : (
        <Shield size={20} className="text-teal-300" />
      )}
    </div>
  );
}

export function getUnitKeywords(
  kind: UnitKind,
  opts?: {summoned?: boolean; isBoss?: boolean; equipment?: EquipmentId | null},
): string[] {
  const def = UNIT_DEFS[kind];
  const kw: string[] = [];
  kw.push(FACTION_INFO[def.faction].shortName);
  kw.push(
    def.undead
      ? 'Undead'
      : def.faction === 'wererats'
      ? 'Rat-Kin'
      : def.faction === 'barons_men'
      ? 'Deserter'
      : 'Mortal',
  );
  kw.push(def.tier.charAt(0).toUpperCase() + def.tier.slice(1));
  if (def.scurry) kw.push('Scurry (+2 Disengage)');
  if (def.flying) kw.push('Flying');
  if (def.scentRange) kw.push(`Scent (${def.scentRange})`);
  if (def.baseSpeed) kw.push(`+${def.baseSpeed} Speed`);
  if (def.freeDisengage) kw.push('Free Disengage');
  if (!def.canUseGear) kw.push('No Gear');
  if (def.baseRange > 1) kw.push(`Ranged (${def.baseRange})`);
  if (opts?.equipment === 'throwing_knives') kw.push('Thrown (4)');
  if (opts?.isBoss) kw.push('Boss');
  if (opts?.summoned) kw.push('Summoned');
  return kw;
}

export function getMeleeDamageRange(
  kind: UnitKind,
  stats: RolledStats,
  enragedTurns = 0,
  sickenedTurns = 0,
  extraBonusDmg = 0,
): {min: number; max: number} {
  const def = UNIT_DEFS[kind];
  const bonus =
    Math.floor(stats.damage * 0.5) +
    extraBonusDmg +
    (enragedTurns > 0 ? 2 : 0) -
    (sickenedTurns > 0 ? 2 : 0);
  return {
    min: Math.max(1, def.minDmg + bonus),
    max: Math.max(1, def.maxDmg + bonus),
  };
}

export function getRangedAttackInfo(
  kind: UnitKind,
  equipment: EquipmentId | null,
  throwingKnivesAmmo?: number,
): Array<{label: string; range: number; damage: string; ammo?: string}> {
  const def = UNIT_DEFS[kind];
  const list: Array<{label: string; range: number; damage: string; ammo?: string}> = [];
  if (def.baseRange > 1) {
    list.push({
      label: 'Innate Ranged',
      range: def.baseRange,
      damage: `${def.minDmg}-${def.maxDmg}`,
    });
  }
  if (equipment === 'throwing_knives') {
    list.push({
      label: 'Throwing Knives',
      range: 4,
      damage: '1-4',
      ammo: `${throwingKnivesAmmo ?? 3}/3`,
    });
  }
  return list;
}

export function getStatusEffectsList(
  unit: BattleUnit,
): Array<{name: string; detail: string; color: string}> {
  const out: Array<{name: string; detail: string; color: string}> = [];
  if (unit.enragedTurns > 0) {
    out.push({
      name: `Enraged (${unit.enragedTurns}t)`,
      detail: '+1 AP, +2 Melee Dmg',
      color: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
    });
  }
  if (unit.lifeBaneTurns > 0) {
    out.push({
      name: `Life Bane (${unit.lifeBaneTurns}t)`,
      detail: `1d${unit.lifeBaneDie} dmg/turn`,
      color: 'bg-purple-950/80 border-purple-500/60 text-purple-200',
    });
  }
  if (unit.deathsGraspTurns > 0) {
    out.push({
      name: `Death's Grasp (${unit.deathsGraspTurns}t)`,
      detail: `-${unit.deathsGraspPenalty} Melee Skill & Def`,
      color: 'bg-fuchsia-950/80 border-fuchsia-500/60 text-fuchsia-200',
    });
  }
  if (unit.sickenedTurns > 0) {
    out.push({
      name: `Sickened (${unit.sickenedTurns}t)`,
      detail: '-2 Melee Dmg & -2 Melee Skill',
      color: 'bg-lime-950/80 border-lime-500/60 text-lime-200',
    });
  }
  if (unit.paralyzedApDrain > 0) {
    out.push({
      name: 'Paralyzed',
      detail: `-${unit.paralyzedApDrain} AP next turn`,
      color: 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200',
    });
  }
  if (unit.ratEnrageStacks.length > 0) {
    const n = unit.ratEnrageStacks.length;
    out.push({
      name: `Enrage x${n}`,
      detail: `+${n * 2} Dmg & +${n * 2} Melee Skill`,
      color: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
    });
  }
  if (unit.plaguedTurns > 0) {
    out.push({
      name: `Plagued (${unit.plaguedTurns}t)`,
      detail: '-2 all STR & DEX stats; spreads within 1 space',
      color: 'bg-lime-950/85 border-lime-500/70 text-lime-200',
    });
  }
  if (unit.diseasedTurns > 0) {
    out.push({
      name: `Diseased (${unit.diseasedTurns}t)`,
      detail: '-1 all DEX stats (Filth Pool)',
      color: 'bg-yellow-950/80 border-lime-500/60 text-lime-200',
    });
  }
  if (unit.sewerRotTurns > 0) {
    out.push({
      name: `Sewer Rot (${unit.sewerRotTurns}t)`,
      detail: `${unit.sewerRotDie <= 1 ? '1' : `1d${unit.sewerRotDie}`} dmg/turn`,
      color: 'bg-emerald-950/85 border-lime-500/70 text-lime-300',
    });
  }
  if (unit.frenzyActive) {
    out.push({
      name: 'Frenzy',
      detail: '+10% Melee Hit until end of turn',
      color: 'bg-amber-950/80 border-amber-400/70 text-amber-200',
    });
  }
  if (unit.concealedTurns > 0) {
    out.push({
      name: `Concealed (${unit.concealedTurns}t)`,
      detail: `+${unit.concealedBonusPct}% Ranged Defense`,
      color: 'bg-slate-800/90 border-slate-400/70 text-slate-200',
    });
  }
  if (unit.guardingAllyId) {
    out.push({
      name: 'Intercept Blow',
      detail: 'Guarding adjacent ally',
      color: 'bg-sky-950/85 border-sky-400/70 text-sky-200',
    });
  }
  if (unit.feedBonusDmg > 0) {
    out.push({
      name: `Fed (+${unit.feedBonusDmg} Dmg)`,
      detail: 'Permanent battle bonus from Feed Them!',
      color: 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200',
    });
  }
  if (unit.regenTurns > 0) {
    out.push({
      name: `Regenerate (${unit.regenTurns}t)`,
      detail: '+1 HP at turn start',
      color: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200',
    });
  }
  if (unit.siphonSoulTurns > 0) {
    out.push({
      name: `Siphon Soul (${unit.siphonSoulTurns}t)`,
      detail: '-1 to ALL Intelligence stats (Power, Mana, Resistance, Potency)',
      color: 'bg-emerald-950/90 border-emerald-500/75 text-emerald-200',
    });
  }
  if (unit.siphonedPotencyBonus > 0) {
    out.push({
      name: `Soul Siphoned (+${unit.siphonedPotencyBonus} Potency)`,
      detail: `+${unit.siphonedPotencyBonus * 10}% overcome magic resistance for rest of battle`,
      color: 'bg-teal-950/90 border-emerald-400/70 text-emerald-200',
    });
  }
  if (unit.icyGraspTurns > 0) {
    out.push({
      name: `Icy Grasp (${unit.icyGraspTurns}t)`,
      detail: `+10% hit, +${unit.icyGraspBonusDmg} dmg, -2 AP on hit`,
      color: 'bg-cyan-950/90 border-emerald-400/75 text-emerald-200',
    });
  }
  if (unit.wailTurns > 0) {
    out.push({
      name: `Wail (${unit.wailTurns}t)`,
      detail: `-${unit.wailHitPenaltyPct}% attack hit chance`,
      color: 'bg-emerald-950/85 border-emerald-500/65 text-emerald-200',
    });
  }
  if (unit.boundPhylacteryId) {
    out.push({
      name: 'Phylactery Tethered',
      detail: 'Respawns once at 50% HP (min 4) when Phylactery stands',
      color: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200',
    });
  }
  if (unit.markedTurns > 0) {
    out.push({
      name: `Marked (${unit.markedTurns}t)`,
      detail: `Attacks vs this target gain +${unit.markedBonusPct}% chance to hit`,
      color: 'bg-red-950/85 border-red-500/70 text-red-200',
    });
  }
  if (unit.overwatchActive) {
    out.push({
      name: 'Overwatch Ready',
      detail: `Fires free ranged shot (+${unit.overwatchRank} dmg) when enemy enters/moves in Rng 6 with LOS`,
      color: 'bg-amber-950/85 border-yellow-400/70 text-yellow-200',
    });
  }
  if (unit.hamstringTurns > 0) {
    out.push({
      name: `Hamstrung (${unit.hamstringTurns}t)`,
      detail: `-${unit.hamstringPenalty} Speed`,
      color: 'bg-orange-950/85 border-orange-500/70 text-orange-200',
    });
  }
  if (unit.shieldSelfTurns > 0) {
    out.push({
      name: `Shield Self (${unit.shieldSelfTurns}t)`,
      detail: `+${unit.shieldSelfRangedDefBonus} Ranged Def & +${unit.shieldSelfVisionBonus} Vision space(s)`,
      color: 'bg-sky-950/85 border-sky-400/70 text-sky-200',
    });
  }
  if (unit.rallyActive) {
    out.push({
      name: 'Rally (Death Ward)',
      detail: 'Cannot drop below 1 HP / die until start of next turn',
      color: 'bg-amber-950/85 border-yellow-400/80 text-yellow-200',
    });
  }
  if (unit.rallyCritTurns > 0) {
    out.push({
      name: `Rally Crit (${unit.rallyCritTurns}t)`,
      detail: `+${unit.rallyCritBonusPct}% Critical Hit Chance`,
      color: 'bg-amber-950/80 border-amber-400/70 text-amber-200',
    });
  }
  if (unit.inspireHitBonusPct > 0) {
    out.push({
      name: `Inspired (+${unit.inspireHitBonusPct}%)`,
      detail: `+${unit.inspireHitBonusPct}% attack hit chance until end of turn`,
      color: 'bg-yellow-950/80 border-yellow-400/70 text-yellow-200',
    });
  }
  if (unit.saveYourSkinActive) {
    out.push({
      name: 'Save Your Skin',
      detail: 'Next disengage check auto-succeeds with 0 AP penalty',
      color: 'bg-sky-950/85 border-sky-400/70 text-sky-200',
    });
  }
  if (unit.endureInitStacks.length > 0) {
    out.push({
      name: `Endure Init (+${unit.endureInitStacks.length})`,
      detail: `+${unit.endureInitStacks.length} Initiative (stacks)`,
      color: 'bg-amber-950/80 border-amber-400/70 text-amber-200',
    });
  }
  if (unit.lustForWarDmgBonus > 0) {
    out.push({
      name: `Lust for War (+${unit.lustForWarDmgBonus} Dmg)`,
      detail: `+${unit.lustForWarDmgBonus} damage for rest of mission`,
      color: 'bg-red-950/85 border-red-500/70 text-red-200',
    });
  }
  if (unit.retributionStacks > 0) {
    out.push({
      name: `Retribution x${unit.retributionStacks}`,
      detail: `+${unit.retributionStacks * 5}% hit & +${unit.retributionStacks} dmg on next attack`,
      color: 'bg-yellow-950/85 border-yellow-400/70 text-yellow-200',
    });
  }
  if (unit.couchLanceActive) {
    const bonus = 2 + ((unit.abilityRanks.couch_lance ?? 1) - 1);
    out.push({
      name: `Couch Lance (+${bonus} Dmg)`,
      detail: `+${bonus} damage on attacks for rest of turn`,
      color: 'bg-amber-950/85 border-amber-400/70 text-amber-200',
    });
  }
  if (unit.resolveDefTurns > 0) {
    out.push({
      name: `Deserter's Resolve (${unit.resolveDefTurns}t)`,
      detail: `+${unit.resolveDefBonusPct}% Melee & Ranged Defense`,
      color: 'bg-red-950/85 border-red-400/70 text-red-200',
    });
  }
  if (unit.pullingAuxId) {
    out.push({
      name: 'Pulling Auxiliary',
      detail: 'Half move speed',
      color: 'bg-amber-950/80 border-amber-500/60 text-amber-200',
    });
  }
  return out;
}

/**
 * Displays ALL 17 individual attribute stats grouped by their 4 categories
 * (Strength, Dexterity, Perception, Intelligence), showing both raw points
 * and derived gameplay bonuses.
 */
export function FullAttributeGrid({
  stats,
  baseStats,
  categories,
  equipment,
  spectralEyesRank = 0,
  extraVisionBonus = 0,
  pullingAux = false,
  compact = false,
  variant = 'stone',
}: {
  stats: RolledStats;
  baseStats?: RolledStats;
  categories?: Record<'strength' | 'dexterity' | 'perception' | 'intelligence', number>;
  equipment?: EquipmentId | null;
  spectralEyesRank?: number;
  extraVisionBonus?: number;
  pullingAux?: boolean;
  compact?: boolean;
  variant?: 'stone' | 'parchment';
}) {
  const visionTotal =
    getConfig('baseVisionSpaces') +
    stats.vision * 0.5 +
    (equipment === 'eye_glass' ? 2 : 0) +
    spectralEyesRank +
    extraVisionBonus;
  const effMoveSpaces = getUnitEffectiveSpacesPerAp({
    stats,
    pullingAuxId: pullingAux ? 'aux' : null,
  });
  const speedDebuffed = baseStats !== undefined && stats.speed < baseStats.speed;
  const powerDebuffed = baseStats !== undefined && stats.power < baseStats.power;
  const manaDebuffed = baseStats !== undefined && stats.manaBonus < baseStats.manaBonus;
  const resistDebuffed = baseStats !== undefined && stats.resistance < baseStats.resistance;
  const potencyDebuffed = baseStats !== undefined && stats.potency < baseStats.potency;

  const fmtSigned = (v: number, digits = 0) =>
    `${v >= 0 ? '+' : ''}${digits > 0 ? v.toFixed(digits) : v}`;
  const fmtDef = (v: number) => `${v >= 0 ? '-' : '+'}${Math.abs(v * 3)}%`;

  const groups = [
    {
      key: 'strength' as const,
      title: 'Strength',
      accent: 'text-rose-300 border-rose-500/40',
      parchTitle: '#6e1d1e',
      rows: [
        {
          label: 'Damage',
          pts: stats.damage,
          bonus: `${fmtSigned(stats.damage * 0.5, 1)} dmg`,
          tooltip: 'Damage: +0.5 melee damage per point',
        },
        {
          label: 'Knockback',
          pts: stats.knockback,
          bonus: `${fmtSigned(stats.knockback * 10)}%`,
          tooltip: 'Knockback: +10% toggleable melee knockback chance per point',
        },
        {
          label: 'Melee Skill',
          pts: stats.meleeSkill,
          bonus: `${fmtSigned(stats.meleeSkill * 5)}%`,
          tooltip: 'Melee Skill: +5% melee hit chance per point',
        },
        {
          label: 'Hitpoints',
          pts: stats.hpBonus,
          bonus: `${fmtSigned(stats.hpBonus * 2)} HP`,
          tooltip: 'Hitpoints: +2 Max HP per point',
        },
      ],
    },
    {
      key: 'dexterity' as const,
      title: 'Dexterity',
      accent: 'text-emerald-300 border-emerald-500/40',
      parchTitle: '#1f5425',
      rows: [
        {
          label: 'Speed',
          pts: stats.speed,
          isDebuffed: speedDebuffed,
          bonus: compact
            ? `${effMoveSpaces.toFixed(1)} sp/AP`
            : `${fmtSigned(stats.speed * 0.1, 1)} sp/AP, ${fmtSigned(stats.speed)} dis`,
          tooltip: `Speed ${stats.speed}${
            speedDebuffed ? ` (base ${baseStats!.speed})` : ''
          }: ${fmtSigned(stats.speed * 0.1, 1)} sp/AP (${effMoveSpaces.toFixed(2).replace(/\.?0+$/, '')} sp/AP effective${
            pullingAux ? ', ½ pulling aux' : ''
          }) & ${fmtSigned(stats.speed)} disengage roll`,
        },
        {
          label: 'Action Pts',
          pts: stats.apBonus,
          bonus: `${fmtSigned(stats.apBonus * 0.2, 1)}/t`,
          tooltip: 'Action Points: +0.2 AP/turn banked across turns per point',
        },
        {
          label: 'Melee Def',
          pts: stats.meleeDef,
          bonus: fmtDef(stats.meleeDef),
          tooltip: 'Melee Defense: -3% enemy melee hit chance per point',
        },
        {
          label: 'Ranged Def',
          pts: stats.rangedDef,
          bonus: fmtDef(stats.rangedDef),
          tooltip: 'Ranged Defense: -3% enemy ranged hit chance per point',
        },
        {
          label: 'Initiative',
          pts: stats.initiative,
          bonus: `${fmtSigned(stats.initiative)}`,
          tooltip: 'Initiative: +1 round turn-order roll per point',
        },
      ],
    },
    {
      key: 'perception' as const,
      title: 'Perception',
      accent: 'text-amber-300 border-amber-500/40',
      parchTitle: '#5a4318',
      rows: [
        {
          label: 'Ranged Skill',
          pts: stats.rangedSkill,
          bonus: `${fmtSigned(stats.rangedSkill * 5)}%`,
          tooltip: 'Ranged Skill: +5% ranged hit chance per point',
        },
        {
          label: 'Vision Dist',
          pts: stats.vision,
          bonus: `${visionTotal.toFixed(1)} sp`,
          tooltip: 'Vision Distance: +0.5 spaces of Line of Sight per point',
        },
        {
          label: 'Crit Chance',
          pts: stats.critChance,
          bonus: `${fmtSigned(stats.critChance * 5)}%`,
          tooltip: 'Critical Chance: +5% critical hit chance per point',
        },
        {
          label: 'Crit Mod',
          pts: stats.critMod,
          bonus: `${fmtSigned(stats.critMod * 10)}%`,
          tooltip: 'Critical Modifier: +10% critical hit damage per point',
        },
      ],
    },
    {
      key: 'intelligence' as const,
      title: 'Intelligence',
      accent: 'text-sky-300 border-sky-500/40',
      parchTitle: '#273d5e',
      rows: [
        {
          label: 'Power',
          pts: stats.power,
          isDebuffed: powerDebuffed,
          bonus: `${fmtSigned(stats.power * 5)}% cast`,
          tooltip: 'Power: +5% spell cast chance per point',
        },
        {
          label: 'Mana',
          pts: stats.manaBonus,
          isDebuffed: manaDebuffed,
          bonus: `${fmtSigned(stats.manaBonus)} MP`,
          tooltip: 'Mana: +1 max Mana per point',
        },
        {
          label: 'Resistance',
          pts: stats.resistance,
          isDebuffed: resistDebuffed,
          bonus: `${fmtSigned(stats.resistance * 10)}%`,
          tooltip: 'Resistance: +10% chance to resist magical effects per point',
        },
        {
          label: 'Potency',
          pts: stats.potency,
          isDebuffed: potencyDebuffed,
          bonus: `${fmtSigned(stats.potency * 10)}%`,
          tooltip: 'Potency: +10% chance to overcome magic resistance per point',
        },
      ],
    },
  ];

  if (variant === 'parchment') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {groups.map((g) => (
          <div
            key={g.key}
            className="p-2"
            style={{
              borderRadius: 0,
              backgroundColor: '#c7b897',
              border: '2px solid #8c7d60',
              boxShadow: 'inset 0 0 0 1px #3a2d40',
              color: '#1a1423',
            }}>
            <div
              className="flex items-center justify-between font-bold uppercase tracking-wider pb-1 mb-1"
              style={{
                fontFamily: '"Press Start 2P", "Silkscreen", monospace',
                fontSize: '7px',
                color: g.parchTitle,
                borderBottom: '2px solid #8c7d60',
              }}>
              <span>{g.title}</span>
              {categories && (
                <span style={{color: '#1a1423'}}>
                  {categories[g.key]} PTS
                </span>
              )}
            </div>
            <div className="space-y-[3px]">
              {g.rows.map((r) => (
                <div
                  key={r.label}
                  title={r.tooltip}
                  className="flex items-center justify-between gap-1 font-mono cursor-help px-0.5 text-[10px]"
                  style={{
                    borderBottom: '1px solid #b09f7e',
                    color: '#1a1423',
                  }}>
                  <span className="truncate font-semibold" style={{color: '#3a2d40'}}>
                    {r.label}
                  </span>
                  <span className="whitespace-nowrap">
                    <strong
                      style={{
                        color:
                          'isDebuffed' in r && r.isDebuffed
                            ? '#9c2a2c'
                            : r.pts > 0
                            ? '#1f5425'
                            : r.pts < 0
                            ? '#9c2a2c'
                            : '#3a2d40',
                      }}>
                      {r.pts}
                    </strong>{' '}
                    <span className="text-[9px]" style={{color: '#3a2d40'}}>
                      ({r.bonus})
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`grid ${
        compact ? 'grid-cols-1 sm:grid-cols-2 gap-1.5' : 'grid-cols-1 sm:grid-cols-2 gap-2'
      }`}>
      {groups.map((g) => (
        <div
          key={g.key}
          className={`rounded-lg bg-slate-950/85 border ${g.accent.split(' ')[1]} ${
            compact ? 'p-1.5' : 'p-2'
          }`}>
          <div
            className={`flex items-center justify-between font-bold uppercase tracking-wider border-b border-slate-800 pb-0.5 mb-1 ${
              compact ? 'text-[9px]' : 'text-[10px]'
            } ${g.accent.split(' ')[0]}`}>
            <span>{g.title}</span>
            {categories && (
              <span className="text-slate-400 font-mono">
                {categories[g.key]} pts
              </span>
            )}
          </div>
          <div className="space-y-0.5">
            {g.rows.map((r) => (
              <div
                key={r.label}
                title={r.tooltip}
                className={`flex items-center justify-between gap-1 font-mono cursor-help hover:bg-slate-900/70 rounded px-0.5 transition-colors ${
                  compact ? 'text-[9px]' : 'text-[10px]'
                }`}>
                <span className="text-slate-400 truncate">{r.label}</span>
                <span className="text-slate-100 whitespace-nowrap">
                  <strong
                    className={
                      'isDebuffed' in r && r.isDebuffed
                        ? 'text-rose-400'
                        : r.pts > 0
                        ? 'text-teal-300'
                        : r.pts < 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }>
                    {r.pts}
                  </strong>{' '}
                  <span className="text-slate-400">({r.bonus})</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Full stat sheet embedded in the Warband Dossier (aged parchment style with zero rounded corners).
 */
export function RosterUnitFullStats({
  unit,
  variant = 'parchment',
}: {
  unit: RosterUnit;
  variant?: 'stone' | 'parchment';
}) {
  const def = UNIT_DEFS[unit.kind];
  const maxHp = getUnitMaxHp(unit);
  const maxMana = getUnitMaxMana(unit);
  const baseAp = getConfig('baseActionPoints') + def.baseApOffset;
  const armor = unit.equipment === 'cuirass' ? 1 : 0;
  const melee = getMeleeDamageRange(unit.kind, unit.stats);
  const rangedList = getRangedAttackInfo(unit.kind, unit.equipment, 3);
  const vision = getUnitVisionSpaces(unit);
  const moveSpacesPerAp = getUnitEffectiveSpacesPerAp({stats: unit.stats});
  const disengageMod = unit.stats.speed + (def.scurry ? 2 : 0);
  const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const keywords = getUnitKeywords(unit.kind, {
    summoned: unit.summoned,
    equipment: unit.equipment,
  });

  const unlockedAbilities = (
    Object.entries(unit.abilityRanks) as Array<[AbilityId, number]>
  ).filter(([, rk]) => rk > 0);

  if (variant === 'parchment') {
    return (
      <div className="flex flex-col gap-2">
        {/* Crisp square faction / trait tags */}
        <div className="flex flex-wrap gap-1">
          {keywords.map((kw) => (
            <span
              key={kw}
              className="text-[8px] uppercase px-1.5 py-0.5 font-bold"
              style={{
                fontFamily: '"Press Start 2P", "Silkscreen", monospace',
                borderRadius: 0,
                backgroundColor: '#23202b',
                border: '1px solid #9e8042',
                color: '#e3d9c3',
              }}>
              {kw}
            </span>
          ))}
          <span
            className="text-[8px] uppercase px-1.5 py-0.5 font-bold"
            style={{
              fontFamily: '"Press Start 2P", "Silkscreen", monospace',
              borderRadius: 0,
              backgroundColor: '#273d5e',
              border: '1px solid #557db5',
              color: '#e3d9c3',
            }}>
            KILLS:{unit.kills}
          </span>
        </div>

        {/* Aged parchment derived combat stats strip */}
        <div
          className="p-2 grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-1 font-mono text-[10px]"
          style={{
            borderRadius: 0,
            backgroundColor: '#b09f7e',
            border: '2px solid #8c7d60',
            boxShadow: '0 0 0 2px #120a1f, inset 0 0 0 1px #3a2d40',
            color: '#1a1423',
          }}>
          <div>
            <span style={{color: '#3a2d40'}}>HP:</span>{' '}
            <strong style={{color: '#6e1d1e'}}>{maxHp}/{maxHp}</strong>
          </div>
          <div>
            <span style={{color: '#3a2d40'}}>ARM:</span>{' '}
            <strong style={{color: '#273d5e'}}>{armor}</strong>
          </div>
          <div>
            <span style={{color: '#3a2d40'}}>MP:</span>{' '}
            <strong style={{color: '#273d5e'}}>{maxMana}/{maxMana}</strong>
          </div>
          <div>
            <span style={{color: '#3a2d40'}}>AP:</span>{' '}
            <strong style={{color: '#5a4318'}}>
              {baseAp} (+{(unit.stats.apBonus * 0.2).toFixed(1)}/t)
            </strong>
          </div>
          <div>
            <span style={{color: '#3a2d40'}}>MEL:</span>{' '}
            <strong style={{color: '#6e1d1e'}}>
              {melee.min}-{melee.max}
            </strong>
          </div>
          <div>
            <span style={{color: '#3a2d40'}}>VIS:</span>{' '}
            <strong style={{color: '#1f5425'}}>{vision.toFixed(1)} sp</strong>
          </div>
          <div
            title={`Speed ${unit.stats.speed}: +0.1 sp/AP (${moveSpacesPerAp.toFixed(1)} sp/AP = ${(moveSpacesPerAp * SUB).toFixed(1)} sub/AP)`}>
            <span style={{color: '#3a2d40'}}>MOV:</span>{' '}
            <strong style={{color: '#1a1423'}}>
              {moveSpacesPerAp.toFixed(1)}/AP
            </strong>{' '}
            <span style={{color: '#3a2d40'}}>(S{unit.stats.speed})</span>
          </div>
          <div
            title={
              def.freeDisengage
                ? 'Auto-passes disengage rolls 100%'
                : `Disengage roll: 1d8 ${fmtMod(unit.stats.speed)} Speed${def.scurry ? ' +2 Scurry' : ''}`
            }>
            <span style={{color: '#3a2d40'}}>DIS:</span>{' '}
            <strong style={{color: '#1a1423'}}>
              {def.freeDisengage ? 'AUTO' : `1d8${fmtMod(disengageMod)}`}
            </strong>
          </div>
          {rangedList.map((r) => (
            <div
              key={r.label}
              className="col-span-2 sm:col-span-3 pt-1 mt-0.5 font-bold"
              style={{borderTop: '1px solid #8c7d60', color: '#6e1d1e'}}>
              {r.label}: Rng {r.range} • Dmg {r.damage}
              {r.ammo ? ` • Ammo ${r.ammo}` : ''}
            </div>
          ))}
        </div>

        {/* Full 17-attribute breakdown on aged parchment */}
        <div
          className="p-2"
          style={{
            borderRadius: 0,
            backgroundColor: '#b09f7e',
            border: '2px solid #8c7d60',
            boxShadow: '0 0 0 2px #120a1f, inset 0 0 0 1px #3a2d40',
          }}>
          <div
            className="text-center font-bold uppercase pb-1.5 mb-1.5"
            style={{
              fontFamily: '"Press Start 2P", "Silkscreen", monospace',
              fontSize: '7px',
              color: '#1a1423',
              borderBottom: '2px solid #8c7d60',
            }}>
            17-ATTRIBUTE LEDGER
          </div>
          <FullAttributeGrid
            stats={{
              ...unit.stats,
              meleeDef: unit.stats.meleeDef + (unit.abilityRanks.rodent_reflexes ?? 0),
              power: unit.stats.power + (unit.abilityRanks.phylactery ?? 0),
              manaBonus: unit.stats.manaBonus + (unit.abilityRanks.phylactery ?? 0),
            }}
            categories={unit.categories}
            equipment={unit.equipment}
            spectralEyesRank={unit.abilityRanks.spectral_eyes ?? 0}
            compact
            variant="parchment"
          />
        </div>

        {/* Innate Trait & Active Abilities */}
        <div
          className="p-2 text-[10px] space-y-1.5"
          style={{
            borderRadius: 0,
            backgroundColor: '#1e1930',
            border: '2px solid #9e8042',
            boxShadow: '0 0 0 2px #120a1f',
            color: '#e3d9c3',
          }}>
          <div className="leading-snug">
            <strong style={{color: '#dec072'}}>TRAIT:</strong> {def.passiveSummary}
          </div>
          {unlockedAbilities.length > 0 && (
            <div className="space-y-1 pt-1.5" style={{borderTop: '2px solid #341f4a'}}>
              {unlockedAbilities.map(([abId, rk]) => {
                const ab = ABILITY_DEFS[abId];
                return (
                  <div
                    key={abId}
                    className="p-1.5 leading-snug"
                    style={{
                      backgroundColor: '#17151d',
                      border: `1px solid ${ab.isSpell ? '#557db5' : ab.isPassive ? '#4cc459' : '#9e8042'}`,
                    }}>
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                      <span
                        className="font-bold"
                        style={{
                          fontFamily: '"Press Start 2P", "Silkscreen", monospace',
                          fontSize: '7px',
                          color: ab.isSpell ? '#9ad8f8' : ab.isPassive ? '#72e87d' : '#dec072',
                        }}>
                        {ab.name.toUpperCase()}
                      </span>
                      <span
                        className="px-1 py-[1px] font-bold"
                        style={{
                          fontFamily: '"Press Start 2P", "Silkscreen", monospace',
                          fontSize: '6px',
                          backgroundColor: '#2a2342',
                          border: '1px solid #9e8042',
                          color: '#e3d9c3',
                        }}>
                        R{rk} •{' '}
                        {ab.isPassive
                          ? 'PASSIVE'
                          : `${ab.apCost}AP${ab.manaCost > 0 ? `/${ab.manaCost}M` : ''} CD${ab.cooldown}`}
                      </span>
                    </div>
                    <div className="text-[10px]" style={{color: '#bfb398'}}>
                      {ab.description}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Keywords */}
      <div className="flex flex-wrap gap-1">
        {keywords.map((kw) => (
          <span
            key={kw}
            className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-bold">
            {kw}
          </span>
        ))}
        <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-900 border border-teal-700/50 text-teal-300 font-bold">
          Kills: {unit.kills}
        </span>
      </div>

      {/* Core Combat Readout */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10px] font-mono bg-slate-950/75 border border-slate-800 rounded-lg p-2">
        <div>
          <span className="text-slate-400">HP:</span>{' '}
          <strong className="text-emerald-300">
            {maxHp}/{maxHp}
          </strong>
        </div>
        <div>
          <span className="text-slate-400">Armor:</span>{' '}
          <strong className="text-sky-300">{armor}</strong>
        </div>
        <div>
          <span className="text-slate-400">Mana:</span>{' '}
          <strong className="text-indigo-300">
            {maxMana}/{maxMana}
          </strong>
        </div>
        <div>
          <span className="text-slate-400">AP:</span>{' '}
          <strong className="text-amber-300">
            {baseAp} (+{(unit.stats.apBonus * 0.2).toFixed(1)}/t)
          </strong>
        </div>
        <div>
          <span className="text-slate-400">Melee:</span>{' '}
          <strong className="text-rose-300">
            {melee.min}-{melee.max}
          </strong>
        </div>
        <div>
          <span className="text-slate-400">Vision:</span>{' '}
          <strong className="text-teal-300">
            {vision.toFixed(1)} sp
          </strong>
        </div>
        <div
          title={`Speed ${unit.stats.speed}: +0.1 sp/AP (${moveSpacesPerAp.toFixed(1)} sp/AP = ${(moveSpacesPerAp * SUB).toFixed(1)} sub/AP)`}>
          <span className="text-slate-400">Move:</span>{' '}
          <strong className="text-emerald-300">
            {moveSpacesPerAp.toFixed(1)} sp/AP
          </strong>{' '}
          <span className="text-slate-400">(Spd {unit.stats.speed})</span>
        </div>
        <div
          title={
            def.freeDisengage
              ? 'Auto-passes disengage rolls 100%'
              : `Disengage roll: 1d8 ${fmtMod(unit.stats.speed)} Speed${def.scurry ? ' +2 Scurry' : ''}`
          }>
          <span className="text-slate-400">Disengage:</span>{' '}
          <strong className="text-teal-300">
            {def.freeDisengage ? 'Auto 100%' : `1d8${fmtMod(disengageMod)}`}
          </strong>
        </div>
        {rangedList.map((r) => (
          <div key={r.label} className="col-span-2 sm:col-span-3 text-amber-200">
            <span className="text-slate-400">{r.label}:</span> Rng {r.range} • Dmg{' '}
            {r.damage}
            {r.ammo ? ` • Ammo ${r.ammo}` : ''}
          </div>
        ))}
      </div>

      {/* All 17 Individual Attribute Stats Grouped by 4 Categories */}
      <FullAttributeGrid
        stats={{
          ...unit.stats,
          meleeDef: unit.stats.meleeDef + (unit.abilityRanks.rodent_reflexes ?? 0),
          power: unit.stats.power + (unit.abilityRanks.phylactery ?? 0),
          manaBonus: unit.stats.manaBonus + (unit.abilityRanks.phylactery ?? 0),
        }}
        categories={unit.categories}
        equipment={unit.equipment}
        spectralEyesRank={unit.abilityRanks.spectral_eyes ?? 0}
        compact
      />

      {/* Innate Trait & Abilities */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-[10px] space-y-1">
        <div className="text-slate-400">
          <strong className="text-slate-200">Trait:</strong> {def.passiveSummary}
        </div>
        {unlockedAbilities.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-slate-800/80">
            {unlockedAbilities.map(([abId, rk]) => {
              const ab = ABILITY_DEFS[abId];
              return (
                <div key={abId} className="leading-snug">
                  <span className="font-bold text-purple-300">
                    {ab.name} R{rk}
                  </span>{' '}
                  <span className="text-slate-400 font-mono">
                    (
                    {ab.isPassive
                      ? 'Passive'
                      : `${ab.apCost}AP${ab.manaCost > 0 ? `/${ab.manaCost}M` : ''} CD ${ab.cooldown}`}
                    )
                  </span>
                  : <span className="text-slate-300">{ab.description}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Compact, non-obstructive in-game Full Stats drawer docked below the top-left HUD card.
 */
export function InGameFullStatsDrawer({
  unit,
  rosterUnit,
  onClose,
  onOpenModal,
}: {
  unit: BattleUnit;
  rosterUnit?: RosterUnit | null;
  onClose: () => void;
  onOpenModal: () => void;
}) {
  const def = UNIT_DEFS[unit.kind];
  const effStats = getEffectiveStats(unit);
  const baseAp = getConfig('baseActionPoints') + def.baseApOffset;
  const melee = getMeleeDamageRange(
    unit.kind,
    effStats,
    unit.enragedTurns,
    unit.sickenedTurns,
    unit.feedBonusDmg +
      unit.lustForWarDmgBonus +
      unit.retributionStacks +
      (unit.couchLanceActive ? 2 + ((unit.abilityRanks.couch_lance ?? 1) - 1) : 0) +
      unit.ratEnrageStacks.length * 2 +
      (unit.icyGraspTurns > 0 ? unit.icyGraspBonusDmg : 0),
  );
  const rangedList = getRangedAttackInfo(
    unit.kind,
    unit.equipment,
    unit.throwingKnivesAmmo,
  );
  const vision =
    getUnitVisionSpaces(unit) +
    (unit.shieldSelfTurns > 0 ? unit.shieldSelfVisionBonus : 0);
  const moveSpacesPerAp = getUnitEffectiveSpacesPerAp(unit);
  const speedDebuffed = effStats.speed < unit.stats.speed;
  const disengageMod = effStats.speed + (def.scurry ? 2 : 0);
  const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const statuses = getStatusEffectsList(unit);
  const xp = rosterUnit?.xp ?? 0;
  const xpNeed = getXpToNextLevel(unit.level);

  return (
    <div
      className="w-[248px] sm:w-[300px] max-h-[46vh] overflow-y-auto touch-auto pointer-events-auto p-2.5 text-[10px] space-y-2"
      style={{
        borderRadius: 0,
        backgroundColor: '#17151d',
        border: '2px solid #9e8042',
        boxShadow: '0 0 0 2px #120a1f, inset 0 0 0 1px #341f4a',
        color: '#e3d9c3',
      }}>
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#6e582b] pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <MiniSprite assetKey={def.assetKey} size={36} />
          <div className="min-w-0">
            <div
              className="font-bold text-xs truncate"
              style={{
                color: unit.team === 'player' ? '#e3d9c3' : '#f05656',
                fontFamily: '"Press Start 2P", "Silkscreen", monospace',
                fontSize: '9px',
              }}>
              {unit.name}
            </div>
            <div className="text-[9px] text-[#bfb398] font-mono mt-0.5">
              Lv.{unit.level} {def.tier.toUpperCase()}
              {unit.team === 'player' && rosterUnit ? ` • ${xp}/${xpNeed} XP` : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              gameAudio.playCrispClick();
              onOpenModal();
            }}
            className="px-1.5 py-1 bg-[#23202b] hover:bg-[#312c3b] border-2 border-[#9e8042] text-[#dec072] font-bold text-[8px]"
            style={{borderRadius: 0, fontFamily: '"Press Start 2P", "Silkscreen", monospace'}}>
            SHEET
          </button>
          <button
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Close stats drawer"
            className="p-1 bg-[#23202b] hover:bg-[#312c3b] border-2 border-[#6e582b] text-[#e3d9c3]"
            style={{borderRadius: 0}}>
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Core combat strip */}
      <div className="grid grid-cols-2 gap-1 font-mono bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
        <div>
          HP:{' '}
          <strong className="text-emerald-300">
            {unit.hp}/{unit.maxHp}
          </strong>
        </div>
        <div>
          Armor: <strong className="text-sky-300">{unit.armor}</strong>
        </div>
        <div>
          MP:{' '}
          <strong className="text-indigo-300">
            {unit.mana}/{unit.maxMana}
          </strong>
        </div>
        <div>
          AP:{' '}
          <strong className="text-amber-300">
            {unit.ap}/{baseAp} (+{unit.apBank.toFixed(1)})
          </strong>
        </div>
        <div>
          Melee:{' '}
          <strong className="text-rose-300">
            {melee.min}-{melee.max}
          </strong>
        </div>
        <div>
          Vision: <strong className="text-teal-300">{vision.toFixed(1)} sp</strong>
        </div>
        <div
          title={`Effective Speed ${effStats.speed}${
            speedDebuffed ? ` (base ${unit.stats.speed})` : ''
          }: ${moveSpacesPerAp.toFixed(2).replace(/\.?0+$/, '')} sp/AP`}>
          Move:{' '}
          <strong className={speedDebuffed ? 'text-rose-300' : 'text-emerald-300'}>
            {moveSpacesPerAp.toFixed(1)}/AP
          </strong>{' '}
          <span className="text-slate-400">
            (Spd {effStats.speed}{unit.pullingAuxId ? ' ½' : ''})
          </span>
        </div>
        <div>
          Diseng:{' '}
          <strong className={speedDebuffed ? 'text-rose-300' : 'text-teal-300'}>
            {def.freeDisengage ? 'Auto' : `1d8${fmtMod(disengageMod)}`}
          </strong>
        </div>
        {rangedList.map((r) => (
          <div key={r.label} className="col-span-2 text-amber-200">
            {r.label}: Rng {r.range} • Dmg {r.damage}
            {r.ammo ? ` • ${r.ammo}` : ''}
          </div>
        ))}
      </div>

      {statuses.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {statuses.map((st) => (
            <span
              key={st.name}
              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${st.color}`}>
              {st.name}
            </span>
          ))}
        </div>
      )}

      <FullAttributeGrid
        stats={effStats}
        baseStats={unit.stats}
        equipment={unit.equipment}
        spectralEyesRank={unit.abilityRanks.spectral_eyes ?? 0}
        extraVisionBonus={unit.shieldSelfTurns > 0 ? unit.shieldSelfVisionBonus : 0}
        pullingAux={Boolean(unit.pullingAuxId)}
        compact
      />
    </div>
  );
}

export type InspectModalTarget =
  | {type: 'unit'; unit: BattleUnit; rosterUnit?: RosterUnit | null}
  | {type: 'aux'; aux: BattleAuxiliary};

/**
 * Gothic-styled Double-Click Character Inspection Window / Modal displaying ALL
 * information for any visible combatant or auxiliary.
 */
export function CharacterInspectModal({
  target,
  onClose,
}: {
  target: InspectModalTarget;
  onClose: () => void;
}) {
  if (target.type === 'aux') {
    const aux = target.aux;
    const def = AUXILIARY_DEFS[aux.kind];
    const isPlayer = aux.team === 'player';
    return (
      <MenuOverlay tone="neutral" zIndex={55} backdropClassName="bg-black/75">
        <div
          className="fixed inset-0"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#161922] border-2 border-purple-500/70 rounded-xl p-4 [@media(max-height:450px)]:p-3 flex flex-col gap-3 shadow-2xl text-[#e6e2d8]">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <MiniSprite assetKey={def.assetKey} size={64} />
              <div className="min-w-0">
                <h2
                  className="text-lg font-black text-purple-200 truncate"
                  style={{fontFamily: THEME.fontDisplay}}>
                  {def.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-600/60 text-purple-200 font-bold uppercase text-[10px]">
                    Auxiliary
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border font-bold text-[10px] ${
                      isPlayer
                        ? 'bg-teal-950/70 border-teal-500/60 text-teal-200'
                        : 'bg-red-950/70 border-red-500/60 text-red-200'
                    }`}>
                    {isPlayer
                      ? `Your Warband (${FACTION_INFO[def.faction].name})`
                      : `Rival ${FACTION_INFO[def.faction].name}`}
                  </span>
                </div>
              </div>
            </div>
            <button
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                onClose();
              }}
              aria-label="Close inspection window"
              className="shrink-0 min-w-[36px] min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 flex items-center justify-center">
              <X size={18} />
            </button>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
            <div className="flex justify-between font-mono">
              <span className="text-slate-400">Durability (HP):</span>
              <strong className="text-emerald-300">
                {def.indestructible ? 'INDESTRUCTIBLE' : `${aux.hp} / ${aux.maxHp}`}
              </strong>
            </div>
            {!def.indestructible && (
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400"
                  style={{width: `${Math.max(0, Math.min(100, (aux.hp / Math.max(1, aux.maxHp)) * 100))}%`}}
                />
              </div>
            )}
            {(def.cooldown || def.range) && (
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] bg-slate-900/80 border border-slate-800 rounded px-2.5 py-1.5">
                {def.cooldown !== undefined && (
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">Cooldown:</span>
                    <strong
                      className={
                        aux.cooldownRemaining > 0 ? 'text-amber-300' : 'text-emerald-300'
                      }>
                      {aux.cooldownRemaining > 0
                        ? `${aux.cooldownRemaining} / ${def.cooldown}t`
                        : `READY (${def.cooldown}t)`}
                    </strong>
                  </div>
                )}
                {def.range !== undefined && (
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">Range:</span>
                    <strong className="text-teal-300">{def.range} spaces</strong>
                  </div>
                )}
              </div>
            )}
            <p className="text-slate-300 leading-relaxed pt-1">{def.description}</p>
            <div className="text-[11px] text-slate-400">
              {def.stationary
                ? def.indestructible
                  ? `Stationary & Indestructible burrow. Next Giant Rat spawn in ${3 - (aux.turnCounter % 3)} round(s).`
                  : aux.kind === 'phylactery'
                  ? `Stationary ${SUB}×${SUB} soul vessel (4 HP). Shatters when its tethered Spirit Binder falls, respawning them adjacent at 50% HP (min 4).`
                  : 'Stationary defensive structure (2x1 footprint, 35% directional cover). Cannot be pulled.'
                : aux.kind === 'death_idol'
                ? 'Must be pulled from its facing/front side at half movement speed.'
                : 'Pulled from adjacent orthogonal tile at half movement speed.'}
            </div>
          </div>

          <button
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            className="min-h-[44px] w-full rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs">
            CLOSE
          </button>
        </div>
      </MenuOverlay>
    );
  }

  const {unit, rosterUnit} = target;
  const def = UNIT_DEFS[unit.kind];
  const effStats = getEffectiveStats(unit);
  const isPlayer = unit.team === 'player';
  const baseAp = getConfig('baseActionPoints') + def.baseApOffset;
  const melee = getMeleeDamageRange(
    unit.kind,
    effStats,
    unit.enragedTurns,
    unit.sickenedTurns,
    unit.feedBonusDmg +
      unit.lustForWarDmgBonus +
      unit.retributionStacks +
      (unit.couchLanceActive ? 2 + ((unit.abilityRanks.couch_lance ?? 1) - 1) : 0) +
      unit.ratEnrageStacks.length * 2 +
      (unit.icyGraspTurns > 0 ? unit.icyGraspBonusDmg : 0),
  );
  const rangedList = getRangedAttackInfo(
    unit.kind,
    unit.equipment,
    unit.throwingKnivesAmmo,
  );
  const vision =
    getUnitVisionSpaces(unit) +
    (unit.shieldSelfTurns > 0 ? unit.shieldSelfVisionBonus : 0);
  const moveSpacesPerAp = getUnitEffectiveSpacesPerAp(unit);
  const speedDebuffed = effStats.speed < unit.stats.speed;
  const disengageMod = effStats.speed + (def.scurry ? 2 : 0);
  const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const keywords = getUnitKeywords(unit.kind, {
    summoned: unit.summoned,
    isBoss: unit.isBoss,
    equipment: unit.equipment,
  });
  const statuses = getStatusEffectsList(unit);
  const xpNeed = getXpToNextLevel(unit.level);
  const hpPct = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (unit.mana / Math.max(1, unit.maxMana)) * 100));

  const abilitiesToShow = def.abilities
    .map((abId) => ({
      ab: ABILITY_DEFS[abId],
      rank: unit.abilityRanks[abId] ?? 0,
      cdRem: unit.cooldowns[abId] ?? 0,
      effAp: getEffectiveAbilityApCost(unit, abId),
      effCd: getEffectiveAbilityCooldown(unit, abId),
      effMana: getEffectiveAbilityManaCost(unit, abId),
    }))
    .filter((entry) => entry.rank > 0);

  return (
    <MenuOverlay tone="neutral" zIndex={55} backdropClassName="bg-black/75">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 w-full max-w-xl max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#161922] border-2 ${
          isPlayer ? 'border-teal-500/75' : 'border-red-500/75'
        } rounded-xl p-4 [@media(max-height:450px)]:p-2.5 flex flex-col gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl text-[#e6e2d8]`}>
        {/* Header: Sprite, Name, Tier, Faction, Level/XP, Keywords, Close */}
        <div className="flex items-start justify-between gap-2.5 border-b border-slate-800 pb-2.5">
          <div className="flex items-start gap-3 min-w-0">
            <MiniSprite assetKey={def.assetKey} size={68} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  className={`text-base sm:text-xl font-black leading-tight ${
                    isPlayer ? 'text-teal-300' : 'text-red-300'
                  }`}
                  style={{fontFamily: THEME.fontDisplay}}>
                  {unit.name}
                </h2>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-amber-300">
                  Lv.{unit.level}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                <span
                  className={`px-1.5 py-0.5 rounded border font-bold ${
                    isPlayer
                      ? 'bg-teal-950/70 border-teal-500/60 text-teal-200'
                      : 'bg-red-950/70 border-red-500/60 text-red-200'
                  }`}>
                  {isPlayer
                    ? `Your Warband (${FACTION_INFO[def.faction].name})`
                    : `Rival ${FACTION_INFO[def.faction].name}`}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 uppercase font-bold">
                  {def.name} • {unit.tier}
                </span>
                {isPlayer && rosterUnit && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-teal-700/60 text-teal-200 font-mono">
                    XP {rosterUnit.xp}/{xpNeed}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300 font-bold">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <button
            autoFocus
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Close character inspection"
            className="shrink-0 min-w-[36px] min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 flex items-center justify-center">
            <X size={18} />
          </button>
        </div>

        {/* Core Combat Bars & Key Numbers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="bg-slate-950/85 border border-slate-800 rounded-lg p-2.5 space-y-2 text-xs">
            <div>
              <div className="flex justify-between font-mono text-[11px] mb-0.5">
                <span className="text-slate-400">Hitpoints</span>
                <strong className="text-emerald-300">
                  {unit.hp} / {unit.maxHp}
                </strong>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{width: `${hpPct}%`}}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] mb-0.5">
                <span className="text-slate-400">Mana Pool</span>
                <strong className="text-indigo-300">
                  {unit.mana} / {unit.maxMana}
                </strong>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-all"
                  style={{width: `${mpPct}%`}}
                />
              </div>
            </div>

            <div className="flex items-center justify-between font-mono text-[11px] pt-0.5">
              <span className="text-slate-400">Armor Charges:</span>
              <span className="flex items-center gap-1">
                {unit.armor > 0 ? (
                  Array.from({length: unit.armor}).map((_, idx) => (
                    <span
                      key={idx}
                      className="w-3 h-3 rounded-full bg-sky-300 border border-sky-700 inline-block"
                    />
                  ))
                ) : (
                  <span className="text-slate-500">0</span>
                )}
                <strong className="text-sky-300 ml-1">({unit.armor})</strong>
              </span>
            </div>
          </div>

          <div className="bg-slate-950/85 border border-slate-800 rounded-lg p-2.5 grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px]">
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Action Points:</span>
              <strong className="text-amber-300">
                {unit.ap} / {baseAp} (Bank +{unit.apBank.toFixed(1)})
              </strong>
            </div>
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Melee Damage:</span>
              <strong className="text-rose-300">
                {melee.min}-{melee.max} dmg
              </strong>
            </div>
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Effective Vision:</span>
              <strong className="text-teal-300">
                {vision.toFixed(1)} sp ({Math.round(vision * SUB)} sub)
              </strong>
            </div>
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Move Rate (Speed):</span>
              <strong className={speedDebuffed ? 'text-rose-300' : 'text-emerald-300'}>
                {moveSpacesPerAp.toFixed(2).replace(/\.?0+$/, '')} sp/AP (Spd {effStats.speed}
                {speedDebuffed ? `/${unit.stats.speed}` : ''}
                {unit.pullingAuxId ? ' • ½ Pull' : ''})
              </strong>
            </div>
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Disengage Roll:</span>
              <strong className={speedDebuffed ? 'text-rose-300' : 'text-teal-300'}>
                {def.freeDisengage
                  ? 'Auto-Pass (100%)'
                  : `1d8${fmtMod(disengageMod)}${def.scurry ? ' (Scurry +2)' : ''}`}
              </strong>
            </div>
            <div className="col-span-2 flex justify-between">
              <span className="text-slate-400">Knockback Toggle:</span>
              <strong
                className={
                  effStats.knockback > 0
                    ? unit.knockbackToggle
                      ? 'text-amber-300'
                      : 'text-slate-300'
                    : unit.stats.knockback > 0
                    ? 'text-rose-400'
                    : 'text-slate-500'
                }>
                {effStats.knockback > 0
                  ? `${unit.knockbackToggle ? 'ON' : 'OFF'} (${Math.min(90, effStats.knockback * 10)}%${
                      effStats.knockback < unit.stats.knockback ? ` • base ${unit.stats.knockback}` : ''
                    })`
                  : unit.stats.knockback > 0
                  ? `0% (debuffed from ${unit.stats.knockback})`
                  : 'N/A (0 pts)'}
              </strong>
            </div>
            {rangedList.map((r) => (
              <div
                key={r.label}
                className="col-span-2 flex justify-between text-amber-200 border-t border-slate-800 pt-1">
                <span>{r.label}:</span>
                <strong>
                  Rng {r.range} • {r.damage}
                  {r.ammo ? ` • ${r.ammo}` : ''}
                </strong>
              </div>
            ))}
          </div>
        </div>

        {/* Active Status Effects */}
        <div className="bg-slate-950/75 border border-slate-800 rounded-lg p-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Active Status Effects
          </div>
          {statuses.length === 0 ? (
            <div className="text-[11px] text-slate-500">None</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {statuses.map((st) => (
                <div
                  key={st.name}
                  className={`px-2 py-0.5 rounded border text-[10px] ${st.color}`}>
                  <strong>{st.name}</strong>: {st.detail}
                </div>
              ))}
            </div>
          )}
        </div>

      {/* Complete 17-Stat Breakdown Grouped by 4 Categories */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-teal-300 mb-1.5 flex items-center gap-1">
            <Sparkles size={12} /> Complete Attribute Breakdown (17 Stats)
          </div>
          <FullAttributeGrid
            stats={effStats}
            baseStats={unit.stats}
            categories={rosterUnit?.categories}
            equipment={unit.equipment}
            spectralEyesRank={unit.abilityRanks.spectral_eyes ?? 0}
            extraVisionBonus={unit.shieldSelfTurns > 0 ? unit.shieldSelfVisionBonus : 0}
            pullingAux={Boolean(unit.pullingAuxId)}
          />
          <div className="mt-1.5 text-[10px] text-sky-300/85 bg-slate-950/70 border border-sky-900/50 rounded px-2 py-1 leading-snug">
            <strong>Magic Resist:</strong> Resistance (+10% chance to resist magical effects/pt) vs. Potency (+10% chance to overcome magic resistance/pt).
          </div>
        </div>

        {/* Abilities & Passives */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1">
            <Zap size={12} /> Abilities &amp; Passives
          </div>
          <div className="text-[11px] text-slate-300 bg-slate-900/80 border border-slate-800 rounded p-1.5">
            <strong className="text-slate-100">Innate Trait:</strong> {def.passiveSummary}
          </div>
          {abilitiesToShow.length === 0 ? (
            <div className="text-[11px] text-slate-500">
              No unlocked class abilities.
            </div>
          ) : (
            <div className="space-y-1.5">
              {abilitiesToShow.map(({ab, rank, cdRem, effAp, effCd, effMana}) => (
                <div
                  key={ab.id}
                  className="bg-slate-900/90 border border-purple-700/40 rounded-lg p-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold text-purple-200">
                      {ab.name} <span className="text-teal-300">Rank {rank}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      {ab.isPassive
                        ? 'PASSIVE'
                        : `${effAp < 0 ? `+${-effAp} AP` : `${effAp} AP`}${effMana > 0 ? ` • ${effMana} Mana` : ''} • CD ${effCd}${
                            ab.id === 'imbue_icy_grasp' || ab.id === 'consecrate_ground'
                              ? ' (after)'
                              : ''
                          }${ab.id === 'heal' ? ' • Combat Cast' : ''}${
                            cdRem > 0 ? ` (${cdRem}t left)` : ' (Ready)'
                          }`}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-snug mt-0.5">{ab.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Equipment & Consumable Slots */}
        {!def.canUseGear ? (
          <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs text-amber-300/90 text-center font-bold">
            Bestial / Swarm Unit — Cannot use equipment or consumables.
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex items-center gap-2.5">
            {unit.equipment ? (
              <>
                <MiniSprite assetKey={EQUIPMENT_DEFS[unit.equipment].assetKey} size={42} />
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">
                    Equipment
                  </div>
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {EQUIPMENT_DEFS[unit.equipment].name}
                    {unit.equipment === 'throwing_knives'
                      ? ` (${unit.throwingKnivesAmmo}/3 ammo)`
                      : ''}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-snug">
                    {EQUIPMENT_DEFS[unit.equipment].description}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  Equipment Slot
                </div>
                Empty
              </div>
            )}
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex items-center gap-2.5">
            {unit.consumable ? (
              <>
                <MiniSprite assetKey={CONSUMABLE_DEFS[unit.consumable].assetKey} size={42} />
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                    Consumable
                  </div>
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {CONSUMABLE_DEFS[unit.consumable].name}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-snug">
                    {CONSUMABLE_DEFS[unit.consumable].description}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  Consumable Slot
                </div>
                Empty
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </MenuOverlay>
  );
}
