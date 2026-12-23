export type FactionId = 'necromortis' | 'wererats' | 'barons_men';

export type UnitTier = 'minion' | 'core' | 'monster';

export type UnitKind =
  // Necromortis
  | 'ghoul'
  | 'skeleton_warrior'
  | 'skeletal_archer'
  | 'zombie'
  | 'reaver'
  | 'bonelord'
  | 'necromancer'
  | 'spirit_binder'
  | 'spectre'
  | 'abomination'
  // Wererats
  | 'dog_rat'
  | 'giant_rat'
  | 'wererat_slinger'
  | 'rat_guard'
  | 'pestilent_one'
  | 'rat_speaker'
  | 'ratman_sneak'
  | 'rat_swarm'
  // The Baron's Men
  | 'hired_muscle'
  | 'hound'
  | 'pickpocket'
  | 'shielded_crossbowman'
  | 'commander'
  | 'greatsword'
  | 'war_priest'
  | 'knight';

export type AuxiliaryKind =
  // Necromortis
  | 'corpse_cart'
  | 'death_idol'
  | 'rite_twilight'
  | 'phylactery'
  // Wererats
  | 'rat_warren'
  | 'makeshift_barricade'
  | 'filth_pool'
  // The Baron's Men
  | 'holy_symbol'
  | 'armor_cart'
  | 'ballista';

export type EquipmentId =
  | 'cuirass'
  | 'throwing_knives'
  | 'enchanted_cowl'
  | 'arcane_staff'
  | 'eye_glass';

export type ConsumableId =
  | 'health_potion'
  | 'mana_potion'
  | 'quickness_potion';

export type AttributeCategory =
  | 'strength'
  | 'dexterity'
  | 'perception'
  | 'intelligence';

export type AbilityId =
  // Reaver
  | 'profane_thrust'
  | 'conjure_mist'
  | 'spirit_gate'
  | 'spectral_eyes'
  // Bonelord
  | 'harvest_bone'
  | 'reinforce_form'
  | 'blood_for_mortar'
  | 'marrow_cleave'
  // Necromancer
  | 'raise_dead'
  | 'mortal_coil'
  | 'life_bane'
  | 'deaths_grasp'
  // Spirit Binder
  | 'subdue_spectre'
  | 'siphon_soul'
  | 'imbue_icy_grasp'
  | 'phylactery'
  // Spectre
  | 'wail'
  // Abomination
  | 'unholy_strength'
  | 'sickening_aroma'
  | 'grapple'
  // Rat Guard
  | 'intercept_blow'
  | 'death_eater'
  | 'enrage'
  | 'repel'
  // Pestilent One
  | 'plague'
  | 'vile_bite'
  | 'explode_corpse'
  | 'defile'
  // Rat Speaker
  | 'call_lesser_kin'
  | 'ignite_frenzy'
  | 'command_rat'
  | 'swap'
  // Ratman Sneak
  | 'infected_blade'
  | 'pounce'
  | 'conceal_form'
  | 'rodent_reflexes'
  // Rat Swarm
  | 'wave'
  | 'feed_them'
  | 'constant_gnawing'
  // Shielded Crossbowman
  | 'mark_target'
  | 'overwatch'
  | 'hamstring'
  | 'shield_self'
  // Commander
  | 'rally'
  | 'inspire'
  | 'save_your_skin'
  | 'endure'
  // Greatsword
  | 'cleave'
  | 'thrust'
  | 'lust_for_war'
  | 'rearm'
  // War Priest
  | 'heal'
  | 'consecrate_ground'
  | 'retribution'
  | 'divine_protection'
  // Knight
  | 'couch_lance'
  | 'resolve_of_the_deserter'
  | 'charge';

