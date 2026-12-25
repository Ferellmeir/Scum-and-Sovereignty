import type {
  AftermathReport,
  BattleState,
  CampaignScreen,
  CampaignState,
  MissionContract,
} from '../game/types';

export type CooperativeEventType =
  | 'campaign'
  | 'mission-vote'
  | 'deployment-ready'
  | 'battle-state'
  | 'battle-finished'
  | 'coop-save-request'
  | 'coop-save'
  | 'coop-load-request'
  | 'coop-load';

export interface CooperativeEvent {
  game: 'scum-sovereignty-coop';
  version: 1;
  sender: string;
  type: CooperativeEventType;
  payload: unknown;
}

export interface CooperativeCampaignSnapshot {
  campaign: CampaignState;
}

export interface CooperativeMissionVote {
  contractId: string;
  contract: MissionContract;
}

export interface CooperativeGameSave {
  version: 1;
  hostPlayerId: string;
  guestPlayerId: string;
  hostCampaign: CampaignState;
  guestCampaign: CampaignState;
  battle: string | null;
  campaignScreen: CampaignScreen;
  score: number;
  aftermathReport: AftermathReport | null;
  savedAt: number;
}

const COOP_SAVE_STORAGE_KEY = 'scum_and_sovereignty_coop_save_v1';

export function saveCooperativeGame(save: CooperativeGameSave): boolean {
  try {
    localStorage.setItem(COOP_SAVE_STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function loadCooperativeGame(): CooperativeGameSave | null {
  try {
    const raw = localStorage.getItem(COOP_SAVE_STORAGE_KEY);
    if (!raw) return null;
    const save = JSON.parse(raw) as CooperativeGameSave;
    if (
      save?.version !== 1 ||
      !save.hostCampaign ||
      !Array.isArray(save.hostCampaign.roster) ||
      !save.guestCampaign ||
      !Array.isArray(save.guestCampaign.roster) ||
      typeof save.hostPlayerId !== 'string' ||
      typeof save.guestPlayerId !== 'string' ||
      !['RECRUIT', 'HUB', 'BATTLE', 'AFTERMATH'].includes(save.campaignScreen)
    ) {
      return null;
    }
    return save;
  } catch {
    return null;
  }
}

export function isCooperativeEvent(value: unknown): value is CooperativeEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as Partial<CooperativeEvent>;
  return (
    event.game === 'scum-sovereignty-coop' &&
    event.version === 1 &&
    typeof event.sender === 'string' &&
    typeof event.type === 'string'
  );
}

export function encodeBattleState(battle: BattleState): string {
  return JSON.stringify(battle, (_key, value) => {
    if (value instanceof Set) {
      return {$coopType: 'Set', values: Array.from(value)};
    }
    if (ArrayBuffer.isView(value)) {
      return {
        $coopType: value.constructor.name,
        values: Array.from(value as unknown as ArrayLike<number>),
      };
    }
    return value;
  });
}

export function decodeBattleState(serialized: unknown): BattleState | null {
  if (typeof serialized !== 'string') return null;

  try {
    const parsed = JSON.parse(serialized, (_key, value) => {
      if (!value || typeof value !== 'object' || !('$coopType' in value)) {
        return value;
      }
      if (value.$coopType === 'Set' && Array.isArray(value.values)) {
        return new Set(value.values);
      }
      if (!Array.isArray(value.values)) return value;

      const values = value.values as number[];
      switch (value.$coopType) {
        case 'Uint8Array':
          return new Uint8Array(values);
        case 'Uint8ClampedArray':
          return new Uint8ClampedArray(values);
        case 'Uint16Array':
          return new Uint16Array(values);
        case 'Int8Array':
          return new Int8Array(values);
        case 'Int16Array':
          return new Int16Array(values);
        case 'Int32Array':
          return new Int32Array(values);
        case 'Float32Array':
          return new Float32Array(values);
        case 'Float64Array':
          return new Float64Array(values);
        default:
          return value;
      }
    }) as BattleState;

    if (!parsed?.map || !Array.isArray(parsed.units) || !parsed.contract) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
