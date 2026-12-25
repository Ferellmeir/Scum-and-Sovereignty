import {getConfig} from '../constants';
import {
  AbilityId,
  AttributeCategory,
  AuxiliaryKind,
  CampaignState,
  ConsumableId,
  EquipmentId,
  FactionId,
  MapTemplate,
  MissionContract,
  MissionType,
  RewardCategory,
  RolledStats,
  RosterAuxiliary,
  RosterUnit,
  StoreOffer,
  UnitKind,
  UnitTier,
} from './types';

export interface DifficultyLevelConfig {
  level: number;
  name: string;
  ruleLabel: string;
  enemyCountBonusPct: number;
  enemyBudgetMult: number;
  rangedBehindMelee: boolean;
  incomePenaltyPct: number;
  incomeMult: number;
  bossLevelMult: number;
  smartAbilityRanks: boolean;
  focusFire: boolean;
}

/**
 * Single source of truth for Scum & Sovereignty's 9 cumulative Difficulty Levels.
 * Every Difficulty D includes all modifiers from 1..D.
 */
export const DIFFICULTY_LEVELS: readonly DifficultyLevelConfig[] = [
  {
    level: 1,
    name: 'STANDARD',
    ruleLabel: 'Baseline rules, AI & rewards',
    enemyCountBonusPct: 0,
    enemyBudgetMult: 1.0,
    rangedBehindMelee: false,
    incomePenaltyPct: 0,
    incomeMult: 1.0,
    bossLevelMult: 1.0,
    smartAbilityRanks: false,
    focusFire: false,
  },
  {
    level: 2,
    name: 'SWARM',
    ruleLabel: '+10% more enemies',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: false,
    incomePenaltyPct: 0,
    incomeMult: 1.0,
    bossLevelMult: 1.0,
    smartAbilityRanks: false,
    focusFire: false,
  },
  {
    level: 3,
    name: 'SHIELDWALL',
    ruleLabel: 'Ranged & casters move forward behind melee',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 0,
    incomeMult: 1.0,
    bossLevelMult: 1.0,
    smartAbilityRanks: false,
    focusFire: false,
  },
  {
    level: 4,
    name: 'TITHE',
    ruleLabel: '10% less income from missions',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 10,
    incomeMult: 0.9,
    bossLevelMult: 1.0,
    smartAbilityRanks: false,
    focusFire: false,
  },
  {
    level: 5,
    name: 'WARLORDS',
    ruleLabel: 'Bosses +15% levels (M10, M20, M30)',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 10,
    incomeMult: 0.9,
    bossLevelMult: 1.15,
    smartAbilityRanks: false,
    focusFire: false,
  },
  {
    level: 6,
    name: 'VETERANS',
    ruleLabel: 'Enemies rank every skill to 1, then damage skills',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 10,
    incomeMult: 0.9,
    bossLevelMult: 1.15,
    smartAbilityRanks: true,
    focusFire: false,
  },
  {
    level: 7,
    name: 'PACK HUNT',
    ruleLabel: 'Enemies focus fire 1 target when possible',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 10,
    incomeMult: 0.9,
    bossLevelMult: 1.15,
    smartAbilityRanks: true,
    focusFire: true,
  },
  {
    level: 8,
    name: 'FAMINE',
    ruleLabel: '15% less income from missions (-25% total)',
    enemyCountBonusPct: 10,
    enemyBudgetMult: 1.1,
    rangedBehindMelee: true,
    incomePenaltyPct: 25,
    incomeMult: 0.75,
    bossLevelMult: 1.15,
    smartAbilityRanks: true,
    focusFire: true,
  },
  {
    level: 9,
    name: 'SOVEREIGN',
    ruleLabel: '15% more enemies (+25% total)',
    enemyCountBonusPct: 25,
    enemyBudgetMult: 1.25,
    rangedBehindMelee: true,
    incomePenaltyPct: 25,
    incomeMult: 0.75,
    bossLevelMult: 1.15,
    smartAbilityRanks: true,
    focusFire: true,
  },
];

export function getDifficultyModifiers(difficulty: number): DifficultyLevelConfig {
  const clamped = Math.max(1, Math.min(9, Math.floor(Number.isFinite(difficulty) ? difficulty : 1)));
  return DIFFICULTY_LEVELS[clamped - 1];
}

export function getCumulativeDifficultyRules(difficulty: number): DifficultyLevelConfig[] {
  const clamped = Math.max(1, Math.min(9, Math.floor(Number.isFinite(difficulty) ? difficulty : 1)));
  return DIFFICULTY_LEVELS.slice(0, clamped);
}

export function applyDifficultyIncome(rawGuilders: number, difficulty: number): number {
  const mods = getDifficultyModifiers(difficulty);
  return Math.max(1, Math.round(rawGuilders * mods.incomeMult));
}

/**
 * Direct and bonus damage-dealing abilities prioritized in Difficulty 6+ Pass 2 leveling.
 */
export const DAMAGE_ABILITY_IDS: ReadonlySet<AbilityId> = new Set<AbilityId>([
  // Necromortis
  'profane_thrust',
  'marrow_cleave',
  'life_bane',
  'siphon_soul',
  'imbue_icy_grasp',
  'unholy_strength',
  'grapple',
  // Wererats
  'repel',
  'vile_bite',
  'explode_corpse',
  'defile',
  'command_rat',
  'infected_blade',
  'pounce',
  'wave',
  'constant_gnawing',
  // The Baron's Men
  'overwatch',
  'hamstring',
  'inspire',
  'cleave',
  'thrust',
  'lust_for_war',
  'retribution',
  'divine_protection',
  'couch_lance',
  'charge',
]);

export interface FactionInfo {
  id: FactionId;
  name: string;
  shortName: string;
  tagline: string;
  hubTitle: string;
  accentText: string;
  badgeCls: string;
}

export const FACTION_INFO: Record<FactionId, FactionInfo> = {
  necromortis: {
    id: 'necromortis',
    name: 'Necromortis',
    shortName: 'Necromortis',
    tagline:
      'Framed mage guild turned forbidden necromancers commanding undead legions and dark arcana.',
    hubTitle: 'TRELVARK SANCTUM',
    accentText: 'text-teal-300',
    badgeCls: 'bg-teal-950/80 border-teal-500/60 text-teal-200',
  },
  wererats: {
    id: 'wererats',
    name: 'Wererats',
    shortName: 'Wererats',
    tagline:
      "The cursed exiled queen's rat-kin underworld network relying on disease, scurrying hit-and-run tactics, and lesser-rat control.",
    hubTitle: 'UNDER-SEWER WARREN',
    accentText: 'text-lime-300',
    badgeCls: 'bg-lime-950/80 border-lime-500/60 text-lime-200',
  },
  barons_men: {
    id: 'barons_men',
    name: "The Baron's Men",
    shortName: "Baron's Men",
    tagline:
      'Veteran deserters from the 10-year campaign and the winter of frozen hunger, wearing dirty white and red bearing a crossed-out wolf.',
    hubTitle: "DESERTERS' GARRISON",
    accentText: 'text-red-300',
    badgeCls: 'bg-stone-200/15 border-red-500/70 text-stone-100',
  },
};

export interface UnitDefinition {
  kind: UnitKind;
  faction: FactionId;
  name: string;
  tier: UnitTier;
  cost: number;
  baseHp: number;
  minDmg: number;
  maxDmg: number;
  baseApOffset: number;
  baseRangedDef: number;
  baseSpeed?: number; // innate speed stat bonus applied on generation (e.g., Dog Rat +2 Speed)
  baseRange: number; // 1 = melee, >1 = innate ranged
  undead: boolean;
  flying?: boolean; // ignores elevation cliff movement restrictions & fall damage
  canUseGear: boolean;
  scurry?: boolean; // +2 to disengage rolls
  freeDisengage?: boolean; // auto-passes disengage 100% and moves freely through engagement
  scentRange?: number; // detects unseen foes as '?' blips within N spaces
  startingCategories: Partial<Record<AttributeCategory, number>>;
  abilities: AbilityId[];
  passiveSummary: string;
  assetKey: string;
  baseFacing: 'right' | 'left';
}

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  unitKind: UnitKind;
  isPassive: boolean;
  isSpell: boolean;
  apCost: number;
  manaCost: number;
  difficulty: number;
  cooldown: number;
  range: number;
  category: AttributeCategory;
  description: string;
  rankBonus: string;
}

export interface EquipmentDefinition {
  id: EquipmentId;
  name: string;
  cost: number;
  assetKey: string;
  description: string;
}

export interface ConsumableDefinition {
  id: ConsumableId;
  name: string;
  cost: number;
  assetKey: string;
  description: string;
}

export interface AuxiliaryDefinition {
  kind: AuxiliaryKind;
  faction: FactionId;
  name: string;
  cost: number;
  maxHp: number;
  stationary?: boolean;
  indestructible?: boolean;
  footprintW?: number; // 2 for 2x1 Makeshift Barricade, default 1
  coverValue?: number; // directional cover % (35 for Makeshift Barricade)
  cooldown?: number; // round cooldown between activations
  startsOnCooldown?: boolean; // true = begins battle at full cooldown
  range?: number; // effect range in macro character spaces
  assetKey: string;
  baseFacing: 'right' | 'left';
  description: string;
}

