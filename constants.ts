import {SpriteConfig} from './utils/helper';

/**
 * Thematic visual palette and typography for Scum & Sovereignty.
 * Grounded in Trelvark's desaturated slate gothic urban stone contrasted against
 * spectral teal player Necromortis and crimson-amber rival Necromortis tokens.
 */
export const THEME = {
  fontDisplay: '"Cinzel", Georgia, "Times New Roman", serif',
  fontBody: '"Crimson Pro", Georgia, serif',
  fontMono: '"JetBrains Mono", "Fira Code", monospace',
  colors: {
    voidBg: '#12141a',
    panelBg: '#191c24',
    panelBorder: '#353b4a',
    slateFloorDark: '#4f5561',
    slateFloorLight: '#686f7c',
    slateFloorAccent: '#7d838c',
    slateRoof: '#2c3340',
    stoneWall: '#4d535e',
    inkOutline: '#1c1a22',
    playerTeal: '#4ee3c1',
    playerTealDark: '#1d6e5c',
    enemyCrimson: '#e85d4a',
    enemyCrimsonDark: '#7a251c',
    lanternAmber: '#f0a448',
    sewerGreen: '#5ee07a',
    arcaneViolet: '#a78bfa',
    goldGuilder: '#e6b84c',
    parchmentText: '#e6e2d8',
    mutedText: '#9aa3b2',
    moveHighlight: 'rgba(78, 227, 193, 0.28)',
    engageAmber: 'rgba(240, 164, 72, 0.75)',
    attackCrimson: 'rgba(232, 93, 74, 0.42)',
    objectiveGold: 'rgba(230, 184, 76, 0.30)',
  },
} as const;

/**
 * Master configuration object for Scum & Sovereignty.
 */
