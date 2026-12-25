import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  LogOut,
  Maximize2,
  Minimize2,
  Play,
  Settings,
  Swords,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {ASSETS_MANIFEST, THEME} from '../constants';
import {MenuOverlay, gameAudio} from '../utils/helper';
import {GOTHIC_PALETTE, PIXEL_TEXT_STYLE, gothicSlabStyle} from './GothicPixelHUD';
import {
  DIFFICULTY_LEVELS,
  getCumulativeDifficultyRules,
  getDifficultyModifiers,
} from './roster';
import {CampaignState, FactionId} from './types';

/**
 * Pure story-only lore for each playable faction shown on the scrolling grey banner
 * during New Campaign faction selection. Strictly excludes visual/appearance descriptions.
 */
const FACTION_STORY_ONLY: Record<
  FactionId,
  {name: string; story: string; activeBtnCls: string; ruleColor: string}
> = {
  necromortis: {
    name: 'Necromortis',
    story:
      "Once an esteemed guild of mages framed and stripped of power with their founder locked away, Necromortis embraced forbidden necromancy to reclaim the city. Now rival splinters gather beneath the Underlord's throne, determined to seize sovereignty over Trelvark.",
    activeBtnCls:
      'bg-[#2a393c] border-[#5eead4] text-[#f0fdfa] shadow-[0_0_16px_rgba(78,227,193,0.32)]',
    ruleColor: 'rgba(19, 78, 74, 0.55)',
  },
  wererats: {
    name: 'Wererats',
    story:
      "Descended from a cursed, exiled eastern royal transformed into the Rat Mother, these outcast rat-kin carved a kingdom through Trelvark's deepest tunnels. Driven by hunger and cunning, their broods surge upward to topple the Underlord and claim the city's underworld.",
    activeBtnCls:
      'bg-[#2f3928] border-[#a3e635] text-[#f7fee7] shadow-[0_0_16px_rgba(163,230,53,0.28)]',
    ruleColor: 'rgba(54, 83, 20, 0.55)',
  },
  barons_men: {
    name: "The Baron's Men",
    story:
      "During the 10-year campaign and the winter of frozen hunger, the men of the Baron had enough. They left one night as deserters—most now starved, killed, or hiding in distant villages. Those that remain feel eyes on their backs and hide from shadows, for they know the reward for their cowardly act: a noose. Now they build their strength in Trelvark's underworld alongside paid or forced street denizens, knowing that when they face the Baron again, if they cannot impress him back into his ranks, they will need the power to oppose him.",
    activeBtnCls:
      'bg-[#3b292c] border-[#f87171] text-[#fef2f2] shadow-[0_0_16px_rgba(248,113,113,0.3)]',
    ruleColor: 'rgba(127, 29, 29, 0.55)',
  },
};

const FACTION_ORDER: FactionId[] = ['necromortis', 'wererats', 'barons_men'];

// Deterministic distant warm-amber lantern/window twinkle dots across the skyline
const SKYLINE_TWINKLES: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  dur: string;
}> = [
  {left: '14%', top: '42%', size: 2, delay: '0s', dur: '3.8s'},
  {left: '26%', top: '52%', size: 2, delay: '1.1s', dur: '4.4s'},
  {left: '31%', top: '39%', size: 2, delay: '2.2s', dur: '3.3s'},
  {left: '44%', top: '57%', size: 2, delay: '0.6s', dur: '5.1s'},
  {left: '56%', top: '49%', size: 2, delay: '1.7s', dur: '4.0s'},
  {left: '64%', top: '63%', size: 3, delay: '2.8s', dur: '3.6s'},
  {left: '73%', top: '47%', size: 2, delay: '0.9s', dur: '4.6s'},
  {left: '82%', top: '40%', size: 2, delay: '1.9s', dur: '3.9s'},
  {left: '88%', top: '55%', size: 2, delay: '3.1s', dur: '4.8s'},
  {left: '49%', top: '68%', size: 2, delay: '0.3s', dur: '5.4s'},
];

const TITLE_ANIM_CSS = `
@keyframes trelvarkMistDriftA {
  0% { transform: translateX(-18%); }
  50% { transform: translateX(12%); }
  100% { transform: translateX(-18%); }
}
@keyframes trelvarkMistDriftB {
  0% { transform: translateX(16%); }
  50% { transform: translateX(-14%); }
  100% { transform: translateX(16%); }
}
@keyframes trelvarkLanternTwinkle {
  0%, 100% { opacity: 0.2; transform: scale(0.85); }
  50% { opacity: 0.9; transform: scale(1.15); }
}
@keyframes trelvarkBannerSheen {
  0% { transform: translateX(-120%) skewX(-18deg); }
  100% { transform: translateX(260%) skewX(-18deg); }
}
@keyframes trelvarkBannerUnfurl {
  0% { opacity: 0; transform: scaleX(0.72) translateY(10px); }
  100% { opacity: 1; transform: scaleX(1) translateY(0); }
}
`;

export interface HowToPlayModalProps {
  onClose: () => void;
  zIndex?: number;
}

/**
 * Shared gothic How to Play modal used from both the Main Screen and the in-game Menu.
 */