export const UNIT_DEFS: Record<UnitKind, UnitDefinition> = {
  // --- NECROMORTIS ---
  ghoul: {
    kind: 'ghoul',
    faction: 'necromortis',
    name: 'Ghoul',
    tier: 'minion',
    cost: 13,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: true,
    canUseGear: true,
    startingCategories: {strength: 2, dexterity: 2, perception: 0, intelligence: 0},
    abilities: [],
    passiveSummary: 'Paralyzing Saliva: 25% on melee hit to sap 2 AP next turn.',
    assetKey: 'unit_ghoul',
    baseFacing: 'left',
  },
  skeleton_warrior: {
    kind: 'skeleton_warrior',
    faction: 'necromortis',
    name: 'Skeleton Warrior',
    tier: 'minion',
    cost: 10,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: -1,
    baseRangedDef: 4,
    baseRange: 1,
    undead: true,
    canUseGear: true,
    startingCategories: {strength: 2, dexterity: 0, perception: 2, intelligence: 0},
    abilities: [],
    passiveSummary: 'Bony Shieldwall: +4 Ranged Defense, -1 AP.',
    assetKey: 'unit_skeleton_warrior',
    baseFacing: 'left',
  },
  skeletal_archer: {
    kind: 'skeletal_archer',
    faction: 'necromortis',
    name: 'Skeletal Archer',
    tier: 'minion',
    cost: 10,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: -1,
    baseRangedDef: 2,
    baseRange: 6,
    undead: true,
    canUseGear: true,
    startingCategories: {strength: 0, dexterity: 2, perception: 2, intelligence: 0},
    abilities: [],
    passiveSummary: 'Bone Recurve: Range 6 Ranged Attack, +2 Ranged Def, -1 AP.',
    assetKey: 'unit_skeletal_archer',
    baseFacing: 'right',
  },
  zombie: {
    kind: 'zombie',
    faction: 'necromortis',
    name: 'Risen Zombie',
    tier: 'minion',
    cost: 8,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: -2,
    baseRangedDef: 0,
    baseRange: 1,
    undead: true,
    canUseGear: true,
    startingCategories: {strength: 1},
    abilities: [],
    passiveSummary: 'Summoned Shambler: Undead minion raised from corpses (-2 AP).',
    assetKey: 'unit_zombie',
    baseFacing: 'left',
  },
  reaver: {
    kind: 'reaver',
    faction: 'necromortis',
    name: 'Reaver',
    tier: 'core',
    cost: 30,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 1, dexterity: 3, perception: 3, intelligence: 1},
    abilities: ['profane_thrust', 'conjure_mist', 'spirit_gate', 'spectral_eyes'],
    passiveSummary: 'Shadow-contracted duelist blending ambush blades and mist arcana.',
    assetKey: 'unit_reaver',
    baseFacing: 'right',
  },
  bonelord: {
    kind: 'bonelord',
    faction: 'necromortis',
    name: 'Bonelord',
    tier: 'core',
    cost: 38,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 5, intelligence: 3},
    abilities: ['harvest_bone', 'reinforce_form', 'blood_for_mortar', 'marrow_cleave'],
    passiveSummary: 'Grafted bone juggernaut who harvests corpses into armor and cleaves lines.',
    assetKey: 'unit_bonelord',
    baseFacing: 'right',
  },
  necromancer: {
    kind: 'necromancer',
    faction: 'necromortis',
    name: 'Necromancer',
    tier: 'core',
    cost: 32,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {dexterity: 1, perception: 1, intelligence: 4},
    abilities: ['raise_dead', 'mortal_coil', 'life_bane', 'deaths_grasp'],
    passiveSummary: 'Forbidden arcanist raising corpses and cursing rival squads.',
    assetKey: 'unit_necromancer',
    baseFacing: 'right',
  },
  spirit_binder: {
    kind: 'spirit_binder',
    faction: 'necromortis',
    name: 'Spirit Binder',
    tier: 'core',
    cost: 31,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 0, dexterity: 0, perception: 2, intelligence: 4},
    abilities: ['subdue_spectre', 'siphon_soul', 'imbue_icy_grasp', 'phylactery'],
    passiveSummary: 'Chain-binding soul mage summoning a Spectre and tethering life to a Phylactery.',
    assetKey: 'unit_spirit_binder',
    baseFacing: 'right',
  },
  spectre: {
    kind: 'spectre',
    faction: 'necromortis',
    name: 'Spectre',
    tier: 'minion',
    cost: 12,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: true,
    flying: true,
    canUseGear: true,
    startingCategories: {strength: 3, dexterity: 4, perception: 4, intelligence: 1},
    abilities: ['wail'],
    passiveSummary: 'Undead, Flying. Summoned wraith ignoring elevation cliffs & fall damage; shrieks Wail.',
    assetKey: 'unit_spectre',
    baseFacing: 'right',
  },
  abomination: {
    kind: 'abomination',
    faction: 'necromortis',
    name: 'Abomination',
    tier: 'monster',
    cost: 60,
    baseHp: 20,
    minDmg: 2,
    maxDmg: 7,
    baseApOffset: -1,
    baseRangedDef: 0,
    baseRange: 1,
    undead: true,
    canUseGear: true,
    startingCategories: {strength: 8, perception: 1},
    abilities: ['unholy_strength', 'sickening_aroma', 'grapple'],
    passiveSummary: 'Towering stitched monster with knockback slams and chain grapples.',
    assetKey: 'unit_abomination',
    baseFacing: 'right',
  },

  // --- WERERATS ---
  dog_rat: {
    kind: 'dog_rat',
    faction: 'wererats',
    name: 'Dog Rat',
    tier: 'minion',
    cost: 14,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseSpeed: 2,
    baseRange: 1,
    undead: false,
    canUseGear: false,
    scentRange: 7,
    startingCategories: {strength: 0, dexterity: 3, perception: 3, intelligence: 0},
    abilities: [],
    passiveSummary: 'Scent: Detects enemies 7 spaces away (14 sub-sq) as ? blips if out of sight. Innate +2 Speed. Cannot use equipment or consumables.',
    assetKey: 'unit_dog_rat',
    baseFacing: 'right',
  },
  giant_rat: {
    kind: 'giant_rat',
    faction: 'wererats',
    name: 'Giant Rat',
    tier: 'minion',
    cost: 8,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: false,
    startingCategories: {strength: 1, dexterity: 1, perception: 1, intelligence: 0},
    abilities: [],
    passiveSummary: 'Lesser Kin: Cheap swarming sewer rodent. Cannot use equipment or consumables.',
    assetKey: 'unit_giant_rat',
    baseFacing: 'right',
  },
  wererat_slinger: {
    kind: 'wererat_slinger',
    faction: 'wererats',
    name: 'Wererat Slinger',
    tier: 'minion',
    cost: 9,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 5,
    undead: false,
    canUseGear: true,
    scurry: true,
    startingCategories: {strength: -1, dexterity: 1, perception: 2, intelligence: 0},
    abilities: [],
    passiveSummary: 'Scurry: +2 to disengage rolls. Armed with a Range 5 cobblestone sling (2-3 dmg).',
    assetKey: 'unit_wererat_slinger',
    baseFacing: 'right',
  },
  rat_guard: {
    kind: 'rat_guard',
    faction: 'wererats',
    name: 'Rat Guard',
    tier: 'core',
    cost: 33,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 4, dexterity: 3, perception: 1, intelligence: 0},
    abilities: ['intercept_blow', 'death_eater', 'enrage', 'repel'],
    passiveSummary: 'Hulking armored partisan bodyguard who intercepts blows and shoves foes back.',
    assetKey: 'unit_rat_guard',
    baseFacing: 'right',
  },
  pestilent_one: {
    kind: 'pestilent_one',
    faction: 'wererats',
    name: 'Pestilent One',
    tier: 'core',
    cost: 30,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    scurry: true,
    startingCategories: {strength: -1, dexterity: 3, perception: 0, intelligence: 5},
    abilities: ['plague', 'vile_bite', 'explode_corpse', 'defile'],
    passiveSummary: 'Scurry (+2 disengage). Plague alchemist spreading contagion, rot, and toxic clouds.',
    assetKey: 'unit_pestilent_one',
    baseFacing: 'right',
  },
  rat_speaker: {
    kind: 'rat_speaker',
    faction: 'wererats',
    name: 'Rat Speaker',
    tier: 'core',
    cost: 29,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 3,
    undead: false,
    canUseGear: true,
    scurry: true,
    startingCategories: {strength: -1, dexterity: 2, perception: 4, intelligence: 1},
    abilities: ['call_lesser_kin', 'ignite_frenzy', 'command_rat', 'swap'],
    passiveSummary: 'Scurry (+2 disengage) & Range 3 attack. Summons and commands lesser rats in battle.',
    assetKey: 'unit_rat_speaker',
    baseFacing: 'right',
  },
  ratman_sneak: {
    kind: 'ratman_sneak',
    faction: 'wererats',
    name: 'Ratman Sneak',
    tier: 'core',
    cost: 29,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    scurry: true,
    startingCategories: {strength: 0, dexterity: 4, perception: 2, intelligence: 0},
    abilities: ['infected_blade', 'pounce', 'conceal_form', 'rodent_reflexes'],
    passiveSummary: 'Scurry (+2 disengage). Albino shadow-assassin leaping onto wounded prey.',
    assetKey: 'unit_ratman_sneak',
    baseFacing: 'right',
  },
  rat_swarm: {
    kind: 'rat_swarm',
    faction: 'wererats',
    name: 'Rat Swarm',
    tier: 'monster',
    cost: 60,
    baseHp: 20,
    minDmg: 2,
    maxDmg: 7,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: false,
    freeDisengage: true,
    startingCategories: {strength: 2, dexterity: 4, perception: 2, intelligence: 0},
    abilities: ['wave', 'feed_them', 'constant_gnawing'],
    passiveSummary: 'Moves freely & auto-passes disengage 100%. Surges through foes and feeds on kills. No gear.',
    assetKey: 'unit_rat_swarm',
    baseFacing: 'right',
  },

  // --- THE BARON'S MEN ---
  hired_muscle: {
    kind: 'hired_muscle',
    faction: 'barons_men',
    name: 'Hired Muscle',
    tier: 'minion',
    cost: 9,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 2, dexterity: 2, perception: 0, intelligence: 0},
    abilities: [],
    passiveSummary: 'Craven: When damaged down to 1 HP, 30% chance to flee cleanly (survives battle, no corpse).',
    assetKey: 'unit_hired_muscle',
    baseFacing: 'right',
  },
  hound: {
    kind: 'hound',
    faction: 'barons_men',
    name: 'Hound',
    tier: 'minion',
    cost: 14,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseSpeed: 2,
    baseRange: 1,
    undead: false,
    canUseGear: false,
    scentRange: 7,
    startingCategories: {strength: 0, dexterity: 4, perception: 2, intelligence: 0},
    abilities: [],
    passiveSummary: 'Scent: Detects enemies 7 spaces away as ? blips if out of sight. Innate +2 Speed. Cannot use equipment or consumables.',
    assetKey: 'unit_hound',
    baseFacing: 'right',
  },
  pickpocket: {
    kind: 'pickpocket',
    faction: 'barons_men',
    name: 'Pickpocket',
    tier: 'minion',
    cost: 11,
    baseHp: 5,
    minDmg: 2,
    maxDmg: 3,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 0, dexterity: 2, perception: 2, intelligence: 0},
    abilities: [],
    passiveSummary: 'Backstab: Deals +1 damage against targets currently engaged in melee with at least 1 other ally.',
    assetKey: 'unit_pickpocket',
    baseFacing: 'right',
  },
  shielded_crossbowman: {
    kind: 'shielded_crossbowman',
    faction: 'barons_men',
    name: 'Shielded Crossbowman',
    tier: 'core',
    cost: 30,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 6,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 0, dexterity: 3, perception: 5, intelligence: 0},
    abilities: ['mark_target', 'overwatch', 'hamstring', 'shield_self'],
    passiveSummary: 'Pavise Marksman: Range 6 crossbow. Controls sightlines with Overwatch, Mark Target, and Hamstring.',
    assetKey: 'unit_shielded_crossbowman',
    baseFacing: 'right',
  },
  commander: {
    kind: 'commander',
    faction: 'barons_men',
    name: 'Commander',
    tier: 'core',
    cost: 35,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 3, dexterity: 3, perception: 2, intelligence: 0},
    abilities: ['rally', 'inspire', 'save_your_skin', 'endure'],
    passiveSummary: 'Veteran Banner-Captain: Rallies deserters against death, inspires strikes, and endures wounds.',
    assetKey: 'unit_commander',
    baseFacing: 'right',
  },
  greatsword: {
    kind: 'greatsword',
    faction: 'barons_men',
    name: 'Greatsword',
    tier: 'core',
    cost: 33,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 4, dexterity: 3, perception: 1, intelligence: 0},
    abilities: ['cleave', 'thrust', 'lust_for_war', 'rearm'],
    passiveSummary: 'Heavy Shock Infantry: Sweeps engaged foes, thrusts at Range 2, and grows deadlier with kills.',
    assetKey: 'unit_greatsword',
    baseFacing: 'right',
  },
  war_priest: {
    kind: 'war_priest',
    faction: 'barons_men',
    name: 'War Priest',
    tier: 'core',
    cost: 30,
    baseHp: 10,
    minDmg: 2,
    maxDmg: 4,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 3, dexterity: 1, perception: 0, intelligence: 4},
    abilities: ['heal', 'consecrate_ground', 'retribution', 'divine_protection'],
    passiveSummary: 'Battle Cleric: Combat-cast Heal, consecrates holy ground, and turns suffering into Retribution.',
    assetKey: 'unit_war_herald',
    baseFacing: 'right',
  },
  knight: {
    kind: 'knight',
    faction: 'barons_men',
    name: 'Knight',
    tier: 'monster',
    cost: 62,
    baseHp: 20,
    minDmg: 2,
    maxDmg: 7,
    baseApOffset: 0,
    baseRangedDef: 0,
    baseRange: 1,
    undead: false,
    canUseGear: true,
    startingCategories: {strength: 5, dexterity: 3, perception: 1, intelligence: 0},
    abilities: ['couch_lance', 'resolve_of_the_deserter', 'charge'],
    passiveSummary: 'Armored Deserter Cavalry: Couches lance in straight charges, shatters lines, and refuses to break.',
    assetKey: 'unit_knight',
    baseFacing: 'right',
  },
};

