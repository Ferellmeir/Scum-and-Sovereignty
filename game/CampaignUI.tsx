import React, {useEffect, useState} from 'react';
import {getConfig} from '../constants';
import {gameAudio, MenuOverlay} from '../utils/helper';
import {formatMissionType} from './combat';
import {
  PIXEL_TEXT_STYLE,
  PixelIcon,
  PixelSkull,
  gothicSlabStyle,
} from './GothicPixelHUD';
import {
  GothicArchFrame,
  GothicChainDivider,
  GothicChainLink,
  GothicCrossedChains,
  GothicPageShell,
  GothicParchmentCard,
  GothicPixelBar,
  GothicPlaque,
  GothicSpriteFrame,
  GothicStoneButton,
  GothicStonePanel,
  GothicTornBanner,
  GothicWaxSeal,
  MENU_PALETTE,
  gothicParchmentStyle,
} from './GothicPixelMenu';
import {getUnitEffectiveSpacesPerAp} from './mapGen';
import {
  ABILITY_DEFS,
  applyDifficultyIncome,
  applyPlayerLevelUp,
  AUXILIARY_DEFS,
  CONSUMABLE_DEFS,
  EQUIPMENT_DEFS,
  FACTION_INFO,
  getAuxiliariesForFaction,
  getAuxRepairCost,
  getDifficultyModifiers,
  getRecruitableUnitsForFaction,
  getUnitMaxHp,
  getUnitMaxMana,
  getXpToNextLevel,
  UNIT_DEFS,
} from './roster';
import {
  AbilityId,
  AftermathReport,
  AttributeCategory,
  AuxiliaryKind,
  CampaignState,
  ConsumableId,
  EquipmentId,
  FactionId,
  MissionContract,
  RewardCategory,
  RosterUnit,
  StoreOffer,
  UnitKind,
} from './types';
import {getMeleeDamageRange, RosterUnitFullStats} from './UnitStatsUI';

function getAbilityTypeTag(abId: AbilityId): {
  label: string;
  bg: string;
  border: string;
  color: string;
} {
  const ab = ABILITY_DEFS[abId];
  if (ab.isPassive) {
    return {
      label: 'PASSIVE',
      bg: '#142b17',
      border: MENU_PALETTE.greenAccent,
      color: MENU_PALETTE.greenBright,
    };
  }
  if (ab.isSpell) {
    return {
      label: 'SPELL',
      bg: MENU_PALETTE.blueDark,
      border: MENU_PALETTE.blueLight,
      color: MENU_PALETTE.bone,
    };
  }
  return {
    label: 'ACTIVE',
    bg: MENU_PALETTE.goldDark,
    border: MENU_PALETTE.goldLight,
    color: MENU_PALETTE.bone,
  };
}

function formatAbilityCostLine(abId: AbilityId): string {
  const ab = ABILITY_DEFS[abId];
  if (ab.isPassive) return 'ALWAYS ACTIVE';
  const parts: string[] = [`${ab.apCost}AP`];
  if (ab.manaCost > 0) parts.push(`${ab.manaCost}M`);
  if (ab.isSpell) parts.push(`DIFF ${ab.difficulty}`);
  if (ab.cooldown > 0) {
    parts.push(
      abId === 'imbue_icy_grasp' || abId === 'consecrate_ground'
        ? `CD ${ab.cooldown}+`
        : `CD ${ab.cooldown}`,
    );
  }
  if (abId === 'heal') {
    parts.push('COMBAT CAST');
  }
  if (ab.range > 0) {
    parts.push(ab.range >= 99 ? 'RNG INF' : `RNG ${ab.range}`);
  }
  return parts.join(' • ');
}

const CATEGORY_DESCRIPTIONS: Record<AttributeCategory, string> = {
  strength:
    'STR rolls into: Damage (+0.5 melee), Knockback (+10%), Melee Skill (+5%), Hitpoints (+2).',
  dexterity:
    'DEX rolls into: Speed (+0.1 sp/AP & +1 dis), AP (+0.2/t), Melee Def (-3%), Ranged Def (-3%), Initiative (+1).',
  perception:
    'PER rolls into: Ranged Skill (+5%), Vision (+0.5 sp), Crit Chance (+5%), Crit Mod (+10%).',
  intelligence:
    'INT rolls into: Power (+5% cast), Mana (+1 MP), Resistance (+10%), Potency (+10%).',
};

function getMinionInnateInfo(kind: UnitKind): {name: string; detail: string} {
  const summary = UNIT_DEFS[kind].passiveSummary;
  const colonIdx = summary.indexOf(':');
  if (colonIdx > 0) {
    return {
      name: summary.slice(0, colonIdx).trim(),
      detail: summary.slice(colonIdx + 1).trim(),
    };
  }
  return {name: 'Innate Trait', detail: summary};
}

function getRewardCategoryBadge(category: RewardCategory): {
  label: string;
  tone: 'gold' | 'green' | 'blue' | 'brick' | 'indigo';
} {
  switch (category) {
    case 'equipment':
      return {label: 'BONUS EQUIP', tone: 'gold'};
    case 'recruit':
      return {label: 'BONUS RECRUIT', tone: 'green'};
    case 'auxiliary':
      return {label: 'BONUS AUX', tone: 'blue'};
    case 'consumables':
      return {label: 'BONUS SUPPLY', tone: 'green'};
    case 'guilders':
    default:
      return {label: 'GUILDERS ONLY', tone: 'indigo'};
  }
}

function getContractGuilderRangeText(
  contract: MissionContract,
  difficulty: number,
): string {
  const minG = getConfig('missionRewardMin');
  const maxG = getConfig('missionRewardMax');
  const bonus = contract.isFinalBoss ? 8 : contract.isMiniBoss ? 4 : 0;
  const minAdj = applyDifficultyIncome(minG + bonus, difficulty);
  const maxAdj = applyDifficultyIncome(maxG + bonus, difficulty);
  return `${minAdj}-${maxAdj} Guilders`;
}

// ============================================================================
// STARTING WARBAND MUSTERING SCREEN (65 Guilders)
// ============================================================================

type AbilityPickerState = {mode: 'change'; unit: RosterUnit; selected: AbilityId};