export interface RolledStats {
  // Strength children
  damage: number;       // +0.5 melee dmg/pt
  knockback: number;    // +10%/pt
  meleeSkill: number;   // +5% melee hit/pt
  hpBonus: number;      // +2 HP/pt
  // Dexterity children
  speed: number;        // +0.1 spaces/AP & +1 disengage/pt
  apBonus: number;      // +0.2 AP/turn banked
  meleeDef: number;     // -3% enemy melee hit/pt
  rangedDef: number;    // -3% enemy ranged hit/pt
  initiative: number;   // +1 init/pt
  // Perception children
  rangedSkill: number;  // +5% ranged hit/pt
  vision: number;       // +0.5 vision/pt
  critChance: number;   // +5% crit/pt
  critMod: number;      // +10% crit dmg/pt
  // Intelligence children
  power: number;        // +5% cast/pt
  manaBonus: number;    // +1 mana/pt
  resistance: number;   // +10% chance to resist magical effects/pt
  potency: number;      // +10% chance to overcome magic resistance/pt
}

export interface RosterUnit {
  id: string;
  name: string;
  kind: UnitKind;
  tier: UnitTier;
  level: number;
  xp: number;
  categories: Record<AttributeCategory, number>;
  stats: RolledStats;
  abilityRanks: Partial<Record<AbilityId, number>>;
  equipment: EquipmentId | null;
  consumable: ConsumableId | null;
  kills: number;
  reinforceStacksApplied: number; // Bonelord retroactive corpse stacks
  summoned?: boolean;
}

export interface RosterAuxiliary {
  id: string;
  kind: AuxiliaryKind;
  broken: boolean;
}

export type MissionType =
  | 'take_ground'
  | 'break_through'
  | 'repel_foe'
  | 'root_out'
  | 'ambush';

export type MapTemplate =
  | 'town_square'
  | 'dense_alleys'
  | 'narrow_core'
  | 'central_citadel'
  | 'breached_alleys';

export type WeatherType = 'none' | 'rain' | 'mist' | 'snow';

export type RewardCategory =
  | 'guilders'
  | 'equipment'
  | 'consumables'
  | 'recruit'
  | 'auxiliary';

export interface MissionContract {
  id: string;
  missionNumber: number;
  enemyFaction: FactionId;
  rivalCellName: string;
  missionType: MissionType;
  mapTemplate: MapTemplate;
  rewardCategory: RewardCategory;
  hasStoreAfter: boolean;
  isMiniBoss: boolean;
  isFinalBoss: boolean;
}

export interface StoreOffer {
  id: string;
  category: 'unit' | 'equipment' | 'consumable' | 'auxiliary';
  itemKey: UnitKind | EquipmentId | ConsumableId | AuxiliaryKind;
  name: string;
  cost: number;
  description: string;
  purchased: boolean;
  previewUnit?: RosterUnit;
}

export interface CampaignState {
  faction: FactionId;
  difficulty: number; // 1..9
  highestUnlockedDifficulty: number; // 1..9
  missionIndex: number; // 1..30
  guilders: number;
  totalCorpsesAcrossCampaign: number;
  roster: RosterUnit[];
  auxiliaries: RosterAuxiliary[];
  equipmentStash: EquipmentId[];
  consumableStash: ConsumableId[];
  availableContracts: MissionContract[];
  storeOffers: StoreOffer[];
  storeOpen: boolean;
  missionsWon: number;
  totalKills: number;
  score: number;
}

export type CampaignScreen =
  | 'RECRUIT'
  | 'HUB'
  | 'BATTLE'
  | 'AFTERMATH';

export type PropKind =
  | 'building'
  | 'low_wall'
  | 'crates'
  | 'crate'
  | 'railing'
  | 'statue'
  | 'lantern'
  | 'sewer_grate';

export type BuildingVariant = 'guildhall' | 'alt_guildhall';

export interface MapProp {
  id: string;
  kind: PropKind;
  sx: number; // top-left sub-square x (0..map.subWidth-sw)
  sy: number; // top-left sub-square y (0..map.subHeight-sh)
  sw: number; // footprint width in sub-squares (default 2 = 4 sub-squares)
  sh: number; // footprint height in sub-squares (default 2 = 4 sub-squares)
  coverValue: number; // 0..50
  blocksMove: boolean;
  blocksLOS: boolean;
  flipped?: boolean;
  buildingVariant?: BuildingVariant;
}

export type OuterPropKind =
  | 'building'
  | 'low_wall'
  | 'crates'
  | 'crate'
  | 'railing'
  | 'lantern';