export const ABILITY_DEFS: Record<AbilityId, AbilityDefinition> = {
  // Reaver
  profane_thrust: {
    id: 'profane_thrust',
    name: 'Profane Thrust',
    unitKind: 'reaver',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 4,
    range: 1,
    category: 'strength',
    description: 'Melee strike dealing +2 dmg (+1/rank) and +25% hit vs full-HP foes.',
    rankBonus: '+1 damage & +1 STR pt',
  },
  conjure_mist: {
    id: 'conjure_mist',
    name: 'Conjure Mist',
    unitKind: 'reaver',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 0,
    cooldown: 2,
    range: 3,
    category: 'intelligence',
    description: 'Blocks enemy LOS in a 3x1 mist wall for 2 turns (+1t/rank). Caster sees through.',
    rankBonus: '+1 turn duration & +1 INT pt',
  },
  spirit_gate: {
    id: 'spirit_gate',
    name: 'Spirit Gate',
    unitKind: 'reaver',
    isPassive: false,
    isSpell: true,
    apCost: 0,
    manaCost: 3,
    difficulty: 1,
    cooldown: 3,
    range: 1,
    category: 'dexterity',
    description: '0 AP shadow teleport to an empty space within 1 space (+1 range/rank).',
    rankBonus: '+1 teleport range & +1 DEX pt',
  },
  spectral_eyes: {
    id: 'spectral_eyes',
    name: 'Spectral Eyes',
    unitKind: 'reaver',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'perception',
    description: 'Passive: +1 Vision Distance & +5% Crit Chance per rank.',
    rankBonus: '+1 Vision, +5% Crit & +1 PER pt',
  },

  // Bonelord
  harvest_bone: {
    id: 'harvest_bone',
    name: 'Harvest Bone',
    unitKind: 'bonelord',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 5,
    difficulty: 1,
    cooldown: 2,
    range: 1,
    category: 'intelligence',
    description: 'Consumes a corpse within 1 space to gain +1 Armor charge (-1 Mana/rank, max 4).',
    rankBonus: '-1 Mana cost (max 4) & +1 INT pt',
  },
  reinforce_form: {
    id: 'reinforce_form',
    name: 'Reinforce Form',
    unitKind: 'bonelord',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'strength',
    description: 'Passive: +1 STR pt per 75 corpses left across campaign (-10 req/rank, retroactive).',
    rankBonus: '-10 corpses required & +1 STR pt',
  },
  blood_for_mortar: {
    id: 'blood_for_mortar',
    name: 'Blood for Mortar',
    unitKind: 'bonelord',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 0,
    cooldown: 3,
    range: 0,
    category: 'intelligence',
    description: 'Mends grafted bone plates, healing self for 3 HP (+1 heal/rank).',
    rankBonus: '+1 HP healed & +1 INT pt',
  },
  marrow_cleave: {
    id: 'marrow_cleave',
    name: 'Marrow Cleave',
    unitKind: 'bonelord',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'strength',
    description: 'Sweeps cleaver across target and 2 adjacent flanking spaces (+3% hit/rank).',
    rankBonus: '+3% hit chance & +1 STR pt',
  },

  // Necromancer
  raise_dead: {
    id: 'raise_dead',
    name: 'Raise Dead',
    unitKind: 'necromancer',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 2,
    cooldown: 2,
    range: 3,
    category: 'intelligence',
    description: 'Consumes a corpse within 3 spaces to raise a Zombie (+2 STR pts/rank).',
    rankBonus: '+2 Zombie STR pts & +1 INT pt',
  },
  mortal_coil: {
    id: 'mortal_coil',
    name: 'Mortal Coil',
    unitKind: 'necromancer',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 8,
    category: 'perception',
    description: 'Passive: Deaths within 8 rng have 30% (+10%/rank) to enrage undead in 3 rng (+1 AP/+2 dmg).',
    rankBonus: '+10% trigger chance & +1 PER pt',
  },
  life_bane: {
    id: 'life_bane',
    name: 'Life Bane',
    unitKind: 'necromancer',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 3,
    difficulty: 2,
    cooldown: 2,
    range: 4,
    category: 'intelligence',
    description: 'Curses target & nearest foe within 2 spaces for 1d3 (+d1/rank) dmg/turn for 3t.',
    rankBonus: '+1 die size & +1 INT pt',
  },
  deaths_grasp: {
    id: 'deaths_grasp',
    name: "Death's Grasp",
    unitKind: 'necromancer',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 1,
    cooldown: 2,
    range: 5,
    category: 'intelligence',
    description: 'Inflicts -2 Melee Skill & -2 Melee Def (-1/rank) on target for 3 turns.',
    rankBonus: '-1 extra Skill/Def & +1 INT pt',
  },

  // Spirit Binder
  subdue_spectre: {
    id: 'subdue_spectre',
    name: 'Subdue Spectre',
    unitKind: 'spirit_binder',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 3,
    difficulty: 0,
    cooldown: 0,
    range: 1,
    category: 'intelligence',
    description: 'Summons a Spectre within 1 space (max 1 active). Its Wail inflicts -5% hit/rank.',
    rankBonus: '-5% Wail hit penalty & +1 INT pt',
  },
  siphon_soul: {
    id: 'siphon_soul',
    name: 'Siphon Soul',
    unitKind: 'spirit_binder',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 1,
    cooldown: 0,
    range: 4,
    category: 'intelligence',
    description: 'Deals 1d4+2 (+1/rank) dmg & -1 to all INT stats for 3t. Target dying grants +1 Potency for battle.',
    rankBonus: '+1 damage & +1 INT pt',
  },
  imbue_icy_grasp: {
    id: 'imbue_icy_grasp',
    name: 'Imbue Icy Grasp',
    unitKind: 'spirit_binder',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 1,
    difficulty: 1,
    cooldown: 2,
    range: 99,
    category: 'intelligence',
    description: 'Unlimited range, no LOS. Bound Spectre gains +10% hit, +1 dmg/rank & -2 AP on hit (3t). CD starts after end.',
    rankBonus: '+1 bonus hit dmg & +1 INT pt',
  },
  phylactery: {
    id: 'phylactery',
    name: 'Phylactery',
    unitKind: 'spirit_binder',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'intelligence',
    description: 'Passive: +1 Power & +1 Mana/rank. Spawns a 4 HP Phylactery; shatters to respawn you at 50% HP (min 4).',
    rankBonus: '+1 Power, +1 Mana & +1 INT pt',
  },

  // Spectre
  wail: {
    id: 'wail',
    name: 'Wail',
    unitKind: 'spectre',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 3,
    category: 'intelligence',
    description: 'All enemies within 3 spaces suffer -5% hit chance per Subdue Spectre rank for 2 turns.',
    rankBonus: 'Scales with caster Subdue Spectre rank',
  },

  // Abomination
  unholy_strength: {
    id: 'unholy_strength',
    name: 'Unholy Strength',
    unitKind: 'abomination',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'strength',
    description: 'Crushing melee blow (+1 dmg) + guaranteed knockback (1 space, +1/rank).',
    rankBonus: '+1 knockback distance & +1 STR pt',
  },
  sickening_aroma: {
    id: 'sickening_aroma',
    name: 'Sickening Aroma',
    unitKind: 'abomination',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 1,
    category: 'strength',
    description: 'Passive: 30% (+10%/rank) when foes engage in melee to inflict -2 dmg & -2 Melee Skill.',
    rankBonus: '+10% trigger chance & +1 STR pt',
  },
  grapple: {
    id: 'grapple',
    name: 'Grapple',
    unitKind: 'abomination',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 2,
    category: 'perception',
    description: 'Ranged chain hook (rng 2, +1/rank) dealing 1 dmg and pulling foe 1d3 spaces with impact dmg.',
    rankBonus: '+1 range & +1 PER pt',
  },

  // Rat Guard
  intercept_blow: {
    id: 'intercept_blow',
    name: 'Intercept Blow',
    unitKind: 'rat_guard',
    isPassive: false,
    isSpell: false,
    apCost: 1,
    manaCost: 0,
    difficulty: 0,
    cooldown: 4,
    range: 1,
    category: 'dexterity',
    description: 'Guard an ally within 1 space: redirects their next incoming attack to Rat Guard (-1 CD/rank, min 1).',
    rankBonus: '-1 Cooldown (min 1) & +1 DEX pt',
  },
  death_eater: {
    id: 'death_eater',
    name: 'Death Eater',
    unitKind: 'rat_guard',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 1,
    category: 'strength',
    description: 'Consume a corpse within 1 space to heal Rat Guard for 3 HP (+1 HP/rank).',
    rankBonus: '+1 HP healed & +1 STR pt',
  },
  enrage: {
    id: 'enrage',
    name: 'Enrage',
    unitKind: 'rat_guard',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 6,
    category: 'perception',
    description: 'Passive: Friendly deaths within 6 spaces have 30% (+10%/rank) to grant +2 Dmg & +2 Melee Skill for 3t (stacks).',
    rankBonus: '+10% trigger chance & +1 PER pt',
  },
  repel: {
    id: 'repel',
    name: 'Repel',
    unitKind: 'rat_guard',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'strength',
    description: 'Strike target within 1 space (+1 range/rank) and knock them back 2 spaces with collision/fall physics.',
    rankBonus: '+1 range & +1 STR pt',
  },

  // Pestilent One
  plague: {
    id: 'plague',
    name: 'Plague',
    unitKind: 'pestilent_one',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 3,
    difficulty: 2,
    cooldown: 2,
    range: 4,
    category: 'intelligence',
    description: 'Target foe gains Plagued (-2 all STR & DEX stats) for 3t (+1t/rank); spreads each turn within 1 space.',
    rankBonus: '+1 turn duration & +1 INT pt',
  },
  vile_bite: {
    id: 'vile_bite',
    name: 'Vile Bite',
    unitKind: 'pestilent_one',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 1,
    category: 'dexterity',
    description: 'Melee bite at +10% hit; inflicts Sewer Rot (1 dmg/t for 3t; Rank 2 = 1d2, +1 die side/rank).',
    rankBonus: '+1 Sewer Rot die side & +1 DEX pt',
  },
  explode_corpse: {
    id: 'explode_corpse',
    name: 'Explode Corpse',
    unitKind: 'pestilent_one',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 3,
    difficulty: 1,
    cooldown: 2,
    range: 4,
    category: 'intelligence',
    description: 'Consume corpse within 4; enemies within 1 space (+1 radius/rank) suffer 1d4 blast damage.',
    rankBonus: '+1 AoE radius & +1 INT pt',
  },
  defile: {
    id: 'defile',
    name: 'Defile',
    unitKind: 'pestilent_one',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 1,
    cooldown: 2,
    range: 3,
    category: 'intelligence',
    description: 'Creates a 1x2 Disease Cloud for 3t (area grows per rank): foes entering take 2 dmg, starting turn inside take 1.',
    rankBonus: 'Larger Disease Cloud area & +1 INT pt',
  },

  // Rat Speaker
  call_lesser_kin: {
    id: 'call_lesser_kin',
    name: 'Call Lesser Kin',
    unitKind: 'rat_speaker',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 5,
    range: 1,
    category: 'perception',
    description: 'Summon an allied Giant Rat on an unoccupied tile within 1 space (-1 CD/rank, min 1).',
    rankBonus: '-1 Cooldown (min 1) & +1 PER pt',
  },
  ignite_frenzy: {
    id: 'ignite_frenzy',
    name: 'Ignite Frenzy',
    unitKind: 'rat_speaker',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'perception',
    description: 'Allies within 1 space (+1 range/rank) gain +10% melee hit chance until end of their next turn.',
    rankBonus: '+1 aura range & +1 PER pt',
  },
  command_rat: {
    id: 'command_rat',
    name: 'Command Rat',
    unitKind: 'rat_speaker',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 3,
    category: 'perception',
    description: 'Target allied Minion within 3 immediately makes a free attack at +1 dmg & +5% hit per rank.',
    rankBonus: '+1 Dmg, +5% Hit & +1 PER pt',
  },
  swap: {
    id: 'swap',
    name: 'Swap',
    unitKind: 'rat_speaker',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'dexterity',
    description: 'Trade places with an ally within 1 space. -1 AP cost per rank; below 0 AP grants bonus AP instead!',
    rankBonus: '-1 AP cost (grants AP below 0) & +1 DEX pt',
  },

  // Ratman Sneak
  infected_blade: {
    id: 'infected_blade',
    name: 'Infected Blade',
    unitKind: 'ratman_sneak',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 3,
    category: 'perception',
    description: 'Ranged poisoned knife attack (Rng 3); inflicts Sewer Rot (1 dmg/t for 3t; Rank 2 = 1d2, +1 die/rank).',
    rankBonus: '+1 Sewer Rot die side & +1 PER pt',
  },
  pounce: {
    id: 'pounce',
    name: 'Pounce',
    unitKind: 'ratman_sneak',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 3,
    category: 'dexterity',
    description: 'Leap adjacent to target within 3 & strike for +1 dmg per 35% missing HP (-5%/rank, min 10%).',
    rankBonus: '-5% missing-HP threshold (min 10%) & +1 DEX pt',
  },
  conceal_form: {
    id: 'conceal_form',
    name: 'Conceal Form',
    unitKind: 'ratman_sneak',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 4,
    range: 0,
    category: 'perception',
    description: 'Melt into gutter shadows for 2 turns, gaining +10% (+5%/rank) Ranged Defense.',
    rankBonus: '+5% Ranged Defense & +1 PER pt',
  },
  rodent_reflexes: {
    id: 'rodent_reflexes',
    name: 'Rodent Reflexes',
    unitKind: 'ratman_sneak',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'dexterity',
    description: 'Passive: +1 rank Melee Defense per ability rank.',
    rankBonus: '+1 Melee Defense & +1 DEX pt',
  },

  // Rat Swarm
  wave: {
    id: 'wave',
    name: 'Wave',
    unitKind: 'rat_swarm',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 3,
    category: 'dexterity',
    description:
      'Surge to a walkable tile within 3 spaces (+1/rank), passing cleanly through allies without harming them and attacking every enemy passed through!',
    rankBonus: '+1 surge range & +1 DEX pt',
  },
  feed_them: {
    id: 'feed_them',
    name: 'Feed Them!',
    unitKind: 'rat_swarm',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'strength',
    description: 'Passive: On kill, gain +5 (+1/rank) Max HP, +1 Damage for battle, and Regenerate 1 HP/t for 5t (+1t/rank).',
    rankBonus: '+1 Max HP & +1 Regen turn on kill, +1 STR pt',
  },
  constant_gnawing: {
    id: 'constant_gnawing',
    name: 'Constant Gnawing',
    unitKind: 'rat_swarm',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 1,
    category: 'perception',
    description: 'Passive: Engaged enemies take 1 (+0.5/rank) gnawing damage at the start of their turn.',
    rankBonus: '+0.5 turn-start dmg & +1 PER pt',
  },

  // Shielded Crossbowman
  mark_target: {
    id: 'mark_target',
    name: 'Mark Target',
    unitKind: 'shielded_crossbowman',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 8,
    category: 'perception',
    description: 'Mark visible enemy within 8 spaces for 3 turns: attacks vs target gain +5% hit (+5%/rank).',
    rankBonus: '+5% hit bonus & +1 PER pt',
  },
  overwatch: {
    id: 'overwatch',
    name: 'Overwatch',
    unitKind: 'shielded_crossbowman',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 6,
    category: 'perception',
    description: 'Ends turn immediately. Fires a free shot (+1 dmg/rank) when an enemy enters/moves in Rng 6 with LOS. Resets CD to 0 if untriggered.',
    rankBonus: '+1 Overwatch dmg & +1 PER pt',
  },
  hamstring: {
    id: 'hamstring',
    name: 'Hamstring',
    unitKind: 'shielded_crossbowman',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 6,
    category: 'perception',
    description: 'Ranged attack (Rng 6): on hit inflicts -2 Speed for 3 turns (-1 extra Speed penalty/rank).',
    rankBonus: '-1 extra Speed penalty & +1 PER pt',
  },
  shield_self: {
    id: 'shield_self',
    name: 'Shield Self',
    unitKind: 'shielded_crossbowman',
    isPassive: false,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 4,
    range: 0,
    category: 'dexterity',
    description: '0 AP: Gain +3 Ranged Def for 2 turns (+1 Ranged Def & +1 Vision space per rank).',
    rankBonus: '+1 Ranged Def, +1 Vision & +1 DEX pt',
  },

  // Commander
  rally: {
    id: 'rally',
    name: 'Rally',
    unitKind: 'commander',
    isPassive: false,
    isSpell: false,
    apCost: 2,
    manaCost: 0,
    difficulty: 0,
    cooldown: 5,
    range: 2,
    category: 'dexterity',
    description: 'Allies in Range 2 cannot drop below 1 HP / die until start of next turn, and gain +5% Crit Chance per rank for 3 turns.',
    rankBonus: '+5% Crit Chance & +1 DEX pt',
  },
  inspire: {
    id: 'inspire',
    name: 'Inspire',
    unitKind: 'commander',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 1,
    category: 'strength',
    description: 'Melee strike; on hit, allies in Range 1 (+1/rank) gain +10% hit until their next turn (+20% if the attack kills!).',
    rankBonus: '+1 aura range & +1 STR pt',
  },
  save_your_skin: {
    id: 'save_your_skin',
    name: 'Save Your Skin',
    unitKind: 'commander',
    isPassive: false,
    isSpell: false,
    apCost: 1,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 3,
    category: 'dexterity',
    description: 'Target engaged ally within 3 spaces automatically succeeds on its next disengage check (0 AP penalty).',
    rankBonus: '+1 DEX pt',
  },
  endure: {
    id: 'endure',
    name: 'Endure',
    unitKind: 'commander',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'strength',
    description: 'Passive: When taking >0 dmg, 30% (+10%/rank) to gain +1 Armor (2t CD) and +1 Initiative for 2t (stacks).',
    rankBonus: '+10% trigger chance & +1 STR pt',
  },

  // Greatsword
  cleave: {
    id: 'cleave',
    name: 'Cleave',
    unitKind: 'greatsword',
    isPassive: false,
    isSpell: false,
    apCost: 4,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'strength',
    description: 'Roll separate melee attacks against ALL enemies in melee range (+1 dmg per rank).',
    rankBonus: '+1 damage & +1 STR pt',
  },
  thrust: {
    id: 'thrust',
    name: 'Thrust',
    unitKind: 'greatsword',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 2,
    category: 'dexterity',
    description: 'Range 2 strike counted as a melee attack (Melee Skill/Def, STR dmg, flank, high ground, Knockback toggle). +10% hit/rank.',
    rankBonus: '+10% hit chance & +1 DEX pt',
  },
  lust_for_war: {
    id: 'lust_for_war',
    name: 'Lust for War',
    unitKind: 'greatsword',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'strength',
    description: 'Passive: Every other kill (2nd, 4th, 6th…) grants +1 dmg per rank for the rest of the mission (stacks).',
    rankBonus: '+1 dmg per proc & +1 STR pt',
  },
  rearm: {
    id: 'rearm',
    name: 'Rearm',
    unitKind: 'greatsword',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 6,
    range: 0,
    category: 'perception',
    description: 'Gain +1 Armor charge (-1 cooldown per rank, min 1).',
    rankBonus: '-1 Cooldown (min 1) & +1 PER pt',
  },

  // War Priest
  heal: {
    id: 'heal',
    name: 'Heal',
    unitKind: 'war_priest',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 2,
    difficulty: 2,
    cooldown: 2,
    range: 1,
    category: 'intelligence',
    description: 'Combat Cast (no engaged penalty). Heal ally or self for 5 HP (+1 range per rank).',
    rankBonus: '+1 range & +1 INT pt',
  },
  consecrate_ground: {
    id: 'consecrate_ground',
    name: 'Consecrate Ground',
    unitKind: 'war_priest',
    isPassive: false,
    isSpell: true,
    apCost: 4,
    manaCost: 3,
    difficulty: 1,
    cooldown: 2,
    range: 3,
    category: 'intelligence',
    description: '2×2 macro area (4×4 sub-sq) consecrated for 1t (+1t/rank): allies regain 1 HP at turn start & foes suffer -5% hit. CD starts on fail or end.',
    rankBonus: '+1 turn duration & +1 INT pt',
  },
  retribution: {
    id: 'retribution',
    name: 'Retribution',
    unitKind: 'war_priest',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 0,
    range: 0,
    category: 'strength',
    description: 'Passive: On taking >0 dmg, 50% chance to gain a stack of +5% hit & +1 dmg on next attack (consumed after attacking). +2 Max HP/rank.',
    rankBonus: '+2 Max HP & +1 STR pt',
  },
  divine_protection: {
    id: 'divine_protection',
    name: 'Divine Protection',
    unitKind: 'war_priest',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 1,
    category: 'dexterity',
    description: 'Melee attack; on hit, gain +1 Armor charge (+5% hit chance per rank).',
    rankBonus: '+5% hit chance & +1 DEX pt',
  },

  // Knight
  couch_lance: {
    id: 'couch_lance',
    name: 'Couch Lance',
    unitKind: 'knight',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 2,
    range: 0,
    category: 'dexterity',
    description: 'Passive (CD 2): Moving 2 macro spaces (4 sub-sq) in a straight line grants +2 dmg (+1/rank above 1) on attacks this turn.',
    rankBonus: '+1 dmg bonus & +1 DEX pt',
  },
  resolve_of_the_deserter: {
    id: 'resolve_of_the_deserter',
    name: 'Resolve of the Deserter',
    unitKind: 'knight',
    isPassive: true,
    isSpell: false,
    apCost: 0,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 0,
    category: 'strength',
    description: 'Passive (CD 3): When dropping below half HP, gain +1 Armor and +5% Melee & Ranged Def for 2 turns per rank.',
    rankBonus: '+2t duration & +5% Def & +1 STR pt',
  },
  charge: {
    id: 'charge',
    name: 'Charge',
    unitKind: 'knight',
    isPassive: false,
    isSpell: false,
    apCost: 3,
    manaCost: 0,
    difficulty: 0,
    cooldown: 3,
    range: 2,
    category: 'strength',
    description: 'Requires LOS. Surge 2 spaces (+1/rank) in a straight line (0 disengage penalty). Knocks allies & foes 2 spaces (+1/rank) sideways!',
    rankBonus: '+1 surge & knockback dist & +1 STR pt',
  },
};

