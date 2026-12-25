// tslint:disable
/* eslint-disable */
import {
  Info,
  Maximize2,
  Minimize2,
  Play,
  RotateCw,
  Save,
  FolderOpen,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ASSETS_MANIFEST,
  BGM_BATTLE_URL,
  BGM_HUB_URL,
  getConfig,
  THEME,
} from './constants';
import {
  AftermathScreen,
  CampaignHub,
  RecruitmentScreen,
} from './game/CampaignUI';
import {
  ActiveGreenCornerAccents,
  CornerRivets,
  CornerSpire,
  GOTHIC_PALETTE,
  GothicApBar,
  GothicHpBar,
  GothicManaBar,
  gothicSlabStyle,
  GothicUtilityButton,
  IronChainSegment,
  PIXEL_TEXT_STYLE,
  PixelIcon,
  PixelSkull,
  PointedArchCap,
  resolveActionIcon,
} from './game/GothicPixelHUD';
import {HowToPlayModal, TitleScreen} from './game/TitleScreen';
import {
  advanceTurn,
  applyAftermathToCampaign,
  buildCombatPreview,
  canActiveUnitDelay,
  completePendingBattleEnd,
  confirmDeployment,
  createBattleState,
  createCooperativeBattleState,
  debugWinBattle,
  executeCombatAction,
  executeDelayTurn,
  executeTacticalRetreat,
  formatMissionType,
  getActiveUnit,
  getBoundSpectre,
  getEffectiveAbilityApCost,
  getEffectiveAbilityManaCost,
  getEffectiveStats,
  getEligibleDelayAllies,
  getImbueIcyGraspActiveTurns,
  getMissionObjectiveHint,
  getUnitVision,
  handleDeploymentSubClick,
  isAuxVisibleToPlayer,
  isUnitInFrontOfAuxiliary,
  isUnitVisibleToPlayer,
  isValidDeploymentSub,
  recalculateBattleVisibility,
  stepEnemyAi,
} from './game/combat';
import {
  CharacterInspectModal,
  InGameFullStatsDrawer,
  InspectModalTarget,
} from './game/UnitStatsUI';
import {
  createAmbientParticles,
  createWeatherPool,
  footprintCenterToIso,
  getAuxAnchorWorldPos,
  getAuxSpriteMetrics,
  getUnitSpriteMetrics,
  getUnitWorldPos,
  IsoCamera,
  renderBattleCanvas,
  resetWeatherSplashes,
  screenToSubGrid,
  updateWeatherPool,
} from './game/isoRenderer';
import {
  areFootprintsOrthogonallyAdjacent,
  areUnitsEngaged,
  computeReachableSubs,
  DISENGAGE_GRACE_SUB_SQUARES,
  footprintContainsSub,
  getEffectiveSpeed,
  getFootprintElev,
  getMoveBudgetSubsForAp,
  getUnitEffectiveSpacesPerAp,
  getUnitSubSquaresPerAp,
  isFootprintWalkable,
  isFootprintOnMapEdge,
  resolveReachableAnchor,
  resolveValidPlacementAnchor,
  SUB,
} from './game/mapGen';
import {
  ABILITY_DEFS,
  applyBonelordReinforceForm,
  AUXILIARY_DEFS,
  buildRecommendedStartingForce,
  clearSavedCampaign,
  cloneRosterUnit,
  CONSUMABLE_DEFS,
  createNewCampaign,
  createUnit,
  EQUIPMENT_DEFS,
  FACTION_INFO,
  generateContracts,
  generateStoreOffers,
  loadCampaignFromStorage,
  loadHighestUnlockedDifficulty,
  nextUid,
  saveCampaignToStorage,
  UNIT_DEFS,
} from './game/roster';
import {
  AbilityId,
  AftermathReport,
  AuxiliaryKind,
  BattleState,
  BattleUnit,
  CampaignScreen,
  CampaignState,
  ConsumableId,
  EquipmentId,
  FactionId,
  HoveredSubCursor,
  MissionContract,
  SelectedActionMode,
  StoreOffer,
  SubRect,
  TacticalMap,
  UnitKind,
} from './game/types';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  CooperativeEvent,
  CooperativeGameSave,
  CooperativeMissionVote,
  decodeBattleState,
  encodeBattleState,
  isCooperativeEvent,
  loadCooperativeGame,
  saveCooperativeGame,
} from './utils/cooperative';
import {
  createFixedStepper,
  gameAudio,
  GameState,
  MenuOverlay,
  Overlay,
  prepareCanvas,
  useAssets,
  useInput,
  useIsMobile,
  usePageVisibility,
} from './utils/helper';
import {useRemoteCoop} from './utils/remoteCoop';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
  __PLAYER_ID__?: string;
  __PLAYERS_COUNT__?: number;
}

const TOTAL_CAMPAIGN_MISSIONS = 30;
type TextSizePreference = 'small' | 'standard' | 'large';
const TEXT_SIZE_SCALE: Record<TextSizePreference, number> = {
  small: 0.9,
  standard: 1,
  large: 1.125,
};

function loadTextSizePreference(): TextSizePreference {
  try {
    const saved = localStorage.getItem('scum_and_sovereignty_text_size_v1');
    return saved === 'small' || saved === 'large' || saved === 'standard' ? saved : 'standard';
  } catch {
    return 'standard';
  }
}

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

/**
 * Tracks whether the latest active input was touch/pen vs mouse/keyboard.
 * Never gates keyboard input; used strictly to adapt non-essential shortcut labels.
 */