export interface OuterCityTile {
  mx: number;
  my: number;
  chebDist: number;
  fadeAlpha: number;
  isRimStreet: boolean;
  darkTone: boolean;
}

export interface OuterCityProp {
  kind: OuterPropKind;
  mx: number;
  my: number;
  flipped: boolean;
  buildingVariant?: BuildingVariant;
  fadeAlpha: number;
  chebDist: number;
  isFront: boolean;
}

export interface OuterCityData {
  pad: number;
  tiles: OuterCityTile[];       // Pre-sorted by mx + my for painter's order
  backProps: OuterCityProp[];   // Drawn strictly behind playable arena
  frontProps: OuterCityProp[];  // Low-profile near front edge, drawn after playable arena
}

export interface CorpseMarker {
  id: string;
  sx: number; // top-left sub-square x
  sy: number; // top-left sub-square y
  sw: number; // 2
  sh: number; // 2
}

export interface MistCloud {
  id: string;
  sx: number; // top-left sub-square x
  sy: number; // top-left sub-square y
  sw: number; // 2
  sh: number; // 2
  casterId: string;
  turnsRemaining: number;
}

export interface DiseaseCloud {
  id: string;
  sx: number; // top-left sub-square x
  sy: number; // top-left sub-square y
  sw: number; // 2
  sh: number; // 2
  casterId: string;
  casterTeam: 'player' | 'enemy';
  turnsRemaining: number;
}

export interface ConsecratedZone {
  id: string;
  sx: number; // top-left sub-square x
  sy: number; // top-left sub-square y
  sw: number; // 4 sub-squares (2 macro tiles)
  sh: number; // 4 sub-squares (2 macro tiles)
  casterId: string;
  casterTeam: 'player' | 'enemy';
  turnsRemaining: number;
}