export function RecruitmentScreen({
  campaign,
  onSwitchFaction,
  onRecruitUnit,
  onChangeStartingAbility,
  onBuyEquip,
  onBuyConsumable,
  onBuyAux,
  onRemoveUnit,
  onAutoDraft,
  onDeployCampaign,
  onGoBack,
}: {
  campaign: CampaignState;
  onSwitchFaction: (faction: FactionId) => void;
  onRecruitUnit: (kind: UnitKind, startingAbility?: AbilityId) => void;
  onChangeStartingAbility: (unitId: string, abilityId: AbilityId) => void;
  onBuyEquip: (id: EquipmentId) => void;
  onBuyConsumable: (id: ConsumableId) => void;
  onBuyAux: (kind: AuxiliaryKind) => void;
  onRemoveUnit: (unitId: string) => void;
  onAutoDraft: () => void;
  onDeployCampaign: () => void;
  onGoBack?: () => void;
}) {
  const [tab, setTab] = useState<'units' | 'gear'>('units');
  const [inlineChoices, setInlineChoices] = useState<Partial<Record<UnitKind, AbilityId>>>({});
  const [abilityPicker, setAbilityPicker] = useState<AbilityPickerState | null>(null);
  const maxRoster = getConfig('maxRosterSize');
  const startingBudget = getConfig('startingGuilders');
  const factionInfo = FACTION_INFO[campaign.faction];
  const factionUnits = getRecruitableUnitsForFaction(campaign.faction);
  const factionAuxiliaries = getAuxiliariesForFaction(campaign.faction);

  const pickerDef = abilityPicker ? UNIT_DEFS[abilityPicker.unit.kind] : null;

  return (
    <GothicPageShell>
      <div className="max-w-6xl mx-auto flex flex-col gap-5 pt-4 pb-6">
        {/* ORNATE POINTED-ARCH MUSTERING HEADER */}
        <GothicArchFrame
          archWidth={136}
          archHeight={18}
          archWithSkull
          spires
          skulls
          active
          className="p-3 sm:p-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <GothicTornBanner faction={campaign.faction} withRod>
                  <PixelSkull size={10} />
                  <span style={{fontSize: '9px'}}>
                    {factionInfo.name.toUpperCase()}
                  </span>
                </GothicTornBanner>
                <div className="min-w-0">
                  <h2
                    className="leading-snug"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '12px',
                      color: MENU_PALETTE.bone,
                      textShadow: `2px 2px 0 ${MENU_PALETTE.outlineDark}`,
                    }}>
                    MUSTERING
                  </h2>
                  <div
                    className="text-[11px] leading-snug mt-0.5 max-w-xl"
                    style={{color: MENU_PALETTE.boneDim}}>
                    Spend {startingBudget} Guilders from your starting treasury. Pick Rank-1 skills inline for Core &amp; Monster hires.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <GothicPlaque label="GUILDERS" value={`${campaign.guilders} Guilders`} tone="gold" />
                <GothicPlaque label="DIFF" value={campaign.difficulty} tone="blue" />
                <GothicPlaque
                  label="SQUAD"
                  value={`${campaign.roster.length}/${maxRoster}`}
                  tone={campaign.roster.length > 0 ? 'green' : 'stone'}
                />
                <GothicPlaque label="AUX" value={campaign.auxiliaries.length} tone="blue" />
              </div>
            </div>

            <GothicChainDivider withSkull />

            {/* Faction Switcher + Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['necromortis', 'wererats', 'barons_men'] as FactionId[]).map((fid, i) => (
                  <React.Fragment key={fid}>
                    {i > 0 && <GothicChainLink links={1} className="hidden sm:block" />}
                    <GothicStoneButton
                      active={campaign.faction === fid}
                      onClick={() => {
                        if (fid === campaign.faction) return;
                        gameAudio.playCrispClick();
                        onSwitchFaction(fid);
                      }}
                      className="min-h-[34px] px-2.5 py-1 text-[7px] sm:text-[8px]">
                      {FACTION_INFO[fid].shortName.toUpperCase()}
                    </GothicStoneButton>
                  </React.Fragment>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onGoBack && (
                  <GothicStoneButton
                    onClick={() => {
                      gameAudio.playCrispClick();
                      onGoBack();
                    }}
                    className="min-h-[36px] px-3 py-1 text-[7px] sm:text-[8px]">
                    GO BACK
                  </GothicStoneButton>
                )}
                <GothicStoneButton
                  onClick={() => {
                    gameAudio.playConfirmSelect();
                    onAutoDraft();
                  }}
                  className="min-h-[36px] px-3 py-1 text-[7px] sm:text-[8px]">
                  <PixelIcon kind="stats" size={12} />
                  <span>AUTO-DRAFT</span>
                </GothicStoneButton>
              </div>
            </div>
          </div>
        </GothicArchFrame>

        {/* MAIN 2-COLUMN LAYOUT: RECRUIT STALLS + MUSTERED ROSTER SCROLL */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* LEFT 2 COLS: Recruitment Stalls */}
          <GothicStonePanel
            className="lg:col-span-2 p-3 sm:p-4"
            rivets
            skulls>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <GothicStoneButton
                active={tab === 'units'}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setTab('units');
                }}
                className="min-h-[38px] px-3 text-[8px]">
                <PixelIcon kind="sword" size={13} />
                <span>COMBATANTS</span>
              </GothicStoneButton>
              <GothicChainLink links={2} />
              <GothicStoneButton
                active={tab === 'gear'}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setTab('gear');
                }}
                className="min-h-[38px] px-3 text-[8px]">
                <PixelIcon kind="shield" size={13} />
                <span>GEAR &amp; AUX</span>
              </GothicStoneButton>
            </div>

            {tab === 'units' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {factionUnits.map((uk) => {
                  const def = UNIT_DEFS[uk];
                  const hasAbilityChoice = def.abilities.length > 0;
                  const chosenAb = hasAbilityChoice
                    ? inlineChoices[uk] && def.abilities.includes(inlineChoices[uk]!)
                      ? inlineChoices[uk]!
                      : def.abilities[0]
                    : undefined;
                  const canAfford =
                    campaign.guilders >= def.cost && campaign.roster.length < maxRoster;

                  return (
                    <div
                      key={uk}
                      className="relative flex flex-col gap-2 p-2.5"
                      style={gothicSlabStyle({
                        borderColor:
                          def.tier === 'monster'
                            ? MENU_PALETTE.brickLight
                            : def.tier === 'core'
                            ? MENU_PALETTE.goldLight
                            : MENU_PALETTE.goldDark,
                        innerBg: MENU_PALETTE.stoneMid,
                        cracked: true,
                        borderPx: 2,
                      })}>
                      <div className="absolute -top-2 -right-2 z-10 pointer-events-none">
                        <GothicWaxSeal
                          label={`${def.cost} Guilders`}
                          size={30}
                          tone={canAfford ? 'gold' : 'brick'}
                        />
                      </div>

                      <div className="flex items-start gap-2.5 pr-5">
                        <GothicSpriteFrame
                          assetKey={def.assetKey}
                          size={58}
                          borderColor={
                            def.tier === 'monster'
                              ? MENU_PALETTE.brickLight
                              : def.tier === 'core'
                              ? MENU_PALETTE.goldMid
                              : MENU_PALETTE.outlinePurple
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="leading-snug truncate"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '8px',
                              color: MENU_PALETTE.bone,
                            }}>
                            {def.name.toUpperCase()}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span
                              className="px-1 py-[1px] font-bold"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '6px',
                                backgroundColor:
                                  def.tier === 'monster'
                                    ? MENU_PALETTE.brickDark
                                    : def.tier === 'core'
                                    ? MENU_PALETTE.indigoMid
                                    : MENU_PALETTE.stoneDeep,
                                border: `1px solid ${MENU_PALETTE.goldDark}`,
                                color: MENU_PALETTE.goldLight,
                              }}>
                              {def.tier.toUpperCase()}
                            </span>
                            {def.undead && (
                              <span
                                className="px-1 py-[1px]"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: '#193b3b',
                                  border: '1px solid #38807d',
                                  color: MENU_PALETTE.bone,
                                }}>
                                UNDEAD
                              </span>
                            )}
                            {def.scurry && (
                              <span
                                className="px-1 py-[1px]"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: '#2b3d1e',
                                  border: '1px solid #618244',
                                  color: MENU_PALETTE.bone,
                                }}>
                                SCURRY
                              </span>
                            )}
                            {!def.canUseGear && (
                              <span
                                className="px-1 py-[1px]"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: MENU_PALETTE.brickDark,
                                  border: `1px solid ${MENU_PALETTE.brickLight}`,
                                  color: MENU_PALETTE.bone,
                                }}>
                                NO GEAR
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[10px] font-mono mt-1 leading-tight"
                            style={{color: MENU_PALETTE.boneDim}}>
                            HP {def.baseHp}+ • DMG {def.minDmg}-{def.maxDmg} • AP{' '}
                            {getConfig('baseActionPoints') + def.baseApOffset}
                            {def.baseRange > 1 ? ` • RNG ${def.baseRange}` : ''}
                            {def.baseRangedDef !== 0 ? ` • RDEF +${def.baseRangedDef}` : ''}
                            {def.baseSpeed ? ` • +${def.baseSpeed} SPD` : ''}
                          </div>
                          <div
                            className="text-[9px] font-mono mt-0.5"
                            style={{color: MENU_PALETTE.goldLight}}>
                            STR {def.startingCategories.strength ?? 0} • DEX{' '}
                            {def.startingCategories.dexterity ?? 0} • PER{' '}
                            {def.startingCategories.perception ?? 0} • INT{' '}
                            {def.startingCategories.intelligence ?? 0}
                          </div>
                        </div>
                      </div>

                      <div
                        className="text-[11px] leading-snug px-2 py-1"
                        style={gothicParchmentStyle()}>
                        {def.passiveSummary}
                      </div>

                      {/* INLINE RANK-1 STARTING ABILITY PICKER (stone-slab selector chips) */}
                      {hasAbilityChoice && chosenAb && (
                        <div
                          className="p-1.5 flex flex-col gap-1.5"
                          style={{
                            backgroundColor: MENU_PALETTE.stoneDeep,
                            border: `1px solid ${MENU_PALETTE.outlinePurple}`,
                          }}>
                          <div
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '6px',
                              color: MENU_PALETTE.goldLight,
                            }}>
                            PICK R1 SKILL:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {def.abilities.map((abId) => {
                              const ab = ABILITY_DEFS[abId];
                              const sel = chosenAb === abId;
                              return (
                                <button
                                  key={abId}
                                  type="button"
                                  title={`${ab.name} (${formatAbilityCostLine(abId)}): ${ab.description}`}
                                  onClick={() => {
                                    gameAudio.playCrispClick();
                                    setInlineChoices((prev) => ({
                                      ...prev,
                                      [uk]: abId,
                                    }));
                                  }}
                                  className="px-1.5 py-1 text-left cursor-pointer hover:brightness-110"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '6px',
                                    borderRadius: 0,
                                    backgroundColor: sel
                                      ? '#1d3621'
                                      : MENU_PALETTE.stoneMid,
                                    border: `1px solid ${
                                      sel
                                        ? MENU_PALETTE.greenBright
                                        : MENU_PALETTE.goldDark
                                    }`,
                                    color: sel
                                      ? MENU_PALETTE.greenBright
                                      : MENU_PALETTE.boneDim,
                                  }}>
                                  {ab.name.toUpperCase()}
                                </button>
                              );
                            })}
                          </div>
                          <div
                            className="text-[10px] leading-snug"
                            style={{color: MENU_PALETTE.boneDim}}>
                            <strong style={{color: MENU_PALETTE.goldBright}}>
                              {ABILITY_DEFS[chosenAb].name}:
                            </strong>{' '}
                            <span className="font-mono text-[9px]" style={{color: MENU_PALETTE.blueLight}}>
                              [{formatAbilityCostLine(chosenAb)}]
                            </span>{' '}
                            {ABILITY_DEFS[chosenAb].description}
                          </div>
                        </div>
                      )}

                      <GothicStoneButton
                        primary={canAfford}
                        disabled={!canAfford}
                        onClick={() => {
                          gameAudio.playCoinPickup();
                          onRecruitUnit(uk, chosenAb);
                        }}
                        className="mt-auto w-full min-h-[38px] text-[7px] sm:text-[8px]">
                        <span>
                          {campaign.roster.length >= maxRoster
                            ? 'ROSTER FULL'
                            : `RECRUIT — ${def.cost} Guilders`}
                        </span>
                      </GothicStoneButton>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {/* Equipment & Consumables Stalls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(Object.keys(EQUIPMENT_DEFS) as EquipmentId[]).map((id) => {
                    const def = EQUIPMENT_DEFS[id];
                    const canAfford = campaign.guilders >= def.cost;
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-2.5 p-2"
                        style={gothicSlabStyle({
                          borderColor: MENU_PALETTE.goldMid,
                          innerBg: MENU_PALETTE.stoneMid,
                          cracked: false,
                          borderPx: 2,
                        })}>
                        <GothicSpriteFrame assetKey={def.assetKey} size={42} />
                        <div className="flex-1 min-w-0">
                          <div
                            className="truncate"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '7px',
                              color: MENU_PALETTE.goldBright,
                            }}>
                            {def.name.toUpperCase()}
                          </div>
                          <div
                            className="text-[10px] leading-snug mt-0.5"
                            style={{color: MENU_PALETTE.boneDim}}>
                            {def.description}
                          </div>
                        </div>
                        <GothicStoneButton
                          primary={canAfford}
                          disabled={!canAfford}
                          onClick={() => {
                            gameAudio.playCoinPickup();
                            onBuyEquip(id);
                          }}
                          className="shrink-0 min-h-[36px] px-2.5 text-[7px]">
                          {def.cost} Guilders
                        </GothicStoneButton>
                      </div>
                    );
                  })}

                  {(Object.keys(CONSUMABLE_DEFS) as ConsumableId[]).map((id) => {
                    const def = CONSUMABLE_DEFS[id];
                    const canAfford = campaign.guilders >= def.cost;
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-2.5 p-2"
                        style={gothicSlabStyle({
                          borderColor: MENU_PALETTE.greenAccent,
                          innerBg: MENU_PALETTE.stoneMid,
                          cracked: false,
                          borderPx: 2,
                        })}>
                        <GothicSpriteFrame
                          assetKey={def.assetKey}
                          size={42}
                          borderColor={MENU_PALETTE.greenAccent}
                        />
                        <div className="flex-1 min-w-0">
                          <div
                            className="truncate"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '7px',
                              color: MENU_PALETTE.greenBright,
                            }}>
                            {def.name.toUpperCase()}
                          </div>
                          <div
                            className="text-[10px] leading-snug mt-0.5"
                            style={{color: MENU_PALETTE.boneDim}}>
                            {def.description}
                          </div>
                        </div>
                        <GothicStoneButton
                          primary={canAfford}
                          disabled={!canAfford}
                          onClick={() => {
                            gameAudio.playCoinPickup();
                            onBuyConsumable(id);
                          }}
                          className="shrink-0 min-h-[36px] px-2.5 text-[7px]">
                          {def.cost} Guilders
                        </GothicStoneButton>
                      </div>
                    );
                  })}
                </div>

                <GothicChainDivider withSkull />

                {/* Faction Auxiliaries */}
                <div className="flex items-center gap-2">
                  <GothicTornBanner tone="indigo" compact withRod>
                    <span style={{fontSize: '7px'}}>
                      {factionInfo.name.toUpperCase()} AUXILIARIES
                    </span>
                  </GothicTornBanner>
                </div>

                {factionAuxiliaries.length === 0 ? (
                  <GothicParchmentCard className="p-2.5">
                    <div className="text-[11px] font-semibold">
                      No faction-exclusive auxiliaries available — rely on infantry, cavalry, and shared gear.
                    </div>
                  </GothicParchmentCard>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {factionAuxiliaries.map((ak) => {
                      const def = AUXILIARY_DEFS[ak];
                      const canAfford = campaign.guilders >= def.cost;
                      return (
                        <div
                          key={ak}
                          className="relative flex flex-col gap-2 p-2.5"
                          style={gothicSlabStyle({
                            borderColor: MENU_PALETTE.blueLight,
                            innerBg: MENU_PALETTE.indigoDeep,
                            cracked: false,
                            borderPx: 2,
                          })}>
                          <div className="flex items-center gap-2">
                            <GothicSpriteFrame
                              assetKey={def.assetKey}
                              size={46}
                              borderColor={MENU_PALETTE.blueLight}
                            />
                            <div className="min-w-0">
                              <div
                                className="leading-snug"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '7px',
                                  color: MENU_PALETTE.bone,
                                }}>
                                {def.name.toUpperCase()}
                              </div>
                              <div
                                className="text-[9px] font-mono mt-0.5"
                                style={{color: MENU_PALETTE.blueLight}}>
                                {def.indestructible ? 'INDESTR.' : `${def.maxHp} HP`}
                                {def.range ? ` • R${def.range}` : ''}
                                {def.cooldown ? ` • CD${def.cooldown}` : ''}
                              </div>
                            </div>
                          </div>
                          <div
                            className="text-[10px] leading-snug p-1.5 flex-1"
                            style={gothicParchmentStyle()}>
                            {def.description}
                          </div>
                          <GothicStoneButton
                            primary={canAfford}
                            disabled={!canAfford}
                            onClick={() => {
                              gameAudio.playCoinPickup();
                              onBuyAux(ak);
                            }}
                            className="w-full min-h-[36px] text-[7px]">
                            BUY — {def.cost} Guilders
                          </GothicStoneButton>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </GothicStonePanel>

          {/* RIGHT COL: Pointed-Arch Mustered Roster Parchment Scroll */}
          <GothicArchFrame
            archWidth={112}
            archHeight={16}
            archWithSkull
            spires
            skulls
            active={campaign.roster.length > 0}
            className="p-3 sm:p-4 flex flex-col gap-3 lg:sticky lg:top-4">
            <div className="flex items-center justify-between gap-2">
              <GothicTornBanner faction={campaign.faction} compact>
                <span style={{fontSize: '7px'}}>
                  ROSTER {campaign.roster.length}/{maxRoster}
                </span>
              </GothicTornBanner>
              <GothicPlaque label="AUX" value={campaign.auxiliaries.length} tone="blue" />
            </div>

            <GothicParchmentCard
              waxSealLabel={campaign.roster.length > 0 ? 'OK' : undefined}
              className="p-2">
              {campaign.roster.length === 0 ? (
                <div
                  className="py-8 px-3 text-center text-xs font-bold leading-relaxed"
                  style={{color: MENU_PALETTE.inkSoft}}>
                  Hire at least 1 combatant or press AUTO-DRAFT to muster your starting force.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[360px] overflow-y-auto pr-1">
                  {campaign.roster.map((u) => {
                    const def = UNIT_DEFS[u.kind];
                    const unlocked = (
                      Object.entries(u.abilityRanks) as Array<[AbilityId, number]>
                    ).filter(([, rk]) => rk > 0);
                    const currentAbId = unlocked[0]?.[0] ?? def.abilities[0] ?? null;
                    const canPickSkill = def.abilities.length > 0;
                    return (
                      <div
                        key={u.id}
                        className="p-1.5 flex flex-col gap-1"
                        style={{
                          backgroundColor: MENU_PALETTE.parchmentLight,
                          border: `2px solid ${MENU_PALETTE.parchmentDark}`,
                          color: MENU_PALETTE.ink,
                        }}>
                        <div className="flex items-center gap-2">
                          <GothicSpriteFrame
                            assetKey={def.assetKey}
                            size={36}
                            borderColor={MENU_PALETTE.inkSoft}
                          />
                          <div className="flex-1 min-w-0">
                            <div
                              className="truncate font-bold"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '6px',
                                color: MENU_PALETTE.ink,
                              }}>
                              {u.name}
                            </div>
                            <div className="text-[9px] font-mono font-bold mt-0.5" style={{color: MENU_PALETTE.inkSoft}}>
                              HP {getUnitMaxHp(u)} • MP {getUnitMaxMana(u)} • SPD {u.stats.speed} ({getUnitEffectiveSpacesPerAp({stats: u.stats}).toFixed(1)}/AP)
                            </div>
                          </div>
                          <button
                            type="button"
                            title="Refund unit"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              onRemoveUnit(u.id);
                            }}
                            className="shrink-0 cursor-pointer hover:brightness-110"
                            aria-label={`Refund ${u.name}`}>
                            <GothicWaxSeal label="✕" size={26} tone="brick" />
                          </button>
                        </div>

                        {canPickSkill && currentAbId ? (
                          <div
                            className="flex items-center justify-between gap-1 pt-1"
                            style={{borderTop: `1px solid ${MENU_PALETTE.parchmentDark}`}}>
                            <span className="text-[9px] font-bold truncate" style={{color: MENU_PALETTE.ink}}>
                              R1: {ABILITY_DEFS[currentAbId].name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                setAbilityPicker({
                                  mode: 'change',
                                  unit: u,
                                  selected: currentAbId,
                                });
                              }}
                              className="px-1.5 py-0.5 cursor-pointer hover:brightness-110"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '5px',
                                backgroundColor: MENU_PALETTE.stoneDeep,
                                border: `1px solid ${MENU_PALETTE.goldMid}`,
                                color: MENU_PALETTE.goldBright,
                              }}>
                              SWAP
                            </button>
                          </div>
                        ) : (
                          <div
                            className="text-[9px] font-bold pt-0.5 truncate"
                            style={{
                              borderTop: `1px solid ${MENU_PALETTE.parchmentDark}`,
                              color: '#1f5425',
                            }}>
                            {getMinionInnateInfo(u.kind).name}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {(campaign.auxiliaries.length > 0 ||
                campaign.equipmentStash.length > 0 ||
                campaign.consumableStash.length > 0) && (
                <div
                  className="mt-2 pt-1.5 text-[10px] font-bold"
                  style={{
                    borderTop: `2px solid ${MENU_PALETTE.parchmentDark}`,
                    color: MENU_PALETTE.ink,
                  }}>
                  {campaign.auxiliaries.length > 0 && (
                    <div>Aux: {campaign.auxiliaries.map((a) => AUXILIARY_DEFS[a.kind].name).join(', ')}</div>
                  )}
                  {(campaign.equipmentStash.length > 0 ||
                    campaign.consumableStash.length > 0) && (
                    <div>
                      Stash: {campaign.equipmentStash.length} gear, {campaign.consumableStash.length} potions
                    </div>
                  )}
                </div>
              )}
            </GothicParchmentCard>

            <GothicStoneButton
              primary={campaign.roster.length > 0}
              disabled={campaign.roster.length === 0}
              onClick={() => {
                gameAudio.playConfirmSelect();
                onDeployCampaign();
              }}
              className="w-full min-h-[48px] text-[8px] sm:text-[9px]">
              <PixelIcon kind="play" size={14} />
              <span>START CAMPAIGN ({campaign.roster.length})</span>
            </GothicStoneButton>

            {onGoBack && (
              <GothicStoneButton
                onClick={() => {
                  gameAudio.playCrispClick();
                  onGoBack();
                }}
                className="w-full min-h-[38px] text-[7px]">
                GO BACK
              </GothicStoneButton>
            )}
          </GothicArchFrame>
        </div>
      </div>

      {/* SWAP RANK-1 SKILL MODAL */}
      {abilityPicker && pickerDef && (
        <MenuOverlay tone="neutral" zIndex={45} backdropClassName="bg-black/80">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto p-4 flex flex-col gap-3"
            style={gothicSlabStyle({
              borderColor: MENU_PALETTE.goldBright,
              innerBg: MENU_PALETTE.stoneDeep,
              cracked: true,
              borderPx: 2,
            })}>
            <div
              className="flex items-start justify-between gap-2 pb-2"
              style={{borderBottom: `2px solid ${MENU_PALETTE.goldDark}`}}>
              <div className="flex items-center gap-2.5 min-w-0">
                <GothicSpriteFrame assetKey={pickerDef.assetKey} size={48} active />
                <div className="min-w-0">
                  <h3
                    className="leading-snug truncate"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '8px',
                      color: MENU_PALETTE.goldBright,
                    }}>
                    {abilityPicker.unit.name.toUpperCase()}
                  </h3>
                  <div className="text-[11px]" style={{color: MENU_PALETTE.boneDim}}>
                    Choose starting Rank-1 ability.
                  </div>
                </div>
              </div>
              <GothicStoneButton
                ariaLabel="Close ability picker"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAbilityPicker(null);
                }}
                className="min-w-[34px] min-h-[34px] p-1">
                <span style={{fontSize: '9px'}}>✕</span>
              </GothicStoneButton>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {pickerDef.abilities.map((abId) => {
                const ab = ABILITY_DEFS[abId];
                const tag = getAbilityTypeTag(abId);
                const isSelected = abilityPicker.selected === abId;
                return (
                  <button
                    key={abId}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setAbilityPicker({...abilityPicker, selected: abId});
                    }}
                    className="w-full text-left p-2.5 cursor-pointer hover:brightness-110"
                    style={gothicSlabStyle({
                      active: isSelected,
                      borderColor: isSelected
                        ? MENU_PALETTE.greenBright
                        : MENU_PALETTE.goldDark,
                      innerBg: isSelected ? '#1a2f1d' : MENU_PALETTE.stoneMid,
                      cracked: false,
                      borderPx: 2,
                    })}>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        style={{
                          ...PIXEL_TEXT_STYLE,
                          fontSize: '7px',
                          color: isSelected
                            ? MENU_PALETTE.greenBright
                            : MENU_PALETTE.bone,
                        }}>
                        {ab.name.toUpperCase()}
                      </span>
                      <div className="flex items-center gap-1">
                        <span
                          className="px-1 py-[1px]"
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            fontSize: '5px',
                            backgroundColor: tag.bg,
                            border: `1px solid ${tag.border}`,
                            color: tag.color,
                          }}>
                          {tag.label}
                        </span>
                        <span
                          className="px-1 py-[1px]"
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            fontSize: '5px',
                            backgroundColor: MENU_PALETTE.indigoDeep,
                            border: `1px solid ${MENU_PALETTE.goldDark}`,
                            color: MENU_PALETTE.goldLight,
                          }}>
                          {ab.category.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <div
                      className="text-[9px] font-mono mt-1"
                      style={{color: MENU_PALETTE.blueLight}}>
                      R1 • {formatAbilityCostLine(abId)}
                    </div>
                    <div
                      className="text-[11px] leading-snug mt-0.5"
                      style={{color: MENU_PALETTE.boneDim}}>
                      {ab.description}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <GothicStoneButton
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAbilityPicker(null);
                }}
                className="min-h-[42px] text-[8px]">
                CANCEL
              </GothicStoneButton>
              <GothicStoneButton
                primary
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  onChangeStartingAbility(
                    abilityPicker.unit.id,
                    abilityPicker.selected,
                  );
                  setAbilityPicker(null);
                }}
                className="min-h-[42px] text-[8px]">
                SET SKILL
              </GothicStoneButton>
            </div>
          </div>
        </MenuOverlay>
      )}
    </GothicPageShell>
  );
}