function useTouchMode(): boolean {
  const [usingTouch, setUsingTouch] = useState(isCoarsePointer);
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      setUsingTouch(e.pointerType === 'touch' || e.pointerType === 'pen');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      setUsingTouch(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
  return usingTouch;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();

  // Multiplayer transport is provided by the direct WebSocket server.

  // --- ASSETS ---
  const {assets, isReady: assetsReady} = useAssets(ASSETS_MANIFEST);
  const isPageVisible = usePageVisibility();
  const isMobile = useIsMobile();
  const showTouchUi = useTouchMode();

  const canvasWidth = getConfig('baseCanvasWidth') as number;
  const canvasHeight = getConfig('baseCanvasHeight') as number;

  // Inject distinctive gothic Google Fonts once
  useEffect(() => {
    const id = 'scum-sovereignty-gfonts';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Crimson+Pro:wght@400;600;700&family=Press+Start+2P&family=Silkscreen:wght@400;700&display=swap';
      document.head.appendChild(link);
    }
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
  }, []);

  const initGameRef = useRef<() => void>(() => {});
  const initialLevel = 1;
  const initialScore = 0;
  const persistenceEnabled = true;
  const autoStartPending = false;

  const startLevel = Math.min(initialLevel, TOTAL_CAMPAIGN_MISSIONS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [coopPlayerId, setCoopPlayerId] = useState('player-1');
  const [coopHostId, setCoopHostId] = useState<string | null>('player-1');
  const [coopLobbyId, setCoopLobbyId] = useState<string | null>(null);
  const [coopLobbyStatus, setCoopLobbyStatus] = useState('Create a lobby or enter a lobby code.');
  const [coopPlayers, setCoopPlayers] = useState<string[]>(() => {
    const count = (window as CustomWindow).__PLAYERS_COUNT__ ?? 1;
    return count > 1
      ? Array.from({length: Math.min(count, 2)}, (_, index) => `player-${index + 1}`)
      : (window as CustomWindow).__PLAYER_ID__
      ? [(window as CustomWindow).__PLAYER_ID__!]
      : [];
  });
  const isCoopActive = coopPlayers.length > 1;
  const isCoopHost = coopHostId
    ? coopHostId === coopPlayerId
    : coopPlayerId === 'player-1';

  // --- MENU & AUDIO OVERLAY STATES ---
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== 'undefined' && document.fullscreenElement !== null,
  );
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [sfxVolume, setSfxVolume] = useState<number>(
    getConfig('defaultSfxVolume'),
  );
  const [musicMuted, setMusicMuted] = useState(false);
  const [textSize, setTextSize] = useState<TextSizePreference>(loadTextSizePreference);
  const [musicVolume, setMusicVolume] = useState<number>(
    getConfig('defaultMusicVolume'),
  );

  useEffect(() => {
    const root = document.documentElement;
    const previousFontSize = root.style.fontSize;
    root.style.fontSize = `${16 * TEXT_SIZE_SCALE[textSize]}px`;
    try {
      localStorage.setItem('scum_and_sovereignty_text_size_v1', textSize);
    } catch {
      // Keep the current selection for this session if storage is unavailable.
    }
    return () => {
      root.style.fontSize = previousFontSize;
    };
  }, [textSize]);
  const [isQuitResting, setIsQuitResting] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  // --- CAMPAIGN & BATTLE STATES ---
  const [highestDifficulty, setHighestDifficulty] = useState<number>(() =>
    loadHighestUnlockedDifficulty(),
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<number>(1);
  const [selectedFaction, setSelectedFaction] = useState<FactionId>('necromortis');
  const [savedCampaignSnapshot, setSavedCampaignSnapshot] =
    useState<CampaignState | null>(() => loadCampaignFromStorage());

  const [campaign, setCampaign] = useState<CampaignState>(() =>
    createNewCampaign(1, loadHighestUnlockedDifficulty(), startLevel, startScore, 'necromortis'),
  );
  const [peerCampaign, setPeerCampaign] = useState<CampaignState | null>(null);
  const peerCampaignRef = useRef<CampaignState | null>(null);
  const [coopMissionVote, setCoopMissionVote] = useState<CooperativeMissionVote | null>(null);
  const coopMissionVoteRef = useRef<CooperativeMissionVote | null>(null);
  const [peerMissionVote, setPeerMissionVote] = useState<CooperativeMissionVote | null>(null);
  const peerMissionVoteRef = useRef<CooperativeMissionVote | null>(null);
  const [coopDeploymentReady, setCoopDeploymentReady] = useState(false);
  const [peerDeploymentReady, setPeerDeploymentReady] = useState(false);
  const [coopSaveStatus, setCoopSaveStatus] = useState('');
  const [debugMode, setDebugMode] = useState(false);
  const [debugMoveUnitId, setDebugMoveUnitId] = useState<string | null>(null);
  const [debugStatus, setDebugStatus] = useState('');
  const coopDeploymentReadyRef = useRef(false);
  const peerDeploymentReadyRef = useRef(false);
  const [campaignScreen, setCampaignScreen] = useState<CampaignScreen>('RECRUIT');
  const [aftermathReport, setAftermathReport] = useState<AftermathReport | null>(
    null,
  );
  const [showCombatLog, setShowCombatLog] = useState(false);
  const [retreatConfirmOpen, setRetreatConfirmOpen] = useState(false);
  const [inspectModalTarget, setInspectModalTarget] =
    useState<InspectModalTarget | null>(null);
  const [showFullStatsDrawer, setShowFullStatsDrawer] = useState(false);

  // High-frequency battle state lives in a ref for 60 FPS canvas loop;
  // battleUiTick bumps only on discrete tactical events to update HUD overlays!
  const battleRef = useRef<BattleState | null>(null);
  const startCoopBattleRef = useRef<(contract: MissionContract) => void>(() => {});
  const publishCoopBattleRef = useRef<() => void>(() => {});
  const coopPublishTimerRef = useRef<number | null>(null);
  const titleDioramaRef = useRef<BattleState | null>(null);
  const [battleUiTick, setBattleUiTick] = useState(0);
  const bumpBattleUi = useCallback(() => {
    setBattleUiTick((t) => t + 1);
    publishCoopBattleRef.current();
  }, []);
  const onRemoteEventRef = useRef<(event: unknown) => void>(() => {});
  const remoteCoop = useRemoteCoop((event) => onRemoteEventRef.current(event));

  const sendCoopMessage = useCallback(
    (type: CooperativeEvent['type'], payload: unknown) => {
      if (!isCoopActive) return;
      remoteCoop.sendEvent({
        game: 'scum-sovereignty-coop',
        version: 1,
        sender: coopPlayerId,
        type,
        payload,
      } satisfies CooperativeEvent);
    },
    [coopPlayerId, isCoopActive, remoteCoop.sendEvent],
  );
  const createOnlineLobby = useCallback(() => remoteCoop.createLobby(), [remoteCoop.createLobby]);
  const joinOnlineLobby = useCallback(
    (lobbyId: string) => remoteCoop.joinLobby(lobbyId),
    [remoteCoop.joinLobby],
  );

  useEffect(() => {
    if (remoteCoop.lobbyId) setCoopLobbyId(remoteCoop.lobbyId);
    if (remoteCoop.playerId) setCoopPlayerId(remoteCoop.playerId);
    if (remoteCoop.hostId) setCoopHostId(remoteCoop.hostId);
    setCoopPlayers(remoteCoop.players.map((player) => player.id));
    setCoopLobbyStatus(remoteCoop.status);
  }, [remoteCoop.hostId, remoteCoop.lobbyId, remoteCoop.playerId, remoteCoop.players, remoteCoop.status]);
  publishCoopBattleRef.current = () => {
    if (!isCoopActive || !battleRef.current) return;
    if (coopPublishTimerRef.current !== null) {
      window.clearTimeout(coopPublishTimerRef.current);
    }
    coopPublishTimerRef.current = window.setTimeout(() => {
      const battle = battleRef.current;
      if (!battle) return;
      sendCoopMessage('battle-state', {battle: encodeBattleState(battle)});
    }, 60);
  };

  const cameraRef = useRef<IsoCamera>({
    x: 0,
    y: 280,
    targetX: 0,
    targetY: 280,
    zoom: 1.0,
    targetZoom: 1.0,
  });
  const ambientRef = useRef(createAmbientParticles(46));
  const weatherPoolRef = useRef(createWeatherPool(canvasWidth, canvasHeight));
  const timeRef = useRef(0);
  const lastActiveUnitIdRef = useRef<string | null>(null);

  // Multi-touch pan / pinch / tap / double-click inspect gesture refs directly on the isometric canvas
  const pointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  const gestureRef = useRef<{
    primaryId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    isDragging: boolean;
    isRightButton: boolean;
    longPressTimer: number | null;
    longPressTriggered: boolean;
    pinchStartDist: number;
    pinchStartZoom: number;
  }>({
    primaryId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    isDragging: false,
    isRightButton: false,
    longPressTimer: null,
    longPressTriggered: false,
    pinchStartDist: 0,
    pinchStartZoom: 1,
  });

  // Double-click / quick double-tap tracker for opening Character Inspection cleanly without combat side-effects
  const DOUBLE_CLICK_MS = 320;
  const DOUBLE_CLICK_MAX_DIST_PX = 12;
  const tapTrackerRef = useRef<{
    entityKey: string | null;
    time: number;
    clientX: number;
    clientY: number;
    pendingTimer: number | null;
  }>({
    entityKey: null,
    time: 0,
    clientX: 0,
    clientY: 0,
    pendingTimer: null,
  });

  const clearPendingTapAction = useCallback(() => {
    const tracker = tapTrackerRef.current;
    if (tracker.pendingTimer !== null) {
      window.clearTimeout(tracker.pendingTimer);
      tracker.pendingTimer = null;
    }
  }, []);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement !== null);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    gameAudio.playCrispClick();
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      gameAudio.playErrorBuzz();
    }
  }, []);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    if (gameState.status === 'GAME_OVER') gameAudio.playDefeatMotif();
    if (gameState.status === 'VICTORY') gameAudio.playVictoryFanfare();
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey = gameState.status !== 'START';
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  const inputRef = useInput(
    canvasRef,
    campaignScreen === 'BATTLE' && !isGameMenuOpen && !inspectModalTarget,
    {
      width: canvasWidth,
      height: canvasHeight,
    },
  );

  const centerCameraOnUnit = useCallback((unit: BattleUnit, map: TacticalMap) => {
    const elev = getFootprintElev(map, unit.sx, unit.sy, unit.sw, unit.sh);
    const pos = footprintCenterToIso(unit.sx, unit.sy, unit.sw, unit.sh, elev);
    cameraRef.current.targetX = pos.x;
    cameraRef.current.targetY = pos.y - 16;
  }, []);

  // --- Core Run Lifecycle ---

  const startRun = useCallback(
    (
      level: number,
      score: number,
      resumeSaved = false,
      overrideFaction?: FactionId,
      overrideDifficulty?: number,
    ) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsQuitResting(false);
      setRetreatConfirmOpen(false);
      setInspectModalTarget(null);
      setShowFullStatsDrawer(false);
      setAftermathReport(null);
      battleRef.current = null;

      if (resumeSaved && !isCoopActive) {
        const saved = loadCampaignFromStorage();
        if (saved && saved.roster.length > 0) {
          setCampaign(saved);
          setCampaignScreen('HUB');
          setGameState((prev) => ({
            ...prev,
            status: 'PLAYING',
            level: Math.min(saved.missionIndex, TOTAL_CAMPAIGN_MISSIONS),
            score: saved.score,
          }));
          return;
        }
      }

      const useFaction = overrideFaction ?? selectedFaction;
      const useDifficulty = overrideDifficulty ?? selectedDifficulty;
      if (overrideFaction) setSelectedFaction(overrideFaction);
      if (overrideDifficulty !== undefined) setSelectedDifficulty(overrideDifficulty);

      const fresh = createNewCampaign(
        useDifficulty,
        highestDifficulty,
        Math.min(level, TOTAL_CAMPAIGN_MISSIONS),
        score,
        useFaction,
      );
      setCampaign(fresh);
      setCampaignScreen('RECRUIT');
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: Math.min(level, TOTAL_CAMPAIGN_MISSIONS),
        score,
      }));

    },
    [
      selectedDifficulty,
      highestDifficulty,
      selectedFaction,
      isCoopActive,
      coopLobbyId,
    ],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current && !isCoopActive) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current, true);
    } else {
      startRun(1, 0, false);
    }
  }, [startRun, persistenceEnabled, isCoopActive]);
  initGameRef.current = initGame;

  const resetGame = useCallback(() => {
    clearSavedCampaign();
    setSavedCampaignSnapshot(null);
    startRun(1, 0, false);
  }, [startRun]);

  // Auto-start when ?autoplay is in the URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      assetsReady &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      const fresh = createNewCampaign(1, highestDifficulty, 1, 0);
      const draft = buildRecommendedStartingForce(fresh.guilders);
      fresh.roster = draft.roster;
      fresh.guilders = draft.remainingGuilders;
      setCampaign(fresh);
      const b = createBattleState(fresh, fresh.availableContracts[0]);
      battleRef.current = b;
      resetWeatherSplashes(weatherPoolRef.current, b.map);
      const focusUnit =
        getActiveUnit(b) ?? b.units.find((u) => u.alive && u.team === 'player') ?? null;
      if (focusUnit) {
        const pos = footprintCenterToIso(
          focusUnit.sx,
          focusUnit.sy,
          focusUnit.sw,
          focusUnit.sh,
          getFootprintElev(b.map, focusUnit.sx, focusUnit.sy, focusUnit.sw, focusUnit.sh),
        );
        cameraRef.current = {x: pos.x, y: pos.y - 12, targetX: pos.x, targetY: pos.y - 12, zoom: 1.0, targetZoom: 1.0};
      }
      setCampaignScreen('BATTLE');
      setGameState((prev) => ({...prev, status: 'PLAYING', level: 1, score: 0}));
    }
  }, [assetsReady, highestDifficulty]);

  // --- CAMPAIGN HANDLERS ---

  const persistAndSetCampaign = useCallback(
    (next: CampaignState) => {
      setCampaign(next);
      if (!isCoopActive) {
        saveCampaignToStorage(next);
        setSavedCampaignSnapshot(next);
      }
      setHighestDifficulty(next.highestUnlockedDifficulty);
      setGameState((prev) => ({
        ...prev,
        level: Math.min(next.missionIndex, TOTAL_CAMPAIGN_MISSIONS),
        score: next.score,
      }));
    },
    [isCoopActive],
  );

  const beginBattle = useCallback(
    (battle: BattleState) => {
      battleRef.current = battle;
      resetWeatherSplashes(weatherPoolRef.current, battle.map);
      lastActiveUnitIdRef.current = null;
      if (battle.phase === 'deployment') {
        const deployedPlayers = battle.units.filter((u) => u.alive && u.team === 'player');
        if (deployedPlayers.length > 0) {
          const avgSx =
            deployedPlayers.reduce((sum, u) => sum + u.sx, 0) / deployedPlayers.length;
          const avgSy =
            deployedPlayers.reduce((sum, u) => sum + u.sy, 0) / deployedPlayers.length;
          const pos = footprintCenterToIso(
            avgSx,
            avgSy,
            SUB,
            SUB,
            getFootprintElev(battle.map, Math.round(avgSx), Math.round(avgSy), SUB, SUB),
          );
          cameraRef.current = {
            x: pos.x,
            y: pos.y - 24,
            targetX: pos.x,
            targetY: pos.y - 24,
            zoom: 1.0,
            targetZoom: 1.0,
          };
        }
      } else {
        const act = getActiveUnit(battle);
        if (act) {
          const pos = footprintCenterToIso(
            act.sx,
            act.sy,
            act.sw,
            act.sh,
            getFootprintElev(battle.map, act.sx, act.sy, act.sw, act.sh),
          );
          cameraRef.current = {
            x: pos.x,
            y: pos.y - 12,
            targetX: pos.x,
            targetY: pos.y - 12,
            zoom: 1.0,
            targetZoom: 1.0,
          };
          lastActiveUnitIdRef.current = act.id;
        }
      }
      setInspectModalTarget(null);
      setShowFullStatsDrawer(false);
      setCampaignScreen('BATTLE');
      bumpBattleUi();
    },
    [bumpBattleUi, centerCameraOnUnit, resetWeatherSplashes],
  );

  startCoopBattleRef.current = (contract) => {
    const remoteCampaign = peerCampaignRef.current;
    const peerPlayerId = coopPlayers.find((playerId) => playerId !== coopPlayerId);
    if (!remoteCampaign || !peerPlayerId || !isCoopHost) return;

    const participants = isCoopHost
      ? [
          {playerId: coopPlayerId, campaign},
          {playerId: peerPlayerId, campaign: remoteCampaign},
        ]
      : [
          {playerId: peerPlayerId, campaign: remoteCampaign},
          {playerId: coopPlayerId, campaign},
        ];
    const battle = createCooperativeBattleState(participants, contract);
    coopMissionVoteRef.current = null;
    peerMissionVoteRef.current = null;
    setCoopMissionVote(null);
    setPeerMissionVote(null);
    setCoopDeploymentReady(false);
    setPeerDeploymentReady(false);
    coopDeploymentReadyRef.current = false;
    peerDeploymentReadyRef.current = false;
    beginBattle(battle);
  };

  const handleStartContract = useCallback(
    (contract: MissionContract) => {
      if (isCoopActive) {
        const vote = {contractId: contract.id, contract};
        coopMissionVoteRef.current = vote;
        setCoopMissionVote(vote);
        sendCoopMessage('mission-vote', vote);
        return;
      }
      beginBattle(createBattleState(campaign, contract));
    },
    [beginBattle, campaign, isCoopActive, sendCoopMessage],
  );

  useEffect(() => {
    if (
      !isCoopActive ||
      !isCoopHost ||
      !coopMissionVote ||
      !peerMissionVote ||
      coopMissionVote.contractId !== peerMissionVote.contractId ||
      !peerCampaign
    ) {
      return;
    }
    startCoopBattleRef.current(coopMissionVote.contract);
  }, [
    coopMissionVote,
    isCoopActive,
    isCoopHost,
    peerCampaign,
    peerMissionVote,
  ]);

  const confirmSharedDeployment = useCallback(() => {
    const b = battleRef.current;
    if (!b || b.phase !== 'deployment' || b.ended) return;
    clearPendingTapAction();
    tapTrackerRef.current.entityKey = null;
    confirmDeployment(b);
    const act = getActiveUnit(b);
    if (act && isUnitVisibleToPlayer(b, act)) {
      centerCameraOnUnit(act, b.map);
      lastActiveUnitIdRef.current = act.id;
    }
    bumpBattleUi();
  }, [bumpBattleUi, centerCameraOnUnit, clearPendingTapAction]);

  const confirmSharedDeploymentRef = useRef<() => void>(() => {});
  confirmSharedDeploymentRef.current = confirmSharedDeployment;

  const handleConfirmDeployment = useCallback(() => {
    const b = battleRef.current;
    if (!b || b.phase !== 'deployment' || b.ended) return;
    if (isCoopActive) {
      if (coopDeploymentReadyRef.current) return;
      coopDeploymentReadyRef.current = true;
      setCoopDeploymentReady(true);
      sendCoopMessage('deployment-ready', {});
      if (isCoopHost && peerDeploymentReadyRef.current) {
        confirmSharedDeploymentRef.current();
      }
      return;
    }
    confirmSharedDeployment();
  }, [
    confirmSharedDeployment,
    isCoopActive,
    isCoopHost,
    sendCoopMessage,
  ]);

  const makeCooperativeSave = useCallback((): CooperativeGameSave | null => {
    if (!isCoopHost || !coopHostId) return null;
    const guestPlayerId = coopPlayers.find((id) => id !== coopHostId);
    const otherCampaign = peerCampaignRef.current;
    if (!guestPlayerId || !otherCampaign) return null;
    const hostCampaign = campaign;
    const guestCampaign = otherCampaign;
    const battle = battleRef.current;
    return {
      version: 1,
      hostPlayerId: coopHostId,
      guestPlayerId,
      hostCampaign,
      guestCampaign,
      battle: battle ? encodeBattleState(battle) : null,
      campaignScreen,
      score: gameStateRef.current.score,
      aftermathReport,
      savedAt: Date.now(),
    };
  }, [aftermathReport, campaign, campaignScreen, coopHostId, coopPlayers, isCoopHost]);

  const applyCooperativeSave = useCallback(
    (save: CooperativeGameSave): boolean => {
      if (!coopHostId || coopPlayers.length < 2) return false;
      const guestPlayerId = coopPlayers.find((id) => id !== coopHostId);
      if (!guestPlayerId) return false;
      const ownCampaign = isCoopHost ? save.hostCampaign : save.guestCampaign;
      const otherCampaign = isCoopHost ? save.guestCampaign : save.hostCampaign;
      const battle = save.battle ? decodeBattleState(save.battle) : null;
      if (save.campaignScreen === 'BATTLE' && !battle) return false;

      const ownerIdMap = new Map([
        [save.hostPlayerId, coopHostId],
        [save.guestPlayerId, guestPlayerId],
      ]);
      if (battle) {
        for (const unit of battle.units) {
          if (unit.controllerId) unit.controllerId = ownerIdMap.get(unit.controllerId) ?? unit.controllerId;
        }
        for (const auxiliary of battle.auxiliaries) {
          if (auxiliary.controllerId) {
            auxiliary.controllerId = ownerIdMap.get(auxiliary.controllerId) ?? auxiliary.controllerId;
          }
        }
        battleRef.current = battle;
        resetWeatherSplashes(weatherPoolRef.current, battle.map);
      } else {
        battleRef.current = null;
      }

      setCampaign(ownCampaign);
      peerCampaignRef.current = otherCampaign;
      setPeerCampaign(otherCampaign);
      setCampaignScreen(save.campaignScreen);
      setAftermathReport(save.aftermathReport);
      setCoopDeploymentReady(false);
      setPeerDeploymentReady(false);
      coopDeploymentReadyRef.current = false;
      peerDeploymentReadyRef.current = false;
      levelStartScoreRef.current = save.score;
      prevLevelRef.current = ownCampaign.missionIndex;
      setGameState((current) => ({
        ...current,
        status: 'PLAYING',
        level: Math.min(ownCampaign.missionIndex, TOTAL_CAMPAIGN_MISSIONS),
        score: save.score,
      }));
      setIsGameMenuOpen(false);
      setCoopSaveStatus('Multiplayer game loaded.');
      bumpBattleUi();
      return true;
    },
    [bumpBattleUi, coopHostId, coopPlayers, isCoopHost, resetWeatherSplashes],
  );

  const saveCooperativeSession = useCallback(() => {
    if (!isCoopHost) {
      sendCoopMessage('coop-save-request', {});
      setCoopSaveStatus('Asked the host to save the multiplayer game.');
      return;
    }
    const save = makeCooperativeSave();
    if (!save) {
      setCoopSaveStatus('Waiting for your teammate’s campaign to sync.');
      return;
    }
    if (!saveCooperativeGame(save)) {
      setCoopSaveStatus('Save failed. Browser storage is unavailable or full.');
      return;
    }
    sendCoopMessage('coop-save', save);
    setCoopSaveStatus('Multiplayer game saved on both devices.');
  }, [isCoopHost, makeCooperativeSave, sendCoopMessage]);

  const loadCooperativeSession = useCallback(() => {
    if (!isCoopHost) {
      sendCoopMessage('coop-load-request', {});
      setCoopSaveStatus('Asked the host to load the multiplayer save.');
      return;
    }
    const save = loadCooperativeGame();
    if (!save) {
      setCoopSaveStatus('No multiplayer save found on the host device.');
      return;
    }
    if (!applyCooperativeSave(save)) {
      setCoopSaveStatus('This multiplayer save could not be loaded.');
      return;
    }
    sendCoopMessage('coop-load', save);
  }, [applyCooperativeSave, isCoopHost, sendCoopMessage]);

  const debugSkipDeployment = useCallback(() => {
    const battle = battleRef.current;
    if (!battle || battle.phase !== 'deployment' || battle.ended) return;
    if (isCoopActive && !isCoopHost) {
      setDebugStatus('Only the host can advance deployment in co-op.');
      return;
    }
    coopDeploymentReadyRef.current = true;
    peerDeploymentReadyRef.current = true;
    setCoopDeploymentReady(true);
    setPeerDeploymentReady(true);
    confirmSharedDeployment();
    setDebugStatus('Deployment skipped.');
  }, [confirmSharedDeployment, isCoopActive, isCoopHost]);

  const handleRetryCurrentMission = useCallback(() => {
    setIsGameMenuOpen(false);
    setRetreatConfirmOpen(false);
    if (campaignScreen === 'BATTLE' && battleRef.current) {
      const contract = battleRef.current.contract;
      handleStartContract(contract);
    } else {
      startRun(gameStateRef.current.level, levelStartScoreRef.current, false);
    }
  }, [campaignScreen, handleStartContract, startRun]);

  const handleBuyStoreOffer = useCallback(
    (offer: StoreOffer) => {
      if (offer.purchased || campaign.guilders < offer.cost) {
        gameAudio.playErrorBuzz();
        return;
      }
      const next: CampaignState = {
        ...campaign,
        guilders: campaign.guilders - offer.cost,
        roster: [...campaign.roster],
        auxiliaries: [...campaign.auxiliaries],
        equipmentStash: [...campaign.equipmentStash],
        consumableStash: [...campaign.consumableStash],
        storeOffers: campaign.storeOffers.map((o) =>
          o.id === offer.id ? {...o, purchased: true} : o,
        ),
      };

      if (offer.category === 'unit') {
        if (next.roster.length >= getConfig('maxRosterSize')) {
          gameAudio.playErrorBuzz();
          return;
        }
        next.roster.push(
          offer.previewUnit
            ? cloneRosterUnit(offer.previewUnit)
            : createUnit(offer.itemKey as UnitKind),
        );
      } else if (offer.category === 'equipment') {
        next.equipmentStash.push(offer.itemKey as EquipmentId);
      } else if (offer.category === 'consumable') {
        next.consumableStash.push(offer.itemKey as ConsumableId);
      } else if (offer.category === 'auxiliary') {
        next.auxiliaries.push({
          id: nextUid('aux'),
          kind: offer.itemKey as AuxiliaryKind,
          broken: false,
        });
      }
      gameAudio.playCoinPickup();
      persistAndSetCampaign(next);
    },
    [campaign, persistAndSetCampaign],
  );

  const handleBattleFinished = useCallback(
    (battle: BattleState, fromPeer = false) => {
      if (!battle.result) return;
      if (isCoopActive && !isCoopHost && !fromPeer) {
        sendCoopMessage('battle-state', {battle: encodeBattleState(battle)});
        return;
      }
      const report = battle.result;
      const updated = applyAftermathToCampaign(
        campaign,
        battle,
        isCoopActive ? coopPlayerId : undefined,
      );
      applyBonelordReinforceForm(updated.roster, updated.totalCorpsesAcrossCampaign);

      if (report.outcome === 'victory') {
        updated.availableContracts = generateContracts(updated.missionIndex);
        if (updated.storeOpen) {
          updated.storeOffers = generateStoreOffers(updated.missionIndex, updated.faction);
        } else {
          updated.storeOffers = [];
        }
        gameAudio.playVictoryFanfare();
      } else if (report.outcome === 'failed' || report.outcome === 'retreat') {
        // Fresh contracts at current missionIndex (Missions 10/20/30 retry their Boss/Mini-Boss without advancing);
        // no post-mission Store access unlocked from a failed/retreated contract.
        updated.availableContracts = generateContracts(updated.missionIndex);
        updated.storeOpen = false;
        updated.storeOffers = [];
        gameAudio.playDefeatMotif();
      } else if (report.outcome === 'defeat') {
        updated.storeOpen = false;
        updated.storeOffers = [];
        gameAudio.playDefeatMotif();
      }

      persistAndSetCampaign(updated);
      if (isCoopActive && isCoopHost && !fromPeer) {
        sendCoopMessage('battle-finished', {battle: encodeBattleState(battle)});
      }
      setInspectModalTarget(null);
      setShowFullStatsDrawer(false);
      setAftermathReport(report);
      setCampaignScreen('AFTERMATH');
      battleRef.current = null;
    },
    [
      campaign,
      coopPlayerId,
      isCoopActive,
      isCoopHost,
      persistAndSetCampaign,
      sendCoopMessage,
    ],
  );

  const debugAutoWin = useCallback(() => {
    const battle = battleRef.current;
    if (!battle || battle.ended) return;
    if (isCoopActive && !isCoopHost) {
      setDebugStatus('Only the host can finish a co-op battle.');
      return;
    }
    debugWinBattle(battle);
    handleBattleFinished(battle);
    setDebugStatus('Battle won.');
  }, [handleBattleFinished, isCoopActive, isCoopHost]);

  useEffect(() => {
    onRemoteEventRef.current = (rawEvent: unknown) => {
      if (!isCooperativeEvent(rawEvent) || rawEvent.sender === coopPlayerId) return;
      const payload = rawEvent.payload as any;

      if (rawEvent.type === 'coop-save-request') {
        if (isCoopHost) saveCooperativeSession();
        return;
      }

      if (rawEvent.type === 'coop-load-request') {
        if (isCoopHost) loadCooperativeSession();
        return;
      }

      if (rawEvent.type === 'coop-save' && payload?.version === 1) {
        if (!isCoopHost && saveCooperativeGame(payload as CooperativeGameSave)) {
          setCoopSaveStatus('Multiplayer game saved on both devices.');
        }
        return;
      }

      if (rawEvent.type === 'coop-load' && payload?.version === 1) {
        if (!isCoopHost) applyCooperativeSave(payload as CooperativeGameSave);
        return;
      }

      if (rawEvent.type === 'campaign' && payload?.campaign) {
        const incomingCampaign = payload.campaign as CampaignState;
        peerCampaignRef.current = incomingCampaign;
        setPeerCampaign(incomingCampaign);
        if (rawEvent.sender === coopHostId && !isCoopHost) {
          setCampaign((current) => ({
            ...current,
            availableContracts: incomingCampaign.availableContracts,
          }));
        }
        return;
      }

      if (rawEvent.type === 'mission-vote' && payload?.contractId) {
        const vote = payload as CooperativeMissionVote;
        peerMissionVoteRef.current = vote;
        setPeerMissionVote(vote);
        return;
      }

      if (rawEvent.type === 'deployment-ready') {
        const currentBattle = battleRef.current;
        if (!currentBattle || currentBattle.phase !== 'deployment' || currentBattle.ended) {
          return;
        }
        peerDeploymentReadyRef.current = true;
        setPeerDeploymentReady(true);
        if (isCoopHost && coopDeploymentReadyRef.current) {
          confirmSharedDeploymentRef.current();
        }
        return;
      }

      if (
        (rawEvent.type === 'battle-state' || rawEvent.type === 'battle-finished') &&
        payload?.battle
      ) {
        const incomingBattle = decodeBattleState(payload.battle);
        if (!incomingBattle) return;
        if (rawEvent.type === 'battle-finished') {
          if (!isCoopHost) handleBattleFinished(incomingBattle, true);
          return;
        }

        if (isCoopHost && battleRef.current) {
          const active = getActiveUnit(battleRef.current);
          if (
            active?.team === 'player' &&
            active.controllerId !== rawEvent.sender
          ) {
            return;
          }
          if (active?.team === 'enemy' && rawEvent.sender !== coopHostId) return;
        }
        battleRef.current = incomingBattle;
        setGameState((current) => ({...current, status: 'PLAYING'}));
        setCampaignScreen('BATTLE');
        setBattleUiTick((current) => current + 1);
        if (isCoopHost && incomingBattle.ended && incomingBattle.result) {
          handleBattleFinished(incomingBattle);
        }
      }
    };
  }, [
    coopHostId,
    coopPlayerId,
    handleBattleFinished,
    applyCooperativeSave,
    isCoopHost,
    loadCooperativeSession,
    saveCooperativeSession,
  ]);

  useEffect(() => {
    const lobbyId = new URLSearchParams(window.location.search).get('lobby');
    if (remoteCoop.isReady && lobbyId && !coopLobbyId) joinOnlineLobby(lobbyId);
  }, [coopLobbyId, joinOnlineLobby, remoteCoop.isReady]);

  useEffect(() => {
    if (!isCoopActive || gameState.status !== 'PLAYING') return;
    sendCoopMessage('campaign', {campaign});
  }, [campaign, gameState.status, isCoopActive, sendCoopMessage]);

  const buildActionButtons = useCallback(
    (
      unit: BattleUnit,
      battle: BattleState,
    ): Array<{
      mode: SelectedActionMode;
      label: string;
      cost: string;
      disabled: boolean;
      accent: string;
      tooltip?: string;
    }> => {
      const out: Array<{
        mode: SelectedActionMode;
        label: string;
        cost: string;
        disabled: boolean;
        accent: string;
        tooltip?: string;
      }> = [];

      const freeRemSubs =
        getMoveBudgetSubsForAp(unit.moveApSpentThisTurn, getUnitSubSquaresPerAp(unit)) -
        unit.moveSubUsedThisTurn;
      const canMoveAny =
        unit.ap >= 1 || (battle.reachable !== null && battle.reachable.reachableCount > 0);
      out.push({
        mode: 'move',
        label: 'Move',
        cost: freeRemSubs > 0 ? '0+ AP' : '1+ AP',
        disabled: !canMoveAny,
        accent: 'teal',
      });

      const def = UNIT_DEFS[unit.kind];
      if (def.baseRange > 1) {
        out.push({
          mode: 'ranged',
          label: 'Shoot',
          cost: '3 AP',
          disabled: unit.ap < getConfig('attackApCost'),
          accent: 'crimson',
        });
      } else {
        out.push({
          mode: 'attack',
          label: 'Strike',
          cost: '3 AP',
          disabled: unit.ap < getConfig('attackApCost'),
          accent: 'crimson',
        });
      }

      // Active Class Abilities unlocked (rank > 0)
      for (const abId of def.abilities) {
        const rank = unit.abilityRanks[abId] ?? 0;
        const abDef = ABILITY_DEFS[abId];
        if (rank <= 0 || abDef.isPassive) continue;
        const cd = unit.cooldowns[abId] ?? 0;
        const effAp = getEffectiveAbilityApCost(unit, abId);
        const manaCost = getEffectiveAbilityManaCost(unit, abId);
        const apText = effAp < 0 ? `+${-effAp}AP` : `${effAp}AP`;
        let costLabel =
          cd > 0 ? `CD ${cd}` : `${apText}${manaCost > 0 ? `/${manaCost}M` : ''}`;
        let disabled =
          cd > 0 || (effAp > 0 && unit.ap < effAp) || unit.mana < manaCost;
        let tooltip: string | undefined = abDef.description;

        if (abId === 'subdue_spectre' && getBoundSpectre(battle, unit)) {
          disabled = true;
          costLabel = 'MAX 1';
          tooltip = 'Max 1 Spectre active';
        } else if (abId === 'imbue_icy_grasp') {
          const boundSpec = getBoundSpectre(battle, unit);
          const activeTurns = getImbueIcyGraspActiveTurns(battle, unit);
          if (!boundSpec) {
            disabled = true;
            costLabel = 'NO SPEC';
            tooltip = 'Requires active Spectre';
          } else if (activeTurns > 0) {
            disabled = true;
            costLabel = `ACTIVE (${activeTurns}t)`;
            tooltip = `ACTIVE (${activeTurns}t) — cooldown begins when effect ends`;
          }
        }

        out.push({
          mode: abId,
          label: abDef.name,
          cost: costLabel,
          disabled,
          accent: abDef.isSpell ? 'violet' : 'amber',
          tooltip,
        });
      }

      if (def.canUseGear && unit.equipment === 'throwing_knives' && unit.throwingKnivesAmmo > 0) {
        out.push({
          mode: 'throwing_knives',
          label: `Knives (${unit.throwingKnivesAmmo})`,
          cost: '3 AP',
          disabled: unit.ap < getConfig('attackApCost'),
          accent: 'amber',
        });
      }

      if (def.canUseGear && unit.consumable) {
        out.push({
          mode: 'consumable',
          label: CONSUMABLE_DEFS[unit.consumable].name.replace('Potion of ', ''),
          cost: '2 AP',
          disabled: unit.ap < getConfig('consumableApCost'),
          accent: 'emerald',
        });
      }

      // Auxiliary Pull button if pulling or adjacent to a pullable (non-stationary) friendly auxiliary
      const hasAdjAux =
        unit.pullingAuxId !== null ||
        battle.auxiliaries.some(
          (a) =>
            a.alive &&
            !AUXILIARY_DEFS[a.kind].stationary &&
            a.team === 'player' &&
            (a.kind !== 'death_idol' || isUnitInFrontOfAuxiliary(unit, a)) &&
            areFootprintsOrthogonallyAdjacent(unit, a),
        );
      if (hasAdjAux) {
        out.push({
          mode: 'pull_aux',
          label: unit.pullingAuxId ? 'Drop Aux' : 'Pull Aux',
          cost: '0 AP',
          disabled: false,
          accent: 'amber',
        });
      }

      return out;
    },
    [],
  );

  const handleSelectActionButton = useCallback(
    (mode: SelectedActionMode, unit: BattleUnit, battle: BattleState) => {
      if (
        isCoopActive &&
        unit.controllerId &&
        unit.controllerId !== coopPlayerId
      ) {
        return;
      }
      clearPendingTapAction();
      tapTrackerRef.current.entityKey = null;
      const selfCursor: HoveredSubCursor = {
        sx: unit.sx + Math.floor(unit.sw * 0.5),
        sy: unit.sy + Math.floor(unit.sh * 0.5),
        subXFloat: unit.sx + unit.sw * 0.5,
        subYFloat: unit.sy + unit.sh * 0.5,
      };
      if (mode === 'consumable') {
        executeCombatAction(battle, unit, 'consumable', selfCursor, assistOnRef.current);
        bumpBattleUi();
        return;
      }
      if (
        mode === 'blood_for_mortar' ||
        mode === 'ignite_frenzy' ||
        mode === 'conceal_form' ||
        mode === 'imbue_icy_grasp' ||
        mode === 'wail' ||
        mode === 'overwatch' ||
        mode === 'shield_self' ||
        mode === 'rally' ||
        mode === 'rearm' ||
        mode === 'cleave'
      ) {
        executeCombatAction(battle, unit, mode, selfCursor, assistOnRef.current);
        bumpBattleUi();
        return;
      }
      if (mode === 'pull_aux' && unit.pullingAuxId) {
        executeCombatAction(battle, unit, 'pull_aux', selfCursor, assistOnRef.current);
        bumpBattleUi();
        return;
      }
      battle.delayPickerOpen = false;
      battle.selectedAction = mode;
      gameAudio.playCrispClick();
      bumpBattleUi();
    },
    [bumpBattleUi, clearPendingTapAction, coopPlayerId, isCoopActive],
  );

  // --- KEYBOARD SHORTCUTS IN BATTLE (1-6, Space, Q/E, Esc) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape' || e.code === 'Escape') {
        if (e.repeat) return;
        if (inspectModalTarget) {
          setInspectModalTarget(null);
          return;
        }
        if (isHowToPlayOpen) {
          setIsHowToPlayOpen(false);
          return;
        }
        if (retreatConfirmOpen) {
          setRetreatConfirmOpen(false);
          return;
        }
        if (gameStateRef.current.status === 'START') {
          return;
        }
        if (gameStateRef.current.status === 'PLAYING') {
          // During deployment, Esc first deselects any selected unit/auxiliary
          if (
            !isGameMenuOpen &&
            campaignScreen === 'BATTLE' &&
            battleRef.current &&
            battleRef.current.phase === 'deployment' &&
            battleRef.current.selectedDeployEntity !== null
          ) {
            battleRef.current.selectedDeployEntity = null;
            gameAudio.playCrispClick();
            bumpBattleUi();
            return;
          }
          // If delay ally picker is open, Esc cancels it without consuming delay!
          if (
            !isGameMenuOpen &&
            campaignScreen === 'BATTLE' &&
            battleRef.current &&
            battleRef.current.phase === 'combat' &&
            battleRef.current.delayPickerOpen
          ) {
            battleRef.current.delayPickerOpen = false;
            gameAudio.playCrispClick();
            bumpBattleUi();
            return;
          }
          // If targeting an ability in battle, Esc first cancels back to move!
          if (
            !isGameMenuOpen &&
            campaignScreen === 'BATTLE' &&
            battleRef.current &&
            battleRef.current.phase === 'combat' &&
            battleRef.current.selectedAction !== 'move'
          ) {
            battleRef.current.selectedAction = 'move';
            gameAudio.playCrispClick();
            bumpBattleUi();
            return;
          }
          setIsGameMenuOpen((open) => !open);
        }
        return;
      }

      if (
        gameStateRef.current.status !== 'PLAYING' ||
        campaignScreen !== 'BATTLE' ||
        isGameMenuOpen ||
        isHowToPlayOpen ||
        inspectModalTarget
      ) {
        return;
      }

      const battle = battleRef.current;
      if (!battle || battle.ended || battle.pendingBattleEnd) return;

      if (e.key === 'q' || e.key === 'Q') {
        cameraRef.current.targetZoom = Math.max(
          getConfig('cameraZoomMin'),
          cameraRef.current.targetZoom - 0.15,
        );
        return;
      }
      if (e.key === 'e' || e.key === 'E') {
        cameraRef.current.targetZoom = Math.min(
          getConfig('cameraZoomMax'),
          cameraRef.current.targetZoom + 0.15,
        );
        return;
      }

      if (battle.phase === 'deployment') {
        if (
          (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') &&
          !e.repeat
        ) {
          e.preventDefault();
          handleConfirmDeployment();
        }
        return;
      }

      const active = getActiveUnit(battle);
      if (
        isCoopActive &&
        active?.controllerId &&
        active.controllerId !== coopPlayerId
      ) {
        return;
      }
      const canControlActive =
        !isCoopActive || !active?.controllerId || active.controllerId === coopPlayerId;
      if ((e.key === ' ' || e.code === 'Space') && !e.repeat) {
        if (active && active.team === 'player' && canControlActive) {
          e.preventDefault();
          clearPendingTapAction();
          tapTrackerRef.current.entityKey = null;
          gameAudio.playCrispClick();
          advanceTurn(battle);
          if (battle.ended) handleBattleFinished(battle);
          bumpBattleUi();
        }
      } else if (
        ['1', '2', '3', '4', '5', '6'].includes(e.key) &&
        active &&
        active.team === 'player' &&
        canControlActive
      ) {
        const idx = Number(e.key) - 1;
        const buttons = buildActionButtons(active, battle);
        const btn = buttons[idx];
        if (btn && !btn.disabled) {
          handleSelectActionButton(btn.mode, active, battle);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    campaignScreen,
    isGameMenuOpen,
    isHowToPlayOpen,
    retreatConfirmOpen,
    inspectModalTarget,
    bumpBattleUi,
    handleBattleFinished,
    handleConfirmDeployment,
    buildActionButtons,
    handleSelectActionButton,
    clearPendingTapAction,
    coopPlayerId,
    isCoopActive,
  ]);

  // --- CANVAS POINTER / TOUCH / WHEEL INTERACTION ---

  const getLogicalCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * canvasWidth,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * canvasHeight,
    };
  };

  const openUnitInspectModal = useCallback(
    (unit: BattleUnit) => {
      const rosterUnit =
        unit.rosterId
          ? campaign.roster.find((r) => r.id === unit.rosterId) ?? null
          : null;
      setInspectModalTarget({type: 'unit', unit, rosterUnit});
      gameAudio.playCrispClick();
    },
    [campaign.roster],
  );

  const makeEntityCenterCursor = (r: SubRect): HoveredSubCursor => ({
    sx: r.sx + Math.floor(r.sw * 0.5),
    sy: r.sy + Math.floor(r.sh * 0.5),
    subXFloat: r.sx + r.sw * 0.5,
    subYFloat: r.sy + r.sh * 0.5,
  });

  const findVisibleEntityAtPointer = useCallback(
    (
      b: BattleState,
      logicalX: number,
      logicalY: number,
      sub: HoveredSubCursor | null,
    ): InspectModalTarget | null => {
      // 1. Exact 2x2 (or 4x2) sub-square footprint check first
      if (sub) {
        const hitUnit = b.units.find(
          (u) =>
            u.alive &&
            footprintContainsSub(u, sub.sx, sub.sy) &&
            isUnitVisibleToPlayer(b, u),
        );
        if (hitUnit) {
          const rosterUnit = hitUnit.rosterId
            ? campaign.roster.find((r) => r.id === hitUnit.rosterId) ?? null
            : null;
          return {type: 'unit', unit: hitUnit, rosterUnit};
        }
        const hitAux = b.auxiliaries.find(
          (a) =>
            a.alive &&
            footprintContainsSub(a, sub.sx, sub.sy) &&
            isAuxVisibleToPlayer(b, a),
        );
        if (hitAux) {
          return {type: 'aux', aux: hitAux};
        }
      }

      // 2. Fallback: screen-space sprite hitbox using exact rendered drawW/drawH & anchor (pick front-most)
      const cam = cameraRef.current;
      const hitPad = 5 * cam.zoom;
      let bestHit: {target: InspectModalTarget; depth: number} | null = null;

      for (const u of b.units) {
        if (!u.alive || !isUnitVisibleToPlayer(b, u)) continue;
        const worldPos = getUnitWorldPos(u, b.map);
        const m = getUnitSpriteMetrics(u, worldPos, assets);
        const minSx = (m.minX - cam.x) * cam.zoom + canvasWidth * 0.5 - hitPad;
        const maxSx = (m.maxX - cam.x) * cam.zoom + canvasWidth * 0.5 + hitPad;
        const minSy = (m.minY - cam.y) * cam.zoom + canvasHeight * 0.5 - hitPad;
        const maxSy = (m.maxY - cam.y) * cam.zoom + canvasHeight * 0.5 + hitPad;
        if (
          logicalX >= minSx &&
          logicalX <= maxSx &&
          logicalY >= minSy &&
          logicalY <= maxSy
        ) {
          const depth = u.renderSx + u.sw * 0.5 + u.renderSy + u.sh * 0.5 + 0.8;
          if (!bestHit || depth > bestHit.depth) {
            const rosterUnit = u.rosterId
              ? campaign.roster.find((r) => r.id === u.rosterId) ?? null
              : null;
            bestHit = {target: {type: 'unit', unit: u, rosterUnit}, depth};
          }
        }
      }

      for (const a of b.auxiliaries) {
        if (!a.alive || !isAuxVisibleToPlayer(b, a)) continue;
        const worldPos = getAuxAnchorWorldPos(a, b.map);
        const m = getAuxSpriteMetrics(a, worldPos, assets);
        const minSx = (m.minX - cam.x) * cam.zoom + canvasWidth * 0.5 - hitPad;
        const maxSx = (m.maxX - cam.x) * cam.zoom + canvasWidth * 0.5 + hitPad;
        const minSy = (m.minY - cam.y) * cam.zoom + canvasHeight * 0.5 - hitPad;
        const maxSy = (m.maxY - cam.y) * cam.zoom + canvasHeight * 0.5 + hitPad;
        if (
          logicalX >= minSx &&
          logicalX <= maxSx &&
          logicalY >= minSy &&
          logicalY <= maxSy
        ) {
          const depth = a.renderSx + a.sw * 0.5 + a.renderSy + a.sh * 0.5 + 0.5;
          if (!bestHit || depth > bestHit.depth) {
            bestHit = {target: {type: 'aux', aux: a}, depth};
          }
        }
      }
      return bestHit ? bestHit.target : null;
    },
    [assets, campaign.roster, canvasWidth, canvasHeight],
  );

  const handleCanvasTapSub = useCallback(
    (cursor: HoveredSubCursor) => {
      const battle = battleRef.current;
      if (!battle || battle.ended || battle.pendingBattleEnd) return;
      const active = getActiveUnit(battle);
      if (
        isCoopActive &&
        active?.controllerId &&
        active.controllerId !== coopPlayerId
      ) {
        return;
      }

      const clickedUnit = battle.units.find(
        (u) =>
          u.alive &&
          footprintContainsSub(u, cursor.sx, cursor.sy) &&
          isUnitVisibleToPlayer(battle, u),
      );
      if (clickedUnit) {
        battle.inspectedUnitId = clickedUnit.id;
      }

      if (!active || active.team !== 'player') {
        bumpBattleUi();
        return;
      }

      // Clicking an engaged/in-range enemy in Move mode conveniently executes Melee Strike (or Ranged)!
      if (battle.selectedAction === 'move' && clickedUnit && clickedUnit.team === 'enemy') {
        if (areUnitsEngaged(active, clickedUnit, battle.map) && active.ap >= getConfig('attackApCost')) {
          executeCombatAction(battle, active, 'attack', cursor, assistOnRef.current);
          if (battle.ended) handleBattleFinished(battle);
          bumpBattleUi();
          return;
        }
        if (UNIT_DEFS[active.kind].baseRange > 1 && active.ap >= getConfig('attackApCost')) {
          const ok = executeCombatAction(battle, active, 'ranged', cursor, assistOnRef.current);
          if (ok) {
            if (battle.ended) handleBattleFinished(battle);
            bumpBattleUi();
            return;
          }
        }
        gameAudio.playCrispClick();
        bumpBattleUi();
        return;
      }

      executeCombatAction(battle, active, battle.selectedAction, cursor, assistOnRef.current);
      if (battle.ended) {
        handleBattleFinished(battle);
      }
      bumpBattleUi();
    },
    [bumpBattleUi, coopPlayerId, handleBattleFinished, isCoopActive],
  );

  const clearLongPressTimer = () => {
    const g = gestureRef.current;
    if (g.longPressTimer !== null) {
      window.clearTimeout(g.longPressTimer);
      g.longPressTimer = null;
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (campaignScreen !== 'BATTLE' || isGameMenuOpen || inspectModalTarget) return;
    const pos = getLogicalCanvasCoords(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, pos);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture issues
    }

    const g = gestureRef.current;
    clearLongPressTimer();

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      g.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      g.pinchStartZoom = cameraRef.current.targetZoom;
      g.isDragging = true;
      return;
    }

    g.primaryId = e.pointerId;
    g.startX = pos.x;
    g.startY = pos.y;
    g.lastX = pos.x;
    g.lastY = pos.y;
    g.isDragging = false;
    g.isRightButton = e.button === 2;
    g.longPressTriggered = false;

    // Touch long-press (450ms) opens the Character Inspection Window on mobile/touch
    if (
      (e.pointerType === 'touch' || e.pointerType === 'pen') &&
      battleRef.current
    ) {
      const startPos = {x: pos.x, y: pos.y};
      g.longPressTimer = window.setTimeout(() => {
        g.longPressTimer = null;
        if (g.isDragging || g.primaryId !== e.pointerId || !battleRef.current) return;
        const sub = screenToSubGrid(
          startPos.x,
          startPos.y,
          canvasWidth,
          canvasHeight,
          cameraRef.current,
          battleRef.current.map,
        );
        const found = findVisibleEntityAtPointer(
          battleRef.current,
          startPos.x,
          startPos.y,
          sub,
        );
        if (found) {
          g.longPressTriggered = true;
          if (found.type === 'unit') {
            battleRef.current.inspectedUnitId = found.unit.id;
          }
          setInspectModalTarget(found);
          gameAudio.playCrispClick();
          bumpBattleUi();
        }
      }, 450);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (campaignScreen !== 'BATTLE' || isGameMenuOpen || inspectModalTarget) return;
    const battle = battleRef.current;
    if (!battle || battle.ended || battle.pendingBattleEnd) return;
    const pos = getLogicalCanvasCoords(e.clientX, e.clientY);

    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, pos);
    }

    const g = gestureRef.current;

    // Two-finger pinch zoom
    if (pointersRef.current.size === 2) {
      clearLongPressTimer();
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (g.pinchStartDist > 10) {
        const nextZoom = Math.max(
          getConfig('cameraZoomMin'),
          Math.min(getConfig('cameraZoomMax'), g.pinchStartZoom * (dist / g.pinchStartDist)),
        );
        cameraRef.current.targetZoom = nextZoom;
      }
      return;
    }

    // Drag to pan: Right-click drag >= 6px on desktop OR touch drag > threshold
    if (g.primaryId === e.pointerId && pointersRef.current.has(e.pointerId)) {
      const moved = Math.hypot(pos.x - g.startX, pos.y - g.startY);
      if (moved >= 6) {
        clearLongPressTimer();
      }
      const dragThreshold = g.isRightButton
        ? 6
        : getConfig('touchDragThresholdPx');
      if (g.isDragging || moved >= dragThreshold) {
        g.isDragging = true;
        clearPendingTapAction();
        tapTrackerRef.current.entityKey = null;
        const dx = pos.x - g.lastX;
        const dy = pos.y - g.lastY;
        cameraRef.current.targetX -= dx / cameraRef.current.zoom;
        cameraRef.current.targetY -= dy / cameraRef.current.zoom;
        cameraRef.current.x = cameraRef.current.targetX;
        cameraRef.current.y = cameraRef.current.targetY;
      }
      g.lastX = pos.x;
      g.lastY = pos.y;
      return;
    }

    // Sub-square hover inspection (exact 1-sub-square cursor picking; visible entity torsos snap cleanly when targeting)
    const sub = screenToSubGrid(pos.x, pos.y, canvasWidth, canvasHeight, cameraRef.current, battle.map);
    let effectiveSub = sub;
    const isGroundPlacementAction =
      battle.selectedAction === 'wave' ||
      battle.selectedAction === 'spirit_gate' ||
      battle.selectedAction === 'call_lesser_kin' ||
      battle.selectedAction === 'subdue_spectre' ||
      battle.selectedAction === 'conjure_mist' ||
      battle.selectedAction === 'defile' ||
      battle.selectedAction === 'consecrate_ground' ||
      battle.selectedAction === 'charge';
    if (
      battle.phase === 'combat' &&
      battle.selectedAction !== 'move' &&
      !isGroundPlacementAction
    ) {
      const hoveredEntity = findVisibleEntityAtPointer(battle, pos.x, pos.y, sub);
      const isAllyTarget =
        battle.selectedAction === 'intercept_blow' ||
        battle.selectedAction === 'swap' ||
        battle.selectedAction === 'command_rat' ||
        battle.selectedAction === 'heal' ||
        battle.selectedAction === 'save_your_skin';
      if (hoveredEntity) {
        if (
          battle.selectedAction === 'pull_aux' &&
          hoveredEntity.type === 'aux' &&
          hoveredEntity.aux.team === 'player'
        ) {
          effectiveSub = makeEntityCenterCursor(hoveredEntity.aux);
        } else if (
          isAllyTarget &&
          hoveredEntity.type === 'unit' &&
          hoveredEntity.unit.team === 'player'
        ) {
          effectiveSub = makeEntityCenterCursor(hoveredEntity.unit);
        } else if (
          battle.selectedAction !== 'pull_aux' &&
          !isAllyTarget &&
          ((hoveredEntity.type === 'unit' && hoveredEntity.unit.team === 'enemy') ||
            (hoveredEntity.type === 'aux' && hoveredEntity.aux.team === 'enemy'))
        ) {
          effectiveSub =
            hoveredEntity.type === 'unit'
              ? makeEntityCenterCursor(hoveredEntity.unit)
              : sub && footprintContainsSub(hoveredEntity.aux, sub.sx, sub.sy)
              ? sub
              : makeEntityCenterCursor(hoveredEntity.aux);
        }
      }
    } else if (
      battle.phase === 'combat' &&
      (!sub ||
        !resolveReachableAnchor(
          battle.reachable,
          sub.sx,
          sub.sy,
          sub.subXFloat,
          sub.subYFloat,
          SUB,
          SUB,
        ))
    ) {
      const hoveredEntity = findVisibleEntityAtPointer(battle, pos.x, pos.y, sub);
      if (hoveredEntity && hoveredEntity.type === 'unit' && hoveredEntity.unit.team === 'enemy') {
        effectiveSub = makeEntityCenterCursor(hoveredEntity.unit);
      }
    }

    const prev = battle.hoveredSub;
    if (
      prev?.sx !== effectiveSub?.sx ||
      prev?.sy !== effectiveSub?.sy ||
      (prev &&
        effectiveSub &&
        (Math.abs(prev.subXFloat - effectiveSub.subXFloat) > 0.15 ||
          Math.abs(prev.subYFloat - effectiveSub.subYFloat) > 0.15))
    ) {
      battle.hoveredSub = effectiveSub;
      bumpBattleUi();
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getLogicalCanvasCoords(e.clientX, e.clientY);
    const g = gestureRef.current;
    const wasPrimary = g.primaryId === e.pointerId;
    const wasDrag = g.isDragging;
    const wasRightButton = g.isRightButton;
    const wasLongPress = g.longPressTriggered;
    const wasCancel = e.type === 'pointercancel';

    clearLongPressTimer();
    pointersRef.current.delete(e.pointerId);
    if (wasPrimary) {
      g.primaryId = null;
      g.isDragging = false;
      g.isRightButton = false;
      g.longPressTriggered = false;
    }

    if (
      wasCancel ||
      !wasPrimary ||
      wasDrag ||
      wasLongPress ||
      !battleRef.current ||
      campaignScreen !== 'BATTLE' ||
      isGameMenuOpen ||
      inspectModalTarget
    ) {
      return;
    }

    if (wasRightButton) {
      return;
    }

    const b = battleRef.current;
    if (b.ended || b.pendingBattleEnd) {
      return;
    }
    const sub = screenToSubGrid(
      pos.x,
      pos.y,
      canvasWidth,
      canvasHeight,
      cameraRef.current,
      b.map,
    );

    // During Deployment Phase, when an ally is selected and the player clicks an unoccupied teal sub-square,
    // immediately place them at 1-sub-square granularity!
    if (
      b.phase === 'deployment' &&
      b.selectedDeployEntity !== null &&
      sub &&
      isValidDeploymentSub(b, sub.sx, sub.sy)
    ) {
      const subOccupied =
        b.units.some((u) => u.alive && footprintContainsSub(u, sub.sx, sub.sy)) ||
        b.auxiliaries.some((a) => a.alive && footprintContainsSub(a, sub.sx, sub.sy));
      if (!subOccupied) {
        clearPendingTapAction();
        tapTrackerRef.current.entityKey = null;
        tapTrackerRef.current.time = 0;
        b.hoveredSub = sub;
        handleDeploymentSubClick(b, sub, isCoopActive ? coopPlayerId : undefined);
        bumpBattleUi();
        return;
      }
    }

    const found = findVisibleEntityAtPointer(b, pos.x, pos.y, sub);

    if (debugMode) {
      clearPendingTapAction();
      tapTrackerRef.current.entityKey = null;
      if (found?.type === 'unit') {
        setDebugMoveUnitId(found.unit.id);
        b.inspectedUnitId = found.unit.id;
        setDebugStatus(`Selected ${found.unit.name}. Click a destination.`);
        bumpBattleUi();
        return;
      }
      const debugUnit = b.units.find((unit) => unit.alive && unit.id === debugMoveUnitId);
      if (debugUnit && sub) {
        const resolved = resolveValidPlacementAnchor(
          b.map,
          sub.sx,
          sub.sy,
          sub.subXFloat,
          sub.subYFloat,
          debugUnit.sw,
          debugUnit.sh,
          (sx, sy) =>
            isFootprintWalkable(
              b.map,
              sx,
              sy,
              debugUnit.sw,
              debugUnit.sh,
              b.units,
              b.auxiliaries,
              debugUnit.id,
            ),
        );
        if (resolved) {
          debugUnit.sx = resolved.sx;
          debugUnit.sy = resolved.sy;
          debugUnit.renderSx = resolved.sx;
          debugUnit.renderSy = resolved.sy;
          debugUnit.straightLineSteps = 0;
          b.selectedDeployEntity = null;
          b.selectedAction = 'move';
          const active = getActiveUnit(b);
          b.reachable =
            b.phase === 'combat' && active
              ? computeReachableSubs(active, b.map, b.units, b.auxiliaries)
              : null;
          recalculateBattleVisibility(b);
          setDebugMoveUnitId(null);
          setDebugStatus(`${debugUnit.name} moved.`);
          bumpBattleUi();
        } else {
          setDebugStatus('That space is blocked. Choose another destination.');
          gameAudio.playErrorBuzz();
        }
      } else if (!debugUnit) {
        setDebugStatus('Click a character to select it.');
      }
      return;
    }

    // During Delay Ally-Pick mode, clicking any eligible later friendly unit defers the active unit's turn!
    if (b.phase === 'combat' && b.delayPickerOpen) {
      clearPendingTapAction();
      tapTrackerRef.current.entityKey = null;
      const active = getActiveUnit(b);
      if (found && found.type === 'unit' && active) {
        const eligible = getEligibleDelayAllies(b, active);
        if (eligible.some((u) => u.id === found.unit.id)) {
          executeDelayTurn(b, found.unit.id);
          bumpBattleUi();
          return;
        }
      }
      gameAudio.playCrispClick();
      bumpBattleUi();
      return;
    }

    const entityKey = found
      ? found.type === 'unit'
        ? `unit:${found.unit.id}`
        : `aux:${found.aux.id}`
      : null;

    const now = performance.now();
    const tracker = tapTrackerRef.current;
    const isDoubleClickOnEntity =
      found !== null &&
      entityKey !== null &&
      tracker.entityKey === entityKey &&
      now - tracker.time <= DOUBLE_CLICK_MS &&
      Math.hypot(e.clientX - tracker.clientX, e.clientY - tracker.clientY) <
        DOUBLE_CLICK_MAX_DIST_PX;

    if (isDoubleClickOnEntity) {
      clearPendingTapAction();
      tracker.entityKey = null;
      tracker.time = 0;
      if (found.type === 'unit') {
        b.inspectedUnitId = found.unit.id;
      }
      setInspectModalTarget(found);
      gameAudio.playCrispClick();
      bumpBattleUi();
      return;
    }

    clearPendingTapAction();

    // Clicking an empty sub-square executes immediately with zero delay!
    if (!found) {
      tracker.entityKey = null;
      tracker.time = 0;
      if (sub) {
        b.hoveredSub = sub;
        if (b.phase === 'deployment') {
          handleDeploymentSubClick(b, sub, isCoopActive ? coopPlayerId : undefined);
          bumpBattleUi();
        } else {
          handleCanvasTapSub(sub);
        }
      }
      return;
    }

    // First click on a visible unit or auxiliary
    tracker.entityKey = entityKey;
    tracker.time = now;
    tracker.clientX = e.clientX;
    tracker.clientY = e.clientY;

    const foundRect: SubRect = found.type === 'unit' ? found.unit : found.aux;
    const foundCursor = makeEntityCenterCursor(foundRect);
    const clickedEntitySubDirectly =
      sub !== null && footprintContainsSub(foundRect, sub.sx, sub.sy);

    if (found.type === 'unit') {
      b.inspectedUnitId = found.unit.id;
    }

    if (b.phase === 'deployment') {
      const isPlayerEntity =
        (found.type === 'unit' && found.unit.team === 'player') ||
        (found.type === 'aux' && found.aux.team === 'player');
      if (!isPlayerEntity) {
        gameAudio.playCrispClick();
        bumpBattleUi();
        return;
      }

      if (b.selectedDeployEntity === null) {
        handleDeploymentSubClick(
          b,
          foundCursor,
          isCoopActive ? coopPlayerId : undefined,
        );
        bumpBattleUi();
      } else {
        const deployTargetCursor =
          sub &&
          b.selectedDeployEntity.type === found.type &&
          b.selectedDeployEntity.id === (found.type === 'unit' ? found.unit.id : found.aux.id)
            ? sub
            : foundCursor;
        b.hoveredSub = deployTargetCursor;
        bumpBattleUi();
        tracker.pendingTimer = window.setTimeout(() => {
          tracker.pendingTimer = null;
          if (
            !battleRef.current ||
            battleRef.current.phase !== 'deployment' ||
            campaignScreen !== 'BATTLE' ||
            isGameMenuOpen ||
            inspectModalTarget
          ) {
            return;
          }
          handleDeploymentSubClick(
            battleRef.current,
            deployTargetCursor,
            isCoopActive ? coopPlayerId : undefined,
          );
          bumpBattleUi();
        }, DOUBLE_CLICK_MS);
      }
      return;
    }

    const active = getActiveUnit(b);
    if (!active || active.team !== 'player') {
      gameAudio.playCrispClick();
      bumpBattleUi();
      return;
    }

    let deferredCursor: HoveredSubCursor | null = null;
    const attackApCost = getConfig('attackApCost');

    if (b.selectedAction === 'move') {
      if (clickedEntitySubDirectly) {
        if (found.type === 'unit' && found.unit.team === 'enemy') {
          const canQuickStrike =
            active.ap >= attackApCost &&
            (areUnitsEngaged(active, found.unit, b.map) ||
              UNIT_DEFS[active.kind].baseRange > 1);
          if (canQuickStrike) {
            deferredCursor = foundCursor;
          }
        } else if (
          found.type === 'unit' &&
          found.unit.id === active.id &&
          sub &&
          resolveReachableAnchor(
            b.reachable,
            sub.sx,
            sub.sy,
            sub.subXFloat,
            sub.subYFloat,
            active.sw,
            active.sh,
          )
        ) {
          // Allow 1-sub-square micro-steps when clicking near the edge of the active unit's own 2x2 footprint
          deferredCursor = sub;
        }
      } else if (
        sub &&
        resolveReachableAnchor(
          b.reachable,
          sub.sx,
          sub.sy,
          sub.subXFloat,
          sub.subYFloat,
          active.sw,
          active.sh,
        )
      ) {
        deferredCursor = sub;
      } else if (found.type === 'unit' && found.unit.team === 'enemy') {
        const canQuickStrike =
          active.ap >= attackApCost &&
          (areUnitsEngaged(active, found.unit, b.map) ||
            UNIT_DEFS[active.kind].baseRange > 1);
        if (canQuickStrike) {
          deferredCursor = foundCursor;
        }
      }
    } else {
      const isGroundPlacementAction =
        b.selectedAction === 'wave' ||
        b.selectedAction === 'spirit_gate' ||
        b.selectedAction === 'call_lesser_kin' ||
        b.selectedAction === 'subdue_spectre' ||
        b.selectedAction === 'conjure_mist' ||
        b.selectedAction === 'defile' ||
        b.selectedAction === 'consecrate_ground' ||
        b.selectedAction === 'charge';
      const isAllyTarget =
        b.selectedAction === 'intercept_blow' ||
        b.selectedAction === 'swap' ||
        b.selectedAction === 'command_rat' ||
        b.selectedAction === 'heal' ||
        b.selectedAction === 'save_your_skin';
      if (isGroundPlacementAction) {
        if (sub) {
          deferredCursor = sub;
        }
      } else if (
        b.selectedAction === 'pull_aux' &&
        found.type === 'aux' &&
        found.aux.team === 'player'
      ) {
        deferredCursor = foundCursor;
      } else if (
        isAllyTarget &&
        found.type === 'unit' &&
        found.unit.team === 'player'
      ) {
        deferredCursor = foundCursor;
      } else if (
        b.selectedAction !== 'pull_aux' &&
        !isAllyTarget &&
        ((found.type === 'unit' && found.unit.team === 'enemy') ||
          (found.type === 'aux' && found.aux.team === 'enemy'))
      ) {
        deferredCursor =
          found.type === 'aux' && sub && footprintContainsSub(found.aux, sub.sx, sub.sy)
            ? sub
            : foundCursor;
      } else if (sub) {
        deferredCursor = sub;
      }
    }

    if (deferredCursor) {
      const targetCursor = deferredCursor;
      b.hoveredSub = targetCursor;
      bumpBattleUi();
      tracker.pendingTimer = window.setTimeout(() => {
        tracker.pendingTimer = null;
        if (
          !battleRef.current ||
          campaignScreen !== 'BATTLE' ||
          isGameMenuOpen ||
          inspectModalTarget
        ) {
          return;
        }
        battleRef.current.hoveredSub = targetCursor;
        handleCanvasTapSub(targetCursor);
      }, DOUBLE_CLICK_MS);
    } else {
      gameAudio.playCrispClick();
      bumpBattleUi();
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (campaignScreen !== 'BATTLE') return;
    const delta = e.deltaY > 0 ? -0.12 : 0.12;
    cameraRef.current.targetZoom = Math.max(
      getConfig('cameraZoomMin'),
      Math.min(getConfig('cameraZoomMax'), cameraRef.current.targetZoom + delta),
    );
  };

  // --- 60 FPS UPDATE & DRAW LOOP ---

  const update = (dt: number) => {
    timeRef.current += dt;

    const isInBattle =
      gameStateRef.current.status === 'PLAYING' && campaignScreen === 'BATTLE';
    const activeWeatherMap = isInBattle
      ? battleRef.current?.map ?? null
      : titleDioramaRef.current?.map ?? null;
    const activeWeather = activeWeatherMap?.weather ?? 'none';

    if (!isGameMenuOpen) {
      if (activeWeather !== 'none') {
        updateWeatherPool(
          weatherPoolRef.current,
          activeWeather,
          dt,
          canvasWidth,
          canvasHeight,
          activeWeatherMap,
        );
      } else {
        // Update default ambient drifting fog & ash motes on clear gothic nights
        for (const p of ambientRef.current) {
          p.x += p.vx * dt;
          p.y += p.vy * dt + Math.sin(timeRef.current + p.phase) * 3 * dt;
          if (p.x > canvasWidth + 120) p.x = -100;
          if (p.y > canvasHeight + 60) p.y = -40;
          if (p.y < -60) p.y = canvasHeight + 40;
        }
      }
    }

    if (!isInBattle || isGameMenuOpen) {
      return;
    }

    const battle = battleRef.current;
    if (!battle) return;

    // Keyboard WASD / Arrow camera panning
    const input = inputRef.current;
    const panSpeed = getConfig('cameraPanSpeed') / Math.max(0.6, cameraRef.current.zoom);
    if (input.actions.left) cameraRef.current.targetX -= panSpeed * dt;
    if (input.actions.right) cameraRef.current.targetX += panSpeed * dt;
    if (input.actions.up) cameraRef.current.targetY -= panSpeed * dt;
    if (input.actions.down) cameraRef.current.targetY += panSpeed * dt;

    // Clamp camera bounds dynamically around scaled 36x36..40x40 (18..20 space) Trelvark board
    const tw = getConfig('isoTileWidth');
    const th = getConfig('isoTileHeight');
    const maxPanX = Math.max(680, battle.map.width * tw * 0.54);
    const maxPanY = Math.max(
      680,
      (battle.map.width + battle.map.height) * th * 0.5 + 80,
    );
    cameraRef.current.targetX = Math.max(
      -maxPanX,
      Math.min(maxPanX, cameraRef.current.targetX),
    );
    cameraRef.current.targetY = Math.max(
      -90,
      Math.min(maxPanY, cameraRef.current.targetY),
    );

    // Smooth camera glide & zoom lerp
    const lerpK = 1 - Math.exp(-getConfig('cameraLerpRate') * dt);
    cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * lerpK;
    cameraRef.current.y += (cameraRef.current.targetY - cameraRef.current.y) * lerpK;
    cameraRef.current.zoom += (cameraRef.current.targetZoom - cameraRef.current.zoom) * lerpK;

    // Auto-glide camera to newly active unit ONLY if visible (never reveal hidden foes in Fog of War)
    const active = getActiveUnit(battle);
    if (active && active.id !== lastActiveUnitIdRef.current) {
      lastActiveUnitIdRef.current = active.id;
      if (isUnitVisibleToPlayer(battle, active)) {
        centerCameraOnUnit(active, battle.map);
      }
    }

    // Hit-stop micro-pause on critical hits / deaths
    if (battle.hitStopTimer > 0) {
      battle.hitStopTimer = Math.max(0, battle.hitStopTimer - dt);
      return;
    }

    if (battle.cameraShake > 0) {
      battle.cameraShake = Math.max(0, battle.cameraShake - dt * 26);
    }

    if (battle.bannerTimer > 0) {
      battle.bannerTimer = Math.max(0, battle.bannerTimer - dt);
      if (battle.bannerTimer === 0) battle.bannerText = null;
    }

    // Smooth isometric sub-square sliding & attack lunges (zero character animation)
    const slideK = 1 - Math.exp(-14 * dt);
    for (const u of battle.units) {
      u.renderSx += (u.sx - u.renderSx) * slideK;
      u.renderSy += (u.sy - u.renderSy) * slideK;
      if (u.lungeTimer > 0) {
        u.lungeTimer = Math.max(0, u.lungeTimer - dt);
        if (u.lungeTimer === 0) {
          u.lungeX = 0;
          u.lungeY = 0;
        }
      }
      if (u.hitFlashTimer > 0) {
        u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
      }
    }
    for (const a of battle.auxiliaries) {
      a.renderSx += (a.sx - a.renderSx) * slideK;
      a.renderSy += (a.sy - a.renderSy) * slideK;
    }

    // Update transient VFX with strict finite lifetimes (zero lingering artifacts)
    battle.floatingTexts = battle.floatingTexts.filter((ft) => {
      ft.age += dt;
      return ft.age < ft.duration;
    });
    battle.projectiles = battle.projectiles.filter((p) => {
      p.age += dt;
      return p.age < p.duration;
    });
    battle.bursts = battle.bursts.filter((b) => {
      b.age += dt;
      return b.age < b.duration;
    });

    // Final kill animation + 1-second pause before mission-end aftermath screen
    if (battle.pendingBattleEnd && !battle.ended) {
      if (isCoopActive && !isCoopHost) return;
      battle.pendingBattleEndTimer -= dt;
      if (battle.pendingBattleEndTimer <= 0) {
        completePendingBattleEnd(battle);
        handleBattleFinished(battle);
        bumpBattleUi();
      }
      return;
    }

    // Enemy AI turn pacing
    if (
      battle.phase === 'combat' &&
      !battle.ended &&
      !battle.pendingBattleEnd &&
      active &&
      active.team === 'enemy' &&
      (!isCoopActive || isCoopHost)
    ) {
      battle.aiActionTimer -= dt;
      if (battle.aiActionTimer <= 0) {
        stepEnemyAi(battle, assistOnRef.current);
        battle.aiActionTimer = 0.55;
        if (battle.ended) {
          handleBattleFinished(battle);
        }
        bumpBattleUi();
      }
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    prepareCanvas(ctx, canvasWidth, canvasHeight);
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const battle = battleRef.current;
    if (!battle || campaignScreen !== 'BATTLE') {
      if (!titleDioramaRef.current) {
        const previewCamp = createNewCampaign(1, 1, 1, 0);
        const draft = buildRecommendedStartingForce(getConfig('startingGuilders'));
        previewCamp.roster = draft.roster;
        titleDioramaRef.current = createBattleState(
          previewCamp,
          {
            id: 'diorama',
            missionNumber: 1,
            enemyFaction: 'wererats',
            rivalCellName: 'Trelvark',
            missionType: 'take_ground',
            mapTemplate: 'town_square',
            rewardCategory: 'guilders',
            hasStoreAfter: true,
            isMiniBoss: false,
            isFinalBoss: false,
          },
          true,
        );
      }
      const dioramaCam: IsoCamera = {
        x: Math.sin(timeRef.current * 0.14) * 55,
        y: 360 + Math.cos(timeRef.current * 0.11) * 18,
        targetX: 0,
        targetY: 360,
        zoom: 0.95,
        targetZoom: 0.95,
      };
      renderBattleCanvas(
        ctx,
        canvasWidth,
        canvasHeight,
        titleDioramaRef.current,
        dioramaCam,
        assets,
        ambientRef.current,
        null,
        timeRef.current,
        false,
        weatherPoolRef.current,
      );
      return;
    }

    const preview =
      battle.hoveredSub && !battle.delayPickerOpen && !battle.pendingBattleEnd
        ? buildCombatPreview(battle, battle.hoveredSub, assistOnRef.current)
        : null;

    renderBattleCanvas(
      ctx,
      canvasWidth,
      canvasHeight,
      battle,
      cameraRef.current,
      assets,
      ambientRef.current,
      preview,
      timeRef.current,
      true,
      weatherPoolRef.current,
      isCoopActive ? {player1Id: coopHostId, player2Id: coopPlayers.find((id) => id !== coopHostId) ?? coopPlayerId} : undefined,
    );
  };

  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  const drawCanvasFrame = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) drawRef.current(ctx);
  }, []);

  useEffect(() => {
    if (!isPageVisible) return;

    stepperRef.current = createFixedStepper(
      getConfig('stepMs'),
      getConfig('maxSubSteps'),
    );
    let raf = 0;
    const loop = (time: number) => {
      stepperRef.current?.(time, (dt) => updateRef.current(dt));
      if (
        gameStateRef.current.status !== 'START' &&
        (campaignScreen === 'BATTLE' || gameStateRef.current.status !== 'PLAYING')
      ) {
        drawCanvasFrame();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [assetsReady, campaignScreen, drawCanvasFrame, isPageVisible]);

  // --- DERIVED BATTLE HUD SNAPSHOTS ---
  void battleUiTick;
  const battle = battleRef.current;
  const activeUnit = battle ? getActiveUnit(battle) : null;
  const waitingForPeerTurn = Boolean(
    isCoopActive &&
      battle?.phase === 'combat' &&
      ((activeUnit?.team === 'player' &&
        activeUnit.controllerId &&
        activeUnit.controllerId !== coopPlayerId) ||
        activeUnit?.team === 'enemy'),
  );
  const coopStatusText =
    gameState.status !== 'PLAYING'
      ? 'CHOOSE YOUR FACTION'
      : campaignScreen === 'RECRUIT'
      ? 'BUILD YOUR FORCE'
      : campaignScreen === 'HUB'
      ? coopMissionVote
        ? peerMissionVote?.contractId === coopMissionVote.contractId
          ? 'MISSION AGREED'
          : 'WAITING FOR ALLY TO CHOOSE THE SAME MISSION'
        : peerMissionVote
        ? 'ALLY CHOSE A MISSION · CHOOSE THE SAME ONE'
        : 'CHOOSE THE SAME MISSION'
      : campaignScreen === 'BATTLE' && battle?.phase === 'deployment'
      ? coopDeploymentReady
        ? 'WAITING FOR ALLY TO DEPLOY'
        : peerDeploymentReady
        ? 'ALLY READY · FINISH DEPLOYMENT'
        : 'DEPLOY YOUR FORCE'
      : campaignScreen === 'AFTERMATH'
      ? 'MISSION COMPLETE'
      : activeUnit?.team === 'enemy'
      ? 'ENEMY TURN'
      : waitingForPeerTurn
      ? `ALLY CONTROLS ${activeUnit?.name.toUpperCase()}`
      : 'CO-OP BATTLE';
  const inspectedUnit =
    battle && battle.inspectedUnitId
      ? battle.units.find(
          (u) =>
            u.id === battle.inspectedUnitId &&
            u.alive &&
            isUnitVisibleToPlayer(battle, u),
        ) ?? null
      : null;
  const hudUnit =
    inspectedUnit ??
    (battle && activeUnit && isUnitVisibleToPlayer(battle, activeUnit)
      ? activeUnit
      : null);

  // Close enemy inspection modal if that enemy dies or retreats into Fog of War
  useEffect(() => {
    if (!inspectModalTarget || !battle) return;
    if (
      inspectModalTarget.type === 'unit' &&
      !isUnitVisibleToPlayer(battle, inspectModalTarget.unit)
    ) {
      setInspectModalTarget(null);
    } else if (
      inspectModalTarget.type === 'aux' &&
      !isAuxVisibleToPlayer(battle, inspectModalTarget.aux)
    ) {
      setInspectModalTarget(null);
    }
  }, [battleUiTick, inspectModalTarget, battle]);

  // Cancel any deferred single-click canvas action if battle pauses, ends, or a modal opens
  useEffect(() => {
    if (
      campaignScreen !== 'BATTLE' ||
      isGameMenuOpen ||
      retreatConfirmOpen ||
      inspectModalTarget
    ) {
      clearPendingTapAction();
      tapTrackerRef.current.entityKey = null;
    }
  }, [
    campaignScreen,
    isGameMenuOpen,
    retreatConfirmOpen,
    inspectModalTarget,
    clearPendingTapAction,
  ]);

  // Cleanup long-press and pending single-click timers on unmount
  useEffect(() => {
    return () => {
      if (gestureRef.current.longPressTimer !== null) {
        window.clearTimeout(gestureRef.current.longPressTimer);
        gestureRef.current.longPressTimer = null;
      }
      clearPendingTapAction();
    };
  }, [clearPendingTapAction]);
  const hudRosterUnit =
    hudUnit && hudUnit.rosterId
      ? campaign.roster.find((r) => r.id === hudUnit.rosterId) ?? null
      : null;

  const isMusicPlaying =
    (gameState.status === 'START' || gameState.status === 'PLAYING') &&
    !isGameMenuOpen &&
    !isQuitResting;
  const activeBgmUrl =
    gameState.status === 'START'
      ? BGM_HUB_URL
      : campaignScreen === 'BATTLE'
      ? BGM_BATTLE_URL
      : BGM_HUB_URL;

  const actionButtons =
    battle && activeUnit && activeUnit.team === 'player'
      ? buildActionButtons(activeUnit, battle)
      : [];
  const primaryActionButtons = actionButtons.slice(0, 6);
  const overflowActionButtons = actionButtons.slice(6);
  const eligibleDelayAllies =
    battle && activeUnit && activeUnit.team === 'player'
      ? getEligibleDelayAllies(battle, activeUnit)
      : [];
  const canDelayNow = battle ? canActiveUnitDelay(battle) : false;
  const isBattleScreen = gameState.status !== 'START' && campaignScreen === 'BATTLE';

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden touch-none flex flex-col bg-[#12141a] text-[#e6e2d8]"
      style={{fontFamily: THEME.fontBody}}>
      {!assetsReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#12141a] text-teal-300">
          <Shield size={40} className="animate-pulse mb-3" />
          <div
            className="text-lg font-bold tracking-widest"
            style={{fontFamily: THEME.fontDisplay}}>
            UNSEALING TRELVARK...
          </div>
        </div>
      )}

      <BackgroundMusic
        url={activeBgmUrl}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={musicVolume}
      />

      {isCoopActive && (
        <div
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[55] max-w-[calc(100%-16px)] px-2 py-1 pointer-events-none"
          style={{
            ...PIXEL_TEXT_STYLE,
            ...gothicSlabStyle({
              borderColor: GOTHIC_PALETTE.goldMid,
              innerBg: GOTHIC_PALETTE.stoneDeep,
              cracked: false,
              borderPx: 1,
            }),
            color: GOTHIC_PALETTE.goldBright,
            fontSize: '7px',
            textAlign: 'center',
          }}>
          {coopPlayerId === coopHostId ? 'PLAYER 1' : 'PLAYER 2'} · {coopStatusText}
        </div>
      )}

      {/* COMPACT DEDICATED TOP HUD HEADER (flat gothic stone-slab styling in battle; <= 56px landscape, fits 360px portrait) */}
      {gameState.status !== 'START' && (
        isBattleScreen ? (
          <header
            className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1 z-20 shrink-0"
            style={{
              borderRadius: 0,
              backgroundColor: GOTHIC_PALETTE.stoneDeep,
              borderBottom: `2px solid ${GOTHIC_PALETTE.goldDark}`,
              boxShadow: `inset 0 -2px 0 0 ${GOTHIC_PALETTE.outlineDark}`,
            }}>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldMid,
                    innerBg: GOTHIC_PALETTE.stoneMid,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.bone,
                  fontSize: '8px',
                }}>
                M{campaign.missionIndex}/30
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldDark,
                    innerBg: GOTHIC_PALETTE.indigoDeep,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.goldLight,
                  fontSize: '8px',
                }}>
                {campaign.guilders} Guilders
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.manaLight,
                    innerBg: GOTHIC_PALETTE.manaDark,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.bone,
                  fontSize: '8px',
                }}>
                <span className="max-[400px]:hidden">DIFF </span>
                <span className="hidden max-[400px]:inline">D</span>
                {campaign.difficulty}
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap max-[400px]:hidden"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.outlinePurple,
                    innerBg: GOTHIC_PALETTE.stoneMid,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.boneDim,
                  fontSize: '8px',
                }}>
                PTS {gameState.score}
              </span>
              {battle && battle.weather !== 'none' && (
                <span
                  title={`Atmospheric Weather: ${battle.weather[0].toUpperCase()}${battle.weather.slice(1)} (Visual Only)`}
                  className="px-1.5 py-1 whitespace-nowrap inline-flex items-center gap-1"
                  style={{
                    ...PIXEL_TEXT_STYLE,
                    ...gothicSlabStyle({
                      borderColor: GOTHIC_PALETTE.manaMid,
                      innerBg: GOTHIC_PALETTE.indigoDeep,
                      cracked: false,
                      borderPx: 1,
                    }),
                    color: GOTHIC_PALETTE.bone,
                    fontSize: '7px',
                  }}>
                  <PixelIcon
                    kind={battle.weather === 'rain' ? 'rain' : battle.weather === 'snow' ? 'snow' : 'mist'}
                    size={10}
                  />
                  <span>
                    {battle.weather === 'rain'
                      ? 'RAIN'
                      : battle.weather === 'mist'
                      ? 'MIST'
                      : 'SNOW'}
                  </span>
                </span>
              )}
              {battle && (
                <span
                  className="px-1.5 py-1 whitespace-nowrap inline-flex items-center gap-1"
                  style={{
                    ...PIXEL_TEXT_STYLE,
                    ...gothicSlabStyle({
                      borderColor:
                        battle.phase === 'deployment'
                          ? GOTHIC_PALETTE.goldBright
                          : GOTHIC_PALETTE.hpMid,
                      innerBg:
                        battle.phase === 'deployment'
                          ? GOTHIC_PALETTE.indigoMid
                          : '#241117',
                      cracked: false,
                      borderPx: 1,
                    }),
                    color: GOTHIC_PALETTE.bone,
                    fontSize: '8px',
                  }}>
                  {battle.phase === 'deployment'
                    ? 'DEPLOY'
                    : battle.contract.missionType === 'root_out'
                    ? `T${battle.round}`
                    : `T${battle.round}/${getConfig('missionTurnLimit')}`}
                  <span className="max-[640px]:hidden text-[#bfb398]">
                    {battle.phase === 'deployment'
                      ? `• ${formatMissionType(battle.contract.missionType)}`
                      : `• ${getMissionObjectiveHint(battle)}`}
                  </span>
                </span>
              )}
            </div>

            <GothicUtilityButton
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(true);
              }}
              ariaLabel="Game Menu"
              className="min-h-[32px] px-2">
              <PixelIcon kind="menu" size={12} />
              <span>MENU</span>
            </GothicUtilityButton>
          </header>
        ) : (
          <header
            className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1 z-20 shrink-0"
            style={{
              borderRadius: 0,
              backgroundColor: GOTHIC_PALETTE.stoneDeep,
              borderBottom: `2px solid ${GOTHIC_PALETTE.goldDark}`,
              boxShadow: `inset 0 -2px 0 0 ${GOTHIC_PALETTE.outlineDark}`,
            }}>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldMid,
                    innerBg: GOTHIC_PALETTE.stoneMid,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.bone,
                  fontSize: '8px',
                }}>
                M{campaign.missionIndex}/30
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldDark,
                    innerBg: GOTHIC_PALETTE.indigoDeep,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.goldLight,
                  fontSize: '8px',
                }}>
                {campaign.guilders} Guilders
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.manaLight,
                    innerBg: GOTHIC_PALETTE.manaDark,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.bone,
                  fontSize: '8px',
                }}>
                <span className="max-[400px]:hidden">DIFF </span>
                <span className="hidden max-[400px]:inline">D</span>
                {campaign.difficulty}
              </span>
              <span
                className="px-1.5 py-1 whitespace-nowrap max-[400px]:hidden"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.outlinePurple,
                    innerBg: GOTHIC_PALETTE.stoneMid,
                    cracked: false,
                    borderPx: 1,
                  }),
                  color: GOTHIC_PALETTE.boneDim,
                  fontSize: '8px',
                }}>
                PTS {gameState.score}
              </span>
            </div>

            <GothicUtilityButton
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(true);
              }}
              ariaLabel="Game Menu"
              className="min-h-[32px] px-2">
              <PixelIcon kind="menu" size={12} />
              <span>MENU</span>
            </GothicUtilityButton>
          </header>
        )
      )}

      {/* MAIN STAGE AREA */}
      {gameState.status === 'PLAYING' && campaignScreen === 'RECRUIT' && (
        <RecruitmentScreen
          campaign={campaign}
          onSwitchFaction={(nextFaction) => {
            setSelectedFaction(nextFaction);
            const switched = createNewCampaign(
              campaign.difficulty,
              campaign.highestUnlockedDifficulty,
              campaign.missionIndex,
              campaign.score,
              nextFaction,
            );
            persistAndSetCampaign(switched);
          }}
          onRecruitUnit={(uk, startingAbility?: AbilityId) => {
            const cost = UNIT_DEFS[uk].cost;
            if (campaign.guilders < cost || campaign.roster.length >= getConfig('maxRosterSize')) return;
            persistAndSetCampaign({
              ...campaign,
              guilders: campaign.guilders - cost,
              roster: [
                ...campaign.roster,
                createUnit(uk, 0, undefined, startingAbility),
              ],
            });
          }}
          onChangeStartingAbility={(unitId, abilityId) => {
            persistAndSetCampaign({
              ...campaign,
              roster: campaign.roster.map((u) => {
                if (u.id !== unitId) return u;
                if (!UNIT_DEFS[u.kind].abilities.includes(abilityId)) return u;
                return {
                  ...u,
                  abilityRanks: {[abilityId]: 1},
                };
              }),
            });
          }}
          onBuyEquip={(eq) => {
            const cost = EQUIPMENT_DEFS[eq].cost;
            if (campaign.guilders < cost) return;
            persistAndSetCampaign({
              ...campaign,
              guilders: campaign.guilders - cost,
              equipmentStash: [...campaign.equipmentStash, eq],
            });
          }}
          onBuyConsumable={(cs) => {
            const cost = CONSUMABLE_DEFS[cs].cost;
            if (campaign.guilders < cost) return;
            persistAndSetCampaign({
              ...campaign,
              guilders: campaign.guilders - cost,
              consumableStash: [...campaign.consumableStash, cs],
            });
          }}
          onBuyAux={(ak) => {
            const cost = AUXILIARY_DEFS[ak].cost;
            if (campaign.guilders < cost) return;
            persistAndSetCampaign({
              ...campaign,
              guilders: campaign.guilders - cost,
              auxiliaries: [...campaign.auxiliaries, {id: nextUid('aux'), kind: ak, broken: false}],
            });
          }}
          onRemoveUnit={(unitId) => {
            const target = campaign.roster.find((u) => u.id === unitId);
            if (!target) return;
            persistAndSetCampaign({
              ...campaign,
              guilders: campaign.guilders + UNIT_DEFS[target.kind].cost,
              roster: campaign.roster.filter((u) => u.id !== unitId),
            });
          }}
          onAutoDraft={() => {
            const draft = buildRecommendedStartingForce(
              getConfig('startingGuilders'),
              campaign.faction,
            );
            persistAndSetCampaign({
              ...campaign,
              guilders: draft.remainingGuilders,
              roster: draft.roster,
              equipmentStash: draft.equipmentStash,
              consumableStash: draft.consumableStash,
              auxiliaries: [],
            });
          }}
          onDeployCampaign={() => {
            setCampaignScreen('HUB');
          }}
          onGoBack={() => {
            battleRef.current = null;
            setGameState((prev) => ({...prev, status: 'START'}));
          }}
        />
      )}

      {gameState.status === 'PLAYING' && campaignScreen === 'HUB' && (
        <CampaignHub
          campaign={campaign}
          onStartContract={handleStartContract}
          onUpdateCampaign={persistAndSetCampaign}
          onBuyStoreOffer={handleBuyStoreOffer}
        />
      )}

      {gameState.status === 'PLAYING' && campaignScreen === 'AFTERMATH' && aftermathReport && (
        <AftermathScreen
          report={aftermathReport}
          onContinue={() => {
            if (aftermathReport.outcome === 'defeat' || campaign.roster.length === 0) {
              clearSavedCampaign();
              setSavedCampaignSnapshot(null);
              setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
            } else if (aftermathReport.campaignComplete) {
              clearSavedCampaign();
              setSavedCampaignSnapshot(null);
              setGameState((prev) => ({...prev, status: 'VICTORY'}));
            } else {
              setCampaignScreen('HUB');
            }
          }}
        />
      )}

      {/* ISOMETRIC TACTICAL BATTLE CANVAS & SAFE-ZONE OVERLAYS */}
      {assetsReady && (campaignScreen === 'BATTLE' || gameState.status !== 'PLAYING') && (
        <div className="flex-1 w-full min-h-0 flex items-center justify-center bg-[#12141a] relative">
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onWheel={handleCanvasWheel}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              aspectRatio: `${canvasWidth} / ${canvasHeight}`,
              width: `min(100%, calc(100vh * ${canvasWidth} / ${canvasHeight}))`,
            }}
            className="h-auto max-w-full max-h-full cursor-crosshair select-none touch-none"
          />

          {debugMode && campaignScreen === 'BATTLE' && (
            <div className="absolute top-2 left-2 z-40 pointer-events-none px-2 py-1 bg-fuchsia-950/90 border border-fuchsia-400/70 text-fuchsia-100 text-xs font-bold">
              DEBUG MOVE: {debugMoveUnitId
                ? `choose destination for ${battle?.units.find((unit) => unit.id === debugMoveUnitId)?.name ?? 'unit'}`
                : 'click a character, then a destination'}
            </div>
          )}

          {waitingForPeerTurn && (
            <div className="absolute bottom-2 right-2 z-40 pointer-events-none">
              <div
                className="px-3 py-2 text-center"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldBright,
                    innerBg: GOTHIC_PALETTE.stoneDeep,
                    cracked: true,
                    borderPx: 2,
                  }),
                  color: GOTHIC_PALETTE.goldBright,
                  fontSize: '9px',
                }}>
                {activeUnit?.team === 'enemy'
                  ? 'ENEMY TURN · WAITING FOR RESOLUTION'
                  : `WAITING FOR ${activeUnit?.name.toUpperCase()} TO FINISH`}
              </div>
            </div>
          )}

          {/* BATTLE FLOATING HUD — 16-bit Flat Gothic Carved-Black-Stone & Dull-Gold Pixel Art */}
          {gameState.status === 'PLAYING' && campaignScreen === 'BATTLE' && battle && (
            <>
              {/* 1. TURN ORDER BAR (Top Center) + Compact Stone Utility Buttons (Top Right) */}
              <div className="absolute top-2 left-2 right-2 z-10 pointer-events-none flex items-start justify-between gap-2">
                {/* Invisible balancing spacer on wide viewports to keep Turn Order strictly centered */}
                <div className="hidden sm:block w-[92px] shrink-0" aria-hidden="true" />

                {battle.phase === 'deployment' ? (
                  <div
                    className="pointer-events-auto max-w-[calc(100%-56px)] sm:max-w-[70%] px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5"
                    style={{
                      ...gothicSlabStyle({
                        borderColor: GOTHIC_PALETTE.goldBright,
                        innerBg: GOTHIC_PALETTE.indigoDeep,
                        cracked: true,
                        borderPx: 2,
                      }),
                      color: GOTHIC_PALETTE.bone,
                    }}>
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '8px',
                        color: GOTHIC_PALETTE.goldBright,
                      }}>
                      DEPLOYMENT PHASE
                    </span>
                    <span
                      className="truncate"
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: GOTHIC_PALETTE.boneDim,
                      }}>
                      {getMissionObjectiveHint(battle)}
                    </span>
                  </div>
                ) : (
                  <div className="pointer-events-auto max-w-[calc(100%-88px)] sm:max-w-[calc(100%-200px)] flex items-end overflow-x-auto pt-[18px] pb-[6px] px-2">
                    <div className="flex items-center mx-auto">
                      {battle.turnOrder
                        .map((uid, idx) => ({
                          uid,
                          idx,
                          u: battle.units.find((x) => x.id === uid),
                        }))
                        .filter(
                          (entry): entry is {uid: string; idx: number; u: BattleUnit} =>
                            Boolean(entry.u && entry.u.alive && isUnitVisibleToPlayer(battle, entry.u)),
                        )
                        .map(({uid, idx, u}, visIdx) => {
                          const isCurrent = idx === battle.activeUnitIndex;
                          const isDelayPickTarget =
                            battle.delayPickerOpen &&
                            eligibleDelayAllies.some((ally) => ally.id === u.id);
                          const frameSize = isCurrent ? 44 : 32;
                          const factionColor =
                            u.team === 'player'
                              ? !isCoopActive
                                ? GOTHIC_PALETTE.playerTeal
                                : u.controllerId === coopHostId
                                ? GOTHIC_PALETTE.greenBright
                                : GOTHIC_PALETTE.manaLight
                              : GOTHIC_PALETTE.enemyCrimson;
                          return (
                            <React.Fragment key={uid}>
                              {visIdx > 0 && (
                                <IronChainSegment links={2} className="mx-[1px]" />
                              )}
                              <button
                                onClick={() => {
                                  if (isDelayPickTarget) {
                                    executeDelayTurn(battle, u.id);
                                    bumpBattleUi();
                                    return;
                                  }
                                  battle.inspectedUnitId = u.id;
                                  centerCameraOnUnit(u, battle.map);
                                  bumpBattleUi();
                                }}
                                onDoubleClick={() => {
                                  if (isDelayPickTarget) return;
                                  battle.inspectedUnitId = u.id;
                                  openUnitInspectModal(u);
                                }}
                                title={
                                  isDelayPickTarget
                                    ? `Click to act after ${u.name}`
                                    : `${u.name} (Init ${u.initiativeRoll}) — Double-click to inspect`
                                }
                                className="relative shrink-0 flex items-center justify-center cursor-pointer hover:brightness-110"
                                style={{
                                  width: frameSize,
                                  height: frameSize,
                                  ...gothicSlabStyle({
                                    active: isCurrent,
                                    borderColor: isDelayPickTarget
                                      ? GOTHIC_PALETTE.delayLight
                                      : isCurrent
                                      ? GOTHIC_PALETTE.goldBright
                                      : GOTHIC_PALETTE.goldMid,
                                    outerColor: GOTHIC_PALETTE.outlineDark,
                                    innerBg: isDelayPickTarget
                                      ? GOTHIC_PALETTE.manaDark
                                      : isCurrent
                                      ? GOTHIC_PALETTE.indigoMid
                                      : GOTHIC_PALETTE.stoneDeep,
                                    cracked: false,
                                    borderPx: isCurrent ? 2 : 2,
                                  }),
                                  marginTop: isCurrent ? -2 : 0,
                                }}>
                                {/* Active unit pointed arch top + flanking corner spires */}
                                {isCurrent && (
                                  <>
                                    <PointedArchCap
                                      width={34}
                                      height={10}
                                      active
                                      withSkull
                                      className="absolute -top-[12px] left-1/2 -translate-x-1/2"
                                    />
                                    <CornerSpire
                                      width={8}
                                      height={12}
                                      active
                                      className="absolute -top-[12px] -left-[4px]"
                                    />
                                    <CornerSpire
                                      width={8}
                                      height={12}
                                      active
                                      className="absolute -top-[12px] -right-[4px]"
                                    />
                                  </>
                                )}
                                <CornerRivets
                                  size={2}
                                  offset={1}
                                  color={isCurrent ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.boneDim}
                                />
                                <img
                                  src={ASSETS_MANIFEST[UNIT_DEFS[u.kind].assetKey]}
                                  alt={u.name}
                                  className="w-[82%] h-[82%] object-contain"
                                  style={{imageRendering: 'pixelated'}}
                                />
                                {/* Crisp flat square faction pip */}
                                <span
                                  aria-hidden="true"
                                  style={{
                                    position: 'absolute',
                                    bottom: 1,
                                    right: 1,
                                    width: isCurrent ? 8 : 6,
                                    height: isCurrent ? 8 : 6,
                                    backgroundColor: factionColor,
                                    border: `1px solid ${GOTHIC_PALETTE.outlineDark}`,
                                    borderRadius: 0,
                                  }}
                                />
                              </button>
                            </React.Fragment>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Compact Flat Stone Log & Flee Utility Buttons (Top Right) */}
                <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                  <GothicUtilityButton
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setShowCombatLog((v) => !v);
                    }}
                    ariaLabel="Combat Log"
                    title="Toggle Combat Chronicle">
                    <PixelIcon kind="scroll" size={13} />
                    <span className="hidden sm:inline">LOG</span>
                  </GothicUtilityButton>
                  {battle.phase === 'combat' && !battle.pendingBattleEnd && (
                    <GothicUtilityButton
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setRetreatConfirmOpen(true);
                      }}
                      ariaLabel="Retreat"
                      title="Tactical Retreat"
                      accentColor={GOTHIC_PALETTE.hpMid}>
                      <PixelIcon kind="flee" size={13} />
                      <span className="hidden sm:inline">FLEE</span>
                    </GothicUtilityButton>
                  )}
                </div>
              </div>

              {/* ROUND TRANSITION BANNER (flat gothic stone slab) */}
              {battle.bannerText && battle.bannerTimer > 0 && (
                <div
                  className="absolute top-[72px] left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 flex items-center gap-2"
                  style={{
                    ...PIXEL_TEXT_STYLE,
                    ...gothicSlabStyle({
                      borderColor: GOTHIC_PALETTE.goldBright,
                      innerBg: GOTHIC_PALETTE.stoneDeep,
                      cracked: true,
                      borderPx: 2,
                    }),
                    color: GOTHIC_PALETTE.bone,
                    fontSize: '10px',
                  }}>
                  <PixelSkull size={10} />
                  <span>{battle.bannerText}</span>
                  <PixelSkull size={10} />
                </div>
              )}

              {/* COMBAT LOG DRAWER (flat carved black-stone panel) */}
              {showCombatLog && (
                <div
                  className="absolute top-12 right-2 z-20 w-64 max-h-44 overflow-y-auto touch-auto p-2 space-y-1"
                  style={{
                    ...gothicSlabStyle({
                      borderColor: GOTHIC_PALETTE.goldMid,
                      innerBg: GOTHIC_PALETTE.stoneDeep,
                      cracked: true,
                      borderPx: 2,
                    }),
                    color: GOTHIC_PALETTE.boneDim,
                    fontSize: '10px',
                  }}>
                  <div
                    className="flex justify-between items-center pb-1 mb-1"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      fontSize: '8px',
                      color: GOTHIC_PALETTE.goldLight,
                      borderBottom: `2px solid ${GOTHIC_PALETTE.goldDark}`,
                    }}>
                    <span>CHRONICLE</span>
                    <button
                      onClick={() => setShowCombatLog(false)}
                      className="cursor-pointer text-[#e3d9c3]"
                      aria-label="Close combat log">
                      <X size={12} />
                    </button>
                  </div>
                  {battle.combatLog.map((line, i) => (
                    <div
                      key={i}
                      className="leading-snug pb-0.5 font-mono"
                      style={{borderBottom: `1px solid ${GOTHIC_PALETTE.stoneLight}`}}>
                      {line}
                    </div>
                  ))}
                </div>
              )}

              {/* FULL 17-STATS DRAWER (opens cleanly top-left when toggled from Selected Unit Panel) */}
              {showFullStatsDrawer && hudUnit && (
                <div className="absolute top-[68px] left-2 z-20 pointer-events-auto">
                  <InGameFullStatsDrawer
                    unit={hudUnit}
                    rosterUnit={hudRosterUnit}
                    onClose={() => setShowFullStatsDrawer(false)}
                    onOpenModal={() => openUnitInspectModal(hudUnit)}
                  />
                </div>
              )}

              {/* BOTTOM DOCK: 2. Selected Unit Panel (Bottom Left) — Chain — 3. Ability Bar (Bottom Center) — Chain — 5. End Turn Button (Bottom Right) */}
              <div
                className="absolute inset-x-8 z-20 pointer-events-none flex flex-col items-center justify-end gap-1"
                style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
                {battle.phase === 'deployment' ? (
                  <div
                    className="relative pointer-events-auto max-w-full px-3 py-2 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
                    style={gothicSlabStyle({
                      borderColor: GOTHIC_PALETTE.goldMid,
                      innerBg: GOTHIC_PALETTE.stoneDeep,
                      cracked: true,
                      borderPx: 2,
                    })}>
                    <CornerSpire width={10} height={14} className="absolute -top-[14px] -left-[5px]" />
                    <CornerSpire width={10} height={14} className="absolute -top-[14px] -right-[5px]" />
                    <CornerRivets />
                    <div
                      className="text-center sm:text-left leading-relaxed max-w-md"
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: GOTHIC_PALETTE.bone,
                      }}>
                      {battle.selectedDeployEntity ? (
                        <>
                          <span style={{color: GOTHIC_PALETTE.goldBright}}>
                            {battle.selectedDeployEntity.type === 'unit'
                              ? battle.units.find((u) => u.id === battle.selectedDeployEntity?.id)?.name ?? 'UNIT'
                              : AUXILIARY_DEFS[
                                  battle.auxiliaries.find((a) => a.id === battle.selectedDeployEntity?.id)?.kind ?? 'corpse_cart'
                                ].name}
                          </span>{' '}
                          SELECTED — TAP TEAL TILE TO PLACE OR ALLY TO SWAP.
                        </>
                      ) : (
                        <>
                          DEPLOY IN <span style={{color: GOTHIC_PALETTE.goldBright}}>2-SP ({2 * SUB}-SUB)</span> TEAL ZONE • DBL-CLICK TO INSPECT.
                        </>
                      )}
                    </div>
                    {battle.selectedDeployEntity && (
                      <GothicUtilityButton
                        onClick={() => {
                          battle.selectedDeployEntity = null;
                          gameAudio.playCrispClick();
                          bumpBattleUi();
                        }}
                        className="min-h-[42px] px-2.5">
                        DESELECT
                      </GothicUtilityButton>
                    )}
                    <button
                      onClick={handleConfirmDeployment}
                      className="relative min-h-[46px] px-4 py-1.5 flex items-center gap-2 cursor-pointer hover:brightness-110 active:translate-y-[1px]"
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        ...gothicSlabStyle({
                          active: true,
                          borderColor: GOTHIC_PALETTE.goldBright,
                          innerBg: GOTHIC_PALETTE.stoneMid,
                          cracked: true,
                          borderPx: 2,
                        }),
                        color: GOTHIC_PALETTE.bone,
                        fontSize: '9px',
                      }}>
                      <ActiveGreenCornerAccents />
                      <PixelIcon kind="play" size={14} />
                      <span>
                        {isCoopActive
                          ? coopDeploymentReady
                            ? 'WAITING FOR ALLY'
                            : 'READY'
                          : 'BEGIN BATTLE'}
                      </span>
                    </button>
                  </div>
                ) : battle.pendingBattleEnd ? (
                  <div
                    className="pointer-events-auto px-4 py-2 flex items-center gap-2"
                    style={{
                      ...PIXEL_TEXT_STYLE,
                      ...gothicSlabStyle({
                        borderColor: GOTHIC_PALETTE.goldBright,
                        innerBg: GOTHIC_PALETTE.stoneDeep,
                        cracked: true,
                        borderPx: 2,
                      }),
                      color: GOTHIC_PALETTE.goldBright,
                      fontSize: '9px',
                    }}>
                    <PixelSkull size={12} />
                    <span>
                      {battle.pendingOutcome === 'victory'
                        ? 'VICTORY — RESOLVING...'
                        : battle.pendingOutcome === 'failed'
                        ? 'MISSION FAILED — RESOLVING...'
                        : 'WARBAND FALLEN — RESOLVING...'}
                    </span>
                    <PixelSkull size={12} />
                  </div>
                ) : (
                  <div className="pointer-events-auto w-full max-w-[920px] flex flex-col items-center gap-1">
                    {/* Delay Ally Picker Banner directly above dock when open */}
                    {battle.delayPickerOpen && eligibleDelayAllies.length > 0 && (
                      <div
                        className="max-w-full px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-1.5"
                        style={gothicSlabStyle({
                          borderColor: GOTHIC_PALETTE.delayBlue,
                          innerBg: GOTHIC_PALETTE.indigoDeep,
                          cracked: false,
                          borderPx: 2,
                        })}>
                        <span
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            fontSize: '7px',
                            color: GOTHIC_PALETTE.delayLight,
                          }}>
                          ACT AFTER:
                        </span>
                        {eligibleDelayAllies.map((ally) => (
                          <button
                            key={ally.id}
                            onClick={() => {
                              executeDelayTurn(battle, ally.id);
                              bumpBattleUi();
                            }}
                            className="min-h-[32px] px-2 py-0.5 flex items-center gap-1 cursor-pointer hover:brightness-110"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              ...gothicSlabStyle({
                                borderColor: GOTHIC_PALETTE.delayLight,
                                innerBg: GOTHIC_PALETTE.manaDark,
                                cracked: false,
                                borderPx: 1,
                              }),
                              color: GOTHIC_PALETTE.bone,
                              fontSize: '7px',
                            }}>
                            <img
                              src={ASSETS_MANIFEST[UNIT_DEFS[ally.kind].assetKey]}
                              alt={ally.name}
                              className="w-4 h-4 object-contain shrink-0"
                              style={{imageRendering: 'pixelated'}}
                            />
                            <span className="max-w-[80px] truncate">{ally.name.split(' ')[0]}</span>
                          </button>
                        ))}
                        <GothicUtilityButton
                          onClick={() => {
                            battle.delayPickerOpen = false;
                            gameAudio.playCrispClick();
                            bumpBattleUi();
                          }}
                          className="min-h-[32px] px-2">
                          CANCEL
                        </GothicUtilityButton>
                      </div>
                    )}

                    {/* RESPONSIVE GOTHIC DOCK: Single row >= 700px; compact 2-row stack on 360px portrait */}
                    <div className="w-full flex flex-wrap min-[700px]:flex-nowrap items-end justify-between min-[700px]:justify-center gap-y-2 gap-x-0">
                      {/* ELEMENT 2: SELECTED UNIT PANEL (Bottom Left) */}
                      {hudUnit && (
                        <div
                          className="relative order-1 shrink-0 w-[184px] min-[700px]:w-[172px] lg:w-[206px] px-2 pt-2 pb-1.5"
                          style={gothicSlabStyle({
                            borderColor: GOTHIC_PALETTE.goldMid,
                            outerColor: GOTHIC_PALETTE.outlineDark,
                            innerBg: GOTHIC_PALETTE.stoneDeep,
                            cracked: true,
                            borderPx: 2,
                          })}>
                          {/* Gothic Arch Top + Pointed Corner Spires + Tiny Bone Skulls */}
                          <PointedArchCap
                            width={68}
                            height={14}
                            active={hudUnit.team === 'player'}
                            withSkull
                            className="absolute -top-[14px] left-1/2 -translate-x-1/2"
                          />
                          <CornerSpire
                            width={10}
                            height={14}
                            active={hudUnit.team === 'player'}
                            className="absolute -top-[14px] -left-[5px]"
                          />
                          <CornerSpire
                            width={10}
                            height={14}
                            active={hudUnit.team === 'player'}
                            className="absolute -top-[14px] -right-[5px]"
                          />
                          <CornerRivets size={3} offset={2} />
                          <PixelSkull size={8} className="absolute bottom-[2px] left-[2px] opacity-90" />
                          <PixelSkull size={8} className="absolute bottom-[2px] right-[2px] opacity-90" />

                          {/* Top row inside Selected Unit Panel: crisp pixel Portrait + Name / Armor / Stats btn */}
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <button
                              onClick={() => openUnitInspectModal(hudUnit)}
                              title="Inspect full stats, abilities & equipment"
                              className="relative shrink-0 w-[40px] h-[40px] lg:w-[46px] lg:h-[46px] flex items-center justify-center cursor-pointer hover:brightness-110"
                              style={gothicSlabStyle({
                                borderColor:
                                  hudUnit.team === 'player'
                                    ? GOTHIC_PALETTE.goldBright
                                    : GOTHIC_PALETTE.hpMid,
                                outerColor: GOTHIC_PALETTE.outlineDark,
                                innerBg: GOTHIC_PALETTE.indigoDeep,
                                cracked: false,
                                borderPx: 2,
                              })}>
                              <img
                                src={ASSETS_MANIFEST[UNIT_DEFS[hudUnit.kind].assetKey]}
                                alt={hudUnit.name}
                                className="w-[86%] h-[86%] object-contain"
                                style={{imageRendering: 'pixelated'}}
                              />
                              <span
                                aria-hidden="true"
                                style={{
                                  position: 'absolute',
                                  top: 1,
                                  right: 1,
                                  width: 6,
                                  height: 6,
                                  backgroundColor:
                                    hudUnit.team === 'player'
                                      ? GOTHIC_PALETTE.playerTeal
                                      : GOTHIC_PALETTE.enemyCrimson,
                                  border: `1px solid ${GOTHIC_PALETTE.outlineDark}`,
                                  borderRadius: 0,
                                }}
                              />
                            </button>

                            <div className="min-w-0 flex-1 flex flex-col gap-1">
                              <button
                                onClick={() => openUnitInspectModal(hudUnit)}
                                className="text-left truncate cursor-pointer hover:brightness-125 leading-tight"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  fontSize: '7px',
                                  color:
                                    hudUnit.team === 'player'
                                      ? GOTHIC_PALETTE.bone
                                      : GOTHIC_PALETTE.hpLight,
                                }}>
                                {hudUnit.name.toUpperCase()}
                              </button>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="inline-flex items-center gap-[2px]"
                                  title={`Armor charges: ${hudUnit.armor}`}>
                                  <PixelIcon kind="shield" size={10} />
                                  <span
                                    style={{
                                      ...PIXEL_TEXT_STYLE,
                                      fontSize: '7px',
                                      color: GOTHIC_PALETTE.boneDim,
                                    }}>
                                    {hudUnit.armor}
                                  </span>
                                </span>
                                <span
                                  title={`Speed ${getEffectiveSpeed(hudUnit)} (${getUnitEffectiveSpacesPerAp(hudUnit).toFixed(1)} sp/AP) • Vision ${getUnitVision(hudUnit).toFixed(1)}sp`}
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '6px',
                                    color: GOTHIC_PALETTE.boneDim,
                                  }}>
                                  LV{hudUnit.level}
                                </span>
                                <button
                                  onClick={() => {
                                    gameAudio.playCrispClick();
                                    setShowFullStatsDrawer((v) => !v);
                                  }}
                                  className="px-1 py-[2px] cursor-pointer hover:brightness-110"
                                  title="Toggle 17-stat drawer"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '6px',
                                    color: showFullStatsDrawer
                                      ? GOTHIC_PALETTE.greenBright
                                      : GOTHIC_PALETTE.goldLight,
                                    backgroundColor: GOTHIC_PALETTE.stoneMid,
                                    border: `1px solid ${showFullStatsDrawer ? GOTHIC_PALETTE.greenAccent : GOTHIC_PALETTE.goldDark}`,
                                    borderRadius: 0,
                                  }}>
                                  {showFullStatsDrawer ? 'HIDE' : 'STAT'}
                                </button>
                              </div>
                              {hudUnit.disengageGraceSubRemaining > 0 && (
                                <div
                                  className="px-1 py-[1px] truncate"
                                  style={{
                                    ...PIXEL_TEXT_STYLE,
                                    fontSize: '6px',
                                    color: GOTHIC_PALETTE.greenBright,
                                    backgroundColor: GOTHIC_PALETTE.indigoDeep,
                                    border: `1px solid ${GOTHIC_PALETTE.greenAccent}`,
                                    borderRadius: 0,
                                  }}>
                                  DISG {hudUnit.disengageGraceSubRemaining}/{DISENGAGE_GRACE_SUB_SQUARES}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Three chunky flat bars directly below portrait with ornate dull-gold end caps */}
                          <div className="flex flex-col gap-[3px]">
                            <GothicHpBar hp={hudUnit.hp} maxHp={hudUnit.maxHp} height={13} />
                            <GothicApBar ap={hudUnit.ap} maxBlocks={5} height={12} />
                            <GothicManaBar mana={hudUnit.mana} maxMana={hudUnit.maxMana} height={12} />
                          </div>
                        </div>
                      )}

                      {/* Horizontal pixel iron chain linking Selected Unit Panel -> Ability Bar (desktop/landscape) */}
                      <div className="hidden min-[700px]:flex order-2 items-center self-center mt-4 shrink-0 pointer-events-none">
                        <IronChainSegment links={2} />
                      </div>

                      {/* ELEMENT 3: ABILITY BAR (Bottom Center) — 6 square carved stone-slab hero buttons + compact utility strip above */}
                      <div className="order-3 min-[700px]:order-3 w-full min-[700px]:w-auto flex flex-col items-center gap-[3px]">
                        {activeUnit && activeUnit.team === 'player' ? (
                          <>
                            {/* Compact utility strip above the 6 square slab hero row (preserves ALL extra actions: KB toggle, Delay, Inspect, Overflow abilities) */}
                            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
                              {overflowActionButtons.map((btn) => {
                                const selected = battle.selectedAction === btn.mode;
                                const isSpell =
                                  btn.mode in ABILITY_DEFS &&
                                  ABILITY_DEFS[btn.mode as keyof typeof ABILITY_DEFS].isSpell;
                                return (
                                  <button
                                    key={btn.mode}
                                    disabled={btn.disabled}
                                    title={btn.tooltip ?? `${btn.label} (${btn.cost})`}
                                    onClick={() => handleSelectActionButton(btn.mode, activeUnit, battle)}
                                    className="relative px-1.5 py-[3px] flex items-center gap-1 cursor-pointer disabled:opacity-45 hover:brightness-110"
                                    style={{
                                      ...PIXEL_TEXT_STYLE,
                                      ...gothicSlabStyle({
                                        active: selected,
                                        borderColor: selected
                                          ? GOTHIC_PALETTE.goldBright
                                          : GOTHIC_PALETTE.goldDark,
                                        innerBg: GOTHIC_PALETTE.stoneMid,
                                        cracked: false,
                                        borderPx: 1,
                                      }),
                                      color: selected
                                        ? GOTHIC_PALETTE.greenBright
                                        : GOTHIC_PALETTE.bone,
                                      fontSize: '6px',
                                    }}>
                                    <PixelIcon kind={resolveActionIcon(btn.mode, isSpell)} size={11} />
                                    <span className="max-w-[64px] truncate">{btn.label.toUpperCase()}</span>
                                    <span style={{color: GOTHIC_PALETTE.goldLight}}>{btn.cost}</span>
                                  </button>
                                );
                              })}

                              {/* Knockback Toggle */}
                              {(() => {
                                const effKb = getEffectiveStats(activeUnit).knockback;
                                if (effKb <= 0) return null;
                                const kbPct = Math.min(90, effKb * 10);
                                return (
                                  <button
                                    onClick={() => {
                                      activeUnit.knockbackToggle = !activeUnit.knockbackToggle;
                                      gameAudio.playCrispClick();
                                      bumpBattleUi();
                                    }}
                                    title={`Toggle melee knockback (${kbPct}% chance on hit)`}
                                    aria-pressed={activeUnit.knockbackToggle}
                                    className="px-1.5 py-[3px] flex items-center gap-1 cursor-pointer hover:brightness-110"
                                    style={{
                                      ...PIXEL_TEXT_STYLE,
                                      ...gothicSlabStyle({
                                        active: activeUnit.knockbackToggle,
                                        borderColor: activeUnit.knockbackToggle
                                          ? GOTHIC_PALETTE.goldBright
                                          : GOTHIC_PALETTE.outlinePurple,
                                        innerBg: activeUnit.knockbackToggle
                                          ? GOTHIC_PALETTE.goldDark
                                          : GOTHIC_PALETTE.stoneDeep,
                                        cracked: false,
                                        borderPx: 1,
                                      }),
                                      color: activeUnit.knockbackToggle
                                        ? GOTHIC_PALETTE.bone
                                        : GOTHIC_PALETTE.boneDim,
                                      fontSize: '6px',
                                    }}>
                                    <PixelIcon kind="knockback" size={11} />
                                    <span>KB:{activeUnit.knockbackToggle ? 'ON' : 'OFF'}</span>
                                  </button>
                                );
                              })()}

                              {/* Delay Turn */}
                              <button
                                disabled={!canDelayNow}
                                onClick={() => {
                                  clearPendingTapAction();
                                  tapTrackerRef.current.entityKey = null;
                                  battle.delayPickerOpen = !battle.delayPickerOpen;
                                  if (battle.delayPickerOpen) {
                                    battle.selectedAction = 'move';
                                  }
                                  gameAudio.playCrispClick();
                                  bumpBattleUi();
                                }}
                                title={
                                  activeUnit.hasDelayedThisRound
                                    ? 'Already delayed this round'
                                    : canDelayNow
                                    ? 'Defer turn to act immediately after another ally later this round'
                                    : 'No living allies later in this round'
                                }
                                className="px-1.5 py-[3px] flex items-center gap-1 cursor-pointer disabled:opacity-40 hover:brightness-110"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  ...gothicSlabStyle({
                                    borderColor: battle.delayPickerOpen
                                      ? GOTHIC_PALETTE.delayLight
                                      : canDelayNow
                                      ? GOTHIC_PALETTE.delayBlue
                                      : GOTHIC_PALETTE.outlinePurple,
                                    innerBg: battle.delayPickerOpen
                                      ? GOTHIC_PALETTE.manaDark
                                      : GOTHIC_PALETTE.stoneMid,
                                    cracked: false,
                                    borderPx: 1,
                                  }),
                                  color: GOTHIC_PALETTE.bone,
                                  fontSize: '6px',
                                }}>
                                <PixelIcon kind="hourglass" size={11} />
                                <span>{battle.delayPickerOpen ? 'CANCEL' : 'DELAY'}</span>
                              </button>

                              {/* Quick Inspect active unit */}
                              <button
                                onClick={() => openUnitInspectModal(activeUnit)}
                                title="Inspect active unit full character sheet"
                                className="px-1.5 py-[3px] flex items-center gap-1 cursor-pointer hover:brightness-110"
                                style={{
                                  ...PIXEL_TEXT_STYLE,
                                  ...gothicSlabStyle({
                                    borderColor: GOTHIC_PALETTE.goldDark,
                                    innerBg: GOTHIC_PALETTE.stoneMid,
                                    cracked: false,
                                    borderPx: 1,
                                  }),
                                  color: GOTHIC_PALETTE.goldLight,
                                  fontSize: '6px',
                                }}>
                                <PixelIcon kind="eye" size={11} />
                                <span>INFO</span>
                              </button>
                            </div>

                            {/* Primary hero row: ALWAYS 6 square chunky carved stone-slab ability buttons */}
                            <div
                              className="relative flex items-center gap-[4px] p-[5px]"
                              style={gothicSlabStyle({
                                borderColor: GOTHIC_PALETTE.goldMid,
                                outerColor: GOTHIC_PALETTE.outlineDark,
                                innerBg: GOTHIC_PALETTE.stoneDeep,
                                cracked: true,
                                borderPx: 2,
                              })}>
                              <CornerRivets size={2} offset={1} />
                              {Array.from({length: 6}).map((_, idx) => {
                                const btn = primaryActionButtons[idx];
                                if (!btn) {
                                  return (
                                    <div
                                      key={`empty-${idx}`}
                                      aria-hidden="true"
                                      className="relative w-[42px] h-[42px] min-[700px]:w-[46px] min-[700px]:h-[46px] lg:w-[52px] lg:h-[52px] flex items-center justify-center shrink-0"
                                      style={{
                                        borderRadius: 0,
                                        backgroundColor: GOTHIC_PALETTE.apEmptyDark,
                                        border: `2px solid ${GOTHIC_PALETTE.apEmptyLight}`,
                                        boxShadow: `inset 0 2px 0 0 ${GOTHIC_PALETTE.outlineDark}`,
                                      }}>
                                      <span
                                        style={{
                                          width: 6,
                                          height: 6,
                                          backgroundColor: GOTHIC_PALETTE.stoneLight,
                                          opacity: 0.45,
                                        }}
                                      />
                                    </div>
                                  );
                                }
                                const selected = battle.selectedAction === btn.mode;
                                const isSpell =
                                  btn.mode in ABILITY_DEFS &&
                                  ABILITY_DEFS[btn.mode as keyof typeof ABILITY_DEFS].isSpell;
                                return (
                                  <button
                                    key={btn.mode}
                                    disabled={btn.disabled}
                                    title={`${btn.label} (${btn.cost})${btn.tooltip ? ` — ${btn.tooltip}` : ''}`}
                                    aria-label={`${btn.label} (${btn.cost})`}
                                    onClick={() => handleSelectActionButton(btn.mode, activeUnit, battle)}
                                    className="relative w-[42px] h-[42px] min-[700px]:w-[46px] min-[700px]:h-[46px] lg:w-[52px] lg:h-[52px] flex flex-col items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 active:translate-y-[1px]"
                                    style={gothicSlabStyle({
                                      active: selected,
                                      borderColor: selected
                                        ? GOTHIC_PALETTE.goldBright
                                        : btn.disabled
                                        ? GOTHIC_PALETTE.apEmptyLight
                                        : GOTHIC_PALETTE.goldMid,
                                      outerColor: GOTHIC_PALETTE.outlineDark,
                                      innerBg: selected
                                        ? GOTHIC_PALETTE.indigoMid
                                        : GOTHIC_PALETTE.stoneMid,
                                      cracked: false,
                                      borderPx: 2,
                                    })}>
                                    {selected && <ActiveGreenCornerAccents />}
                                    {!selected && <CornerRivets size={2} offset={1} color={GOTHIC_PALETTE.goldDark} />}
                                    {!showTouchUi && !isMobile && (
                                      <span
                                        className="absolute top-[2px] left-[3px] leading-none pointer-events-none"
                                        style={{
                                          ...PIXEL_TEXT_STYLE,
                                          fontSize: '6px',
                                          color: selected
                                            ? GOTHIC_PALETTE.greenBright
                                            : GOTHIC_PALETTE.boneDim,
                                        }}>
                                        {idx + 1}
                                      </span>
                                    )}
                                    {selected && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute top-[2px] right-[2px] w-[5px] h-[5px]"
                                        style={{backgroundColor: GOTHIC_PALETTE.greenBright}}
                                      />
                                    )}
                                    <PixelIcon
                                      kind={resolveActionIcon(btn.mode, isSpell)}
                                      size={17}
                                      color={
                                        selected
                                          ? GOTHIC_PALETTE.bone
                                          : btn.disabled
                                          ? GOTHIC_PALETTE.chainMid
                                          : GOTHIC_PALETTE.bone
                                      }
                                      className="mb-[1px]"
                                    />
                                      <span
                                        className="leading-none truncate w-[37px] lg:w-[45px] text-center"
                                        title={btn.label}
                                        style={{
                                          ...PIXEL_TEXT_STYLE,
                                          fontSize: '5px',
                                          color: selected
                                            ? GOTHIC_PALETTE.greenBright
                                            : GOTHIC_PALETTE.bone,
                                        }}>
                                        {btn.label.toUpperCase()}
                                      </span>
                                      <span
                                        className="leading-none truncate max-w-[38px] lg:max-w-[46px]"
                                        style={{
                                          ...PIXEL_TEXT_STYLE,
                                          fontSize: '5px',
                                          color: selected
                                            ? GOTHIC_PALETTE.greenBright
                                            : GOTHIC_PALETTE.goldLight,
                                        }}>
                                        {btn.cost.replace(' AP', 'A').replace('+', '')}
                                      </span>
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        ) : (
                          <div
                            className="px-4 py-2 flex items-center gap-2"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              ...gothicSlabStyle({
                                borderColor: GOTHIC_PALETTE.hpMid,
                                innerBg: '#241117',
                                cracked: true,
                                borderPx: 2,
                              }),
                              color: GOTHIC_PALETTE.bone,
                              fontSize: '8px',
                            }}>
                            <PixelSkull size={12} />
                            <span>
                              RIVAL:{' '}
                              {activeUnit && isUnitVisibleToPlayer(battle, activeUnit)
                                ? activeUnit.name.toUpperCase()
                                : 'UNSEEN...'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Horizontal pixel iron chain linking Ability Bar -> End Turn Button (desktop/landscape) */}
                      <div className="hidden min-[700px]:flex order-4 items-center self-center mt-4 shrink-0 pointer-events-none">
                        <IronChainSegment links={2} />
                      </div>

                      {/* Mobile portrait connecting chain between Selected Unit Panel & End Turn Button */}
                      <div className="flex min-[700px]:hidden order-1 items-center self-end mb-4 shrink-0 pointer-events-none">
                        <IronChainSegment links={1} />
                      </div>

                      {/* ELEMENT 5: END TURN BUTTON (Bottom Right) */}
                      {activeUnit && activeUnit.team === 'player' && (
                        <button
                          disabled={
                            isCoopActive &&
                            Boolean(activeUnit.controllerId) &&
                            activeUnit.controllerId !== coopPlayerId
                          }
                          onClick={() => {
                            if (
                              isCoopActive &&
                              activeUnit.controllerId &&
                              activeUnit.controllerId !== coopPlayerId
                            ) return;
                            clearPendingTapAction();
                            tapTrackerRef.current.entityKey = null;
                            gameAudio.playConfirmSelect();
                            advanceTurn(battle);
                            if (battle.ended) handleBattleFinished(battle);
                            bumpBattleUi();
                          }}
                          className={`relative order-2 min-[700px]:order-5 shrink-0 min-h-[54px] min-[700px]:min-h-[60px] w-[78px] min-[700px]:w-[96px] lg:w-[112px] px-1.5 py-2 flex flex-col items-center justify-center gap-1 cursor-pointer hover:brightness-110 active:translate-y-[1px] ${activeUnit.ap <= 0 ? 'animate-pulse' : ''}`}
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            ...gothicSlabStyle({
                              active: true,
                              borderColor: activeUnit.ap <= 0 ? '#35e878' : GOTHIC_PALETTE.goldBright,
                              outerColor: GOTHIC_PALETTE.outlineDark,
                              innerBg: activeUnit.ap <= 0 ? '#174d30' : GOTHIC_PALETTE.stoneMid,
                              cracked: true,
                              borderPx: 2,
                            }),
                            color: activeUnit.ap <= 0 ? '#aaffc3' : GOTHIC_PALETTE.bone,
                          }}>
                          {/* Gothic pointed arch top + corner spires + tiny corner skulls */}
                          <PointedArchCap
                            width={54}
                            height={13}
                            active
                            withSkull
                            className="absolute -top-[13px] left-1/2 -translate-x-1/2"
                          />
                          <CornerSpire
                            width={9}
                            height={13}
                            active
                            className="absolute -top-[13px] -left-[4px]"
                          />
                          <CornerSpire
                            width={9}
                            height={13}
                            active
                            className="absolute -top-[13px] -right-[4px]"
                          />
                          <CornerRivets size={2} offset={2} color={GOTHIC_PALETTE.goldBright} />
                          <PixelSkull size={7} className="absolute bottom-[2px] left-[2px]" />
                          <PixelSkull size={7} className="absolute bottom-[2px] right-[2px]" />
                          <span
                            className="leading-snug text-center"
                            style={{
                              fontSize: '8px',
                              color: GOTHIC_PALETTE.bone,
                              textShadow: `1px 1px 0 ${GOTHIC_PALETTE.outlineDark}`,
                            }}>
                            END
                            <br />
                            TURN
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* DOUBLE-CLICK / TOUCH INSPECT FULL CHARACTER INSPECTION WINDOW */}
      {inspectModalTarget && (
        <CharacterInspectModal
          target={inspectModalTarget}
          onClose={() => setInspectModalTarget(null)}
        />
      )}

      {/* TACTICAL RETREAT CONFIRMATION MODAL */}
      {retreatConfirmOpen && battle && (
        <MenuOverlay tone="neutral" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#191c24] border-2 border-amber-500/70 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-xl sm:text-2xl font-black text-amber-300 text-center"
              style={{fontFamily: THEME.fontDisplay}}>
              TACTICAL RETREAT?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 text-center">
              Units currently standing on any outer map edge will escape safely and continue the campaign (0 XP, 0 Guilders, no rewards). Units still inside the city will be permanently lost!
            </p>
            <div className="text-xs text-teal-300 font-bold">
              Safe on map edge:{' '}
              {
                battle.units.filter(
                  (u) =>
                    u.alive &&
                    u.team === 'player' &&
                    !u.summoned &&
                    isFootprintOnMapEdge(u, battle.map),
                ).length
              }{' '}
              /{' '}
              {
                battle.units.filter(
                  (u) => u.alive && u.team === 'player' && !u.summoned,
                ).length
              }
            </div>
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setRetreatConfirmOpen(false);
                  executeTacticalRetreat(battle);
                  handleBattleFinished(battle);
                }}
                className="min-h-[48px] rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm">
                FLEE NOW
              </button>
              <button
                onClick={() => setRetreatConfirmOpen(false)}
                className="min-h-[48px] rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-600">
                CANCEL
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* MAIN SCREEN (FULL-BLEED GOTHIC SKYLINE, SCROLLING GREY BANNER & FACTION LORE FLOW) */}
      {gameState.status === 'START' && !autoStartPending && assetsReady && (
        <TitleScreen
          savedCampaign={isCoopActive ? null : savedCampaignSnapshot}
          onCreateOnlineLobby={createOnlineLobby}
          onJoinOnlineLobby={joinOnlineLobby}
          onlineLobbyId={coopLobbyId}
          onlineStatus={
            isCoopActive
              ? 'Ally connected. Choose your own faction and force.'
              : coopLobbyStatus
          }
          onlineAvailable={remoteCoop.isReady}
          onlineServerAddress={remoteCoop.serverAddress}
          onlineServerInstanceId={remoteCoop.serverInstanceId}
          onOnlineServerAddressChange={remoteCoop.setServerAddress}
          highestDifficulty={highestDifficulty}
          selectedDifficulty={selectedDifficulty}
          onSelectDifficulty={setSelectedDifficulty}
          onStartNewCampaign={(faction, difficulty) => {
            startRun(1, 0, false, faction, difficulty);
          }}
          onLoadCampaign={() => {
            if (!savedCampaignSnapshot) return;
            startRun(
              savedCampaignSnapshot.missionIndex,
              savedCampaignSnapshot.score,
              true,
            );
          }}
          onClearSave={() => {
            clearSavedCampaign();
            setSavedCampaignSnapshot(null);
          }}
          musicVolume={musicVolume}
          onMusicVolumeChange={(v) => setMusicVolume(v)}
          textSize={textSize}
          onTextSizeChange={setTextSize}
          musicMuted={musicMuted}
          onToggleMusicMute={() => setMusicMuted((m) => !m)}
          sfxVolume={sfxVolume}
          onSfxVolumeChange={(v) => {
            setSfxVolume(v);
            gameAudio.setVolume(v);
          }}
          sfxMuted={sfxMuted}
          onToggleSfxMute={() => {
            const nextMuted = gameAudio.toggleMute();
            setSfxMuted(nextMuted);
          }}
          isFullscreen={isFullscreen}
          fullscreenAvailable={Boolean(
            document.documentElement.requestFullscreen || document.exitFullscreen,
          )}
          onToggleFullscreen={toggleFullscreen}
          isHowToPlayOpen={isHowToPlayOpen}
          onSetHowToPlayOpen={setIsHowToPlayOpen}
          isQuitResting={isQuitResting}
          onSetQuitResting={setIsQuitResting}
        />
      )}

      {/* GAME MENU / PAUSE OVERLAY (Mandatory checklist: Resume full-width + 2-col grid for ALL secondary buttons) */}
      {isGameMenuOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#161922] border-2 border-teal-500/60 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-teal-300 leading-tight"
              style={{fontFamily: THEME.fontDisplay}}>
              GAME MENU
            </h2>

            {/* ONLY Resume is full-width */}
            <button
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-slate-950 font-black text-base [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2">
              <Play size={18} />
              RESUME
            </button>

            {/* ALL secondary buttons in 2-col grid (<= 4 rows total) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                onClick={() => {
                  if (isCoopActive && !isCoopHost) return;
                  const nextEnabled = !debugMode;
                  setDebugMode(nextEnabled);
                  setDebugMoveUnitId(null);
                  if (nextEnabled && battleRef.current) {
                    battleRef.current.selectedDeployEntity = null;
                  }
                  setDebugStatus(
                    nextEnabled
                      ? 'Click a character, then a destination to move it freely.'
                      : 'Debug mode disabled.',
                  );
                }}
                disabled={isCoopActive && !isCoopHost}
                aria-pressed={debugMode}
                className={`min-h-[48px] px-3 py-2 rounded-lg border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                  debugMode
                    ? 'bg-fuchsia-950/90 hover:bg-fuchsia-900 border-fuchsia-500/70 text-fuchsia-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                } disabled:opacity-40 disabled:cursor-not-allowed`}>
                <Shield size={16} />
                {isCoopActive && !isCoopHost ? 'Debug Mode: Host Only' : `Debug Mode: ${debugMode ? 'On' : 'Off'}`}
              </button>
              <button
                onClick={debugSkipDeployment}
                disabled={!debugMode || (isCoopActive && !isCoopHost) || !battle || battle.phase !== 'deployment' || battle.ended}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-fuchsia-950/90 hover:bg-fuchsia-900 border border-fuchsia-500/60 text-fuchsia-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed">
                Advance Past Deployment
              </button>
              <button
                onClick={debugAutoWin}
                disabled={!debugMode || (isCoopActive && !isCoopHost) || !battle || battle.ended || campaignScreen !== 'BATTLE'}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-fuchsia-950/90 hover:bg-fuchsia-900 border border-fuchsia-500/60 text-fuchsia-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed">
                Auto-Win Battle
              </button>
              {isCoopActive && (
                <>
                  <button
                    onClick={saveCooperativeSession}
                    className="min-h-[48px] px-3 py-2 rounded-lg bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                    <Save size={16} />
                    Save Multiplayer
                  </button>
                  <button
                    onClick={loadCooperativeSession}
                    className="min-h-[48px] px-3 py-2 rounded-lg bg-sky-950/90 hover:bg-sky-900 border border-sky-500/60 text-sky-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                    <FolderOpen size={16} />
                    Load Multiplayer
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setSfxMuted(nextMuted);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>

              <button
                onClick={() => {
                  setMusicMuted((m) => !m);
                  gameAudio.playCrispClick();
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>

              <button
                onClick={() => {
                  setAssistOn((a) => !a);
                  gameAudio.playCrispClick();
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Shield size={16} />
                Assist: {assistOn ? 'On' : 'Off'}
              </button>

              <button
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Info size={16} />
                How to Play
              </button>

              <button
                onClick={toggleFullscreen}
                disabled={!document.documentElement.requestFullscreen && !document.exitFullscreen}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed">
                {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              </button>

              <button
                onClick={handleRetryCurrentMission}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-amber-950/90 hover:bg-amber-900 border border-amber-500/60 text-amber-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>

              <button
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  setIsHowToPlayOpen(false);
                  setRetreatConfirmOpen(false);
                  battleRef.current = null;
                  setGameState((prev) => ({...prev, status: 'START'}));
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-red-950/90 hover:bg-red-900 border border-red-600/60 text-red-200 font-bold text-xs sm:text-sm">
                Quit to Menu
              </button>
            </div>
            {isCoopActive && coopSaveStatus && (
              <div className="w-full text-center text-xs text-slate-300" role="status">
                {coopSaveStatus}
              </div>
            )}
            {debugStatus && (
              <div className="w-full text-center text-xs text-fuchsia-200" role="status">
                {debugStatus}
              </div>
            )}
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY (Stacked cleanly over Game Menu during gameplay) */}
      {isHowToPlayOpen && gameState.status !== 'START' && (
        <HowToPlayModal
          onClose={() => setIsHowToPlayOpen(false)}
          zIndex={60}
        />
      )}

      {/* GAME OVER OVERLAY */}
      {gameState.status === 'GAME_OVER' && (
        <Overlay
          title="WARBAND FALLEN"
          description={`All ${FACTION_INFO[campaign.faction].name} units perished on Mission ${campaign.missionIndex}. Final Score: ${gameState.score}`}
          actionLabel="TRY AGAIN"
          onAction={initGame}
          icon={<RotateCw size={22} />}
          tone="danger"
        />
      )}

      {/* CAMPAIGN VICTORY OVERLAY */}
      {gameState.status === 'VICTORY' && (
        <Overlay
          title="SOVEREIGN OF TRELVARK"
          description={`The Rival Underlord lies vanquished! Difficulty ${highestDifficulty} Unlocked • Final Score: ${gameState.score}`}
          actionLabel="PLAY AGAIN"
          onAction={resetGame}
          icon={<Sparkles size={22} />}
          tone="victory"
        />
      )}
    </div>
  );
}