export interface BattleUnit {
  id: string;
  rosterId: string | null;
  controllerId?: string;
  name: string;
  kind: UnitKind;
  tier: UnitTier;
  team: 'player' | 'enemy';
  sx: number; // top-left sub-square x (0..map.subWidth-2), occupies [sx..sx+1] x [sy..sy+1]
  sy: number; // top-left sub-square y (0..map.subHeight-2)
  sw: number; // 2 sub-squares (2x2 = 4 sub-squares)
  sh: number; // 2 sub-squares
  renderSx: number; // smooth interpolated sub-square coord for tile sliding
  renderSy: number;
  facing: 'right' | 'left';
  level: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  armor: number;
  ap: number;
  apBank: number;
  moveApSpentThisTurn: number;
  moveSubUsedThisTurn: number;
  disengagedFromIds: string[]; // Enemy unit IDs covered by current disengage grace window
  disengageGraceSubRemaining: number; // Remaining sub-squares of disengage-check immunity (0..8)
  initiativeRoll: number;
  hasActedThisRound: boolean;
  hasDelayedThisRound: boolean;
  deferredTurnState: {
    ap: number;
    moveApSpentThisTurn: number;
    moveSubUsedThisTurn: number;
    disengagedFromIds: string[];
    disengageGraceSubRemaining: number;
  } | null;
  stats: RolledStats;
  abilityRanks: Partial<Record<AbilityId, number>>;
  cooldowns: Partial<Record<AbilityId, number>>;
  equipment: EquipmentId | null;
  consumable: ConsumableId | null;
  throwingKnivesAmmo: number;
  // Status effects
  paralyzedApDrain: number;
  enragedTurns: number; // Mortal Coil (+1 AP / +2 dmg)
  lifeBaneTurns: number;
  lifeBaneDie: number; // 3 + rank
  deathsGraspTurns: number;
  deathsGraspPenalty: number; // 2 + rank
  sickenedTurns: number; // Sickening Aroma (-2 dmg, -2 melee skill)
  // Wererat status effects & buffs
  guardingAllyId: string | null; // Rat Guard Intercept Blow
  ratEnrageStacks: number[]; // Remaining turns per stacking Enrage (+2 dmg, +2 melee skill each)
  plaguedTurns: number; // -2 to all STR and DEX stats; spreads within 1 space each turn
  diseasedTurns: number; // -1 to all DEX stats (Filth Pool)
  sewerRotTurns: number; // Vile Bite / Infected Blade DoT
  sewerRotDie: number; // 1 = flat 1, 2 = 1d2, 3 = 1d3, etc.
  frenzyActive: boolean; // Ignite Frenzy (+10% melee hit until end of next turn)
  concealedTurns: number; // Conceal Form
  concealedBonusPct: number; // +10% (+5%/rank) ranged defense
  feedBonusDmg: number; // Rat Swarm Feed Them! permanent battle dmg bonus
  regenTurns: number; // Rat Swarm Feed Them! 1 HP/turn regen
  // Spirit Binder & Spectre status effects / links
  ownerUnitId: string | null; // Spectre -> owning Spirit Binder ID
  boundSpectreId: string | null; // Spirit Binder -> active living Spectre ID
  boundPhylacteryId: string | null; // Spirit Binder -> active living Phylactery Aux ID
  subdueSpectreRank: number; // Stored on Spectre at summon time for Wail -5%*rank hit penalty
  siphonSoulTurns: number; // Debuff: -1 to ALL Intelligence stats (power, mana, resistance, potency)
  siphonSoulSourceUnitId: string | null; // Spirit Binder who inflicted Siphon Soul
  siphonedPotencyBonus: number; // Stackable +1 Potency for rest of battle on Soul Harvest
  icyGraspTurns: number; // Buff on Spectre: +10% hit, -2 AP on hit, +rank dmg
  icyGraspBonusDmg: number; // +1 bonus damage per hit per Imbue Icy Grasp rank
  wailTurns: number; // Debuff: -5% * Subdue Spectre rank hit chance
  wailHitPenaltyPct: number; // Stored exact hit penalty % from Wail
  // The Baron's Men status effects & tracking
  markedTurns: number; // Mark Target debuff duration
  markedBonusPct: number; // +5% * rank attacker hit chance
  overwatchActive: boolean; // Shielded Crossbowman Overwatch ready
  overwatchRank: number; // Bonus damage = +overwatchRank
  overwatchTriggeredThisCycle: boolean; // Reset CD to 0 at next turn start if false
  hamstringTurns: number; // Hamstring debuff duration
  hamstringPenalty: number; // -2 - (rank - 1) Speed
  shieldSelfTurns: number; // Shield Self buff duration
  shieldSelfRangedDefBonus: number; // +3 + (rank - 1) Ranged Defense
  shieldSelfVisionBonus: number; // +1 * rank Vision spaces
  rallyActive: boolean; // Cannot drop below 1 HP until start of next turn
  rallyCritTurns: number; // +5% * rank Crit Chance duration
  rallyCritBonusPct: number; // +5% * rank Crit Chance
  inspireHitBonusPct: number; // +10% (or +20% on kill) hit chance until end of next turn
  saveYourSkinActive: boolean; // Auto-succeed next disengage check (0 AP penalty)
  endureArmorCooldown: number; // Commander Endure +1 Armor proc 2-turn cooldown
  endureInitStacks: number[]; // Remaining turns per +1 Initiative stack
  lustForWarDmgBonus: number; // Greatsword cumulative bonus damage for rest of mission
  retributionStacks: number; // War Priest +5% hit & +1 dmg stacks consumed on next attack
  couchLanceActive: boolean; // Knight +2 (+1/rank above 1) dmg for rest of turn
  straightLineDirX: number; // Knight consecutive straight-line sub-square direction X
  straightLineDirY: number; // Knight consecutive straight-line sub-square direction Y
  straightLineSteps: number; // Knight consecutive straight-line sub-squares moved this turn
  resolveDefTurns: number; // Resolve of the Deserter melee/ranged defense duration
  resolveDefBonusPct: number; // +5% * rank melee & ranged defense
  pullingAuxId: string | null;
  knockbackToggle: boolean;
  alive: boolean;
  fled: boolean;
  killsThisBattle: number;
  personalKillXp: number;
  killedByAux?: boolean;
  summoned?: boolean;
  isBoss?: boolean;
  lungeX: number; // in sub-square units
  lungeY: number; // in sub-square units
  lungeTimer: number;
  hitFlashTimer: number;
}