export const EQUIPMENT_DEFS: Record<EquipmentId, EquipmentDefinition> = {
  cuirass: {
    id: 'cuirass',
    name: 'Iron Cuirass',
    cost: 6,
    assetKey: 'item_cuirass',
    description: '+1 Armor charge (completely negates 1 attack hit).',
  },
  throwing_knives: {
    id: 'throwing_knives',
    name: 'Throwing Knives',
    cost: 4,
    assetKey: 'item_throwing_knives',
    description: 'Range 4 ranged attack, 3 ammo per mission, 1-4 dmg.',
  },
  enchanted_cowl: {
    id: 'enchanted_cowl',
    name: 'Enchanted Cowl',
    cost: 6,
    assetKey: 'item_enchanted_cowl',
    description: '+10% Critical Hit Chance.',
  },
  arcane_staff: {
    id: 'arcane_staff',
    name: 'Staff of the Arcane',
    cost: 6,
    assetKey: 'item_arcane_staff',
    description: '+2 Spell Power (+10% Spell Cast Chance).',
  },
  eye_glass: {
    id: 'eye_glass',
    name: 'Brass Eye Glass',
    cost: 3,
    assetKey: 'item_eye_glass',
    description: '+2 Vision Distance.',
  },
};

export const CONSUMABLE_DEFS: Record<ConsumableId, ConsumableDefinition> = {
  health_potion: {
    id: 'health_potion',
    name: 'Health Potion',
    cost: 2,
    assetKey: 'item_health_potion',
    description: '2 AP: Restores +5 HP.',
  },
  mana_potion: {
    id: 'mana_potion',
    name: 'Mana Potion',
    cost: 2,
    assetKey: 'item_mana_potion',
    description: '2 AP: Restores +3 Mana.',
  },
  quickness_potion: {
    id: 'quickness_potion',
    name: 'Potion of Quickness',
    cost: 3,
    assetKey: 'item_quickness_potion',
    description: '2 AP: Grants +3 AP immediately.',
  },
};