// ============================================================================
// CAMPAIGN HUB (Contracts, Warband Dossier, Black-Market Store)
// ============================================================================

export function CampaignHub({
  campaign,
  onStartContract,
  onUpdateCampaign,
  onBuyStoreOffer,
}: {
  campaign: CampaignState;
  onStartContract: (contract: MissionContract) => void;
  onUpdateCampaign: (next: CampaignState) => void;
  onBuyStoreOffer: (offer: StoreOffer) => void;
}) {
  const [hubTab, setHubTab] = useState<'contracts' | 'roster' | 'store'>('contracts');
  const [selectedContractId, setSelectedContractId] = useState<string | null>(
    campaign.availableContracts[0]?.id ?? null,
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(
    campaign.roster[0]?.id ?? null,
  );
  const [levelingUnitId, setLevelingUnitId] = useState<string | null>(null);
  const [chosenCat1, setChosenCat1] = useState<AttributeCategory>('strength');
  const [chosenCat2, setChosenCat2] = useState<AttributeCategory>('dexterity');
  const [chosenAbility, setChosenAbility] = useState<AbilityId | null>(null);
  const [levelFeedback, setLevelFeedback] = useState<string | null>(null);
  const [dismissConfirmId, setDismissConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (
      campaign.availableContracts.length > 0 &&
      !campaign.availableContracts.some((c) => c.id === selectedContractId)
    ) {
      setSelectedContractId(campaign.availableContracts[0].id);
    }
  }, [campaign.availableContracts, selectedContractId]);

  useEffect(() => {
    if (
      campaign.roster.length > 0 &&
      !campaign.roster.some((u) => u.id === selectedUnitId)
    ) {
      setSelectedUnitId(campaign.roster[0].id);
    }
  }, [campaign.roster, selectedUnitId]);

  const selectedUnit =
    campaign.roster.find((u) => u.id === selectedUnitId) ??
    campaign.roster[0] ??
    null;
  const levelingUnit =
    campaign.roster.find((u) => u.id === levelingUnitId) ?? null;

  const readyToLevelCount = campaign.roster.filter(
    (u) => u.xp >= getXpToNextLevel(u.level),
  ).length;

  const handleEquipItem = (unitId: string, eqId: EquipmentId) => {
    const target = campaign.roster.find((u) => u.id === unitId);
    if (!target || !UNIT_DEFS[target.kind].canUseGear) {
      gameAudio.playErrorBuzz();
      return;
    }
    const idx = campaign.equipmentStash.indexOf(eqId);
    if (idx < 0) return;
    const nextStash = [...campaign.equipmentStash];
    nextStash.splice(idx, 1);
    const nextRoster = campaign.roster.map((u) => {
      if (u.id !== unitId) return u;
      if (u.equipment) nextStash.push(u.equipment);
      return {...u, equipment: eqId};
    });
    gameAudio.playConfirmSelect();
    onUpdateCampaign({...campaign, roster: nextRoster, equipmentStash: nextStash});
  };

  const handleUnequipItem = (unitId: string) => {
    const nextStash = [...campaign.equipmentStash];
    const nextRoster = campaign.roster.map((u) => {
      if (u.id !== unitId || !u.equipment) return u;
      nextStash.push(u.equipment);
      return {...u, equipment: null};
    });
    gameAudio.playCrispClick();
    onUpdateCampaign({...campaign, roster: nextRoster, equipmentStash: nextStash});
  };

  const handleEquipConsumable = (unitId: string, cId: ConsumableId) => {
    const target = campaign.roster.find((u) => u.id === unitId);
    if (!target || !UNIT_DEFS[target.kind].canUseGear) {
      gameAudio.playErrorBuzz();
      return;
    }
    const idx = campaign.consumableStash.indexOf(cId);
    if (idx < 0) return;
    const nextStash = [...campaign.consumableStash];
    nextStash.splice(idx, 1);
    const nextRoster = campaign.roster.map((u) => {
      if (u.id !== unitId) return u;
      if (u.consumable) nextStash.push(u.consumable);
      return {...u, consumable: cId};
    });
    gameAudio.playConfirmSelect();
    onUpdateCampaign({...campaign, roster: nextRoster, consumableStash: nextStash});
  };

  const handleUnequipConsumable = (unitId: string) => {
    const nextStash = [...campaign.consumableStash];
    const nextRoster = campaign.roster.map((u) => {
      if (u.id !== unitId || !u.consumable) return u;
      nextStash.push(u.consumable);
      return {...u, consumable: null};
    });
    gameAudio.playCrispClick();
    onUpdateCampaign({...campaign, roster: nextRoster, consumableStash: nextStash});
  };

  const handleRepairAux = (auxId: string) => {
    const aux = campaign.auxiliaries.find((a) => a.id === auxId);
    if (!aux || !aux.broken) return;
    const cost = getAuxRepairCost(aux.kind);
    if (campaign.guilders < cost) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playCoinPickup();
    onUpdateCampaign({
      ...campaign,
      guilders: campaign.guilders - cost,
      auxiliaries: campaign.auxiliaries.map((a) =>
        a.id === auxId ? {...a, broken: false} : a,
      ),
    });
  };

  const handleDismissUnit = (unitId: string) => {
    const target = campaign.roster.find((u) => u.id === unitId);
    if (!target) return;
    const nextEquip = [...campaign.equipmentStash];
    const nextCons = [...campaign.consumableStash];
    if (target.equipment) nextEquip.push(target.equipment);
    if (target.consumable) nextCons.push(target.consumable);
    gameAudio.playCrispClick();
    setDismissConfirmId(null);
    if (levelingUnitId === unitId) setLevelingUnitId(null);
    onUpdateCampaign({
      ...campaign,
      roster: campaign.roster.filter((u) => u.id !== unitId),
      equipmentStash: nextEquip,
      consumableStash: nextCons,
    });
  };

  const handleConfirmLevelUp = () => {
    if (!levelingUnit) return;
    const cloneRoster = campaign.roster.map((u) =>
      u.id === levelingUnit.id
        ? {
            ...u,
            categories: {...u.categories},
            stats: {...u.stats},
            abilityRanks: {...u.abilityRanks},
          }
        : u,
    );
    const target = cloneRoster.find((u) => u.id === levelingUnit.id)!;
    const def = UNIT_DEFS[target.kind];
    const ab =
      target.tier !== 'minion' ? chosenAbility ?? def.abilities[0] : undefined;
    const logs = applyPlayerLevelUp(target, chosenCat1, ab, chosenCat2);
    if (logs.length > 0) {
      gameAudio.playLevelUpStinger();
      setLevelFeedback(
        `${target.name} reached LV.${target.level}: ${logs.join(', ')}`,
      );
      onUpdateCampaign({...campaign, roster: cloneRoster});
      setLevelingUnitId(null);
    }
  };

  const factionInfo = FACTION_INFO[campaign.faction];

  return (
    <GothicPageShell>
      <div className="max-w-6xl mx-auto flex flex-col gap-5 pt-4 pb-6">
        {/* SHARED CHUNKY GOTHIC CAMPAIGN HUB HEADER */}
        <GothicArchFrame
          archWidth={142}
          archHeight={18}
          archWithSkull
          spires
          skulls
          active
          className="p-3 sm:p-4">
          <div className="flex flex-col gap-3">
            {/* Title Crest + Faction Banner + Plaques */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <GothicTornBanner faction={campaign.faction} withRod>
                  <PixelSkull size={10} />
                  <span style={{fontSize: '8px'}}>
                    {factionInfo.name.toUpperCase()}
                  </span>
                </GothicTornBanner>
                <div className="min-w-0">
                  <div
                    className="truncate leading-snug"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '10px',
                      color: MENU_PALETTE.goldBright,
                      textShadow: `2px 2px 0 ${MENU_PALETTE.outlineDark}`,
                    }}>
                    {factionInfo.hubTitle}
                  </div>
                  <div
                    className="text-[10px] font-mono mt-0.5"
                    style={{color: MENU_PALETTE.boneDim}}>
                    WARBAND {campaign.roster.length}/{getConfig('maxRosterSize')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <GothicPlaque label="GUILDERS" value={`${campaign.guilders} Guilders`} tone="gold" />
                <GothicPlaque label="M" value={`${campaign.missionIndex}/30`} tone="stone" />
                <GothicPlaque label="DIFF" value={campaign.difficulty} tone="blue" />
                <GothicPlaque
                  label="CORPSES"
                  value={campaign.totalCorpsesAcrossCampaign}
                  tone="brick"
                />
              </div>
            </div>

            <GothicChainDivider withSkull />

            {/* Navigation Stone-Slab Tabs Linked by Iron Chains */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1">
              <GothicStoneButton
                active={hubTab === 'contracts'}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHubTab('contracts');
                }}
                className="min-h-[40px] px-3 text-[8px]">
                <PixelIcon kind="scroll" size={13} />
                <span>CONTRACTS</span>
              </GothicStoneButton>

              <GothicChainLink links={2} className="hidden sm:block" />

              <GothicStoneButton
                active={hubTab === 'roster'}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHubTab('roster');
                }}
                className="min-h-[40px] px-3 text-[8px]">
                <PixelIcon kind="shield" size={13} />
                <span>WARBAND ({campaign.roster.length})</span>
                {readyToLevelCount > 0 && (
                  <span
                    className="px-1 py-[2px]"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '6px',
                      backgroundColor: '#1f5425',
                      border: `1px solid ${MENU_PALETTE.greenBright}`,
                      color: MENU_PALETTE.greenBright,
                    }}>
                    +{readyToLevelCount} LV
                  </span>
                )}
              </GothicStoneButton>

              <GothicChainLink links={2} className="hidden sm:block" />

              <GothicStoneButton
                active={hubTab === 'store'}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setHubTab('store');
                }}
                className="min-h-[40px] px-3 text-[8px]">
                <PixelIcon kind={campaign.storeOpen ? 'crown' : 'chain'} size={13} />
                <span>
                  {campaign.storeOpen ? 'MARKET (OPEN)' : 'MARKET (LOCKED)'}
                </span>
              </GothicStoneButton>
            </div>
          </div>
        </GothicArchFrame>

        {levelFeedback && (
          <div
            className="px-3 py-2 flex items-center justify-between gap-2"
            style={gothicSlabStyle({
              borderColor: MENU_PALETTE.greenBright,
              innerBg: '#162b19',
              cracked: false,
              borderPx: 2,
            })}>
            <span
              className="text-[11px] font-bold"
              style={{color: MENU_PALETTE.greenBright}}>
              {levelFeedback}
            </span>
            <GothicStoneButton
              primary
              onClick={() => setLevelFeedback(null)}
              className="min-h-[28px] px-2 text-[7px]">
              OK
            </GothicStoneButton>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 1: CONTRACTS (Mission Selection)                             */}
        {/* ================================================================ */}
        {hubTab === 'contracts' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-1">
              <GothicTornBanner tone="brick" withRod>
                <PixelIcon kind="scroll" size={13} />
                <span style={{fontSize: '10px'}}>CONTRACTS</span>
                <PixelIcon kind="scroll" size={13} />
              </GothicTornBanner>
              {campaign.roster.length < getConfig('minRosterWarning') && (
                <div
                  className="mt-2 px-3 py-1.5 text-[11px] text-center font-bold"
                  style={gothicSlabStyle({
                    borderColor: MENU_PALETTE.goldLight,
                    innerBg: '#2e2212',
                    cracked: false,
                    borderPx: 2,
                  })}>
                  <span style={{color: MENU_PALETTE.goldBright}}>
                    WARNING: Fewer than 5 combatants in your warband!
                  </span>
                </div>
              )}
            </div>

            {/* 3 Mission Contract Scrolls in Pointed-Arch Stone Frames Linked by Hanging Iron Chains */}
            <div className="flex flex-col md:flex-row items-stretch justify-center gap-6 md:gap-0 pt-3">
              {campaign.availableContracts.map((c, idx) => {
                const isSelected = selectedContractId === c.id;
                const isBoss = c.isFinalBoss || c.isMiniBoss;
                const rewardBadge = getRewardCategoryBadge(c.rewardCategory);
                const enemyFac: FactionId = c.enemyFaction ?? 'necromortis';

                return (
                  <React.Fragment key={c.id}>
                    {idx > 0 && (
                      <div className="hidden md:flex items-start pt-10 shrink-0 pointer-events-none">
                        <GothicChainLink direction="horizontal" links={3} />
                      </div>
                    )}
                    <div
                      className="flex-1 min-w-0 max-w-[380px] mx-auto md:mx-0 w-full flex flex-col"
                      onClick={() => setSelectedContractId(c.id)}>
                      <GothicArchFrame
                        archWidth={108}
                        archHeight={16}
                        archWithSkull={!isBoss}
                        crownSkull={isBoss}
                        spires
                        skulls
                        active={isSelected && !isBoss}
                        boss={isBoss}
                        className="p-3 sm:p-3.5 h-full flex flex-col justify-between gap-3 cursor-pointer">
                        <div className="flex flex-col gap-2.5">
                          {/* Mission Type + Boss Stamp */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className="px-2 py-1"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '6px',
                                backgroundColor: MENU_PALETTE.stoneMid,
                                border: `1px solid ${MENU_PALETTE.goldMid}`,
                                color: MENU_PALETTE.goldBright,
                              }}>
                              {formatMissionType(c.missionType).toUpperCase()}
                            </span>
                            {c.isFinalBoss && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-1"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: MENU_PALETTE.brickMid,
                                  border: `1px solid ${MENU_PALETTE.goldBright}`,
                                  color: MENU_PALETTE.bone,
                                }}>
                                <PixelIcon kind="crown" size={10} />
                                <span>UNDERLORD</span>
                              </span>
                            )}
                            {c.isMiniBoss && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-1"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: MENU_PALETTE.brickDark,
                                  border: `1px solid ${MENU_PALETTE.brickLight}`,
                                  color: MENU_PALETTE.goldBright,
                                }}>
                                <PixelIcon kind="skull" size={10} />
                                <span>MINI-BOSS</span>
                              </span>
                            )}
                          </div>

                          {/* Aged Parchment Scroll Body with Wax Seal */}
                          <GothicParchmentCard
                            waxSealLabel={isBoss ? 'BOSS' : 'SEAL'}
                            highlight={isSelected}
                            className="p-3">
                            <h3
                              className="leading-snug pb-2 mb-2"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '9px',
                                color: MENU_PALETTE.ink,
                                borderBottom: `2px solid ${MENU_PALETTE.parchmentDark}`,
                              }}>
                              {c.rivalCellName}
                            </h3>

                            {/* Rival Faction Torn Banner Badge */}
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase" style={{color: MENU_PALETTE.inkSoft}}>
                                Rival:
                              </span>
                              <GothicTornBanner faction={enemyFac} compact>
                                <span style={{fontSize: '6px'}}>
                                  {FACTION_INFO[enemyFac].name.toUpperCase()}
                                </span>
                              </GothicTornBanner>
                            </div>

                            {/* Contract Terms */}
                            <div className="space-y-1.5 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold" style={{color: MENU_PALETTE.inkSoft}}>
                                  Payout:
                                </span>
                                <span
                                  className="px-1.5 py-0.5 font-bold inline-flex items-center gap-1"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '7px',
                                    backgroundColor: MENU_PALETTE.stoneDeep,
                                    border: `1px solid ${MENU_PALETTE.goldMid}`,
                                    color: MENU_PALETTE.goldBright,
                                  }}>
                                  <span>{getContractGuilderRangeText(c, campaign.difficulty)}</span>
                                  {getDifficultyModifiers(campaign.difficulty).incomePenaltyPct > 0 && (
                                    <span style={{color: MENU_PALETTE.brickLight, fontSize: '5px'}}>
                                      -{getDifficultyModifiers(campaign.difficulty).incomePenaltyPct}%
                                    </span>
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold" style={{color: MENU_PALETTE.inkSoft}}>
                                  Loot:
                                </span>
                                <GothicTornBanner tone={rewardBadge.tone} compact>
                                  <span style={{fontSize: '5px'}}>{rewardBadge.label}</span>
                                </GothicTornBanner>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold" style={{color: MENU_PALETTE.inkSoft}}>
                                  Turns:
                                </span>
                                <span
                                  className="font-mono font-bold"
                                  style={{color: c.missionType === 'root_out' ? MENU_PALETTE.ink : MENU_PALETTE.brickDark}}>
                                  {c.missionType === 'root_out'
                                    ? 'NO LIMIT'
                                    : `${getConfig('missionTurnLimit')} TURNS`}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold" style={{color: MENU_PALETTE.inkSoft}}>
                                  Store 25%:
                                </span>
                                <span
                                  className="font-bold"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '6px',
                                    color: c.hasStoreAfter ? '#1f5425' : MENU_PALETTE.inkSoft,
                                  }}>
                                  {c.hasStoreAfter ? 'OPEN AFTER' : 'CLOSED'}
                                </span>
                              </div>
                            </div>
                          </GothicParchmentCard>
                        </div>

                        <GothicStoneButton
                          primary={campaign.roster.length > 0 && (isSelected || !selectedContractId)}
                          danger={isBoss && !isSelected}
                          disabled={campaign.roster.length === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            gameAudio.playConfirmSelect();
                            onStartContract(c);
                          }}
                          className="mt-2 w-full min-h-[44px] text-[8px]">
                          <PixelIcon kind="sword" size={13} />
                          <span>ACCEPT / DEPLOY</span>
                        </GothicStoneButton>
                      </GothicArchFrame>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: WARBAND (Roster List + Pointed-Arch Dossier)              */}
        {/* ================================================================ */}
        {hubTab === 'roster' && (
          <div className="flex flex-col gap-4">
            {/* Level-Up Drawer */}
            {levelingUnit && (
              <GothicArchFrame
                archWidth={128}
                archHeight={16}
                archWithSkull
                spires
                active
                className="p-3 sm:p-4 flex flex-col gap-3">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pb-2"
                  style={{borderBottom: `2px solid ${MENU_PALETTE.goldDark}`}}>
                  <div className="flex items-center gap-2">
                    <PixelIcon kind="crown" size={15} />
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '9px',
                        color: MENU_PALETTE.greenBright,
                      }}>
                      LVL UP: {levelingUnit.name.toUpperCase()} ({levelingUnit.level}→
                      {levelingUnit.level + 1})
                    </span>
                  </div>
                  <GothicStoneButton
                    onClick={() => setLevelingUnitId(null)}
                    className="min-h-[32px] px-2.5 text-[7px]">
                    CANCEL
                  </GothicStoneButton>
                </div>

                {levelingUnit.tier !== 'minion' && (
                  <div className="space-y-1.5">
                    <div
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: MENU_PALETTE.goldBright,
                      }}>
                      1. ABILITY RANK UPGRADE (+1 RANK &amp; +1 LINKED CAT PT):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {UNIT_DEFS[levelingUnit.kind].abilities.map((abId) => {
                        const ab = ABILITY_DEFS[abId];
                        const curRank = levelingUnit.abilityRanks[abId] ?? 0;
                        const active =
                          (chosenAbility ?? UNIT_DEFS[levelingUnit.kind].abilities[0]) ===
                          abId;
                        return (
                          <button
                            key={abId}
                            type="button"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              setChosenAbility(abId);
                            }}
                            className="text-left p-2 cursor-pointer hover:brightness-110"
                            style={gothicSlabStyle({
                              active,
                              borderColor: active
                                ? MENU_PALETTE.greenBright
                                : MENU_PALETTE.goldDark,
                              innerBg: active ? '#182e1b' : MENU_PALETTE.stoneMid,
                              cracked: false,
                              borderPx: 2,
                            })}>
                            <div className="flex justify-between gap-2 mb-0.5">
                              <span
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '7px',
                                  color: active
                                    ? MENU_PALETTE.greenBright
                                    : MENU_PALETTE.bone,
                                }}>
                                {ab.name.toUpperCase()}
                              </span>
                              <span
                                className="font-mono text-[10px] font-bold"
                                style={{color: MENU_PALETTE.goldBright}}>
                                R{curRank}→{curRank + 1}
                              </span>
                            </div>
                            <div className="text-[10px]" style={{color: MENU_PALETTE.boneDim}}>
                              {ab.description}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '7px',
                      color: MENU_PALETTE.goldBright,
                    }}>
                    {levelingUnit.tier === 'minion'
                      ? '1. CHOOSE 1ST CATEGORY POINT:'
                      : '2. CHOOSE BONUS CATEGORY POINT:'}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['strength', 'dexterity', 'perception', 'intelligence'] as AttributeCategory[]).map((cat) => (
                      <GothicStoneButton
                        key={cat}
                        active={chosenCat1 === cat}
                        title={CATEGORY_DESCRIPTIONS[cat]}
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setChosenCat1(cat);
                        }}
                        className="min-h-[38px] text-[7px]">
                        {cat.slice(0, 3).toUpperCase()} ({levelingUnit.categories[cat]})
                      </GothicStoneButton>
                    ))}
                  </div>
                  <div className="text-[10px]" style={{color: MENU_PALETTE.boneDim}}>
                    {CATEGORY_DESCRIPTIONS[chosenCat1]}
                  </div>
                </div>

                {levelingUnit.tier === 'minion' && (
                  <div className="space-y-1.5">
                    <div
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: MENU_PALETTE.goldBright,
                      }}>
                      2. CHOOSE 2ND CATEGORY POINT:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['strength', 'dexterity', 'perception', 'intelligence'] as AttributeCategory[]).map((cat) => (
                        <GothicStoneButton
                          key={cat}
                          active={chosenCat2 === cat}
                          title={CATEGORY_DESCRIPTIONS[cat]}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setChosenCat2(cat);
                          }}
                          className="min-h-[38px] text-[7px]">
                          {cat.slice(0, 3).toUpperCase()}
                        </GothicStoneButton>
                      ))}
                    </div>
                    <div className="text-[10px]" style={{color: MENU_PALETTE.boneDim}}>
                      {CATEGORY_DESCRIPTIONS[chosenCat2]}
                    </div>
                  </div>
                )}

                <GothicStoneButton
                  primary
                  onClick={handleConfirmLevelUp}
                  className="w-full min-h-[44px] text-[9px]">
                  CONFIRM LEVEL UP
                </GothicStoneButton>
              </GothicArchFrame>
            )}

            {/* Armory Stash & Auxiliaries Row */}
            <GothicStonePanel className="p-3 flex flex-col gap-3" rivets>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <GothicTornBanner tone="gold" compact>
                  <span style={{fontSize: '6px'}}>ARMORY STASH</span>
                </GothicTornBanner>
                {campaign.equipmentStash.length === 0 &&
                campaign.consumableStash.length === 0 ? (
                  <span style={{color: MENU_PALETTE.boneDim}}>
                    Empty — buy gear in the Black Market or loot missions.
                  </span>
                ) : (
                  <>
                    {campaign.equipmentStash.map((eq, idx) => (
                      <span
                        key={`${eq}_${idx}`}
                        className="px-2 py-0.5 font-mono text-[10px]"
                        style={{
                          backgroundColor: MENU_PALETTE.stoneMid,
                          border: `1px solid ${MENU_PALETTE.goldMid}`,
                          color: MENU_PALETTE.goldBright,
                        }}>
                        {EQUIPMENT_DEFS[eq].name}
                      </span>
                    ))}
                    {campaign.consumableStash.map((cs, idx) => (
                      <span
                        key={`${cs}_${idx}`}
                        className="px-2 py-0.5 font-mono text-[10px]"
                        style={{
                          backgroundColor: '#162b19',
                          border: `1px solid ${MENU_PALETTE.greenAccent}`,
                          color: MENU_PALETTE.greenBright,
                        }}>
                        {CONSUMABLE_DEFS[cs].name}
                      </span>
                    ))}
                  </>
                )}
              </div>

              {campaign.auxiliaries.length > 0 && (
                <>
                  <GothicChainDivider withSkull={false} />
                  <div className="space-y-2">
                    <div
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: MENU_PALETTE.blueLight,
                      }}>
                      WARBAND AUXILIARIES
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {campaign.auxiliaries.map((aux) => {
                        const def = AUXILIARY_DEFS[aux.kind];
                        const repairCost = getAuxRepairCost(aux.kind);
                        return (
                          <div
                            key={aux.id}
                            className="p-2 flex items-center justify-between gap-2"
                            style={gothicSlabStyle({
                              borderColor: aux.broken
                                ? MENU_PALETTE.brickLight
                                : MENU_PALETTE.blueLight,
                              innerBg: aux.broken
                                ? '#241116'
                                : MENU_PALETTE.indigoDeep,
                              cracked: false,
                              borderPx: 2,
                            })}>
                            <div className="flex items-center gap-2 min-w-0">
                              <GothicSpriteFrame
                                assetKey={def.assetKey}
                                size={42}
                                dead={aux.broken}
                                borderColor={
                                  aux.broken
                                    ? MENU_PALETTE.brickLight
                                    : MENU_PALETTE.blueLight
                                }
                              />
                              <div className="min-w-0">
                                <div
                                  className="truncate"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '7px',
                                    color: MENU_PALETTE.bone,
                                  }}>
                                  {def.name.toUpperCase()}
                                </div>
                                <div
                                  className="text-[10px] font-mono mt-0.5"
                                  style={{
                                    color: aux.broken
                                      ? MENU_PALETTE.brickLight
                                      : MENU_PALETTE.greenBright,
                                  }}>
                                  {aux.broken
                                    ? 'BROKEN'
                                    : def.indestructible
                                    ? 'INDESTRUCTIBLE'
                                    : `${def.maxHp} HP${def.range ? ` • R${def.range}` : ''}${def.cooldown ? ` • CD${def.cooldown}` : ''}`}
                                </div>
                              </div>
                            </div>
                            {aux.broken && (
                              <GothicStoneButton
                                primary={campaign.guilders >= repairCost}
                                disabled={campaign.guilders < repairCost}
                                onClick={() => handleRepairAux(aux.id)}
                                className="shrink-0 min-h-[34px] px-2 text-[6px]">
                                REPAIR ({repairCost} Guilders)
                              </GothicStoneButton>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </GothicStonePanel>

            {/* 2-Column Split: Left Roster Cards | Right Pointed-Arch Dossier */}
            {campaign.roster.length === 0 ? (
              <GothicStonePanel className="p-8 text-center" rivets skulls>
                <div
                  style={{
                    ...PIXEL_TEXT_STYLE,
                    fontSize: '9px',
                    color: MENU_PALETTE.brickLight,
                  }}>
                  NO COMBATANTS IN WARBAND
                </div>
              </GothicStonePanel>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-2">
                {/* LEFT COLUMN: Roster Cards */}
                <div className="lg:col-span-5 flex flex-col gap-2 max-h-[680px] overflow-y-auto pr-1">
                  {campaign.roster.map((u) => {
                    const def = UNIT_DEFS[u.kind];
                    const maxHp = getUnitMaxHp(u);
                    const xpNeed = getXpToNextLevel(u.level);
                    const canLevel = u.xp >= xpNeed;
                    const active = selectedUnit?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setSelectedUnitId(u.id);
                          setDismissConfirmId(null);
                        }}
                        className="relative w-full text-left p-2.5 flex items-center gap-2.5 cursor-pointer hover:brightness-110"
                        style={gothicSlabStyle({
                          active,
                          borderColor: canLevel
                            ? MENU_PALETTE.greenBright
                            : active
                            ? MENU_PALETTE.goldBright
                            : MENU_PALETTE.goldDark,
                          innerBg: active
                            ? MENU_PALETTE.indigoMid
                            : MENU_PALETTE.stoneDeep,
                          cracked: true,
                          borderPx: 2,
                        })}>
                        <GothicSpriteFrame
                          assetKey={def.assetKey}
                          size={48}
                          active={active}
                        />
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="truncate"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '7px',
                                color: active
                                  ? MENU_PALETTE.goldBright
                                  : MENU_PALETTE.bone,
                              }}>
                              {u.name.toUpperCase()}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {canLevel && (
                                <span
                                  className="px-1 py-[2px]"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '5px',
                                    backgroundColor: '#1f5425',
                                    border: `1px solid ${MENU_PALETTE.greenBright}`,
                                    color: MENU_PALETTE.greenBright,
                                  }}>
                                  LVL UP!
                                </span>
                              )}
                              <span
                                className="px-1 py-[2px]"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '6px',
                                  backgroundColor: MENU_PALETTE.stoneMid,
                                  border: `1px solid ${MENU_PALETTE.goldMid}`,
                                  color: MENU_PALETTE.goldLight,
                                }}>
                                LV{u.level}
                              </span>
                            </div>
                          </div>

                          <GothicPixelBar
                            variant="hp"
                            value={maxHp}
                            max={maxHp}
                            label={`HP ${maxHp}/${maxHp}`}
                            height={12}
                          />
                          <GothicPixelBar
                            variant={canLevel ? 'xp_ready' : 'xp'}
                            value={u.xp}
                            max={xpNeed}
                            label={`XP ${u.xp}/${xpNeed}`}
                            height={11}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* RIGHT COLUMN: Pointed-Arch Dossier */}
                {selectedUnit && (() => {
                  const def = UNIT_DEFS[selectedUnit.kind];
                  const maxHp = getUnitMaxHp(selectedUnit);
                  const maxMana = getUnitMaxMana(selectedUnit);
                  const baseAp = getConfig('baseActionPoints') + def.baseApOffset;
                  const xpNeed = getXpToNextLevel(selectedUnit.level);
                  const canLevel = selectedUnit.xp >= xpNeed;

                  return (
                    <GothicArchFrame
                      archWidth={136}
                      archHeight={18}
                      archWithSkull
                      spires
                      skulls
                      active={canLevel}
                      className="lg:col-span-7 p-3.5 sm:p-4 flex flex-col gap-3">
                      {/* Dossier Header */}
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <GothicSpriteFrame
                            assetKey={def.assetKey}
                            size={68}
                            active
                          />
                          <div className="min-w-0 flex-1 flex flex-col gap-1">
                            <h3
                              className="leading-snug"
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '9px',
                                color: MENU_PALETTE.goldBright,
                              }}>
                              {selectedUnit.name.toUpperCase()}
                            </h3>
                            <div
                              className="text-[10px] font-mono"
                              style={{color: MENU_PALETTE.boneDim}}>
                              {def.name} ({def.tier.toUpperCase()}) • LV.{selectedUnit.level}
                            </div>
                            <div className="flex flex-col gap-1 mt-1 max-w-sm">
                              <GothicPixelBar
                                variant="hp"
                                value={maxHp}
                                max={maxHp}
                                label={`HP ${maxHp}/${maxHp}`}
                                height={13}
                              />
                              <GothicPixelBar
                                variant="ap"
                                value={baseAp}
                                max={5}
                                blocks={5}
                                label={`AP ${baseAp}`}
                                height={12}
                              />
                              <GothicPixelBar
                                variant="mana"
                                value={maxMana}
                                max={maxMana}
                                label={`MP ${maxMana}/${maxMana}`}
                                height={12}
                              />
                              <GothicPixelBar
                                variant={canLevel ? 'xp_ready' : 'xp'}
                                value={selectedUnit.xp}
                                max={xpNeed}
                                label={`XP ${selectedUnit.xp}/${xpNeed}`}
                                height={12}
                              />
                            </div>
                          </div>
                        </div>

                        {canLevel && (
                          <GothicStoneButton
                            primary
                            onClick={() => {
                              gameAudio.playConfirmSelect();
                              setLevelingUnitId(selectedUnit.id);
                              setChosenAbility(
                                UNIT_DEFS[selectedUnit.kind].abilities[0] ?? null,
                              );
                            }}
                            className="min-h-[40px] px-3 text-[8px]">
                            <PixelIcon kind="crown" size={13} />
                            <span>LVL UP!</span>
                          </GothicStoneButton>
                        )}
                      </div>

                      <GothicChainDivider withSkull />

                      {/* Aged Parchment Full 17-Attribute Stat Sheet */}
                      <RosterUnitFullStats unit={selectedUnit} variant="parchment" />

                      <GothicChainDivider withSkull={false} />

                      {/* Equipment, Consumables & Dismiss Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        {!def.canUseGear ? (
                          <span
                            className="px-2 py-1 font-bold"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '6px',
                              backgroundColor: MENU_PALETTE.brickDark,
                              border: `1px solid ${MENU_PALETTE.brickLight}`,
                              color: MENU_PALETTE.bone,
                            }}>
                            NO GEAR / CONSUMABLES ALLOWED
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Gear Slot */}
                            {selectedUnit.equipment ? (
                              <GothicStoneButton
                                onClick={() => handleUnequipItem(selectedUnit.id)}
                                title={EQUIPMENT_DEFS[selectedUnit.equipment].description}
                                className="min-h-[36px] px-2 text-[7px]">
                                <GothicSpriteFrame
                                  assetKey={EQUIPMENT_DEFS[selectedUnit.equipment].assetKey}
                                  size={22}
                                />
                                <span>
                                  {EQUIPMENT_DEFS[selectedUnit.equipment].name.toUpperCase()} ✕
                                </span>
                              </GothicStoneButton>
                            ) : campaign.equipmentStash.length > 0 ? (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value)
                                    handleEquipItem(
                                      selectedUnit.id,
                                      e.target.value as EquipmentId,
                                    );
                                }}
                                className="px-2 py-1.5 text-[11px] font-mono cursor-pointer"
                                style={{
                                  borderRadius: 0,
                                  backgroundColor: MENU_PALETTE.stoneMid,
                                  border: `2px solid ${MENU_PALETTE.goldMid}`,
                                  color: MENU_PALETTE.bone,
                                }}>
                                <option value="">+ EQUIP GEAR</option>
                                {campaign.equipmentStash.map((eq, i) => (
                                  <option key={`${eq}_${i}`} value={eq}>
                                    {EQUIPMENT_DEFS[eq].name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <GothicPlaque label="GEAR" value="EMPTY" tone="stone" />
                            )}

                            {/* Consumable Slot */}
                            {selectedUnit.consumable ? (
                              <GothicStoneButton
                                onClick={() => handleUnequipConsumable(selectedUnit.id)}
                                title={CONSUMABLE_DEFS[selectedUnit.consumable].description}
                                className="min-h-[36px] px-2 text-[7px]">
                                <GothicSpriteFrame
                                  assetKey={CONSUMABLE_DEFS[selectedUnit.consumable].assetKey}
                                  size={22}
                                />
                                <span>
                                  {CONSUMABLE_DEFS[selectedUnit.consumable].name.toUpperCase()} ✕
                                </span>
                              </GothicStoneButton>
                            ) : campaign.consumableStash.length > 0 ? (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value)
                                    handleEquipConsumable(
                                      selectedUnit.id,
                                      e.target.value as ConsumableId,
                                    );
                                }}
                                className="px-2 py-1.5 text-[11px] font-mono cursor-pointer"
                                style={{
                                  borderRadius: 0,
                                  backgroundColor: MENU_PALETTE.stoneMid,
                                  border: `2px solid ${MENU_PALETTE.greenAccent}`,
                                  color: MENU_PALETTE.bone,
                                }}>
                                <option value="">+ EQUIP POTION</option>
                                {campaign.consumableStash.map((cs, i) => (
                                  <option key={`${cs}_${i}`} value={cs}>
                                    {CONSUMABLE_DEFS[cs].name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <GothicPlaque label="POT" value="EMPTY" tone="stone" />
                            )}
                          </div>
                        )}

                        {/* Safe Dismiss Action */}
                        <div className="flex items-center gap-1.5 ml-auto">
                          {dismissConfirmId === selectedUnit.id ? (
                            <>
                              <GothicStoneButton
                                danger
                                onClick={() => handleDismissUnit(selectedUnit.id)}
                                className="min-h-[34px] px-2 text-[6px]">
                                CONFIRM DISMISS
                              </GothicStoneButton>
                              <GothicStoneButton
                                onClick={() => setDismissConfirmId(null)}
                                className="min-h-[34px] px-2 text-[6px]">
                                KEEP
                              </GothicStoneButton>
                            </>
                          ) : (
                            <GothicStoneButton
                              danger
                              onClick={() => {
                                gameAudio.playCrispClick();
                                setDismissConfirmId(selectedUnit.id);
                              }}
                              className="min-h-[34px] px-2 text-[6px]">
                              DISMISS
                            </GothicStoneButton>
                          )}
                        </div>
                      </div>
                    </GothicArchFrame>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: MARKET (8-Slot Black Market OR Sealed Vault Plaque)       */}
        {/* ================================================================ */}
        {hubTab === 'store' && (
          <GothicArchFrame
            archWidth={150}
            archHeight={18}
            archWithSkull
            spires
            skulls
            active={campaign.storeOpen}
            className="p-3 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <GothicTornBanner
                  tone={campaign.storeOpen ? 'gold' : 'brick'}
                  withRod>
                  <PixelIcon
                    kind={campaign.storeOpen ? 'crown' : 'chain'}
                    size={13}
                  />
                  <span style={{fontSize: '9px'}}>MARKET</span>
                </GothicTornBanner>
                <div className="text-[11px]" style={{color: MENU_PALETTE.boneDim}}>
                  8 un-rerollable offerings • Refreshes only when a new Market opens.
                </div>
              </div>
              <GothicPlaque
                label="PURSE"
                value={`${campaign.guilders} Guilders`}
                tone="gold"
              />
            </div>

            <GothicChainDivider withSkull />

            {!campaign.storeOpen ? (
              /* DRAMATIC CHAINED CARVED-STONE SEALED VAULT PLAQUE */
              <div className="py-6 sm:py-10 flex items-center justify-center">
                <div
                  className="relative w-full max-w-lg p-6 sm:p-8 flex flex-col items-center justify-center gap-3 text-center overflow-hidden"
                  style={gothicSlabStyle({
                    borderColor: MENU_PALETTE.brickLight,
                    outerColor: MENU_PALETTE.outlineDark,
                    innerBg: '#1b1218',
                    cracked: true,
                    borderPx: 2,
                  })}>
                  <GothicCrossedChains />
                  <div className="relative z-10 flex flex-col items-center gap-3">
                    <GothicWaxSeal label="SEALED" size={44} tone="brick" />
                    <div
                      className="px-4 py-2"
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        ...gothicSlabStyle({
                          borderColor: MENU_PALETTE.brickLight,
                          innerBg: MENU_PALETTE.stoneDeep,
                          cracked: false,
                          borderPx: 2,
                        }),
                        fontSize: '12px',
                        color: MENU_PALETTE.brickLight,
                      }}>
                      MARKET CLOSED
                    </div>
                    <div
                      className="px-3 py-2 text-[11px] font-bold leading-snug max-w-sm"
                      style={gothicParchmentStyle()}>
                      The Black-Market vaults remain chained shut. Complete a contract with a 25% Market roll to break the wax seal.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* 8 UN-REROLLABLE MERCHANT STALLS */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                {campaign.storeOffers.map((offer) => {
                  const assetKey =
                    offer.category === 'unit'
                      ? UNIT_DEFS[offer.itemKey as UnitKind].assetKey
                      : offer.category === 'equipment'
                      ? EQUIPMENT_DEFS[offer.itemKey as EquipmentId].assetKey
                      : offer.category === 'consumable'
                      ? CONSUMABLE_DEFS[offer.itemKey as ConsumableId].assetKey
                      : AUXILIARY_DEFS[offer.itemKey as AuxiliaryKind].assetKey;

                  const rosterFull =
                    offer.category === 'unit' &&
                    campaign.roster.length >= getConfig('maxRosterSize');
                  const canBuy =
                    !offer.purchased &&
                    campaign.guilders >= offer.cost &&
                    !rosterFull;

                  const preview =
                    offer.category === 'unit' ? offer.previewUnit : undefined;
                  const unitDef = preview ? UNIT_DEFS[preview.kind] : null;
                  const rolledAbilities = preview
                    ? (
                        Object.entries(preview.abilityRanks) as Array<
                          [AbilityId, number]
                        >
                      ).filter(([, rk]) => rk > 0)
                    : [];
                  const previewMelee = preview
                    ? getMeleeDamageRange(preview.kind, preview.stats)
                    : null;
                  const minionInnate = preview
                    ? getMinionInnateInfo(preview.kind)
                    : null;

                  const typeTone =
                    offer.category === 'unit'
                      ? 'brick'
                      : offer.category === 'equipment'
                      ? 'gold'
                      : offer.category === 'consumable'
                      ? 'green'
                      : 'blue';

                  return (
                    <div
                      key={offer.id}
                      className="relative flex flex-col gap-2 p-2.5"
                      style={{
                        ...gothicSlabStyle({
                          active: canBuy && Boolean(preview),
                          borderColor: offer.purchased
                            ? MENU_PALETTE.slateMid
                            : preview
                            ? MENU_PALETTE.goldLight
                            : MENU_PALETTE.goldMid,
                          innerBg: offer.purchased
                            ? MENU_PALETTE.slateDark
                            : MENU_PALETTE.stoneMid,
                          cracked: !offer.purchased,
                          borderPx: 2,
                        }),
                        opacity: offer.purchased ? 0.65 : 1,
                      }}>
                      {/* Wax Seal Price Tag / Sold Stamp */}
                      <div className="absolute -top-2.5 -right-2 z-10 pointer-events-none">
                        <GothicWaxSeal
                          label={offer.purchased ? 'SOLD' : `${offer.cost} Guilders`}
                          size={32}
                          tone={
                            offer.purchased
                              ? 'brick'
                              : canBuy
                              ? 'gold'
                              : 'brick'
                          }
                        />
                      </div>

                      <div className="flex items-start gap-2 pr-5">
                        <GothicSpriteFrame
                          assetKey={assetKey}
                          size={48}
                          dead={offer.purchased}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="leading-snug truncate"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '7px',
                              color: offer.purchased
                                ? MENU_PALETTE.slateText
                                : MENU_PALETTE.bone,
                            }}>
                            {offer.name.toUpperCase()}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <GothicTornBanner tone={typeTone} compact>
                              <span style={{fontSize: '5px'}}>
                                {preview && unitDef
                                  ? unitDef.tier.toUpperCase()
                                  : offer.category.toUpperCase()}
                              </span>
                            </GothicTornBanner>
                            {preview && (
                              <span
                                className="px-1 py-[1px]"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '5px',
                                  backgroundColor: MENU_PALETTE.stoneDeep,
                                  border: `1px solid ${MENU_PALETTE.goldMid}`,
                                  color: MENU_PALETTE.goldBright,
                                }}>
                                LV{preview.level}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {preview && unitDef && previewMelee ? (
                        <div className="flex flex-col gap-1.5 flex-1">
                          {/* Rolled Stats Parchment Slip */}
                          <div
                            className="p-1.5 text-[9px] font-mono leading-tight"
                            style={gothicParchmentStyle()}>
                            <div className="font-bold">
                              HP {getUnitMaxHp(preview)} • MP{' '}
                              {getUnitMaxMana(preview)} • AP{' '}
                              {getConfig('baseActionPoints') + unitDef.baseApOffset}
                            </div>
                            <div>
                              DMG {previewMelee.min}-{previewMelee.max}
                              {unitDef.baseRange > 1 ? ` • RNG ${unitDef.baseRange}` : ''} • INIT{' '}
                              {preview.stats.initiative >= 0 ? '+' : ''}
                              {preview.stats.initiative}
                            </div>
                            <div>
                              STR {preview.categories.strength} DEX{' '}
                              {preview.categories.dexterity} PER{' '}
                              {preview.categories.perception} INT{' '}
                              {preview.categories.intelligence}
                            </div>
                            <div>
                              SPD {preview.stats.speed} (
                              {getUnitEffectiveSpacesPerAp({
                                stats: preview.stats,
                              }).toFixed(1)}
                              /AP)
                            </div>
                            {(preview.categories.intelligence > 0 ||
                              preview.stats.resistance !== 0 ||
                              preview.stats.potency !== 0 ||
                              preview.stats.power !== 0) && (
                              <div style={{color: MENU_PALETTE.blueDark}} className="font-bold">
                                PWR{' '}
                                {(preview.stats.power +
                                  (preview.abilityRanks.phylactery ?? 0)) *
                                  5}
                                % • RES {preview.stats.resistance * 10}% • POT{' '}
                                {preview.stats.potency * 10}%
                              </div>
                            )}
                          </div>

                          {/* Pre-Purchase Rolled Skill Previews */}
                          <div
                            className="p-1.5 space-y-1 flex-1"
                            style={{
                              backgroundColor: MENU_PALETTE.stoneDeep,
                              border: `1px solid ${MENU_PALETTE.outlinePurple}`,
                            }}>
                            <div
                              style={{
                                ...PIXEL_TEXT_STYLE,
                                fontSize: '5px',
                                color: MENU_PALETTE.goldLight,
                              }}>
                              {rolledAbilities.length > 0
                                ? 'ROLLED SKILLS:'
                                : 'INNATE PASSIVE:'}
                            </div>
                            {rolledAbilities.length > 0 ? (
                              rolledAbilities.map(([abId, rk]) => {
                                const ab = ABILITY_DEFS[abId];
                                const tag = getAbilityTypeTag(abId);
                                return (
                                  <div
                                    key={abId}
                                    className="p-1 space-y-0.5"
                                    style={{
                                      backgroundColor: MENU_PALETTE.indigoDeep,
                                      border: `1px solid ${tag.border}`,
                                    }}>
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span
                                        style={{
                                          ...PIXEL_TEXT_STYLE,
                                          fontSize: '5px',
                                          color: MENU_PALETTE.bone,
                                        }}>
                                        {ab.name.toUpperCase()}
                                      </span>
                                      <span
                                        style={{
                                          ...PIXEL_TEXT_STYLE,
                                          fontSize: '5px',
                                          color: tag.color,
                                        }}>
                                        R{rk}
                                      </span>
                                    </div>
                                    <div
                                      className="text-[8px] font-mono"
                                      style={{color: MENU_PALETTE.blueLight}}>
                                      {formatAbilityCostLine(abId)}
                                    </div>
                                    <div
                                      className="text-[9px] leading-snug"
                                      style={{color: MENU_PALETTE.boneDim}}>
                                      {ab.description}
                                    </div>
                                  </div>
                                );
                              })
                            ) : (
                              minionInnate && (
                                <div
                                  className="p-1"
                                  style={{
                                    backgroundColor: '#142617',
                                    border: `1px solid ${MENU_PALETTE.greenAccent}`,
                                  }}>
                                  <div
                                    style={{
                                      ...PIXEL_TEXT_STYLE,
                                      fontSize: '5px',
                                      color: MENU_PALETTE.greenBright,
                                    }}>
                                    {minionInnate.name.toUpperCase()}
                                  </div>
                                  <div
                                    className="text-[9px] leading-snug mt-0.5"
                                    style={{color: MENU_PALETTE.boneDim}}>
                                    {minionInnate.detail}
                                  </div>
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      ) : (
                        <div
                          className="p-2 text-[10px] leading-snug flex-1"
                          style={gothicParchmentStyle()}>
                          {offer.description}
                        </div>
                      )}

                      <GothicStoneButton
                        primary={canBuy}
                        disabled={!canBuy}
                        onClick={() => onBuyStoreOffer(offer)}
                        className="w-full min-h-[38px] text-[7px]">
                        {offer.purchased
                          ? 'SOLD'
                          : rosterFull
                          ? 'ROSTER FULL'
                          : `BUY — ${offer.cost} Guilders`}
                      </GothicStoneButton>
                    </div>
                  );
                })}
              </div>
            )}
          </GothicArchFrame>
        )}
      </div>
    </GothicPageShell>
  );
}