export function HowToPlayModal({onClose, zIndex = 65}: HowToPlayModalProps) {
  return (
    <MenuOverlay tone="neutral" zIndex={zIndex} backdropClassName="bg-black/80">
      <div
        className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto touch-auto flex flex-col bg-[#161922] border-2 border-[#7b8390]/80 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl text-slate-200"
        style={{fontFamily: THEME.fontBody}}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-2">
          <h2
            className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-black text-amber-300 tracking-wide flex items-center gap-2"
            style={{fontFamily: THEME.fontDisplay}}>
            <BookOpen size={20} className="shrink-0" />
            HOW TO PLAY
          </h2>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Close How to Play"
            className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-200">
            <X size={16} />
          </button>
        </div>

        <div className="text-xs sm:text-sm space-y-2.5 leading-relaxed">
          <section className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <h3
              className="text-teal-300 font-bold text-xs uppercase tracking-wider mb-1"
              style={{fontFamily: THEME.fontDisplay}}>
              Controls
            </h3>
            <p>
              <strong>Tap / Left-Click</strong> the isometric grid to move, target attacks, spells, or consumables. <strong>Double-Click</strong> (or long-press on touch / tap <strong>Inspect</strong>) on any visible unit or auxiliary for its full stat sheet. <strong>Right-Click Drag</strong>, <strong>Touch Drag</strong>, or <strong>WASD / Arrow Keys</strong> pan the camera. <strong>Mouse Wheel</strong>, <strong>Pinch</strong>, or <strong>Q / E</strong> zoom. Keys <strong>1–6</strong> select actions; <strong>Space</strong> ends turn; <strong>Esc</strong> cancels targeting or opens the menu.
            </p>
          </section>

          <section className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <h3
              className="text-teal-300 font-bold text-xs uppercase tracking-wider mb-1"
              style={{fontFamily: THEME.fontDisplay}}>
              2×2 Sub-Grid Movement &amp; Engagement
            </h3>
            <p>
              Each macro floor tile is divided into a <strong>2×2 sub-grid (4 sub-squares)</strong> across ~38×38 sub-square maps. Standard units occupy <strong>2×2</strong> footprints (Barricades 4×2). Movement costs <strong>1 AP per 2 sub-squares</strong> baseline (+0.1 spaces/AP per Speed), allowing 1-sub-square micro-positioning around corners. Orthogonal face contact establishes <strong>Melee Engagement</strong>; leaving rolls <strong>1d8 + Speed</strong> vs. the highest engaged foe (loss = +3 AP penalty) and grants an <strong>8-sub-square disengage grace</strong> against those foes.
            </p>
          </section>

          <section className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <h3
              className="text-teal-300 font-bold text-xs uppercase tracking-wider mb-1"
              style={{fontFamily: THEME.fontDisplay}}>
              Line of Sight, Fog of War &amp; Cover
            </h3>
            <p>
              Base Vision is <strong>4 spaces (8 sub-squares)</strong> (+0.5/Vision pt, +2 Eye Glass, +1/Spectral Eyes). Gothic buildings, high cliffs, and Conjure Mist block LOS (casters see through their own mist), hiding unseen foes in Fog of War. Directional cover reduces ranged hit chance by <strong>5%–50%</strong> — however, <strong>physical cover within 1 space (2 sub-squares) of a ranged attacker is ignored</strong>.
            </p>
          </section>

          <section className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <h3
              className="text-teal-300 font-bold text-xs uppercase tracking-wider mb-1"
              style={{fontFamily: THEME.fontDisplay}}>
              8-Turn Timed Missions, Delay &amp; Knockback
            </h3>
            <p>
              <strong>Take Ground</strong>, <strong>Repel Foe</strong>, and <strong>Ambush</strong> run on an <strong>8-turn limit</strong> (or end early if all foes fall). <strong>Root Out</strong> eliminates every opposing unit. Once per round/turn, an active unit may use <strong>Delay</strong> to act immediately after a later living ally. Units with Knockback &gt; 0 have a <strong>default-ON Knockback toggle</strong> (KB ON/OFF): blocked impacts deal <strong>+3 damage</strong> (both if hitting a unit), and cliff drops &gt; 1 deal fall damage.
            </p>
          </section>

          <section className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
            <h3
              className="text-amber-300 font-bold text-xs uppercase tracking-wider mb-1"
              style={{fontFamily: THEME.fontDisplay}}>
              Non-Fatal Failure &amp; 30-Mission Campaign Loop
            </h3>
            <p>
              Begin with <strong>65 Guilders</strong> and pick starting Rank-1 abilities for Core/Monster recruits. Each mission offers <strong>1 of 3 contracts</strong> (Mini-Bosses on <strong>M10 &amp; M20</strong>, Rival Underlord on <strong>M30</strong> to unlock Difficulties <strong>1–9</strong>). Victories grant doubled XP (30/80/180), 8–12 Guilders, rare loot (10% Recruit/Aux, 20% Gear), and a 25% chance for Store access with skill previews. <strong>Mission failure is non-fatal</strong>: failing or retreating with ≥1 surviving unit returns them healed to the Hub (0 XP/rewards) so your campaign continues; losing all units ends the run.
            </p>
          </section>
        </div>

        <button
          autoFocus
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            onClose();
          }}
          className="min-h-[46px] w-full shrink-0 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider transition-colors"
          style={{fontFamily: THEME.fontDisplay}}>
          CLOSE
        </button>
      </div>
    </MenuOverlay>
  );
}

export interface TitleScreenProps {
  savedCampaign: CampaignState | null;
  highestDifficulty: number;
  selectedDifficulty: number;
  onSelectDifficulty: (d: number) => void;
  onStartNewCampaign: (faction: FactionId, difficulty: number) => void;
  onCreateOnlineLobby: () => void;
  onJoinOnlineLobby: (lobbyId: string) => void;
  onlineLobbyId: string | null;
  onlineStatus: string;
  onlineAvailable: boolean;
  onlineServerAddress: string;
  onlineServerInstanceId: string | null;
  onOnlineServerAddressChange: (address: string) => void;
  onLoadCampaign: () => void;
  onClearSave: () => void;
  musicVolume: number;
  onMusicVolumeChange: (v: number) => void;
  textSize: 'small' | 'standard' | 'large';
  onTextSizeChange: (size: 'small' | 'standard' | 'large') => void;
  musicMuted: boolean;
  onToggleMusicMute: () => void;
  sfxVolume: number;
  onSfxVolumeChange: (v: number) => void;
  sfxMuted: boolean;
  onToggleSfxMute: () => void;
  isFullscreen: boolean;
  fullscreenAvailable: boolean;
  onToggleFullscreen: () => void;
  isHowToPlayOpen: boolean;
  onSetHowToPlayOpen: (open: boolean) => void;
  isQuitResting: boolean;
  onSetQuitResting: (resting: boolean) => void;
}