export const AUXILIARY_DEFS: Record<AuxiliaryKind, AuxiliaryDefinition> = {
  // Necromortis
  corpse_cart: {
    kind: 'corpse_cart',
    faction: 'necromortis',
    name: 'Corpse Cart',
    cost: 8,
    maxHp: 4,
    assetKey: 'aux_corpse_cart',
    baseFacing: 'right',
    description: '4 HP. Pull at half speed. Spawns a corpse adjacent every 2 rounds.',
  },
  death_idol: {
    kind: 'death_idol',
    faction: 'necromortis',
    name: 'Death Idol',
    cost: 12,
    maxHp: 8,
    assetKey: 'aux_death_idol',
    baseFacing: 'right',
    description: '8 HP. Can be pulled from the front by a character at half speed. Deals 1 damage to each enemy character within 5 range every other turn.',
  },
  rite_twilight: {
    kind: 'rite_twilight',
    faction: 'necromortis',
    name: 'Rite of Twilight',
    cost: 10,
    maxHp: 4,
    assetKey: 'aux_rite_twilight',
    baseFacing: 'left',
    description: '4 HP. Grants 20% light cover aura to allies within 5 range each round.',
  },
  phylactery: {
    kind: 'phylactery',
    faction: 'necromortis',
    name: 'Phylactery',
    cost: 0,
    maxHp: 4,
    stationary: true,
    indestructible: false,
    footprintW: 1,
    assetKey: 'aux_phylactery',
    baseFacing: 'right',
    description: '4 HP stationary soul vessel tethered to its Spirit Binder. Shatters to respawn the Spirit Binder at 50% HP (min 4).',
  },
  // Wererats
  rat_warren: {
    kind: 'rat_warren',
    faction: 'wererats',
    name: 'Rat Warren',
    cost: 8,
    maxHp: 99,
    stationary: true,
    indestructible: true,
    footprintW: 1,
    assetKey: 'aux_rat_warren',
    baseFacing: 'right',
    description: 'Stationary & Indestructible burrow. Starts on 3-turn cooldown; spawns a Giant Rat every 3 rounds.',
  },
  makeshift_barricade: {
    kind: 'makeshift_barricade',
    faction: 'wererats',
    name: 'Makeshift Barricade',
    cost: 4,
    maxHp: 6,
    stationary: true,
    indestructible: false,
    footprintW: 2,
    coverValue: 35,
    assetKey: 'aux_makeshift_barricade',
    baseFacing: 'left',
    description: 'Stationary 2x1 barricade sharing 6 HP. Blocks movement and provides 35% directional cover.',
  },
  filth_pool: {
    kind: 'filth_pool',
    faction: 'wererats',
    name: 'Filth Pool',
    cost: 11,
    maxHp: 6,
    stationary: false,
    indestructible: false,
    footprintW: 1,
    range: 3,
    assetKey: 'aux_filth_pool',
    baseFacing: 'left',
    description: '6 HP. Pull at half speed. Foes within 3 spaces have 40% chance at turn start to become Diseased (-1 all DEX stats, 3t).',
  },
  // The Baron's Men
  holy_symbol: {
    kind: 'holy_symbol',
    faction: 'barons_men',
    name: 'Holy Symbol',
    cost: 12,
    maxHp: 6,
    stationary: false,
    indestructible: false,
    footprintW: 1,
    cooldown: 4,
    startsOnCooldown: false,
    range: 3,
    assetKey: 'aux_holy_symbol',
    baseFacing: 'right',
    description:
      '6 HP. Pull at half speed. Creates a random 2×2 Consecrated Ground zone within 3 range (2t duration, 4t CD, starts ready): allies regain 1 HP at turn start & gain +5% defense.',
  },
  armor_cart: {
    kind: 'armor_cart',
    faction: 'barons_men',
    name: 'Armor Cart',
    cost: 18,
    maxHp: 8,
    stationary: false,
    indestructible: false,
    footprintW: 1,
    cooldown: 4,
    startsOnCooldown: true,
    range: 2,
    assetKey: 'aux_armor_cart',
    baseFacing: 'right',
    description:
      '8 HP. Pull at half speed. Starts on 4t CD; grants +1 Armor to a random living ally within 2 range every 4 turns (holds ready if no ally is in range).',
  },
  ballista: {
    kind: 'ballista',
    faction: 'barons_men',
    name: 'Ballista',
    cost: 12,
    maxHp: 6,
    stationary: false,
    indestructible: false,
    footprintW: 1,
    cooldown: 2,
    startsOnCooldown: false,
    range: 4,
    assetKey: 'aux_ballista',
    baseFacing: 'left',
    description:
      '6 HP. Pull at half speed. Fires a ranged iron bolt (65% base hit, 1d4 dmg) at the closest visible foe within 4 range with LOS every 2 turns (starts ready; holds ready if no target).',
  },
};

export const RECRUITABLE_UNITS_BY_FACTION: Record<FactionId, UnitKind[]> = {
  necromortis: [
    'skeleton_warrior',
    'skeletal_archer',
    'ghoul',
    'reaver',
    'necromancer',
    'spirit_binder',
    'bonelord',
    'abomination',
  ],
  wererats: [
    'giant_rat',
    'wererat_slinger',
    'dog_rat',
    'rat_speaker',
    'ratman_sneak',
    'pestilent_one',
    'rat_guard',
    'rat_swarm',
  ],
  barons_men: [
    'hired_muscle',
    'pickpocket',
    'hound',
    'shielded_crossbowman',
    'war_priest',
    'greatsword',
    'commander',
    'knight',
  ],
};

export const AUXILIARIES_BY_FACTION: Record<FactionId, AuxiliaryKind[]> = {
  necromortis: ['corpse_cart', 'death_idol', 'rite_twilight'],
  wererats: ['makeshift_barricade', 'rat_warren', 'filth_pool'],
  barons_men: ['holy_symbol', 'armor_cart', 'ballista'],
};

export const RECRUITABLE_UNITS: UnitKind[] = RECRUITABLE_UNITS_BY_FACTION.necromortis;

export function getRecruitableUnitsForFaction(faction: FactionId): UnitKind[] {
  return RECRUITABLE_UNITS_BY_FACTION[faction] ?? RECRUITABLE_UNITS_BY_FACTION.necromortis;
}

export function getAuxiliariesForFaction(faction: FactionId): AuxiliaryKind[] {
  return AUXILIARIES_BY_FACTION[faction] ?? AUXILIARIES_BY_FACTION.necromortis;
}

const NECROMORTIS_NAMES = [
  'Varek', 'Mordai', 'Kaelen', 'Sable', 'Orlov', 'Dusk', 'Malcor', 'Thren',
  'Vesper', 'Garrick', 'Nyx', 'Corvus', 'Bram', 'Ulric', 'Silas', 'Riven',
  'Cinder', 'Oswin', 'Jareth', 'Grim', 'Marrow', 'Vex', 'Torin', 'Harrow',
  'Varnok', 'Thassara', 'Mordelai', 'Cyrene Voss', 'Belthas', 'Iskara',
  'Draven Holt', 'Nyxara', 'Orthas the Pale', 'Lirien Black', 'Kaelthor',
  'Seraphine Vale', 'Gorthan', 'Mirelle', 'Vesperian', 'Draxus', 'Elowen Shade',
  'Rhaziel', 'Isolde Crowe', 'Malphas', 'Tenebra', 'Corvinus', 'Ashara Night',
  'Voldric', 'Selene Marrow', 'Kharos', 'Livia Graves', 'Enoch Vile', 'Mirath',
  'Sablethorn', 'Ozymand', 'Caelia Dust', 'Vorath', 'Nerezza', 'Balinor',
  'Ysolde', 'Dementor', 'Ravena', 'Thalric Bone', 'Iris Blackwood', 'Mortanis',
  'Zephyra', 'Gildor', 'Umbra', 'Cassian Vale', 'Nocturne', 'Hesper', 'Valchar',
  'Lysandra Crypt', 'Erebus',
];

const WERERAT_NAMES = Array.from(new Set([
  'Skritch', 'Gnaw', 'Vexis', 'Scurry', 'Retch', 'Nib', 'Canker', 'Blight',
  'Skulk', 'Mange', 'Rasp', 'Fester', 'Titch', 'Snarl', 'Sump', 'Twitch',
  'Gutter', 'Krik', 'Scab', 'Whisk', 'Slink', 'Pox', 'Chitter', 'Rotfang',
  'Skritch', 'Nib', 'Grell', 'Squeam', 'Ratter', 'Verminia', 'Scab', 'Twitch',
  'Pox', 'Mange', 'Slink', 'Cinder Tail', 'Hunch', 'Fester', 'Whisk', 'Grub',
  'Rottooth', 'Scurry', 'Pale-Eye', 'Drip', 'Knuckle', 'Filch', 'Snipe', 'Gutter',
  'Crooktooth', 'Limp', 'Ashfur', 'Picket', 'Snaggle', 'Ditch', 'Reek', 'Bile',
  'Scratch', 'Hop', 'Wither', 'Tatter', 'Pinknose', 'Stump', 'Crawl', 'Muck',
  'Shiv', 'Blight', 'Runt', 'Coil', 'Soot', 'Flick', 'Grime', 'Puddle',
  'Fangless', 'Mother’s Own',
]));

const BARONS_MEN_NAMES = [
  'Aldric', 'Bram', 'Cedric', 'Doran', 'Edric', 'Fletcher', 'Gawain', 'Hal',
  'Jory', 'Kenric', 'Lothar', 'Marek', 'Nolan', 'Osric', 'Perrin', 'Roland',
  'Stanton', 'Taren', 'Ulf', 'Willem', 'Yorick', 'Conrad', 'Baird', 'Gareth',
  'Harlan Crowe', 'Tomas Redd', 'Edric Voss', 'Willem Pike', 'Garrett Shaw',
  'Lucian Holt', 'Bram Keller', 'Jonas Pike', 'Marcus Reed', 'Dain Fletcher',
  'Oren Blake', 'Cedric Ash', 'Ralf Stern', 'Hugo Marsh', 'Elias Croft',
  'Victor Hane', 'Leonard Greaves', 'Simon Holt', 'Conrad Vale', 'Felix Brandt',
  'Rowan Steele', 'Alaric Dunn', 'Tobias Crane', 'Percival Shaw', 'Duncan Reed',
  'Nathaniel Cross', 'Benedict Moore', 'Quentin Hale', 'Silas Quinn', 'Everett Kane',
  'Godfrey Ash', 'Tristan Vogt', 'Lambert Pike', 'Casper Renn', 'Oswald Berg',
  'Frederick Lowe', 'Ambrose Colt', 'Reginald Shaw', 'Vincent Thorne',
  'Hubert Crane', 'Matthias Voss', 'Leopold Hart', 'Conrad Flint', 'Rainer Wolf',
  'Dietrich Moss', 'Anselm Grey', 'Bertram Cole', 'Johannes Pike', 'Wilhelm Stern',
  'Bastion Crowe',
];