export interface BattleAuxiliary {
  id: string;
  rosterAuxId: string | null;
  controllerId?: string;
  kind: AuxiliaryKind;
  team: 'player' | 'enemy';
  sx: number; // top-left sub-square x
  sy: number; // top-left sub-square y
  sw: number; // 2 (4 sub-squares) or 4 (8 sub-squares for Makeshift Barricade)
  sh: number; // 2
  renderSx: number;
  renderSy: number;
  facing: 'right' | 'left';
  hp: number;
  maxHp: number;
  alive: boolean;
  turnCounter: number;
  cooldownRemaining: number; // Turns remaining until next trigger (0 = ready)
  ownerUnitId?: string | null; // Linked Spirit Binder for spawned Phylactery
  spawnedByAbility?: boolean; // Not owned/repaired in Hub
}

export interface SubRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface TacticalMap {
  width: number; // 18..20 macro character spaces (avg 19)
  height: number; // 18..20 macro character spaces (avg 19)
  subWidth: number; // 36..40 sub-squares (avg 38)
  subHeight: number; // 36..40 sub-squares (avg 38)
  elevations: number[][]; // macro height x width values 0..3
  stairs: boolean[][]; // macro height x width walkable ramp connecting elevations
  puddles: boolean[][]; // ambient shimmering puddles on macro floor tiles
  // Fast flat sub-grid typed arrays (length = subWidth * subHeight)
  subElevations: Uint8Array;
  subStairs: Uint8Array;
  subBlockMove: Uint8Array;
  subBlockLOS: Uint8Array;
  subCover: Uint8Array;
  subDeployPlayer: Uint8Array; // 1 for every sub-square inside player's valid deployment zone
  subObjective: Uint8Array; // 1 for every sub-square inside objective zone
  props: MapProp[];
  corpses: CorpseMarker[];
  mists: MistCloud[];
  diseaseClouds: DiseaseCloud[];
  consecratedZones: ConsecratedZone[];
  // Macro-aligned default spawn anchors (in sub-square coords, sw=2, sh=2)
  playerDeployZones: Array<{sx: number; sy: number}>;
  enemyDeployZones: Array<{sx: number; sy: number}>;
  objectiveZones: Array<{sx: number; sy: number}>; // macro-aligned 2x2 sub-square blocks
  template: MapTemplate;
  missionType: MissionType;
  weather: WeatherType;
  outerCity?: OuterCityData;
}

export type SelectedActionMode =
  | 'move'
  | 'attack'
  | 'ranged'
  | 'throwing_knives'
  | 'consumable'
  | 'pull_aux'
  | AbilityId;

export interface FloatingTextVfx {
  id: string;
  sx: number; // center sub-square x (float ok)
  sy: number; // center sub-square y (float ok)
  elev: number;
  text: string;
  color: string;
  age: number;
  duration: number;
  scale?: number;
}

export interface ProjectileVfx {
  id: string;
  fromSx: number;
  fromSy: number;
  fromElev: number;
  toSx: number;
  toSy: number;
  toElev: number;
  color: string;
  kind: 'arrow' | 'knife' | 'bolt' | 'iron_bolt' | 'grapple' | 'slash' | 'sling';
  age: number;
  duration: number;
}

export interface BurstVfx {
  id: string;
  sx: number;
  sy: number;
  elev: number;
  color: string;
  kind: 'dust' | 'blood' | 'arcane' | 'bone' | 'mist' | 'ring' | 'toxic';
  age: number;
  duration: number;
  radius: number;
}

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  kind: 'fog' | 'ash' | 'sewer';
  phase: number;
}

export interface CombatPreview {
  kind: 'melee' | 'ranged' | 'spell' | 'move';
  chance: number;
  coverPct: number;
  breakdown: string[];
  hasLOS: boolean;
  disengageRisk?: boolean;
  engagesVisibleEnemy?: boolean;
  engagedEnemyCount?: number;
  apCost: number;
  subSteps?: number;
  damageRange?: string;
  targetSx: number; // top-left anchor of target footprint (or destination 2x2 anchor)
  targetSy: number;
  targetSw: number;
  targetSh: number;
  interveningCoverProps: Array<{sx: number; sy: number; sw: number; sh: number; cover: number}>;
}