export const CONFIG = {
  // Template baseline key preserved
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },

  // Core Game
  title: {
    value: 'Scum & Sovereignty',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // System
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Theme
  backgroundColor: {
    value: '#12141a',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#4ee3c1',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: '"Cinzel", Georgia, serif',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio
  defaultMusicVolume: {
    value: 0.4,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.6,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // Tactical Rules & Economy (Exposed subset in playground_config.json)
  startingGuilders: {
    value: 65,
    type: 'number',
    label: 'Starting Guilders',
    group: 'RULES',
  },
  baseActionPoints: {
    value: 5,
    type: 'number',
    label: 'Base Action Points',
    group: 'RULES',
  },
  baseMeleeHitChance: {
    value: 60,
    type: 'number',
    label: 'Base Melee Hit %',
    group: 'RULES',
  },
  baseRangedHitChance: {
    value: 50,
    type: 'number',
    label: 'Base Ranged Hit %',
    group: 'RULES',
  },
  baseSpellCastChance: {
    value: 65,
    type: 'number',
    label: 'Base Spell Cast %',
    group: 'RULES',
  },
  missionTurnLimit: {
    value: 8,
    type: 'number',
    label: 'Timed Mission Turns',
    group: 'RULES',
  },
  totalCampaignMissions: {
    value: 30,
    type: 'number',
    label: 'Campaign Missions',
    group: 'RULES',
  },
  maxRosterSize: {
    value: 15,
    type: 'number',
    label: 'Max Roster Size',
    group: 'RULES',
  },
  minRosterWarning: {
    value: 5,
    type: 'number',
    label: 'Recommended Min Squad',
    group: 'RULES',
  },
  baseMissionReward: {
    value: 10,
    type: 'number',
    label: 'Base Mission Guilders',
    group: 'RULES',
  },
  missionRewardMin: {
    value: 8,
    type: 'number',
    label: 'Min Mission Guilders',
    group: 'RULES',
  },
  missionRewardMax: {
    value: 12,
    type: 'number',
    label: 'Max Mission Guilders',
    group: 'RULES',
  },
  knockbackCollisionDmg: {
    value: 3,
    type: 'number',
    label: 'Knockback Impact Dmg',
    group: 'RULES',
  },
  moveApCost: {
    value: 1,
    type: 'number',
    label: 'Move AP Cost',
    group: 'RULES',
  },
  attackApCost: {
    value: 3,
    type: 'number',
    label: 'Basic Attack AP',
    group: 'RULES',
  },
  spellApCost: {
    value: 4,
    type: 'number',
    label: 'Spell Cast AP',
    group: 'RULES',
  },
  consumableApCost: {
    value: 2,
    type: 'number',
    label: 'Consumable AP',
    group: 'RULES',
  },
  disengagePenaltyAp: {
    value: 3,
    type: 'number',
    label: 'Disengage Fail AP Penalty',
    group: 'RULES',
  },
  gridSpaces: {
    value: 19,
    type: 'number',
    label: 'Grid Character Spaces',
    group: 'GRID',
  },
  subSquaresPerSpace: {
    value: 2,
    type: 'number',
    label: 'Sub-Squares Per Space',
    group: 'GRID',
  },
  baseVisionSpaces: {
    value: 4,
    type: 'number',
    label: 'Base Vision Distance (Spaces)',
    group: 'RULES',
  },
  isoTileWidth: {
    value: 84,
    type: 'number',
    label: 'Iso Tile Width',
    group: 'GRID',
  },
  isoTileHeight: {
    value: 42,
    type: 'number',
    label: 'Iso Tile Height',
    group: 'GRID',
  },
  isoElevationPx: {
    value: 18,
    type: 'number',
    label: 'Iso Elevation Height',
    group: 'GRID',
  },

  // Camera & Controls
  cameraPanSpeed: {
    value: 480,
    type: 'number',
    label: 'Camera Pan Speed',
    group: 'CONTROLS',
  },
  cameraZoomMin: {
    value: 0.55,
    type: 'number',
    label: 'Min Camera Zoom',
    group: 'CONTROLS',
  },
  cameraZoomMax: {
    value: 1.8,
    type: 'number',
    label: 'Max Camera Zoom',
    group: 'CONTROLS',
  },
  cameraLerpRate: {
    value: 7,
    type: 'number',
    label: 'Camera Glide Rate',
    group: 'CONTROLS',
  },
  touchDragThresholdPx: {
    value: 12,
    type: 'number',
    label: 'Touch Pan Threshold',
    group: 'CONTROLS',
  },

  // =========================================================================
  // ASSET DIMENSIONS & ASPECT RATIOS (derived strictly from read_assets_metadata)
  // =========================================================================
  asset_unit_ghoul_aspectRatio: {value: 613 / 582, type: 'number', label: 'Ghoul AR', group: 'ASSETS'},
  asset_unit_ghoul_width: {value: 48 * (613 / 582), type: 'number', label: 'Ghoul Width', group: 'ASSETS'},
  asset_unit_ghoul_height: {value: 48, type: 'number', label: 'Ghoul Height', group: 'ASSETS'},

  asset_unit_skeleton_warrior_aspectRatio: {value: 565 / 661, type: 'number', label: 'Skeleton Warrior AR', group: 'ASSETS'},
  asset_unit_skeleton_warrior_width: {value: 60 * (565 / 661), type: 'number', label: 'Skeleton Warrior Width', group: 'ASSETS'},
  asset_unit_skeleton_warrior_height: {value: 60, type: 'number', label: 'Skeleton Warrior Height', group: 'ASSETS'},

  asset_unit_skeletal_archer_aspectRatio: {value: 500 / 660, type: 'number', label: 'Skeletal Archer AR', group: 'ASSETS'},
  asset_unit_skeletal_archer_width: {value: 60 * (500 / 660), type: 'number', label: 'Skeletal Archer Width', group: 'ASSETS'},
  asset_unit_skeletal_archer_height: {value: 60, type: 'number', label: 'Skeletal Archer Height', group: 'ASSETS'},

  asset_unit_zombie_aspectRatio: {value: 372 / 645, type: 'number', label: 'Zombie AR', group: 'ASSETS'},
  asset_unit_zombie_width: {value: 58 * (372 / 645), type: 'number', label: 'Zombie Width', group: 'ASSETS'},
  asset_unit_zombie_height: {value: 58, type: 'number', label: 'Zombie Height', group: 'ASSETS'},

  asset_unit_reaver_aspectRatio: {value: 724 / 629, type: 'number', label: 'Reaver AR', group: 'ASSETS'},
  asset_unit_reaver_width: {value: 64 * (724 / 629), type: 'number', label: 'Reaver Width', group: 'ASSETS'},
  asset_unit_reaver_height: {value: 64, type: 'number', label: 'Reaver Height', group: 'ASSETS'},

  asset_unit_bonelord_aspectRatio: {value: 676 / 900, type: 'number', label: 'Bonelord AR', group: 'ASSETS'},
  asset_unit_bonelord_width: {value: 74 * (676 / 900), type: 'number', label: 'Bonelord Width', group: 'ASSETS'},
  asset_unit_bonelord_height: {value: 74, type: 'number', label: 'Bonelord Height', group: 'ASSETS'},

  asset_unit_necromancer_aspectRatio: {value: 501 / 661, type: 'number', label: 'Necromancer AR', group: 'ASSETS'},
  asset_unit_necromancer_width: {value: 66 * (501 / 661), type: 'number', label: 'Necromancer Width', group: 'ASSETS'},
  asset_unit_necromancer_height: {value: 66, type: 'number', label: 'Necromancer Height', group: 'ASSETS'},

  asset_unit_abomination_aspectRatio: {value: 740 / 852, type: 'number', label: 'Abomination AR', group: 'ASSETS'},
  asset_unit_abomination_width: {value: 90 * (740 / 852), type: 'number', label: 'Abomination Width', group: 'ASSETS'},
  asset_unit_abomination_height: {value: 90, type: 'number', label: 'Abomination Height', group: 'ASSETS'},

  asset_unit_spirit_binder_aspectRatio: {value: 453 / 765, type: 'number', label: 'Spirit Binder AR', group: 'ASSETS'},
  asset_unit_spirit_binder_width: {value: 68 * (453 / 765), type: 'number', label: 'Spirit Binder Width', group: 'ASSETS'},
  asset_unit_spirit_binder_height: {value: 68, type: 'number', label: 'Spirit Binder Height', group: 'ASSETS'},

  asset_unit_spectre_aspectRatio: {value: 618 / 710, type: 'number', label: 'Spectre AR', group: 'ASSETS'},
  asset_unit_spectre_width: {value: 58 * (618 / 710), type: 'number', label: 'Spectre Width', group: 'ASSETS'},
  asset_unit_spectre_height: {value: 58, type: 'number', label: 'Spectre Height', group: 'ASSETS'},

  asset_aux_corpse_cart_aspectRatio: {value: 721 / 545, type: 'number', label: 'Corpse Cart AR', group: 'ASSETS'},
  asset_aux_corpse_cart_width: {value: 52 * (721 / 545), type: 'number', label: 'Corpse Cart Width', group: 'ASSETS'},
  asset_aux_corpse_cart_height: {value: 52, type: 'number', label: 'Corpse Cart Height', group: 'ASSETS'},

  asset_aux_death_idol_aspectRatio: {value: 572 / 842, type: 'number', label: 'Death Idol AR', group: 'ASSETS'},
  asset_aux_death_idol_width: {value: 78 * (572 / 842), type: 'number', label: 'Death Idol Width', group: 'ASSETS'},
  asset_aux_death_idol_height: {value: 78, type: 'number', label: 'Death Idol Height', group: 'ASSETS'},

  asset_aux_rite_twilight_aspectRatio: {value: 742 / 844, type: 'number', label: 'Rite of Twilight AR', group: 'ASSETS'},
  asset_aux_rite_twilight_width: {value: 76 * (742 / 844), type: 'number', label: 'Rite of Twilight Width', group: 'ASSETS'},
  asset_aux_rite_twilight_height: {value: 76, type: 'number', label: 'Rite of Twilight Height', group: 'ASSETS'},

  asset_aux_phylactery_aspectRatio: {value: 476 / 690, type: 'number', label: 'Phylactery AR', group: 'ASSETS'},
  asset_aux_phylactery_width: {value: 64 * (476 / 690), type: 'number', label: 'Phylactery Width', group: 'ASSETS'},
  asset_aux_phylactery_height: {value: 64, type: 'number', label: 'Phylactery Height', group: 'ASSETS'},

  // Wererat Faction Units & Auxiliaries (exact aspect ratios from read_assets_metadata)
  asset_unit_dog_rat_aspectRatio: {value: 833 / 465, type: 'number', label: 'Dog Rat AR', group: 'ASSETS'},
  asset_unit_dog_rat_width: {value: 38 * (833 / 465), type: 'number', label: 'Dog Rat Width', group: 'ASSETS'},
  asset_unit_dog_rat_height: {value: 38, type: 'number', label: 'Dog Rat Height', group: 'ASSETS'},

  asset_unit_giant_rat_aspectRatio: {value: 762 / 515, type: 'number', label: 'Giant Rat AR', group: 'ASSETS'},
  asset_unit_giant_rat_width: {value: 38 * (762 / 515), type: 'number', label: 'Giant Rat Width', group: 'ASSETS'},
  asset_unit_giant_rat_height: {value: 38, type: 'number', label: 'Giant Rat Height', group: 'ASSETS'},

  asset_unit_wererat_slinger_aspectRatio: {value: 598 / 764, type: 'number', label: 'Wererat Slinger AR', group: 'ASSETS'},
  asset_unit_wererat_slinger_width: {value: 60 * (598 / 764), type: 'number', label: 'Wererat Slinger Width', group: 'ASSETS'},
  asset_unit_wererat_slinger_height: {value: 60, type: 'number', label: 'Wererat Slinger Height', group: 'ASSETS'},

  asset_unit_rat_guard_aspectRatio: {value: 868 / 682, type: 'number', label: 'Rat Guard AR', group: 'ASSETS'},
  asset_unit_rat_guard_width: {value: 74 * (868 / 682), type: 'number', label: 'Rat Guard Width', group: 'ASSETS'},
  asset_unit_rat_guard_height: {value: 74, type: 'number', label: 'Rat Guard Height', group: 'ASSETS'},

  asset_unit_pestilent_one_aspectRatio: {value: 749 / 706, type: 'number', label: 'Pestilent One AR', group: 'ASSETS'},
  asset_unit_pestilent_one_width: {value: 66 * (749 / 706), type: 'number', label: 'Pestilent One Width', group: 'ASSETS'},
  asset_unit_pestilent_one_height: {value: 66, type: 'number', label: 'Pestilent One Height', group: 'ASSETS'},

  asset_unit_rat_speaker_aspectRatio: {value: 618 / 655, type: 'number', label: 'Rat Speaker AR', group: 'ASSETS'},
  asset_unit_rat_speaker_width: {value: 64 * (618 / 655), type: 'number', label: 'Rat Speaker Width', group: 'ASSETS'},
  asset_unit_rat_speaker_height: {value: 64, type: 'number', label: 'Rat Speaker Height', group: 'ASSETS'},

  asset_unit_ratman_sneak_aspectRatio: {value: 660 / 608, type: 'number', label: 'Ratman Sneak AR', group: 'ASSETS'},
  asset_unit_ratman_sneak_width: {value: 60 * (660 / 608), type: 'number', label: 'Ratman Sneak Width', group: 'ASSETS'},
  asset_unit_ratman_sneak_height: {value: 60, type: 'number', label: 'Ratman Sneak Height', group: 'ASSETS'},

  asset_unit_rat_swarm_aspectRatio: {value: 849 / 691, type: 'number', label: 'Rat Swarm AR', group: 'ASSETS'},
  asset_unit_rat_swarm_width: {value: 82 * (849 / 691), type: 'number', label: 'Rat Swarm Width', group: 'ASSETS'},
  asset_unit_rat_swarm_height: {value: 82, type: 'number', label: 'Rat Swarm Height', group: 'ASSETS'},

  asset_aux_rat_warren_aspectRatio: {value: 732 / 528, type: 'number', label: 'Rat Warren AR', group: 'ASSETS'},
  asset_aux_rat_warren_width: {value: 56 * (732 / 528), type: 'number', label: 'Rat Warren Width', group: 'ASSETS'},
  asset_aux_rat_warren_height: {value: 56, type: 'number', label: 'Rat Warren Height', group: 'ASSETS'},

  asset_aux_makeshift_barricade_aspectRatio: {value: 847 / 546, type: 'number', label: 'Makeshift Barricade AR', group: 'ASSETS'},
  asset_aux_makeshift_barricade_width: {value: 124, type: 'number', label: 'Makeshift Barricade Width', group: 'ASSETS'},
  asset_aux_makeshift_barricade_height: {value: 124 / (847 / 546), type: 'number', label: 'Makeshift Barricade Height', group: 'ASSETS'},

  asset_aux_filth_pool_aspectRatio: {value: 742 / 626, type: 'number', label: 'Filth Pool AR', group: 'ASSETS'},
  asset_aux_filth_pool_width: {value: 62 * (742 / 626), type: 'number', label: 'Filth Pool Width', group: 'ASSETS'},
  asset_aux_filth_pool_height: {value: 62, type: 'number', label: 'Filth Pool Height', group: 'ASSETS'},

  // The Baron's Men Faction Units (exact aspect ratios from read_assets_metadata)
  asset_unit_hired_muscle_aspectRatio: {value: 496 / 788, type: 'number', label: 'Hired Muscle AR', group: 'ASSETS'},
  asset_unit_hired_muscle_width: {value: 60 * (496 / 788), type: 'number', label: 'Hired Muscle Width', group: 'ASSETS'},
  asset_unit_hired_muscle_height: {value: 60, type: 'number', label: 'Hired Muscle Height', group: 'ASSETS'},

  asset_unit_hound_aspectRatio: {value: 726 / 745, type: 'number', label: 'Hound AR', group: 'ASSETS'},
  asset_unit_hound_width: {value: 42 * (726 / 745), type: 'number', label: 'Hound Width', group: 'ASSETS'},
  asset_unit_hound_height: {value: 42, type: 'number', label: 'Hound Height', group: 'ASSETS'},

  asset_unit_pickpocket_aspectRatio: {value: 715 / 757, type: 'number', label: 'Pickpocket AR', group: 'ASSETS'},
  asset_unit_pickpocket_width: {value: 58 * (715 / 757), type: 'number', label: 'Pickpocket Width', group: 'ASSETS'},
  asset_unit_pickpocket_height: {value: 58, type: 'number', label: 'Pickpocket Height', group: 'ASSETS'},

  asset_unit_shielded_crossbowman_aspectRatio: {value: 586 / 771, type: 'number', label: 'Shielded Crossbowman AR', group: 'ASSETS'},
  asset_unit_shielded_crossbowman_width: {value: 64 * (586 / 771), type: 'number', label: 'Shielded Crossbowman Width', group: 'ASSETS'},
  asset_unit_shielded_crossbowman_height: {value: 64, type: 'number', label: 'Shielded Crossbowman Height', group: 'ASSETS'},

  asset_unit_commander_aspectRatio: {value: 516 / 780, type: 'number', label: 'Commander AR', group: 'ASSETS'},
  asset_unit_commander_width: {value: 74 * (516 / 780), type: 'number', label: 'Commander Width', group: 'ASSETS'},
  asset_unit_commander_height: {value: 74, type: 'number', label: 'Commander Height', group: 'ASSETS'},

  asset_unit_greatsword_aspectRatio: {value: 587 / 872, type: 'number', label: 'Greatsword AR', group: 'ASSETS'},
  asset_unit_greatsword_width: {value: 76 * (587 / 872), type: 'number', label: 'Greatsword Width', group: 'ASSETS'},
  asset_unit_greatsword_height: {value: 76, type: 'number', label: 'Greatsword Height', group: 'ASSETS'},

  asset_unit_war_herald_aspectRatio: {value: 487 / 727, type: 'number', label: 'War Priest AR', group: 'ASSETS'},
  asset_unit_war_herald_width: {value: 68 * (487 / 727), type: 'number', label: 'War Priest Width', group: 'ASSETS'},
  asset_unit_war_herald_height: {value: 68, type: 'number', label: 'War Priest Height', group: 'ASSETS'},

  asset_unit_knight_aspectRatio: {value: 801 / 671, type: 'number', label: 'Knight AR', group: 'ASSETS'},
  asset_unit_knight_width: {value: 88 * (801 / 671), type: 'number', label: 'Knight Width', group: 'ASSETS'},
  asset_unit_knight_height: {value: 88, type: 'number', label: 'Knight Height', group: 'ASSETS'},

  // The Baron's Men Auxiliaries (exact aspect ratios from read_assets_metadata)
  asset_aux_holy_symbol_aspectRatio: {value: 379 / 846, type: 'number', label: 'Holy Symbol AR', group: 'ASSETS'},
  asset_aux_holy_symbol_width: {value: 74 * (379 / 846), type: 'number', label: 'Holy Symbol Width', group: 'ASSETS'},
  asset_aux_holy_symbol_height: {value: 74, type: 'number', label: 'Holy Symbol Height', group: 'ASSETS'},

  asset_aux_armor_cart_aspectRatio: {value: 802 / 673, type: 'number', label: 'Armor Cart AR', group: 'ASSETS'},
  asset_aux_armor_cart_width: {value: 58 * (802 / 673), type: 'number', label: 'Armor Cart Width', group: 'ASSETS'},
  asset_aux_armor_cart_height: {value: 58, type: 'number', label: 'Armor Cart Height', group: 'ASSETS'},

  asset_aux_ballista_aspectRatio: {value: 649 / 563, type: 'number', label: 'Ballista AR', group: 'ASSETS'},
  asset_aux_ballista_width: {value: 58 * (649 / 563), type: 'number', label: 'Ballista Width', group: 'ASSETS'},
  asset_aux_ballista_height: {value: 58, type: 'number', label: 'Ballista Height', group: 'ASSETS'},

  asset_new_asset_1797530757633_aspectRatio: {value: 508 / 743, type: 'number', label: 'Gothic Urban Guildhall AR', group: 'ASSETS'},
  asset_new_asset_1797530757633_width: {value: 96, type: 'number', label: 'Gothic Urban Guildhall Width', group: 'ASSETS'},
  asset_new_asset_1797530757633_height: {value: 96 / (508 / 743), type: 'number', label: 'Gothic Urban Guildhall Height', group: 'ASSETS'},

  asset_new_asset_1797531021177_aspectRatio: {value: 637 / 747, type: 'number', label: 'Alternate Guildhall AR', group: 'ASSETS'},
  asset_new_asset_1797531021177_width: {value: 96, type: 'number', label: 'Alternate Guildhall Width', group: 'ASSETS'},
  asset_new_asset_1797531021177_height: {value: 96 / (637 / 747), type: 'number', label: 'Alternate Guildhall Height', group: 'ASSETS'},

  asset_new_asset_1797531091485_aspectRatio: {value: 822 / 480, type: 'number', label: 'Floor Tile AR', group: 'ASSETS'},
  asset_new_asset_1797531091485_width: {value: 85.5, type: 'number', label: 'Floor Tile Width', group: 'ASSETS'},
  asset_new_asset_1797531091485_height: {value: 85.5 / (822 / 480), type: 'number', label: 'Floor Tile Height', group: 'ASSETS'},

  asset_new_asset_1797530599798_aspectRatio: {value: 516 / 548, type: 'number', label: 'Crate AR', group: 'ASSETS'},
  asset_new_asset_1797530599798_width: {value: 46, type: 'number', label: 'Crate Width', group: 'ASSETS'},
  asset_new_asset_1797530599798_height: {value: 46 / (516 / 548), type: 'number', label: 'Crate Height', group: 'ASSETS'},

  asset_env_low_stone_wall_aspectRatio: {value: 708 / 588, type: 'number', label: 'Low Stone Wall AR', group: 'ASSETS'},
  asset_env_low_stone_wall_width: {value: 56, type: 'number', label: 'Low Stone Wall Width', group: 'ASSETS'},
  asset_env_low_stone_wall_height: {value: 56 / (708 / 588), type: 'number', label: 'Low Stone Wall Height', group: 'ASSETS'},

  asset_env_crates_barrels_aspectRatio: {value: 404 / 516, type: 'number', label: 'Timber Barrel AR', group: 'ASSETS'},
  asset_env_crates_barrels_width: {value: 46 * (404 / 516), type: 'number', label: 'Timber Barrel Width', group: 'ASSETS'},
  asset_env_crates_barrels_height: {value: 46, type: 'number', label: 'Timber Barrel Height', group: 'ASSETS'},

  asset_env_iron_railing_aspectRatio: {value: 828 / 705, type: 'number', label: 'Iron Railing AR', group: 'ASSETS'},
  asset_env_iron_railing_width: {value: 54, type: 'number', label: 'Iron Railing Width', group: 'ASSETS'},
  asset_env_iron_railing_height: {value: 54 / (828 / 705), type: 'number', label: 'Iron Railing Height', group: 'ASSETS'},

  asset_env_stone_statue_aspectRatio: {value: 292 / 622, type: 'number', label: 'Stone Statue AR', group: 'ASSETS'},
  asset_env_stone_statue_width: {value: 88 * (292 / 622), type: 'number', label: 'Stone Statue Width', group: 'ASSETS'},
  asset_env_stone_statue_height: {value: 88, type: 'number', label: 'Stone Statue Height', group: 'ASSETS'},

  asset_env_street_lantern_aspectRatio: {value: 132 / 692, type: 'number', label: 'Street Lantern AR', group: 'ASSETS'},
  asset_env_street_lantern_width: {value: 86 * (132 / 692), type: 'number', label: 'Street Lantern Width', group: 'ASSETS'},
  asset_env_street_lantern_height: {value: 86, type: 'number', label: 'Street Lantern Height', group: 'ASSETS'},

  asset_env_sewer_grate_aspectRatio: {value: 932 / 556, type: 'number', label: 'Sewer Grate AR', group: 'ASSETS'},
  asset_env_sewer_grate_width: {value: 85.5, type: 'number', label: 'Sewer Grate Width', group: 'ASSETS'},
  asset_env_sewer_grate_height: {value: 85.5 / (932 / 556), type: 'number', label: 'Sewer Grate Height', group: 'ASSETS'},

  asset_env_corpse_pile_aspectRatio: {value: 700 / 455, type: 'number', label: 'Corpse Pile AR', group: 'ASSETS'},
  asset_env_corpse_pile_width: {value: 50, type: 'number', label: 'Corpse Pile Width', group: 'ASSETS'},
  asset_env_corpse_pile_height: {value: 50 / (700 / 455), type: 'number', label: 'Corpse Pile Height', group: 'ASSETS'},

  asset_item_cuirass_aspectRatio: {value: 670 / 729, type: 'number', label: 'Cuirass AR', group: 'ASSETS'},
  asset_item_cuirass_width: {value: 44 * (670 / 729), type: 'number', label: 'Cuirass Width', group: 'ASSETS'},
  asset_item_cuirass_height: {value: 44, type: 'number', label: 'Cuirass Height', group: 'ASSETS'},

  asset_item_throwing_knives_aspectRatio: {value: 536 / 527, type: 'number', label: 'Throwing Knives AR', group: 'ASSETS'},
  asset_item_throwing_knives_width: {value: 44 * (536 / 527), type: 'number', label: 'Throwing Knives Width', group: 'ASSETS'},
  asset_item_throwing_knives_height: {value: 44, type: 'number', label: 'Throwing Knives Height', group: 'ASSETS'},

  asset_item_enchanted_cowl_aspectRatio: {value: 496 / 598, type: 'number', label: 'Enchanted Cowl AR', group: 'ASSETS'},
  asset_item_enchanted_cowl_width: {value: 44 * (496 / 598), type: 'number', label: 'Enchanted Cowl Width', group: 'ASSETS'},
  asset_item_enchanted_cowl_height: {value: 44, type: 'number', label: 'Enchanted Cowl Height', group: 'ASSETS'},

  asset_item_arcane_staff_aspectRatio: {value: 742 / 752, type: 'number', label: 'Arcane Staff AR', group: 'ASSETS'},
  asset_item_arcane_staff_width: {value: 44 * (742 / 752), type: 'number', label: 'Arcane Staff Width', group: 'ASSETS'},
  asset_item_arcane_staff_height: {value: 44, type: 'number', label: 'Arcane Staff Height', group: 'ASSETS'},

  asset_item_eye_glass_aspectRatio: {value: 782 / 710, type: 'number', label: 'Eye Glass AR', group: 'ASSETS'},
  asset_item_eye_glass_width: {value: 44 * (782 / 710), type: 'number', label: 'Eye Glass Width', group: 'ASSETS'},
  asset_item_eye_glass_height: {value: 44, type: 'number', label: 'Eye Glass Height', group: 'ASSETS'},

  asset_item_health_potion_aspectRatio: {value: 578 / 751, type: 'number', label: 'Health Potion AR', group: 'ASSETS'},
  asset_item_health_potion_width: {value: 44 * (578 / 751), type: 'number', label: 'Health Potion Width', group: 'ASSETS'},
  asset_item_health_potion_height: {value: 44, type: 'number', label: 'Health Potion Height', group: 'ASSETS'},

  asset_item_mana_potion_aspectRatio: {value: 516 / 691, type: 'number', label: 'Mana Potion AR', group: 'ASSETS'},
  asset_item_mana_potion_width: {value: 44 * (516 / 691), type: 'number', label: 'Mana Potion Width', group: 'ASSETS'},
  asset_item_mana_potion_height: {value: 44, type: 'number', label: 'Mana Potion Height', group: 'ASSETS'},

  asset_item_quickness_potion_aspectRatio: {value: 268 / 817, type: 'number', label: 'Quickness Potion AR', group: 'ASSETS'},
  asset_item_quickness_potion_width: {value: 44 * (268 / 817), type: 'number', label: 'Quickness Potion Width', group: 'ASSETS'},
  asset_item_quickness_potion_height: {value: 44, type: 'number', label: 'Quickness Potion Height', group: 'ASSETS'},

  asset_bg_trelvark_skyline_aspectRatio: {value: 1376 / 768, type: 'number', label: 'Trelvark Skyline AR', group: 'ASSETS'},
  asset_bg_trelvark_skyline_width: {value: 1376, type: 'number', label: 'Trelvark Skyline Width', group: 'ASSETS'},
  asset_bg_trelvark_skyline_height: {value: 768, type: 'number', label: 'Trelvark Skyline Height', group: 'ASSETS'},
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

export const ASSETS_MANIFEST: Record<string, string> = {
  unit_ghoul: 'assets/images/unit_ghoul.png',
  unit_skeleton_warrior: 'assets/images/unit_skeleton_warrior.png',
  unit_skeletal_archer: 'assets/images/unit_skeletal_archer.png',
  unit_zombie: 'assets/images/unit_zombie.png',
  unit_reaver: 'assets/images/unit_reaver.png',
  unit_bonelord: 'assets/images/unit_bonelord.png',
  unit_necromancer: 'assets/images/unit_necromancer.png',
  unit_abomination: 'assets/images/unit_abomination.png',
  unit_spirit_binder: 'assets/images/unit_spirit_binder.png',
  unit_spectre: 'assets/images/unit_spectre.png',
  aux_corpse_cart: 'assets/images/aux_corpse_cart.png',
  aux_death_idol: 'assets/images/aux_death_idol.png',
  aux_rite_twilight: 'assets/images/aux_rite_twilight.png',
  aux_phylactery: 'assets/images/aux_phylactery.png',
  unit_dog_rat: 'assets/images/unit_dog_rat.png',
  unit_giant_rat: 'assets/images/unit_giant_rat.png',
  unit_wererat_slinger: 'assets/images/unit_wererat_slinger.png',
  unit_rat_guard: 'assets/images/unit_rat_guard.png',
  unit_pestilent_one: 'assets/images/unit_pestilent_one.png',
  unit_rat_speaker: 'assets/images/unit_rat_speaker.png',
  unit_ratman_sneak: 'assets/images/unit_ratman_sneak.png',
  unit_rat_swarm: 'assets/images/unit_rat_swarm.png',
  aux_rat_warren: 'assets/images/aux_rat_warren.png',
  aux_makeshift_barricade: 'assets/images/aux_makeshift_barricade.png',
  aux_filth_pool: 'assets/images/aux_filth_pool.png',
  unit_hired_muscle: 'assets/images/unit_hired_muscle.png',
  unit_hound: 'assets/images/unit_hound.png',
  unit_pickpocket: 'assets/images/unit_pickpocket.png',
  unit_shielded_crossbowman: 'assets/images/unit_shielded_crossbowman.png',
  unit_commander: 'assets/images/unit_commander.png',
  unit_greatsword: 'assets/images/unit_greatsword.png',
  unit_war_herald: 'assets/images/unit_war_herald.png',
  unit_knight: 'assets/images/unit_knight.png',
  aux_holy_symbol: 'assets/images/aux_holy_symbol.png',
  aux_armor_cart: 'assets/images/aux_armor_cart.png',
  aux_ballista: 'assets/images/aux_ballista.png',
  new_asset_1797530757633: 'assets/images/new_asset_1797530757633.png',
  new_asset_1797531021177: 'assets/images/new_asset_1797531021177.png',
  new_asset_1797531091485: 'assets/images/new_asset_1797531091485.png',
  new_asset_1797530599798: 'assets/images/new_asset_1797530599798.png',
  env_low_stone_wall: 'assets/images/env_low_stone_wall.png',
  env_crates_barrels: 'assets/images/env_crates_barrels.png',
  env_iron_railing: 'assets/images/env_iron_railing.png',
  env_stone_statue: 'assets/images/env_stone_statue.png',
  env_street_lantern: 'assets/images/env_street_lantern.png',
  env_sewer_grate: 'assets/images/env_sewer_grate.png',
  env_corpse_pile: 'assets/images/env_corpse_pile.png',
  item_cuirass: 'assets/images/item_cuirass.png',
  item_throwing_knives: 'assets/images/item_throwing_knives.png',
  item_enchanted_cowl: 'assets/images/item_enchanted_cowl.png',
  item_arcane_staff: 'assets/images/item_arcane_staff.png',
  item_eye_glass: 'assets/images/item_eye_glass.png',
  item_health_potion: 'assets/images/item_health_potion.png',
  item_mana_potion: 'assets/images/item_mana_potion.png',
  item_quickness_potion: 'assets/images/item_quickness_potion.png',
  bg_trelvark_skyline: 'assets/images/bg_trelvark_skyline.png',
};

export const BGM_HUB_URL = 'assets/audio/bgm_trelvark_hub.mp3';
export const BGM_BATTLE_URL = 'assets/audio/bgm_trelvark_battle.mp3';