// ============================================================================
// POST-BATTLE AFTERMATH REPORT
// ============================================================================

export function AftermathScreen({
  report,
  onContinue,
}: {
  report: AftermathReport;
  onContinue: () => void;
}) {
  const isWin = report.outcome === 'victory';
  const isFailed = report.outcome === 'failed';
  const isRetreat = report.outcome === 'retreat';
  const isDefeat = report.outcome === 'defeat';
  const isNonFatalFailure = isFailed || isRetreat;

  const heading = isWin
    ? 'CONTRACT FULFILLED'
    : isFailed
    ? 'MISSION FAILED'
    : isRetreat
    ? 'TACTICAL RETREAT'
    : 'WARBAND ANNIHILATED';

  return (
    <GothicPageShell>
      <div className="min-h-full flex flex-col items-center justify-center py-6">
        <GothicArchFrame
          archWidth={140}
          archHeight={18}
          archWithSkull={!isDefeat}
          crownSkull={isDefeat}
          spires
          skulls
          boss={isDefeat}
          active={isWin}
          className="w-full max-w-lg p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-col items-center gap-2 text-center">
            <GothicTornBanner
              tone={isDefeat ? 'brick' : isNonFatalFailure ? 'gold' : 'green'}
              withRod>
              <span style={{fontSize: '9px'}}>{heading}</span>
            </GothicTornBanner>
            <div
              className="text-[11px] flex flex-wrap items-center justify-center gap-1.5"
              style={{color: MENU_PALETTE.boneDim}}>
              <span>
                M{report.missionNumber} — {report.rivalCellName} (
                {formatMissionType(report.missionType)})
              </span>
              <GothicTornBanner
                faction={report.enemyFaction ?? 'necromortis'}
                compact>
                <span style={{fontSize: '5px'}}>
                  {FACTION_INFO[report.enemyFaction ?? 'necromortis'].shortName.toUpperCase()}
                </span>
              </GothicTornBanner>
            </div>
          </div>

          {(isNonFatalFailure || isDefeat) && (
            <GothicParchmentCard waxSealLabel="FAIL" className="p-2.5 text-center">
              <div className="text-[11px] font-bold">
                {report.failureReason ??
                  (isDefeat
                    ? 'All warband combatants have fallen.'
                    : 'Returning with 0 XP and 0 Guilders.')}
              </div>
            </GothicParchmentCard>
          )}

          <GothicParchmentCard className="p-2.5 grid grid-cols-2 gap-2 text-[11px] font-bold">
            <div>
              Guilders:{' '}
              <span style={{color: isWin ? '#1f5425' : MENU_PALETTE.inkSoft}}>
                {isWin ? `+${report.guildersEarned} Guilders` : '0 Guilders'}
              </span>
            </div>
            <div>
              XP:{' '}
              <span style={{color: isWin ? '#273d5e' : MENU_PALETTE.inkSoft}}>
                {isWin ? `+${report.xpPerSurvivor} Shared` : '0'}
              </span>
            </div>
            <div>Corpses: {report.corpsesLeft}</div>
            <div>Score: {isWin ? `+${report.scoreEarned}` : '0'}</div>
          </GothicParchmentCard>

          {report.bonusLootText && isWin && (
            <div
              className="p-2 text-center"
              style={gothicSlabStyle({
                borderColor: MENU_PALETTE.goldBright,
                innerBg: '#2e2212',
                cracked: false,
                borderPx: 2,
              })}>
              <span
                style={{
                  ...PIXEL_TEXT_STYLE,
                  fontSize: '7px',
                  color: MENU_PALETTE.goldBright,
                }}>
                {report.bonusLootText}
              </span>
            </div>
          )}

          {report.unlockedDifficulty && (
            <div
              className="p-2 text-center"
              style={gothicSlabStyle({
                borderColor: MENU_PALETTE.greenBright,
                innerBg: '#162b19',
                cracked: false,
                borderPx: 2,
              })}>
              <span
                style={{
                  ...PIXEL_TEXT_STYLE,
                  fontSize: '7px',
                  color: MENU_PALETTE.greenBright,
                }}>
                DIFFICULTY {report.unlockedDifficulty} ({getDifficultyModifiers(report.unlockedDifficulty).name}) UNLOCKED!
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div
              className="p-2"
              style={gothicSlabStyle({
                borderColor: MENU_PALETTE.greenAccent,
                innerBg: MENU_PALETTE.stoneMid,
                cracked: false,
                borderPx: 2,
              })}>
              <div
                className="mb-1.5"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  fontSize: '6px',
                  color: MENU_PALETTE.greenBright,
                }}>
                SURVIVORS ({report.survivors.length})
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {report.survivorEntries
                  ? report.survivorEntries.map((entry, i) => (
                      <div key={i} className="flex items-center gap-1.5 min-w-0">
                        <GothicSpriteFrame
                          assetKey={UNIT_DEFS[entry.kind].assetKey}
                          size={24}
                        />
                        <span className="truncate">{entry.name}</span>
                      </div>
                    ))
                  : report.survivors.map((name, i) => (
                      <div key={i} className="truncate">
                        {name}
                      </div>
                    ))}
                {report.survivors.length === 0 && (
                  <span style={{color: MENU_PALETTE.slateText}}>None</span>
                )}
              </div>
            </div>

            <div
              className="p-2"
              style={gothicSlabStyle({
                borderColor: MENU_PALETTE.brickLight,
                innerBg: '#241116',
                cracked: false,
                borderPx: 2,
              })}>
              <div
                className="mb-1.5"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  fontSize: '6px',
                  color: MENU_PALETTE.brickLight,
                }}>
                LOSSES ({report.fallenNames.length})
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {report.fallenEntries
                  ? report.fallenEntries.map((entry, i) => (
                      <div key={i} className="flex items-center gap-1.5 min-w-0">
                        <GothicSpriteFrame
                          assetKey={UNIT_DEFS[entry.kind].assetKey}
                          size={24}
                          dead
                        />
                        <span className="truncate">{entry.name}</span>
                      </div>
                    ))
                  : report.fallenNames.map((name, i) => (
                      <div key={i} className="truncate">
                        {name}
                      </div>
                    ))}
                {report.fallenNames.length === 0 && (
                  <span style={{color: MENU_PALETTE.greenBright}}>
                    No casualties!
                  </span>
                )}
              </div>
            </div>
          </div>

          <GothicStoneButton
            primary={!isDefeat}
            danger={isDefeat}
            onClick={() => {
              gameAudio.playConfirmSelect();
              onContinue();
            }}
            className="w-full min-h-[46px] text-[8px]">
            {isDefeat
              ? 'FACE CAMPAIGN DEFEAT'
              : report.campaignComplete
              ? 'CLAIM TRELVARK THRONE'
              : 'RETURN TO CAMPAIGN HUB'}
          </GothicStoneButton>
        </GothicArchFrame>
      </div>
    </GothicPageShell>
  );
}