const NECROMORTIS_RIVAL_NAMES = [
  'Bone-Graft Cabal',
  'Shroud-Reaver Cell',
  'Ossuary Host',
  'Lantern-Crypt Sect',
  'Bile-Vein Covenant',
  'Ash-Bell Syndicate',
  'Marrow-Tax Guild',
  'Hollow-Spire Circle',
  'Gutter-Wraith Pact',
  'Black-Charnel Court',
];

const WERERAT_RIVAL_NAMES = [
  'Bilge-Crown Pack',
  'Gutter-Fang Warren',
  'Rot-Tide Brood',
  "Sump-Queen's Kin",
  'Plague-Scurry Syndicate',
  'Gnaw-Toll Clutches',
  'Blight-Tail Network',
  'Sewer-Covenant Pack',
  'Cistern-Whisper Brood',
  'Exiled Queen Vanguard',
];

const BARONS_MEN_RIVAL_NAMES = [
  'Crossed-Wolf Company',
  'Frost-Bitten Levy',
  'Deserters of the Tenth',
  'Broken-Banner Band',
  'Hungry-Winter Column',
  'Red-Rags Free Company',
  'Ash-Field Remnants',
  'Toll-Road Veterans',
  'Gallow-Oath Regiment',
  "Baron's Cast-Offs",
];

let uidCounter = 1;
export function nextUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function createEmptyStats(): RolledStats {
  return {
    damage: 0,
    knockback: 0,
    meleeSkill: 0,
    hpBonus: 0,
    speed: 0,
    apBonus: 0,
    meleeDef: 0,
    rangedDef: 0,
    initiative: 0,
    rangedSkill: 0,
    vision: 0,
    critChance: 0,
    critMod: 0,
    power: 0,
    manaBonus: 0,
    resistance: 0,
    potency: 0,
  };
}

/**
 * Randomly distributes 1 Attribute Category point into its child stats per GDD:
 * - Strength: damage, knockback, meleeSkill, hpBonus
 * - Dexterity: speed, apBonus, meleeDef, rangedDef, initiative
 * - Perception: rangedSkill, vision, critChance, critMod
 * - Intelligence: power, manaBonus, resistance, potency
 */
export function distributeCategoryPoint(
  stats: RolledStats,
  category: AttributeCategory,
  delta: 1 | -1 = 1,
): keyof RolledStats {
  const pools: Record<AttributeCategory, Array<keyof RolledStats>> = {
    strength: ['damage', 'knockback', 'meleeSkill', 'hpBonus'],
    dexterity: ['speed', 'apBonus', 'meleeDef', 'rangedDef', 'initiative'],
    perception: ['rangedSkill', 'vision', 'critChance', 'critMod'],
    intelligence: ['power', 'manaBonus', 'resistance', 'potency'],
  };
  const pool = pools[category];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  stats[pick] += delta;
  return pick;
}

export function getXpToNextLevel(level: number): number {
  return 100 + (Math.max(1, level) - 1) * 25;
}

export function getUnitMaxHp(
  unit: Pick<RosterUnit, 'kind' | 'stats'> & Partial<Pick<RosterUnit, 'abilityRanks'>>,
): number {
  const retBonus = (unit.abilityRanks?.retribution ?? 0) * 2;
  return Math.max(3, UNIT_DEFS[unit.kind].baseHp + unit.stats.hpBonus * 2 + retBonus);
}

export function getUnitMaxMana(
  unit: Pick<RosterUnit, 'stats'> & Partial<Pick<RosterUnit, 'abilityRanks'>>,
): number {
  const phylacteryRank = unit.abilityRanks?.phylactery ?? 0;
  return 5 + unit.stats.manaBonus + phylacteryRank;
}

export function getUnitVisionSpaces(
  unit: Pick<RosterUnit, 'stats' | 'equipment' | 'abilityRanks'>,
): number {
  const base = getConfig('baseVisionSpaces'); // 4 character spaces (8 sub-squares)
  const eyeGlass = unit.equipment === 'eye_glass' ? 2 : 0;
  const spectral = unit.abilityRanks.spectral_eyes ?? 0;
  return base + unit.stats.vision * 0.5 + eyeGlass + spectral;
}

export function getKillXpForTier(tier: UnitTier): number {
  if (tier === 'monster') return 180;
  if (tier === 'core') return 80;
  return 30;
}

export function getAuxRepairCost(kind: AuxiliaryKind): number {
  return Math.ceil(AUXILIARY_DEFS[kind].cost / 10);
}

export function createUnit(
  kind: UnitKind,
  extraLevels = 0,
  customName?: string,
  startingAbility?: AbilityId,
  difficulty = 1,
): RosterUnit {
  const def = UNIT_DEFS[kind];
  const stats = createEmptyStats();
  stats.rangedDef += def.baseRangedDef;
  if (def.baseSpeed) {
    stats.speed += def.baseSpeed;
  }

  const categories: Record<AttributeCategory, number> = {
    strength: def.startingCategories.strength ?? 0,
    dexterity: def.startingCategories.dexterity ?? 0,
    perception: def.startingCategories.perception ?? 0,
    intelligence: def.startingCategories.intelligence ?? 0,
  };

  (Object.keys(categories) as AttributeCategory[]).forEach((cat) => {
    const pts = categories[cat];
    if (pts > 0) {
      for (let i = 0; i < pts; i++) {
        distributeCategoryPoint(stats, cat, 1);
      }
    } else if (pts < 0) {
      for (let i = 0; i < Math.abs(pts); i++) {
        distributeCategoryPoint(stats, cat, -1);
      }
    }
  });

  // Enforce clean floor for negative starting STR points (Max HP >= 3)
  while (def.baseHp + stats.hpBonus * 2 < 3) {
    stats.hpBonus += 1;
  }

  const abilityRanks: Partial<Record<AbilityId, number>> = {};
  if (def.abilities.length > 0) {
    const startAb =
      startingAbility && def.abilities.includes(startingAbility)
        ? startingAbility
        : def.abilities[Math.floor(Math.random() * def.abilities.length)];
    abilityRanks[startAb] = 1;
  }

  const namePool =
    def.faction === 'wererats'
      ? WERERAT_NAMES
      : def.faction === 'barons_men'
      ? BARONS_MEN_NAMES
      : NECROMORTIS_NAMES;
  const rolledName = namePool[Math.floor(Math.random() * namePool.length)];
  const unit: RosterUnit = {
    id: nextUid('unit'),
    name: customName ?? (rolledName.includes(' ') ? rolledName : `${rolledName} the ${def.name}`),
    kind,
    tier: def.tier,
    level: 1,
    xp: 0,
    categories,
    stats,
    abilityRanks,
    equipment: null,
    consumable: null,
    kills: 0,
    reinforceStacksApplied: 0,
  };

  for (let lv = 0; lv < extraLevels; lv++) {
    applyAutoLevelUp(unit, difficulty);
  }
  return unit;
}

export function applyAutoLevelUp(unit: RosterUnit, difficulty = 1): void {
  const def = UNIT_DEFS[unit.kind];
  const mods = getDifficultyModifiers(difficulty);
  unit.level += 1;
  if (def.tier === 'minion') {
    const preferred: AttributeCategory[] =
      unit.kind === 'skeletal_archer' ||
      unit.kind === 'wererat_slinger' ||
      unit.kind === 'dog_rat' ||
      unit.kind === 'hound'
        ? ['perception', 'dexterity']
        : ['strength', 'dexterity'];
    for (let i = 0; i < 2; i++) {
      const cat = preferred[Math.floor(Math.random() * preferred.length)];
      unit.categories[cat] += 1;
      distributeCategoryPoint(unit.stats, cat);
    }
  } else {
    // 1 ability rank + 1 category point for that ability's category + 1 chosen/random category point
    let pool: AbilityId[] = def.abilities;
    if (mods.smartAbilityRanks && def.abilities.length > 0) {
      // Pass 1 (Breadth first): prioritize any ability still at rank 0
      const unranked = def.abilities.filter((id) => (unit.abilityRanks[id] ?? 0) === 0);
      if (unranked.length > 0) {
        pool = unranked;
      } else {
        // Pass 2 (Damage depth): prioritize damage-dealing abilities once all are >= Rank 1
        const dmgAbilities = def.abilities.filter((id) => DAMAGE_ABILITY_IDS.has(id));
        if (dmgAbilities.length > 0) {
          pool = dmgAbilities;
        }
      }
    }
    const ab = pool[Math.floor(Math.random() * pool.length)];
    unit.abilityRanks[ab] = (unit.abilityRanks[ab] ?? 0) + 1;
    const abCat = ABILITY_DEFS[ab].category;
    unit.categories[abCat] += 1;
    distributeCategoryPoint(unit.stats, abCat);

    const cats: AttributeCategory[] = ['strength', 'dexterity', 'perception', 'intelligence'];
    const bonusCat = cats[Math.floor(Math.random() * cats.length)];
    unit.categories[bonusCat] += 1;
    distributeCategoryPoint(unit.stats, bonusCat);
  }
}

export function applyPlayerLevelUp(
  unit: RosterUnit,
  chosenCategory: AttributeCategory,
  chosenAbility?: AbilityId,
  secondMinionCategory?: AttributeCategory,
): string[] {
  const needed = getXpToNextLevel(unit.level);
  if (unit.xp < needed) return [];
  unit.xp -= needed;
  unit.level += 1;
  const rolledLog: string[] = [];

  if (unit.tier === 'minion') {
    unit.categories[chosenCategory] += 1;
    const stat1 = distributeCategoryPoint(unit.stats, chosenCategory);
    rolledLog.push(`+1 ${chosenCategory.toUpperCase()} (${stat1})`);
    const cat2 = secondMinionCategory ?? chosenCategory;
    unit.categories[cat2] += 1;
    const stat2 = distributeCategoryPoint(unit.stats, cat2);
    rolledLog.push(`+1 ${cat2.toUpperCase()} (${stat2})`);
  } else {
    if (chosenAbility) {
      unit.abilityRanks[chosenAbility] = (unit.abilityRanks[chosenAbility] ?? 0) + 1;
      const abCat = ABILITY_DEFS[chosenAbility].category;
      unit.categories[abCat] += 1;
      const statA = distributeCategoryPoint(unit.stats, abCat);
      rolledLog.push(`${ABILITY_DEFS[chosenAbility].name} Rank ${unit.abilityRanks[chosenAbility]} (+1 ${statA})`);
    }
    unit.categories[chosenCategory] += 1;
    const statB = distributeCategoryPoint(unit.stats, chosenCategory);
    rolledLog.push(`+1 ${chosenCategory.toUpperCase()} (${statB})`);
  }
  return rolledLog;
}

export function applyBonelordReinforceForm(
  roster: RosterUnit[],
  totalCorpsesAcrossCampaign: number,
): void {
  for (const unit of roster) {
    if (unit.kind !== 'bonelord') continue;
    const rank = unit.abilityRanks.reinforce_form ?? 0;
    if (rank <= 0) continue;
    const req = Math.max(15, 75 - (rank - 1) * 10);
    const totalStacks = Math.floor(totalCorpsesAcrossCampaign / req);
    while (unit.reinforceStacksApplied < totalStacks) {
      unit.reinforceStacksApplied += 1;
      unit.categories.strength += 1;
      distributeCategoryPoint(unit.stats, 'strength');
    }
  }
}