/**
 * Full-bleed gothic skyline Main Screen for Scum & Sovereignty:
 * - Atmospheric bg_trelvark_skyline backdrop with subtle mist & lantern twinkle
 * - Weathered scrolling grey banner anchored directly above the bottom button row
 * - Default 5-button row (Settings, New Campaign, Load Campaign, How to Play, Quit)
 * - Smooth transition into New Campaign Faction Selection mode with pure lore-only stories
 */
export function TitleScreen({
  savedCampaign,
  highestDifficulty,
  selectedDifficulty,
  onSelectDifficulty,
  onStartNewCampaign,
  onCreateOnlineLobby,
  onJoinOnlineLobby,
  onlineLobbyId,
  onlineStatus,
  onlineAvailable,
  onlineServerAddress,
  onlineServerInstanceId,
  onOnlineServerAddressChange,
  onLoadCampaign,
  onClearSave,
  musicVolume,
  onMusicVolumeChange,
  textSize,
  onTextSizeChange,
  musicMuted,
  onToggleMusicMute,
  sfxVolume,
  onSfxVolumeChange,
  sfxMuted,
  onToggleSfxMute,
  isFullscreen,
  fullscreenAvailable,
  onToggleFullscreen,
  isHowToPlayOpen,
  onSetHowToPlayOpen,
  isQuitResting,
  onSetQuitResting,
}: TitleScreenProps) {
  const [mode, setMode] = useState<'main' | 'faction' | 'online'>('main');
  const [pickedFaction, setPickedFaction] = useState<FactionId | null>(null);
  const [lobbyCode, setLobbyCode] = useState('');
  const [copiedLobbyCode, setCopiedLobbyCode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [diffPanelOpen, setDiffPanelOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [quitConfirmOpen, setQuitConfirmOpen] = useState(false);

  const hasSave = Boolean(savedCampaign && savedCampaign.roster.length > 0);
  let isLoopbackServerAddress = false;
  try {
    const address = /^https?:\/\//i.test(onlineServerAddress)
      ? onlineServerAddress
      : `http://${onlineServerAddress}`;
    const hostname = new URL(address).hostname;
    isLoopbackServerAddress =
      hostname === 'localhost' || hostname === '[::1]' || /^127\./.test(hostname);
  } catch {
    isLoopbackServerAddress = false;
  }

  // Escape closes any open sub-modal or backs out of Faction Selection Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (clearConfirmOpen) {
        setClearConfirmOpen(false);
      } else if (settingsOpen) {
        setSettingsOpen(false);
      } else if (quitConfirmOpen) {
        setQuitConfirmOpen(false);
      } else if (isHowToPlayOpen) {
        onSetHowToPlayOpen(false);
      } else if (diffPanelOpen) {
        setDiffPanelOpen(false);
      } else if (mode !== 'main' && !isQuitResting) {
        setPickedFaction(null);
        setDiffPanelOpen(false);
        setMode('main');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    clearConfirmOpen,
    settingsOpen,
    diffPanelOpen,
    quitConfirmOpen,
    isHowToPlayOpen,
    mode,
    isQuitResting,
    onSetHowToPlayOpen,
  ]);

  const activeLore =
    mode === 'faction' && pickedFaction
      ? FACTION_STORY_ONLY[pickedFaction]
      : null;

  const bannerTitle = activeLore
    ? activeLore.name
    : mode === 'faction'
    ? 'Choose Your Faction'
    : mode === 'online'
    ? 'Online Co-op'
    : 'Scum & Sovereignty';

  // Common gothic iron/slate button base
  const btnBase =
    'min-h-[44px] px-2.5 sm:px-4 py-2 rounded-lg border font-bold text-xs sm:text-sm tracking-wide transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap select-none shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:translate-y-[1px]';

  // Graceful "Farewell from Trelvark" Resting Screen
  if (isQuitResting) {
    return (
      <div
        className="fixed inset-0 z-40 overflow-hidden select-none bg-[#0f1218]"
        style={{fontFamily: THEME.fontBody}}>
        <style>{TITLE_ANIM_CSS}</style>
        <img
          src={ASSETS_MANIFEST.bg_trelvark_skyline}
          alt="Trelvark Skyline"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
          style={{imageRendering: 'pixelated'}}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(15,18,24,0.3) 0%, rgba(10,12,17,0.88) 100%)',
          }}
        />
        <div
          className="relative z-10 h-full w-full flex flex-col items-center justify-center p-6 text-center gap-4"
          style={{paddingBottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
          <h1
            className="text-2xl sm:text-4xl font-black text-slate-200 tracking-widest"
            style={{
              fontFamily: THEME.fontDisplay,
              textShadow: '0 2px 18px rgba(0,0,0,0.85)',
            }}>
            Farewell from Trelvark
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-md leading-relaxed">
            The city sleeps beneath iron spires and creeping fog. Your banners will be waiting when you return.
          </p>
          <button
            autoFocus
            type="button"
            onClick={() => {
              gameAudio.playConfirmSelect();
              onSetQuitResting(false);
            }}
            className="min-h-[48px] px-6 py-2.5 rounded-lg bg-[#8a929e] hover:bg-[#a0a8b4] border-2 border-[#2a2f38] text-[#111419] font-black text-sm tracking-wider shadow-xl transition-colors"
            style={{fontFamily: THEME.fontDisplay}}>
            Return to Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden select-none bg-[#12161f]"
      style={{fontFamily: THEME.fontBody}}>
      <style>{TITLE_ANIM_CSS}</style>

      {/* 1. FULL-BLEED SPRAWLING GOTHIC SKYLINE BACKGROUND */}
      <img
        src={ASSETS_MANIFEST.bg_trelvark_skyline}
        alt="Trelvark Gothic Skyline"
        className="absolute inset-0 w-full h-full object-cover object-center"
        style={{imageRendering: 'pixelated'}}
      />

      {/* Subtle atmospheric drifting cool-grey mist wisps */}
      <div
        className="absolute inset-x-0 bottom-[12%] h-[36%] pointer-events-none opacity-25"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 30% 60%, rgba(168,180,196,0.5) 0%, rgba(130,142,160,0) 70%)',
          animation: 'trelvarkMistDriftA 26s ease-in-out infinite',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-[26%] h-[28%] pointer-events-none opacity-20"
        style={{
          background:
            'radial-gradient(ellipse 55% 45% at 72% 55%, rgba(148,163,184,0.48) 0%, rgba(100,116,139,0) 72%)',
          animation: 'trelvarkMistDriftB 34s ease-in-out infinite',
        }}
      />

      {/* Faint distant amber lantern twinkle shimmer */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {SKYLINE_TWINKLES.map((pt, i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left: pt.left,
              top: pt.top,
              width: pt.size,
              height: pt.size,
              backgroundColor: '#f5be6b',
              boxShadow: '0 0 6px 2px rgba(240, 164, 72, 0.5)',
              animation: `trelvarkLanternTwinkle ${pt.dur} ease-in-out ${pt.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Subtle bottom horizon vignette so banner & buttons anchor cleanly while upper skyline stays vivid */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, rgba(12,15,22,0.18) 0%, rgba(12,15,22,0.02) 40%, rgba(12,15,22,0.38) 72%, rgba(9,11,16,0.82) 100%)',
        }}
      />

      {/* 2 & 3. BOTTOM-ANCHORED SCROLLING GREY BANNER + BUTTON ROW */}
      <div
        className="absolute inset-x-0 z-20 px-6 sm:px-8 flex flex-col items-center gap-2.5 sm:gap-3 [@media(max-height:450px)]:gap-2 pointer-events-none"
        style={{
          bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
        }}>
        {/* WEATHERED GREY SCROLLING HERALDIC BANNER */}
        <div
          className={`pointer-events-auto relative flex items-stretch transition-all duration-300 ease-out ${
            activeLore
              ? 'w-full max-w-2xl'
              : 'w-full max-w-lg sm:w-auto sm:min-w-[380px] sm:max-w-xl'
          }`}
          style={{
            animation: 'trelvarkBannerUnfurl 420ms ease-out',
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.65))',
          }}>
          {/* Left Rolled Scroll Endcap */}
          <div
            aria-hidden="true"
            className="relative w-4 sm:w-5 shrink-0 flex flex-col justify-between items-center z-10 -mr-1">
            <div className="w-2.5 sm:w-3 h-2 rounded-t-sm bg-gradient-to-b from-[#6b7280] to-[#2d323b] border border-[#14171d]" />
            <div
              className="flex-1 w-full rounded-l-md border-2 border-[#1b2027]"
              style={{
                background:
                  'linear-gradient(to right, #2f343d 0%, #5c6370 38%, #414751 75%, #242931 100%)',
                boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.16), inset 0 -2px 4px rgba(0,0,0,0.45)',
              }}
            />
            <div className="w-2.5 sm:w-3 h-2 rounded-b-sm bg-gradient-to-t from-[#525864] to-[#252a32] border border-[#14171d]" />
          </div>

          {/* Main Horizontal Scroll Surface */}
          <div
            className={`relative flex-1 min-w-0 overflow-hidden border-y-2 border-[#1b2027] transition-all duration-300 ease-out ${
              activeLore
                ? 'px-4 sm:px-6 py-3 [@media(max-height:450px)]:py-2'
                : 'px-5 sm:px-8 py-2 [@media(max-height:450px)]:py-1.5'
            }`}
            style={{
              background:
                'linear-gradient(to bottom, #4e5561 0%, #7d8591 12%, #929aa6 48%, #777f8c 86%, #464c57 100%)',
              boxShadow:
                'inset 0 2px 0 rgba(255,255,255,0.28), inset 0 -2px 0 rgba(0,0,0,0.38), inset 14px 0 18px -12px rgba(0,0,0,0.55), inset -14px 0 18px -12px rgba(0,0,0,0.55)',
            }}>
            {/* Stitched / Chiseled Inner Ink Trim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[3px] border border-dashed border-[#1d222a]/40"
            />
            {/* Subtle Ambient Mist/Parchment Sheen Sweep */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3"
              style={{
                background:
                  'linear-gradient(to right, rgba(255,255,255,0) 0%, rgba(235,240,248,0.16) 50%, rgba(255,255,255,0) 100%)',
                animation: 'trelvarkBannerSheen 9s ease-in-out infinite',
              }}
            />

            {/* Banner Title (Scum & Sovereignty or Selected Faction Name) */}
            <h1
              className={`relative text-center font-black leading-tight tracking-[0.06em] transition-all duration-200 ${
                activeLore
                  ? 'text-lg sm:text-2xl [@media(max-height:450px)]:text-base'
                  : 'text-xl sm:text-3xl [@media(max-height:450px)]:text-lg'
              }`}
              style={{
                fontFamily: THEME.fontDisplay,
                color: '#0e1116',
                textShadow: '0 1px 0 rgba(255,255,255,0.35)',
              }}>
              {bannerTitle}
            </h1>

            {/* Pure Lore-Only Faction Story (expanded smoothly when a faction is selected) */}
            {activeLore && (
              <div className="relative mt-2 pt-2 border-t border-[#1e232a]/35">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-1.5 h-[2px] w-16 rounded-full"
                  style={{backgroundColor: activeLore.ruleColor}}
                />
                <div
                  className="max-h-[calc(100dvh-235px)] [@media(max-height:450px)]:max-h-[125px] overflow-y-auto touch-auto pr-1 text-center text-[13px] sm:text-[15px] [@media(max-height:450px)]:text-xs leading-snug sm:leading-relaxed font-semibold"
                  style={{
                    color: '#111419',
                    textShadow: '0 1px 0 rgba(255,255,255,0.2)',
                  }}>
                  {activeLore.story}
                </div>
              </div>
            )}
          </div>

          {/* Right Rolled Scroll Endcap */}
          <div
            aria-hidden="true"
            className="relative w-4 sm:w-5 shrink-0 flex flex-col justify-between items-center z-10 -ml-1">
            <div className="w-2.5 sm:w-3 h-2 rounded-t-sm bg-gradient-to-b from-[#6b7280] to-[#2d323b] border border-[#14171d]" />
            <div
              className="flex-1 w-full rounded-r-md border-2 border-[#1b2027]"
              style={{
                background:
                  'linear-gradient(to left, #2f343d 0%, #5c6370 38%, #414751 75%, #242931 100%)',
                boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.16), inset 0 -2px 4px rgba(0,0,0,0.45)',
              }}
            />
            <div className="w-2.5 sm:w-3 h-2 rounded-b-sm bg-gradient-to-t from-[#525864] to-[#252a32] border border-[#14171d]" />
          </div>
        </div>

        {/* NEW CAMPAIGN DIFFICULTY SELECTOR PILL & EXPANDABLE CUMULATIVE PANEL */}
        {mode === 'faction' && (() => {
          const curDiff = getDifficultyModifiers(selectedDifficulty);
          const cumRules = getCumulativeDifficultyRules(selectedDifficulty);
          return (
            <div className="pointer-events-auto w-full max-w-2xl flex flex-col items-center gap-1.5">
              {diffPanelOpen && (
                <div
                  className="w-full p-2.5 flex flex-col gap-2 max-h-[168px] [@media(max-height:450px)]:max-h-[118px] overflow-y-auto touch-auto"
                  style={gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldMid,
                    outerColor: GOTHIC_PALETTE.outlineDark,
                    innerBg: GOTHIC_PALETTE.stoneDeep,
                    cracked: false,
                    borderPx: 2,
                  })}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: GOTHIC_PALETTE.goldBright,
                      }}>
                      DIFF {curDiff.level}: {curDiff.name}
                    </span>
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '6px',
                        color: GOTHIC_PALETTE.boneDim,
                      }}>
                      UNLOCKED 1-{highestDifficulty}
                    </span>
                  </div>
                  <div className="grid grid-cols-9 gap-1">
                    {DIFFICULTY_LEVELS.map((tier) => {
                      const unlocked = tier.level <= highestDifficulty;
                      const active = selectedDifficulty === tier.level;
                      return (
                        <button
                          key={tier.level}
                          type="button"
                          disabled={!unlocked}
                          title={`DIFF ${tier.level} ${tier.name}: ${tier.ruleLabel}`}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            onSelectDifficulty(tier.level);
                          }}
                          className="min-h-[28px] cursor-pointer disabled:cursor-not-allowed hover:brightness-110"
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            fontSize: '7px',
                            borderRadius: 0,
                            backgroundColor: active
                              ? '#1d3621'
                              : unlocked
                              ? GOTHIC_PALETTE.stoneMid
                              : '#17141c',
                            border: `2px solid ${
                              active
                                ? GOTHIC_PALETTE.greenBright
                                : unlocked
                                ? GOTHIC_PALETTE.goldDark
                                : '#332d3d'
                            }`,
                            color: active
                              ? GOTHIC_PALETTE.greenBright
                              : unlocked
                              ? GOTHIC_PALETTE.bone
                              : '#615a6d',
                          }}>
                          {tier.level}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-col gap-1">
                    {cumRules.map((rule) => {
                      const isCurrent = rule.level === selectedDifficulty;
                      return (
                        <div
                          key={rule.level}
                          className="px-1.5 py-0.5 flex items-start gap-1.5 leading-snug"
                          style={{
                            backgroundColor: isCurrent
                              ? '#182b1c'
                              : GOTHIC_PALETTE.indigoDeep,
                            border: `1px solid ${
                              isCurrent
                                ? GOTHIC_PALETTE.greenAccent
                                : GOTHIC_PALETTE.outlinePurple
                            }`,
                            fontSize: '10px',
                            color: isCurrent
                              ? GOTHIC_PALETTE.greenBright
                              : GOTHIC_PALETTE.boneDim,
                          }}>
                          <span
                            className="shrink-0 mt-[2px]"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '6px',
                              color: isCurrent
                                ? GOTHIC_PALETTE.goldBright
                                : GOTHIC_PALETTE.goldMid,
                            }}>
                            D{rule.level}
                          </span>
                          <span className="font-mono">{rule.ruleLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setDiffPanelOpen((v) => !v);
                }}
                className="min-h-[30px] px-3 py-1 flex items-center gap-2 cursor-pointer hover:brightness-110"
                style={{
                  ...PIXEL_TEXT_STYLE,
                  ...gothicSlabStyle({
                    active: diffPanelOpen || selectedDifficulty > 1,
                    borderColor: diffPanelOpen
                      ? GOTHIC_PALETTE.greenBright
                      : GOTHIC_PALETTE.goldMid,
                    innerBg: GOTHIC_PALETTE.stoneDeep,
                    cracked: false,
                    borderPx: 2,
                  }),
                  fontSize: '7px',
                  color: diffPanelOpen
                    ? GOTHIC_PALETTE.greenBright
                    : GOTHIC_PALETTE.goldBright,
                }}>
                <span>
                  DIFF {curDiff.level}: {curDiff.name}
                </span>
                <span style={{color: GOTHIC_PALETTE.boneDim}}>
                  {diffPanelOpen ? '[HIDE]' : '[CHANGE]'}
                </span>
              </button>
            </div>
          );
        })()}

        {/* BOTTOM ROW OF BUTTONS */}
        {mode === 'main' ? (
          <div className="pointer-events-auto w-full max-w-4xl flex flex-wrap sm:flex-nowrap justify-center items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setSettingsOpen(true);
              }}
              className={`${btnBase} bg-[#1c212b]/90 hover:bg-[#2a3140] border-[#6b7280]/80 text-slate-100`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Settings size={15} className="shrink-0" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              data-testid={!hasSave ? 'start-button' : 'new-campaign-button'}
              onClick={() => {
                gameAudio.playConfirmSelect();
                setPickedFaction(null);
                setMode('faction');
              }}
              className={`${btnBase} bg-[#8a929e] hover:bg-[#a1a9b5] border-[#1f242c] text-[#0e1116] font-black shadow-[0_4px_16px_rgba(0,0,0,0.6)]`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Swords size={15} className="shrink-0" />
              <span>New Campaign</span>
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playConfirmSelect();
                setLobbyCode('');
                setMode('online');
              }}
              className={`${btnBase} bg-[#24353a]/95 hover:bg-[#2f4a50] border-[#4ee3c1]/70 text-[#d1fae5]`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Users size={15} className="shrink-0" />
              <span>Online Co-op</span>
            </button>

            <button
              type="button"
              data-testid={hasSave ? 'start-button' : 'load-campaign-button'}
              disabled={!hasSave}
              onClick={() => {
                if (!hasSave) return;
                gameAudio.playConfirmSelect();
                onLoadCampaign();
              }}
              className={`${btnBase} ${
                hasSave
                  ? 'bg-[#213336]/95 hover:bg-[#2b4549] border-[#4ee3c1]/70 text-[#d1fae5]'
                  : 'bg-[#171a21]/75 border-[#3f4654]/60 text-slate-500 cursor-not-allowed opacity-75'
              }`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Play size={14} className="shrink-0" />
              <span>
                Load Campaign
                {!hasSave ? (
                  <span className="ml-1 text-[10px] font-semibold opacity-80">
                    (No Save)
                  </span>
                ) : savedCampaign ? (
                  <span className="ml-1 text-[10px] font-semibold text-teal-300">
                    (M{savedCampaign.missionIndex})
                  </span>
                ) : null}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                onSetHowToPlayOpen(true);
              }}
              className={`${btnBase} bg-[#1c212b]/90 hover:bg-[#2a3140] border-[#6b7280]/80 text-slate-100`}
              style={{fontFamily: THEME.fontDisplay}}>
              <BookOpen size={15} className="shrink-0" />
              <span>How to Play</span>
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setQuitConfirmOpen(true);
              }}
              className={`${btnBase} bg-[#2b1a1e]/90 hover:bg-[#3f2228] border-[#7f3c46]/80 text-red-100`}
              style={{fontFamily: THEME.fontDisplay}}>
              <LogOut size={14} className="shrink-0" />
              <span>Quit</span>
            </button>
          </div>
        ) : mode === 'faction' ? (
          /* NEW CAMPAIGN / FACTION SELECTION ROW */
          <div className="pointer-events-auto w-full max-w-4xl flex flex-wrap justify-center items-center gap-1.5 sm:gap-2">
            {/* Available Factions */}
            {FACTION_ORDER.map((fid) => {
              const info = FACTION_STORY_ONLY[fid];
              const isSelected = pickedFaction === fid;
              return (
                <button
                  key={fid}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setPickedFaction(fid);
                  }}
                  className={`${btnBase} ${
                    isSelected
                      ? info.activeBtnCls
                      : 'bg-[#1b2029]/90 hover:bg-[#28303e] border-[#6b7280]/75 text-slate-200'
                  }`}
                  style={{fontFamily: THEME.fontDisplay}}>
                  <span>{info.name}</span>
                </button>
              );
            })}

            {/* Start Campaign (disabled until a faction is chosen) */}
            <button
              type="button"
              disabled={!pickedFaction}
              onClick={() => {
                if (!pickedFaction) return;
                gameAudio.playConfirmSelect();
                onStartNewCampaign(pickedFaction, selectedDifficulty);
              }}
              className={`${btnBase} ${
                pickedFaction
                  ? 'bg-[#8a929e] hover:bg-[#a6aeb9] border-[#f0f4f8]/70 text-[#0d1015] font-black shadow-[0_0_16px_rgba(166,174,185,0.35)]'
                  : 'bg-[#181c23]/75 border-[#3f4654]/60 text-slate-500 cursor-not-allowed opacity-70'
              }`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Play size={14} className="shrink-0" />
              <span>Start Campaign</span>
            </button>

            {/* Go Back */}
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setPickedFaction(null);
                setMode('main');
              }}
              className={`${btnBase} bg-[#1c212b]/90 hover:bg-[#2a3140] border-[#6b7280]/80 text-slate-200`}
              style={{fontFamily: THEME.fontDisplay}}>
              <ArrowLeft size={14} className="shrink-0" />
              <span>Go Back</span>
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto w-full max-w-lg flex flex-wrap justify-center items-center gap-2">
            <div className="w-full text-center text-xs text-slate-200">
              {onlineStatus}
              {onlineLobbyId && (
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span className="font-bold text-amber-300">
                    LOBBY CODE: {onlineLobbyId}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(onlineLobbyId);
                        setCopiedLobbyCode(true);
                        gameAudio.playCrispClick();
                        window.setTimeout(() => setCopiedLobbyCode(false), 1600);
                      } catch {
                        setCopiedLobbyCode(false);
                        gameAudio.playErrorBuzz();
                      }
                    }}
                    aria-label={copiedLobbyCode ? 'Lobby code copied' : 'Copy lobby code'}
                    title={copiedLobbyCode ? 'Copied' : 'Copy lobby code'}
                    className="min-h-[32px] px-2 inline-flex items-center gap-1 rounded border border-amber-400/50 bg-slate-900/80 text-amber-200 hover:bg-slate-800">
                    {copiedLobbyCode ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedLobbyCode ? 'COPIED' : 'COPY'}</span>
                  </button>
                </div>
              )}
            </div>
            <label className="w-full max-w-md flex flex-col gap-1 text-left text-xs text-slate-300">
              Multiplayer server address
              <input
                type="url"
                value={onlineServerAddress}
                onChange={(event) => onOnlineServerAddressChange(event.target.value)}
                placeholder="https://your-public-server.example"
                aria-label="Multiplayer server address"
                className="min-h-[40px] w-full px-3 rounded border border-slate-500 bg-[#10141b]/95 text-slate-100 placeholder:text-slate-500"
              />
              {onlineServerInstanceId && (
                <span className="text-[10px] text-slate-400">
                  Connected server instance: {onlineServerInstanceId}
                </span>
              )}
              {isLoopbackServerAddress && (
                <span className="text-[10px] text-amber-300">
                  Loopback only: remote players need the host computer's LAN or public address.
                </span>
              )}
            </label>
            <button
              type="button"
              disabled={!onlineAvailable}
              onClick={onCreateOnlineLobby}
              className={`${btnBase} bg-[#24353a]/95 hover:bg-[#2f4a50] border-[#4ee3c1]/70 text-[#d1fae5] disabled:opacity-50`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Users size={15} className="shrink-0" />
              <span>Create Lobby</span>
            </button>
            <input
              type="text"
              value={lobbyCode}
              onChange={(event) => setLobbyCode(event.target.value)}
              placeholder="Enter lobby code"
              aria-label="Lobby code"
              className="min-h-[44px] w-44 px-3 rounded border border-slate-500 bg-[#10141b]/95 text-slate-100 placeholder:text-slate-400"
            />
            <button
              type="button"
              disabled={!onlineAvailable || !lobbyCode.trim()}
              onClick={() => onJoinOnlineLobby(lobbyCode.trim())}
              className={`${btnBase} bg-[#8a929e] hover:bg-[#a1a9b5] border-[#1f242c] text-[#0e1116] disabled:opacity-50`}
              style={{fontFamily: THEME.fontDisplay}}>
              <Play size={14} className="shrink-0" />
              <span>Join Lobby</span>
            </button>
            {onlineLobbyId && (
              <button
                type="button"
                onClick={() => {
                  setPickedFaction(null);
                  setMode('faction');
                }}
                className={`${btnBase} bg-[#8a929e] hover:bg-[#a1a9b5] border-[#1f242c] text-[#0e1116]`}
                style={{fontFamily: THEME.fontDisplay}}>
                <Swords size={14} className="shrink-0" />
                <span>Choose Faction</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('main')}
              className={`${btnBase} bg-[#1c212b]/90 hover:bg-[#2a3140] border-[#6b7280]/80 text-slate-200`}
              style={{fontFamily: THEME.fontDisplay}}>
              <ArrowLeft size={14} className="shrink-0" />
              <span>Go Back</span>
            </button>
          </div>
        )}
      </div>

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <MenuOverlay tone="neutral" zIndex={60} backdropClassName="bg-black/80">
          <div
            className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto touch-auto flex flex-col bg-[#161922] border-2 border-[#7b8390]/80 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl text-slate-100"
            style={{fontFamily: THEME.fontBody}}>
            <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
              <h2
                className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-black text-slate-100 flex items-center gap-2 tracking-wide"
                style={{fontFamily: THEME.fontDisplay}}>
                <Settings size={19} />
                SETTINGS
              </h2>
              <button
                type="button"
                aria-label="Close Settings"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSettingsOpen(false);
                  setClearConfirmOpen(false);
                }}
                className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-200">
                <X size={16} />
              </button>
            </div>

            {/* Music Volume & Mute */}
            <div className="bg-slate-950/65 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-slate-200">
                  Music Volume ({musicMuted ? 'Muted' : `${Math.round(musicVolume * 100)}%`})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    onToggleMusicMute();
                  }}
                  className={`min-h-[34px] px-2.5 rounded border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    musicMuted
                      ? 'bg-red-950/70 border-red-600/60 text-red-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-teal-200'
                  }`}>
                  {musicMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  {musicMuted ? 'Unmute' : 'Mute'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                aria-label="Music Volume"
                className="w-full accent-[#8a929e] cursor-pointer"
              />
            </div>

            <div className="bg-slate-950/65 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="text-xs sm:text-sm font-bold text-slate-200">Text Size</div>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Text Size">
                {([
                  ['small', 'Smaller'],
                  ['standard', 'Standard'],
                  ['large', 'Larger'],
                ] as const).map(([value, label]) => {
                  const selected = textSize === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        onTextSizeChange(value);
                      }}
                      className={`min-h-[40px] px-2 py-1 rounded border text-xs font-bold transition-colors ${
                        selected
                          ? 'bg-teal-900/70 border-teal-400 text-teal-100'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                      }`}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SFX Volume & Mute */}
            <div className="bg-slate-950/65 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-slate-200">
                  SFX Volume ({sfxMuted ? 'Muted' : `${Math.round(sfxVolume * 100)}%`})
                </span>
                <button
                  type="button"
                  onClick={onToggleSfxMute}
                  className={`min-h-[34px] px-2.5 rounded border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    sfxMuted
                      ? 'bg-red-950/70 border-red-600/60 text-red-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-teal-200'
                  }`}>
                  {sfxMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  {sfxMuted ? 'Unmute' : 'Mute'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(sfxVolume * 100)}
                onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
                aria-label="SFX Volume"
                className="w-full accent-[#8a929e] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={onToggleFullscreen}
              disabled={!fullscreenAvailable}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{fontFamily: THEME.fontDisplay}}>
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
            </button>

            {/* Chunky Gothic Pixel Difficulty Tier Selector (1-9) & Cumulative Rules */}
            {(() => {
              const curDiff = getDifficultyModifiers(selectedDifficulty);
              const cumRules = getCumulativeDifficultyRules(selectedDifficulty);
              return (
                <div
                  className="p-2.5 flex flex-col gap-2"
                  style={gothicSlabStyle({
                    borderColor: GOTHIC_PALETTE.goldMid,
                    outerColor: GOTHIC_PALETTE.outlineDark,
                    innerBg: GOTHIC_PALETTE.stoneDeep,
                    cracked: false,
                    borderPx: 2,
                  })}>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '7px',
                        color: GOTHIC_PALETTE.goldBright,
                      }}>
                      DIFF {curDiff.level}: {curDiff.name}
                    </span>
                    <span
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '6px',
                        color: GOTHIC_PALETTE.boneDim,
                      }}>
                      UNLOCKED 1-{highestDifficulty}
                    </span>
                  </div>

                  <div className="grid grid-cols-9 gap-1">
                    {DIFFICULTY_LEVELS.map((tier) => {
                      const unlocked = tier.level <= highestDifficulty;
                      const active = selectedDifficulty === tier.level;
                      return (
                        <button
                          key={tier.level}
                          type="button"
                          disabled={!unlocked}
                          title={`DIFF ${tier.level} ${tier.name}: ${tier.ruleLabel}`}
                          onClick={() => {
                            gameAudio.playCrispClick();
                            onSelectDifficulty(tier.level);
                          }}
                          className="min-h-[34px] cursor-pointer disabled:cursor-not-allowed hover:brightness-110"
                          style={{
                            ...PIXEL_TEXT_STYLE,
                            fontSize: '8px',
                            borderRadius: 0,
                            backgroundColor: active
                              ? '#1d3621'
                              : unlocked
                              ? GOTHIC_PALETTE.stoneMid
                              : '#17141c',
                            border: `2px solid ${
                              active
                                ? GOTHIC_PALETTE.greenBright
                                : unlocked
                                ? GOTHIC_PALETTE.goldDark
                                : '#332d3d'
                            }`,
                            color: active
                              ? GOTHIC_PALETTE.greenBright
                              : unlocked
                              ? GOTHIC_PALETTE.bone
                              : '#615a6d',
                          }}>
                          {tier.level}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="flex flex-col gap-1 max-h-[132px] [@media(max-height:450px)]:max-h-[82px] overflow-y-auto pr-0.5"
                    style={{borderTop: `1px solid ${GOTHIC_PALETTE.goldDark}`, paddingTop: 6}}>
                    <div
                      className="mb-0.5"
                      style={{
                        ...PIXEL_TEXT_STYLE,
                        fontSize: '6px',
                        color: GOTHIC_PALETTE.goldLight,
                      }}>
                      ACTIVE CUMULATIVE EFFECTS (1-{curDiff.level}):
                    </div>
                    {cumRules.map((rule) => {
                      const isCurrent = rule.level === selectedDifficulty;
                      return (
                        <div
                          key={rule.level}
                          className="px-1.5 py-1 flex items-start gap-1.5 leading-snug"
                          style={{
                            backgroundColor: isCurrent
                              ? '#182b1c'
                              : GOTHIC_PALETTE.indigoDeep,
                            border: `1px solid ${
                              isCurrent
                                ? GOTHIC_PALETTE.greenAccent
                                : GOTHIC_PALETTE.outlinePurple
                            }`,
                            fontSize: '10px',
                            color: isCurrent
                              ? GOTHIC_PALETTE.greenBright
                              : GOTHIC_PALETTE.boneDim,
                          }}>
                          <span
                            className="shrink-0 mt-[2px]"
                            style={{
                              ...PIXEL_TEXT_STYLE,
                              fontSize: '6px',
                              color: isCurrent
                                ? GOTHIC_PALETTE.goldBright
                                : GOTHIC_PALETTE.goldMid,
                            }}>
                            D{rule.level}
                          </span>
                          <span className="font-mono">
                            {rule.name}: {rule.ruleLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Clear Save Data with confirmation */}
            <div className="bg-slate-950/65 border border-slate-800 rounded-lg p-3">
              {!clearConfirmOpen ? (
                <button
                  type="button"
                  disabled={!hasSave}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setClearConfirmOpen(true);
                  }}
                  className={`min-h-[42px] w-full rounded-lg border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    hasSave
                      ? 'bg-red-950/75 hover:bg-red-900/85 border-red-600/60 text-red-200'
                      : 'bg-slate-900/50 border-slate-800 text-slate-600 cursor-not-allowed'
                  }`}>
                  <Trash2 size={15} />
                  {hasSave ? 'Clear Save Data' : 'No Save Data to Clear'}
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-red-200 text-center font-semibold">
                    Permanently erase saved campaign (Mission {savedCampaign?.missionIndex})?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playErrorBuzz();
                        onClearSave();
                        setClearConfirmOpen(false);
                      }}
                      className="min-h-[40px] rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs">
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setClearConfirmOpen(false);
                      }}
                      className="min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              autoFocus
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setSettingsOpen(false);
                setClearConfirmOpen(false);
              }}
              className="min-h-[46px] w-full shrink-0 rounded-lg bg-[#8a929e] hover:bg-[#a6aeb9] border border-[#1f242c] text-[#0e1116] font-black text-sm tracking-wider transition-colors"
              style={{fontFamily: THEME.fontDisplay}}>
              CLOSE
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* QUIT CONFIRMATION DIALOG */}
      {quitConfirmOpen && (
        <MenuOverlay tone="neutral" zIndex={62} backdropClassName="bg-black/80">
          <div
            className="w-full max-w-sm max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#161922] border-2 border-[#7b8390]/80 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 shadow-2xl text-center"
            style={{fontFamily: THEME.fontBody}}>
            <h2
              className="text-xl sm:text-2xl font-black text-slate-100 tracking-wide"
              style={{fontFamily: THEME.fontDisplay}}>
              Quit to Resting Screen?
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Your saved campaign remains safely stored in Trelvark&apos;s vaults.
            </p>
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  setQuitConfirmOpen(false);
                  onSetQuitResting(true);
                }}
                className="min-h-[46px] rounded-lg bg-red-900 hover:bg-red-800 border border-red-500/70 text-red-50 font-black text-sm flex items-center justify-center gap-1.5"
                style={{fontFamily: THEME.fontDisplay}}>
                Confirm
              </button>
              <button
                autoFocus
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setQuitConfirmOpen(false);
                }}
                className="min-h-[46px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-sm"
                style={{fontFamily: THEME.fontDisplay}}>
                Cancel
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY MODAL */}
      {isHowToPlayOpen && (
        <HowToPlayModal onClose={() => onSetHowToPlayOpen(false)} zIndex={65} />
      )}
    </div>
  );
}