export interface AftermathReport {
  outcome: 'victory' | 'failed' | 'retreat' | 'defeat';
  failureReason?: string;
  missionNumber: number;
  missionType: MissionType;
  enemyFaction: FactionId;
  rivalCellName: string;
  guildersEarned: number;
  bonusLootText: string | null;
  xpPerSurvivor: number;
  killXpMap: Record<string, number>;
  survivors: string[];
  fallenNames: string[];
  survivorEntries?: Array<{name: string; kind: UnitKind}>;
  fallenEntries?: Array<{name: string; kind: UnitKind}>;
  corpsesLeft: number;
  scoreEarned: number;
  unlockedDifficulty?: number;
  campaignComplete?: boolean;
}

export type BattlePhase = 'deployment' | 'combat';

export interface DeploySelection {
  type: 'unit' | 'aux';
  id: string;
}

export interface ReachableSubGrid {
  subWidth: number;
  subHeight: number;
  originSx: number;
  originSy: number;
  subSquaresPerAp: number;
  moveApSpentBefore: number;
  moveSubUsedBefore: number;
  availableAp: number;
  disengageRisk: boolean;
  dist: Int16Array; // -1 = unreachable, >= 0 = sub-square step count from origin
  parent: Int32Array; // flat index of previous anchor, -1 for origin
  coveredMask: Uint8Array; // 1 for every sub-square covered by ANY reachable 2x2 footprint
  reachableList: Int32Array; // compact list of all reachable anchor indices (dist > 0)
  reachableCount: number;
}

export interface HoveredSubCursor {
  sx: number; // exact hovered sub-square x (0..subWidth-1)
  sy: number; // exact hovered sub-square y (0..subHeight-1)
  subXFloat: number; // continuous sub-square x for intuitive 2x2 centering
  subYFloat: number;
}

export interface BattleState {
  phase: BattlePhase;
  difficulty: number; // 1..9 active campaign difficulty for cumulative modifiers
  focusTargetId: string | null; // Difficulty 7+ coordinated enemy focus-fire target
  selectedDeployEntity: DeploySelection | null;
  contract: MissionContract;
  map: TacticalMap;
  weather: WeatherType;
  units: BattleUnit[];
  auxiliaries: BattleAuxiliary[];
  turnOrder: string[]; // unit IDs
  activeUnitIndex: number;
  round: number;
  selectedAction: SelectedActionMode;
  hoveredSub: HoveredSubCursor | null;
  inspectedUnitId: string | null;
  combatLog: string[];
  reachable: ReachableSubGrid | null;
  visibleSubs: Uint8Array; // Combined player-squad LOS at sub-square precision (subWidth * subHeight)
  exploredSubs: Uint8Array; // Fog of War memory at sub-square precision
  visibleMacro: Uint8Array; // 0 = hidden, 1 = partial, 2 = fully visible per macro tile
  exploredMacro: Uint8Array; // 0 = unexplored, 1 = partial, 2 = fully explored per macro tile
  visibleEnemyIds: Set<string>; // Enemy BattleUnit IDs currently in player LOS
  visibleEnemyAuxIds: Set<string>; // Enemy BattleAuxiliary IDs currently in player LOS
  scentDetectedBlips: Array<{sx: number; sy: number; sw: number; sh: number}>; // Dog Rat Scent '?' blips
  lastKnownPlayerPositions: Record<string, {sx: number; sy: number}>; // Enemy AI memory
  aiActionTimer: number;
  hitStopTimer: number;
  cameraShake: number;
  floatingTexts: FloatingTextVfx[];
  projectiles: ProjectileVfx[];
  bursts: BurstVfx[];
  bannerText: string | null;
  bannerTimer: number;
  delayPickerOpen: boolean;
  pendingBattleEnd: boolean;
  pendingBattleEndTimer: number;
  pendingOutcome: 'victory' | 'failed' | 'retreat' | 'defeat' | null;
  pendingFailureReason?: string;
  ended: boolean;
  result: AftermathReport | null;
}