/**
 * Rolls mission contract extra-loot category with scarce loot probabilities:
 * - 10% Recruit or Auxiliary (5% faction Recruit, 5% faction Auxiliary)
 * - 20% Bonus Equipment
 * - 70% Guilders Only (8-12 Guilders, no extra loot)
 */
function rollContractRewardCategory(): RewardCategory {
  const r = Math.random();
  if (r < 0.05) return 'recruit';
  if (r < 0.1) return 'auxiliary';
  if (r < 0.3) return 'equipment';
  return 'guilders';
}

export function generateContracts(missionNumber: number): MissionContract[] {
  const templates: MapTemplate[] = [
    'town_square',
    'dense_alleys',
    'narrow_core',
    'central_citadel',
    'breached_alleys',
  ];
  const types: MissionType[] = [
    'take_ground',
    'repel_foe',
    'root_out',
    'ambush',
  ];

  const allFactions: FactionId[] = ['necromortis', 'wererats', 'barons_men'];
  const rollEnemyFaction = (): FactionId =>
    allFactions[Math.floor(Math.random() * allFactions.length)];

  if (missionNumber === 10 || missionNumber === 20) {
    const enemyFaction = rollEnemyFaction();
    const bossName =
      enemyFaction === 'wererats'
        ? missionNumber === 10
          ? 'Brood-Matron Vexis'
          : 'Plague-Lord Skrith'
        : enemyFaction === 'barons_men'
        ? missionNumber === 10
          ? 'Captain Marek of the Tenth'
          : 'Sir Lothar the Turncloak'
        : missionNumber === 10
        ? 'Warden of the Ossuary'
        : 'Arch-Butcher of Trelvark';
    return [
      {
        id: nextUid('contract'),
        missionNumber,
        enemyFaction,
        rivalCellName: bossName,
        missionType: 'root_out',
        mapTemplate: missionNumber === 10 ? 'town_square' : 'central_citadel',
        rewardCategory: 'equipment',
        hasStoreAfter: Math.random() < 0.25,
        isMiniBoss: true,
        isFinalBoss: false,
      },
    ];
  }

  if (missionNumber >= 30) {
    const enemyFaction = rollEnemyFaction();
    return [
      {
        id: nextUid('contract'),
        missionNumber: 30,
        enemyFaction,
        rivalCellName:
          enemyFaction === 'wererats'
            ? "Exiled Queen's Underlord Retchmaw"
            : enemyFaction === 'barons_men'
            ? "The Turncoat Lord-Commander Aldric"
            : 'The Necromortis Underlord of Trelvark',
        missionType: 'root_out',
        mapTemplate: 'central_citadel',
        rewardCategory: 'guilders',
        hasStoreAfter: false,
        isMiniBoss: false,
        isFinalBoss: true,
      },
    ];
  }

  const usedTypes = new Set<MissionType>();
  const contracts: MissionContract[] = [];
  for (let i = 0; i < 3; i++) {
    let mt = types[Math.floor(Math.random() * types.length)];
    let tries = 0;
    while (usedTypes.has(mt) && tries < 8) {
      mt = types[Math.floor(Math.random() * types.length)];
      tries++;
    }
    usedTypes.add(mt);

    // Guarantee all 3 factions represented across the 3 contracts!
    const enemyFaction: FactionId = allFactions[i] ?? rollEnemyFaction();
    const rivalPool =
      enemyFaction === 'wererats'
        ? WERERAT_RIVAL_NAMES
        : enemyFaction === 'barons_men'
        ? BARONS_MEN_RIVAL_NAMES
        : NECROMORTIS_RIVAL_NAMES;

    contracts.push({
      id: nextUid('contract'),
      missionNumber,
      enemyFaction,
      rivalCellName: rivalPool[Math.floor(Math.random() * rivalPool.length)],
      missionType: mt,
      mapTemplate: templates[Math.floor(Math.random() * templates.length)],
      rewardCategory: rollContractRewardCategory(),
      hasStoreAfter: Math.random() < 0.25,
      isMiniBoss: false,
      isFinalBoss: false,
    });
  }
  return contracts;
}

export function generateStoreOffers(
  missionNumber: number,
  faction: FactionId = 'necromortis',
): StoreOffer[] {
  const offers: StoreOffer[] = [];
  const factionUnits = getRecruitableUnitsForFaction(faction);
  const unitPool: UnitKind[] =
    missionNumber < 4
      ? faction === 'wererats'
        ? ['giant_rat', 'wererat_slinger', 'dog_rat', 'rat_speaker', 'ratman_sneak', 'pestilent_one']
        : faction === 'barons_men'
        ? ['hired_muscle', 'pickpocket', 'hound', 'shielded_crossbowman', 'war_priest', 'greatsword']
        : ['skeleton_warrior', 'skeletal_archer', 'ghoul', 'reaver', 'necromancer', 'spirit_binder']
      : factionUnits;
  const equipPool = Object.keys(EQUIPMENT_DEFS) as EquipmentId[];
  const consPool = Object.keys(CONSUMABLE_DEFS) as ConsumableId[];
  const auxPool = getAuxiliariesForFaction(faction);

  // Guaranteed at least 2 units (GDD: always >= 1 unit, 8 items total, no rerolls)
  const guaranteedUnits = 2 + (Math.random() < 0.4 ? 1 : 0);
  for (let i = 0; i < guaranteedUnits; i++) {
    const uk = unitPool[Math.floor(Math.random() * unitPool.length)];
    const def = UNIT_DEFS[uk];
    const preview = createUnit(uk, Math.random() < 0.25 && missionNumber > 5 ? 1 : 0);
    offers.push({
      id: nextUid('offer'),
      category: 'unit',
      itemKey: uk,
      name: `${preview.name}`,
      cost: def.cost,
      description: `${def.tier.toUpperCase()} | ${getUnitMaxHp(preview)} HP | ${def.passiveSummary}`,
      purchased: false,
      previewUnit: preview,
    });
  }

  while (offers.length < 8) {
    const r = Math.random();
    if (r < 0.42) {
      const eq = equipPool[Math.floor(Math.random() * equipPool.length)];
      const def = EQUIPMENT_DEFS[eq];
      offers.push({
        id: nextUid('offer'),
        category: 'equipment',
        itemKey: eq,
        name: def.name,
        cost: def.cost,
        description: def.description,
        purchased: false,
      });
    } else if (r < 0.78) {
      const cs = consPool[Math.floor(Math.random() * consPool.length)];
      const def = CONSUMABLE_DEFS[cs];
      offers.push({
        id: nextUid('offer'),
        category: 'consumable',
        itemKey: cs,
        name: def.name,
        cost: def.cost,
        description: def.description,
        purchased: false,
      });
    } else if (auxPool.length > 0) {
      const ax = auxPool[Math.floor(Math.random() * auxPool.length)];
      const def = AUXILIARY_DEFS[ax];
      offers.push({
        id: nextUid('offer'),
        category: 'auxiliary',
        itemKey: ax,
        name: def.name,
        cost: def.cost,
        description: def.description,
        purchased: false,
      });
    } else {
      // No faction-exclusive auxiliaries for Baron's Men — offer extra shared equipment/consumable
      const eq = equipPool[Math.floor(Math.random() * equipPool.length)];
      const def = EQUIPMENT_DEFS[eq];
      offers.push({
        id: nextUid('offer'),
        category: 'equipment',
        itemKey: eq,
        name: def.name,
        cost: def.cost,
        description: def.description,
        purchased: false,
      });
    }
  }
  return offers;
}

/**
 * Generates an opposing warband following the GDD budget curve and cumulative Difficulty 1–9 table:
 * - Estimated player strength = 60 + 6*missionIndex
 * - Budget factor: 60% (M1-3) in +10% steps per 3 missions up to 140% (M27-30)
 * - +25% Mini-Boss (M10, M20, >= 1 Monster), +50% Underlord Boss (M30)
 * - Difficulty 2: +10% more enemies; Difficulty 9: +15% more enemies (+25% cumulative)
 * - Difficulty 5: +15% distributed levels on Boss missions (M10, M20, M30)
 * - Difficulty 6: Enemies prioritize Rank 1 in all abilities, then damage-dealing ranks
 */
export function generateEnemyWarband(
  contract: MissionContract,
  difficulty: number,
): {units: RosterUnit[]; auxiliaries: RosterAuxiliary[]} {
  const m = contract.missionNumber;
  const mods = getDifficultyModifiers(difficulty);
  const estPlayerStrength = 60 + 6 * m;
  const tierStep = Math.min(8, Math.floor((m - 1) / 3)); // 0..8
  let budgetPct = 0.6 + tierStep * 0.1; // 60%..140%
  const isBossMission = m === 10 || m === 20 || m === 30 || contract.isMiniBoss || contract.isFinalBoss;
  if (contract.isMiniBoss || m === 10 || m === 20) budgetPct += 0.25;
  if (contract.isFinalBoss || m === 30) budgetPct += 0.5;

  const baseTotalBudget = Math.max(32, Math.round(estPlayerStrength * budgetPct));
  const totalBudget = Math.max(32, Math.round(baseTotalBudget * mods.enemyBudgetMult));
  const baseUnitBudget = Math.round(baseTotalBudget * 0.8);
  const targetUnitBudget = Math.round(totalBudget * 0.8);

  let unitBudget = targetUnitBudget;
  let gearBudget = totalBudget - targetUnitBudget;
  const maxEnemyUnits = Math.round(10 * mods.enemyBudgetMult);

  const enemyFaction: FactionId = contract.enemyFaction ?? 'necromortis';
  const factionRecruitables = getRecruitableUnitsForFaction(enemyFaction);
  const monsterKind: UnitKind =
    enemyFaction === 'wererats'
      ? 'rat_swarm'
      : enemyFaction === 'barons_men'
      ? 'knight'
      : 'abomination';
  const minionKinds: UnitKind[] =
    enemyFaction === 'wererats'
      ? ['dog_rat', 'giant_rat', 'wererat_slinger']
      : enemyFaction === 'barons_men'
      ? ['hired_muscle', 'hound', 'pickpocket']
      : ['ghoul', 'skeleton_warrior', 'skeletal_archer'];
  const coreKinds: UnitKind[] =
    enemyFaction === 'wererats'
      ? ['rat_guard', 'pestilent_one', 'rat_speaker', 'ratman_sneak']
      : enemyFaction === 'barons_men'
      ? ['shielded_crossbowman', 'commander', 'greatsword', 'war_priest']
      : ['reaver', 'bonelord', 'necromancer', 'spirit_binder'];
  const cheapestMinion: UnitKind =
    enemyFaction === 'wererats'
      ? 'giant_rat'
      : enemyFaction === 'barons_men'
      ? 'hired_muscle'
      : 'skeleton_warrior';
  const cheapestCost = UNIT_DEFS[cheapestMinion].cost;

  const units: RosterUnit[] = [];
  const auxiliaries: RosterAuxiliary[] = [];

  // Boss guarantee (starting extra levels respect Difficulty 6 ability prioritization)
  if (contract.isFinalBoss || m === 30) {
    const baseFinalBossExtra = 4;
    const boss = createUnit(
      monsterKind,
      mods.bossLevelMult > 1 ? Math.ceil(baseFinalBossExtra * mods.bossLevelMult) : baseFinalBossExtra,
      enemyFaction === 'wererats'
        ? 'Underlord Retchmaw'
        : enemyFaction === 'barons_men'
        ? 'Lord-Commander Aldric'
        : 'Underlord Malgath',
      undefined,
      difficulty,
    );
    units.push(boss);
    unitBudget = Math.max(20, unitBudget - UNIT_DEFS[monsterKind].cost);
  } else if (contract.isMiniBoss || m === 10 || m === 20) {
    const baseMiniExtra = 2;
    const mini = createUnit(
      monsterKind,
      mods.bossLevelMult > 1 ? Math.ceil(baseMiniExtra * mods.bossLevelMult) : baseMiniExtra,
      `${contract.rivalCellName}`,
      undefined,
      difficulty,
    );
    units.push(mini);
    unitBudget = Math.max(15, unitBudget - UNIT_DEFS[monsterKind].cost);
  }

  // 80% mixed roster, 20% themed
  const isThemed = Math.random() < 0.2 && !contract.isFinalBoss;
  const themeType = isThemed
    ? (['minion', 'core', 'monster'] as UnitTier[])[Math.floor(Math.random() * 3)]
    : null;

  let safety = 0;
  while (unitBudget >= cheapestCost && units.length < maxEnemyUnits && safety < 50) {
    safety++;
    let chosenKind: UnitKind;
    if (themeType === 'minion') {
      chosenKind = minionKinds[Math.floor(Math.random() * minionKinds.length)];
    } else if (themeType === 'core' && unitBudget >= 29) {
      chosenKind = coreKinds[Math.floor(Math.random() * coreKinds.length)];
    } else if (themeType === 'monster' && unitBudget >= 60) {
      chosenKind = monsterKind;
    } else {
      const candidates = factionRecruitables.filter(
        (k) => UNIT_DEFS[k].cost <= unitBudget && (k !== monsterKind || m >= 6),
      );
      if (candidates.length === 0) break;
      chosenKind = candidates[Math.floor(Math.random() * candidates.length)];
    }

    const cost = UNIT_DEFS[chosenKind].cost;
    if (cost > unitBudget) {
      if (unitBudget >= cheapestCost) {
        chosenKind = cheapestMinion;
      } else {
        break;
      }
    }
    units.push(createUnit(chosenKind, 0, undefined, undefined, difficulty));
    unitBudget -= UNIT_DEFS[chosenKind].cost;
  }

  if (units.length === 0) {
    units.push(createUnit(minionKinds[0], 0, undefined, undefined, difficulty));
    units.push(createUnit(minionKinds[1], 0, undefined, undefined, difficulty));
  }

  // Ensure Difficulty 2 (+10%) and Difficulty 9 (+25%) genuinely scale enemy unit count/force
  // upward even on small early missions where discrete unit costs might otherwise round away the bonus.
  if (mods.enemyBudgetMult > 1 && units.length < maxEnemyUnits) {
    const totalSpent = units.reduce((s, u) => s + UNIT_DEFS[u.kind].cost, 0);
    const achievedBonus = Math.max(0, totalSpent - baseUnitBudget);
    const expectedBonus = Math.max(1, baseUnitBudget * mods.enemyBudgetMult - baseUnitBudget);
    if (achievedBonus < expectedBonus * 0.75) {
      const neededExtra = Math.min(
        maxEnemyUnits - units.length,
        Math.max(1, Math.ceil((expectedBonus - achievedBonus) / cheapestCost)),
      );
      for (let ex = 0; ex < neededExtra; ex++) {
        const pickKind = minionKinds[Math.floor(Math.random() * minionKinds.length)];
        units.push(createUnit(pickKind, 0, undefined, undefined, difficulty));
      }
    }
  }

  // Distribute enemy levels from 0 (M1) to 40 (M30); Difficulty 5 adds +15% on Boss missions (M10, M20, M30).
  const baseTotalLevels = Math.round(((m - 1) / 29) * 40);
  const totalLevels = isBossMission
    ? Math.ceil(baseTotalLevels * mods.bossLevelMult)
    : baseTotalLevels;
  for (let i = 0; i < totalLevels; i++) {
    const target = units[Math.floor(Math.random() * units.length)];
    applyAutoLevelUp(target, difficulty);
  }

  // Spend gear budget on equipment, consumables, or a faction auxiliary
  const equipIds = Object.keys(EQUIPMENT_DEFS) as EquipmentId[];
  const consIds = Object.keys(CONSUMABLE_DEFS) as ConsumableId[];
  const auxKinds = getAuxiliariesForFaction(enemyFaction);

  const affordableAux = auxKinds.filter((ak) => AUXILIARY_DEFS[ak].cost <= gearBudget);
  if (affordableAux.length > 0 && m >= 3 && Math.random() < 0.45) {
    const ak = affordableAux[Math.floor(Math.random() * affordableAux.length)];
    auxiliaries.push({id: nextUid('eaux'), kind: ak, broken: false});
    gearBudget -= AUXILIARY_DEFS[ak].cost;
  }

  for (const u of units) {
    // Strictly respect canUseGear (Dog Rat, Giant Rat, Rat Swarm cannot use equipment or consumables!)
    if (!UNIT_DEFS[u.kind].canUseGear) continue;
    if (gearBudget >= 4 && !u.equipment && Math.random() < 0.65) {
      const affordable = equipIds.filter((e) => EQUIPMENT_DEFS[e].cost <= gearBudget);
      if (affordable.length > 0) {
        const pick = affordable[Math.floor(Math.random() * affordable.length)];
        u.equipment = pick;
        gearBudget -= EQUIPMENT_DEFS[pick].cost;
      }
    }
    if (gearBudget >= 2 && !u.consumable && Math.random() < 0.45) {
      const affordable = consIds.filter((c) => CONSUMABLE_DEFS[c].cost <= gearBudget);
      if (affordable.length > 0) {
        const pick = affordable[Math.floor(Math.random() * affordable.length)];
        u.consumable = pick;
        gearBudget -= CONSUMABLE_DEFS[pick].cost;
      }
    }
  }

  return {units, auxiliaries};
}

export function createNewCampaign(
  difficulty: number,
  highestUnlockedDifficulty: number,
  startMission = 1,
  startScore = 0,
  faction: FactionId = 'necromortis',
): CampaignState {
  const m = Math.max(1, Math.min(30, startMission));
  return {
    faction,
    difficulty: Math.max(1, Math.min(9, difficulty)),
    highestUnlockedDifficulty: Math.max(1, Math.min(9, highestUnlockedDifficulty)),
    missionIndex: m,
    guilders: getConfig('startingGuilders'),
    totalCorpsesAcrossCampaign: 0,
    roster: [],
    auxiliaries: [],
    equipmentStash: [],
    consumableStash: [],
    availableContracts: generateContracts(m),
    storeOffers: generateStoreOffers(m, faction),
    storeOpen: false,
    missionsWon: m - 1,
    totalKills: 0,
    score: startScore,
  };
}

export function cloneRosterUnit(unit: RosterUnit): RosterUnit {
  return {
    ...unit,
    categories: {...unit.categories},
    stats: {...unit.stats},
    abilityRanks: {...unit.abilityRanks},
  };
}

/**
 * Helper to draft a balanced starting warband reading all costs directly from UNIT_DEFS/EQUIPMENT_DEFS/CONSUMABLE_DEFS:
 * - Necromortis: Reaver + Ghoul + Skeletal Archer + Skeleton Warrior + Health Potion
 * - Wererats: Rat Guard + Dog Rat + Wererat Slinger + Giant Rat
 * - Baron's Men: Shielded Crossbowman + Hound + Pickpocket + Hired Muscle
 */
export function buildRecommendedStartingForce(
  budget: number,
  faction: FactionId = 'necromortis',
): {
  roster: RosterUnit[];
  equipmentStash: EquipmentId[];
  consumableStash: ConsumableId[];
  remainingGuilders: number;
} {
  let rem = budget;
  const roster: RosterUnit[] = [];
  const equipmentStash: EquipmentId[] = [];
  const consumableStash: ConsumableId[] = [];

  const tryDraftUnit = (
    kind: UnitKind,
    customName?: string,
    startingAbility?: AbilityId,
  ): boolean => {
    const cost = UNIT_DEFS[kind].cost;
    if (rem < cost) return false;
    roster.push(createUnit(kind, 0, customName, startingAbility));
    rem -= cost;
    return true;
  };

  if (faction === 'barons_men') {
    tryDraftUnit('shielded_crossbowman', 'Aldric the Crossbowman', 'overwatch');
    tryDraftUnit('hound', 'Bran the Hound');
    tryDraftUnit('pickpocket', 'Nolan the Pickpocket');
    tryDraftUnit('hired_muscle', 'Marek the Muscle');
    return {roster, equipmentStash, consumableStash, remainingGuilders: rem};
  }

  if (faction === 'wererats') {
    tryDraftUnit('rat_guard', 'Gnaw the Rat Guard', 'intercept_blow');
    tryDraftUnit('dog_rat', 'Snarl the Dog Rat');
    tryDraftUnit('wererat_slinger', 'Skritch the Slinger');
    while (tryDraftUnit('giant_rat')) {
      // fill remaining budget with Giant Rats
    }
    const potCost = CONSUMABLE_DEFS.health_potion.cost;
    if (rem >= potCost && roster[0] && UNIT_DEFS[roster[0].kind].canUseGear && !roster[0].consumable) {
      roster[0].consumable = 'health_potion';
      rem -= potCost;
    }
    return {roster, equipmentStash, consumableStash, remainingGuilders: rem};
  }

  tryDraftUnit('reaver', 'Varek the Reaver');
  tryDraftUnit('ghoul', 'Garrick the Ghoul');
  tryDraftUnit('skeletal_archer', 'Sable the Archer');
  while (tryDraftUnit('skeleton_warrior')) {
    // fill remaining budget with Skeleton Warriors
  }
  const cuirassCost = EQUIPMENT_DEFS.cuirass.cost;
  if (rem >= cuirassCost && roster[0] && UNIT_DEFS[roster[0].kind].canUseGear) {
    roster[0].equipment = 'cuirass';
    rem -= cuirassCost;
  }
  const potCost = CONSUMABLE_DEFS.health_potion.cost;
  if (rem >= potCost && roster[0] && UNIT_DEFS[roster[0].kind].canUseGear && !roster[0].consumable) {
    roster[0].consumable = 'health_potion';
    rem -= potCost;
  }
  return {roster, equipmentStash, consumableStash, remainingGuilders: rem};
}

const SAVE_STORAGE_KEY = 'scum_and_sovereignty_campaign_v1';
const META_STORAGE_KEY = 'scum_and_sovereignty_meta_v1';

export function saveCampaignToStorage(campaign: CampaignState): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(campaign));
    localStorage.setItem(
      META_STORAGE_KEY,
      JSON.stringify({highestUnlockedDifficulty: campaign.highestUnlockedDifficulty}),
    );
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export function loadCampaignFromStorage(): CampaignState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (!parsed || !Array.isArray(parsed.roster)) return null;
    if (!parsed.faction) {
      parsed.faction = 'necromortis';
    }
    parsed.roster = parsed.roster.map((u) => ({
      ...u,
      stats: {
        ...createEmptyStats(),
        ...(u.stats ?? {}),
        knockback: Number.isFinite(u?.stats?.knockback) ? u.stats.knockback : 0,
      },
    }));
    if (Array.isArray(parsed.availableContracts)) {
      parsed.availableContracts = parsed.availableContracts.map((c) => ({
        ...c,
        enemyFaction: c.enemyFaction ?? 'necromortis',
      }));
    }
    if (Array.isArray(parsed.storeOffers)) {
      parsed.storeOffers = parsed.storeOffers.map((offer) => {
        if (offer.category === 'unit') {
          const uk = offer.itemKey as UnitKind;
          const liveCost = UNIT_DEFS[uk]?.cost ?? offer.cost;
          const previewUnit = offer.previewUnit ?? createUnit(uk, 0);
          return {...offer, cost: liveCost, previewUnit};
        }
        return offer;
      });
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedCampaign(): void {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadHighestUnlockedDifficulty(): number {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = JSON.parse(raw) as {highestUnlockedDifficulty?: number};
    return Math.max(1, Math.min(9, parsed.highestUnlockedDifficulty ?? 1));
  } catch {
    return 1;
  }
}
