import React from 'react';
import {SelectedActionMode} from './types';

/**
 * Retro 16-bit gothic carved-black-stone & dull-gold palette.
 * Strictly flat 2–3 tones per material — ZERO gradients, ZERO glow, ZERO blur, ZERO rounded corners.
 */
export const GOTHIC_PALETTE = {
  // Panels / Stone slabs
  stoneDeep: '#17151d',
  stoneMid: '#23202b',
  stoneLight: '#312c3b',
  // Deep indigo secondary stone accents
  indigoDeep: '#1e1930',
  indigoMid: '#2a2342',
  // Outer dark purple outlines
  outlineDark: '#120a1f',
  outlinePurple: '#341f4a',
  // Dull gold trim / borders / caps / AP filled
  goldDark: '#6e582b',
  goldMid: '#9e8042',
  goldLight: '#c7a75e',
  // Active highlight accent
  goldBright: '#dec072',
  greenAccent: '#4cc459',
  greenBright: '#72e87d',
  // Brick red HP bar
  hpDark: '#6e1d1e',
  hpMid: '#9c2a2c',
  hpLight: '#bd3c3c',
  // Empty AP stone slots
  apEmptyDark: '#1d1a24',
  apEmptyLight: '#2b2735',
  // Muted blue Mana bar
  manaDark: '#273d5e',
  manaMid: '#3c5d8f',
  manaLight: '#557db5',
  // Text / Skulls / Bones / Rivets
  bone: '#e3d9c3',
  boneDim: '#bfb398',
  // Iron chain tones
  chainDark: '#17151d',
  chainMid: '#464152',
  chainLight: '#736c82',
  // Faction pips (flat square pixel markers)
  playerTeal: '#4ee3c1',
  enemyCrimson: '#d44646',
  // Delay sky-blue flat accent
  delayBlue: '#55a8db',
  delayLight: '#9ad8f8',
  // Red engage alert
  engageRed: '#b83232',
  engageBright: '#f05656',
} as const;

export const GOTHIC_PIXEL_FONT =
  '"Press Start 2P", "Silkscreen", "VT323", monospace';

export const PIXEL_TEXT_STYLE: React.CSSProperties = {
  fontFamily: GOTHIC_PIXEL_FONT,
  WebkitFontSmoothing: 'none',
  fontSmooth: 'never',
  letterSpacing: '0.02em',
} as React.CSSProperties;

/**
 * Chunky 16-bit flat pixel cracked-stone background encoded as a crisp inline SVG data URI.
 * Zero gradients, zero noise blur — pure flat stepped stone blocks & crack pixels.
 */
const CRACKED_STONE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges">
  <rect width="32" height="32" fill="#17151d"/>
  <rect x="0" y="0" width="15" height="7" fill="#23202b"/>
  <rect x="16" y="0" width="15" height="7" fill="#1e1930"/>
  <rect x="1" y="1" width="12" height="2" fill="#312c3b"/>
  <rect x="17" y="1" width="10" height="2" fill="#2a2342"/>
  <rect x="0" y="8" width="7" height="7" fill="#1e1930"/>
  <rect x="8" y="8" width="15" height="7" fill="#23202b"/>
  <rect x="24" y="8" width="7" height="7" fill="#23202b"/>
  <rect x="9" y="9" width="11" height="2" fill="#312c3b"/>
  <rect x="0" y="16" width="15" height="7" fill="#23202b"/>
  <rect x="16" y="16" width="15" height="7" fill="#23202b"/>
  <rect x="1" y="17" width="9" height="2" fill="#312c3b"/>
  <rect x="17" y="17" width="11" height="2" fill="#2a2342"/>
  <rect x="0" y="24" width="9" height="7" fill="#23202b"/>
  <rect x="10" y="24" width="13" height="7" fill="#1e1930"/>
  <rect x="24" y="24" width="7" height="7" fill="#23202b"/>
  <rect x="11" y="25" width="8" height="2" fill="#2a2342"/>
  <!-- Chunky pixel cracks -->
  <rect x="5" y="2" width="1" height="3" fill="#120a1f"/>
  <rect x="6" y="4" width="2" height="1" fill="#120a1f"/>
  <rect x="7" y="5" width="1" height="2" fill="#120a1f"/>
  <rect x="21" y="10" width="2" height="1" fill="#120a1f"/>
  <rect x="20" y="11" width="1" height="2" fill="#120a1f"/>
  <rect x="19" y="13" width="2" height="1" fill="#120a1f"/>
  <rect x="12" y="18" width="1" height="2" fill="#120a1f"/>
  <rect x="13" y="20" width="2" height="1" fill="#120a1f"/>
  <rect x="14" y="21" width="1" height="2" fill="#120a1f"/>
  <rect x="27" y="26" width="1" height="2" fill="#120a1f"/>
  <rect x="26" y="28" width="2" height="1" fill="#120a1f"/>
  <!-- Small bone/dust pixel flecks -->
  <rect x="2" y="6" width="2" height="1" fill="#312c3b"/>
  <rect x="28" y="14" width="2" height="1" fill="#312c3b"/>
  <rect x="3" y="22" width="2" height="1" fill="#312c3b"/>
</svg>`;

export const CRACKED_STONE_BG = `url("data:image/svg+xml,${encodeURIComponent(CRACKED_STONE_SVG)}")`;

/**
 * Stepped flat pixel border style using sharp zero-blur box-shadow layers:
 * dark purple outer outline -> dull gold frame -> dark inner edge -> charcoal stone fill.
 */
export function gothicSlabStyle(opts?: {
  active?: boolean;
  borderColor?: string;
  outerColor?: string;
  innerBg?: string;
  cracked?: boolean;
  borderPx?: number;
}): React.CSSProperties {
  const b = opts?.borderPx ?? 2;
  const gold = opts?.borderColor ?? (opts?.active ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.goldMid);
  const outer = opts?.outerColor ?? GOTHIC_PALETTE.outlineDark;
  const midPurple = GOTHIC_PALETTE.outlinePurple;
  return {
    borderRadius: 0,
    backgroundColor: opts?.innerBg ?? GOTHIC_PALETTE.stoneDeep,
    backgroundImage: opts?.cracked !== false ? CRACKED_STONE_BG : undefined,
    backgroundSize: opts?.cracked !== false ? '64px 64px' : undefined,
    imageRendering: 'pixelated',
    border: `${b}px solid ${gold}`,
    boxShadow: [
      `0 0 0 ${b}px ${outer}`,
      `inset 0 0 0 1px ${midPurple}`,
      `inset 0 ${b}px 0 0 ${opts?.active ? GOTHIC_PALETTE.goldLight : GOTHIC_PALETTE.goldDark}`,
    ].join(', '),
  };
}

/**
 * Tiny 8×8 crisp pixel-art bone skull ornament.
 */
export function PixelSkull({size = 10, className = ''}: {size?: number; className?: string}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      className={`shrink-0 ${className}`}
      aria-hidden="true">
      <rect x="2" y="0" width="4" height="1" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="1" y="1" width="6" height="4" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="2" y="5" width="4" height="3" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="2" y="1" width="4" height="1" fill={GOTHIC_PALETTE.bone} />
      <rect x="1" y="2" width="6" height="2" fill={GOTHIC_PALETTE.bone} />
      <rect x="2" y="4" width="4" height="1" fill={GOTHIC_PALETTE.boneDim} />
      <rect x="2" y="5" width="4" height="2" fill={GOTHIC_PALETTE.bone} />
      <rect x="2" y="3" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="5" y="3" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="3" y="6" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="4" y="5" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
    </svg>
  );
}

/**
 * Tiny chunky stepped pixel-art gothic corner spire pointing straight up.
 */
export function CornerSpire({
  width = 10,
  height = 14,
  active = false,
  className = '',
}: {
  width?: number;
  height?: number;
  active?: boolean;
  className?: string;
}) {
  const gold = active ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.goldMid;
  const goldHi = active ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.goldLight;
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 10 14"
      shapeRendering="crispEdges"
      className={`pointer-events-none shrink-0 ${className}`}
      aria-hidden="true">
      {/* Dark purple outline silhouette */}
      <rect x="4" y="0" width="2" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="3" y="2" width="4" height="3" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="2" y="5" width="6" height="4" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="1" y="9" width="8" height="3" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="0" y="12" width="10" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      {/* Gold trim tip & edges */}
      <rect x="4" y="1" width="2" height="2" fill={goldHi} />
      <rect x="3" y="3" width="4" height="2" fill={gold} />
      <rect x="3" y="5" width="4" height="4" fill={GOTHIC_PALETTE.stoneMid} />
      <rect x="3" y="5" width="1" height="4" fill={gold} />
      <rect x="6" y="5" width="1" height="4" fill={GOTHIC_PALETTE.goldDark} />
      <rect x="2" y="9" width="6" height="3" fill={GOTHIC_PALETTE.stoneLight} />
      <rect x="2" y="9" width="1" height="3" fill={goldHi} />
      <rect x="7" y="9" width="1" height="3" fill={GOTHIC_PALETTE.goldDark} />
      <rect x="1" y="12" width="8" height="2" fill={gold} />
      <rect x="4" y="7" width="2" height="2" fill={GOTHIC_PALETTE.boneDim} />
    </svg>
  );
}

/**
 * Stepped pixel-art gothic pointed arch crest centered atop active portrait / panel / End Turn button.
 */
export function PointedArchCap({
  width = 48,
  height = 14,
  active = false,
  withSkull = false,
  className = '',
}: {
  width?: number;
  height?: number;
  active?: boolean;
  withSkull?: boolean;
  className?: string;
}) {
  const gold = active ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.goldMid;
  const goldHi = active ? GOTHIC_PALETTE.goldBright : GOTHIC_PALETTE.goldLight;
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 32 10"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className={`pointer-events-none shrink-0 ${className}`}
      aria-hidden="true">
      {/* Dark purple outer outline */}
      <rect x="14" y="0" width="4" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="10" y="2" width="12" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="6" y="4" width="20" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="2" y="6" width="28" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      <rect x="0" y="8" width="32" height="2" fill={GOTHIC_PALETTE.outlineDark} />
      {/* Gold arch rim */}
      <rect x="14" y="1" width="4" height="1" fill={goldHi} />
      <rect x="11" y="2" width="10" height="2" fill={gold} />
      <rect x="7" y="4" width="18" height="2" fill={gold} />
      <rect x="3" y="6" width="26" height="2" fill={gold} />
      <rect x="1" y="8" width="30" height="2" fill={GOTHIC_PALETTE.goldDark} />
      {/* Carved charcoal stone arch interior */}
      <rect x="13" y="3" width="6" height="1" fill={GOTHIC_PALETTE.indigoMid} />
      <rect x="9" y="5" width="14" height="1" fill={GOTHIC_PALETTE.stoneMid} />
      <rect x="5" y="7" width="22" height="3" fill={GOTHIC_PALETTE.stoneDeep} />
      {/* Gold highlight keystone */}
      <rect x="15" y="2" width="2" height="2" fill={goldHi} />
      {withSkull ? (
        <>
          <rect x="14" y="5" width="4" height="3" fill={GOTHIC_PALETTE.bone} />
          <rect x="14" y="7" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
          <rect x="17" y="7" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
          <rect x="15" y="6" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
          <rect x="16" y="6" width="1" height="1" fill={GOTHIC_PALETTE.outlineDark} />
        </>
      ) : (
        <rect x="15" y="6" width="2" height="2" fill={gold} />
      )}
    </svg>
  );
}

/**
 * 4 crisp 2×2 pixel rivets pinned into the corners of a stone frame.
 */
export function CornerRivets({
  color = GOTHIC_PALETTE.boneDim,
  size = 3,
  offset = 2,
}: {
  color?: string;
  size?: number;
  offset?: number;
}) {
  const s: React.CSSProperties = {
    width: size,
    height: size,
    backgroundColor: color,
    borderRadius: 0,
    boxShadow: `1px 1px 0 0 ${GOTHIC_PALETTE.outlineDark}`,
  };
  return (
    <>
      <span className="pointer-events-none absolute" style={{...s, top: offset, left: offset}} aria-hidden="true" />
      <span className="pointer-events-none absolute" style={{...s, top: offset, right: offset}} aria-hidden="true" />
      <span className="pointer-events-none absolute" style={{...s, bottom: offset, left: offset}} aria-hidden="true" />
      <span className="pointer-events-none absolute" style={{...s, bottom: offset, right: offset}} aria-hidden="true" />
    </>
  );
}

/**
 * Crisp bright green pixel corner accents for the highlighted active ability slab button (NO glow!).
 */
export function ActiveGreenCornerAccents() {
  const pip: React.CSSProperties = {
    position: 'absolute',
    width: 6,
    height: 6,
    pointerEvents: 'none',
    borderRadius: 0,
  };
  return (
    <>
      <span
        aria-hidden="true"
        style={{
          ...pip,
          top: -2,
          left: -2,
          borderTop: `3px solid ${GOTHIC_PALETTE.greenBright}`,
          borderLeft: `3px solid ${GOTHIC_PALETTE.greenAccent}`,
        }}
      />
      <span
        aria-hidden="true"
        style={{
          ...pip,
          top: -2,
          right: -2,
          borderTop: `3px solid ${GOTHIC_PALETTE.greenBright}`,
          borderRight: `3px solid ${GOTHIC_PALETTE.greenAccent}`,
        }}
      />
      <span
        aria-hidden="true"
        style={{
          ...pip,
          bottom: -2,
          left: -2,
          borderBottom: `3px solid ${GOTHIC_PALETTE.greenAccent}`,
          borderLeft: `3px solid ${GOTHIC_PALETTE.greenBright}`,
        }}
      />
      <span
        aria-hidden="true"
        style={{
          ...pip,
          bottom: -2,
          right: -2,
          borderBottom: `3px solid ${GOTHIC_PALETTE.greenAccent}`,
          borderRight: `3px solid ${GOTHIC_PALETTE.greenBright}`,
        }}
      />
    </>
  );
}

/**
 * Thin horizontal flat pixel-art iron chain linking HUD slabs together.
 */
export function IronChainSegment({
  links = 2,
  className = '',
}: {
  links?: number;
  className?: string;
}) {
  const totalW = links * 8;
  return (
    <svg
      width={totalW}
      height={8}
      viewBox={`0 0 ${totalW} 8`}
      shapeRendering="crispEdges"
      className={`pointer-events-none shrink-0 ${className}`}
      aria-hidden="true">
      {Array.from({length: links}).map((_, i) => {
        const x = i * 8;
        return (
          <g key={i}>
            {/* Alternating horizontal / vertical chunky pixel chain links */}
            {i % 2 === 0 ? (
              <>
                <rect x={x} y={1} width={8} height={6} fill={GOTHIC_PALETTE.outlineDark} />
                <rect x={x + 1} y={2} width={6} height={4} fill={GOTHIC_PALETTE.chainMid} />
                <rect x={x + 1} y={2} width={5} height={1} fill={GOTHIC_PALETTE.chainLight} />
                <rect x={x + 2} y={3} width={4} height={2} fill={GOTHIC_PALETTE.stoneDeep} />
              </>
            ) : (
              <>
                <rect x={x - 1} y={2} width={10} height={4} fill={GOTHIC_PALETTE.outlineDark} />
                <rect x={x} y={3} width={8} height={2} fill={GOTHIC_PALETTE.chainLight} />
                <rect x={x + 1} y={4} width={6} height={1} fill={GOTHIC_PALETTE.chainDark} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Ornate stepped dull-gold pixel end cap for HP, AP, and Mana bars.
 */
function GoldBarCap({side}: {side: 'left' | 'right'}) {
  return (
    <svg
      width={6}
      height={14}
      viewBox="0 0 6 14"
      shapeRendering="crispEdges"
      className="shrink-0"
      aria-hidden="true">
      {side === 'left' ? (
        <>
          <rect x="0" y="0" width="6" height="14" fill={GOTHIC_PALETTE.outlineDark} />
          <rect x="2" y="1" width="4" height="12" fill={GOTHIC_PALETTE.goldMid} />
          <rect x="1" y="3" width="2" height="8" fill={GOTHIC_PALETTE.goldLight} />
          <rect x="3" y="2" width="2" height="10" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="2" y="6" width="2" height="2" fill={GOTHIC_PALETTE.bone} />
        </>
      ) : (
        <>
          <rect x="0" y="0" width="6" height="14" fill={GOTHIC_PALETTE.outlineDark} />
          <rect x="0" y="1" width="4" height="12" fill={GOTHIC_PALETTE.goldMid} />
          <rect x="3" y="3" width="2" height="8" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="1" y="2" width="2" height="10" fill={GOTHIC_PALETTE.goldLight} />
          <rect x="2" y="6" width="2" height="2" fill={GOTHIC_PALETTE.bone} />
        </>
      )}
    </svg>
  );
}

/**
 * Brick red flat chunky HP bar with ornate dull-gold end caps and crisp bone-white readout.
 */
export function GothicHpBar({
  hp,
  maxHp,
  height = 14,
}: {
  hp: number;
  maxHp: number;
  height?: number;
}) {
  const safeMax = Math.max(1, maxHp);
  const pct = Math.max(0, Math.min(100, (hp / safeMax) * 100));
  return (
    <div className="w-full flex items-center" title={`Health: ${hp}/${maxHp}`}>
      <GoldBarCap side="left" />
      <div
        className="relative flex-1 min-w-0 overflow-hidden"
        style={{
          height,
          backgroundColor: GOTHIC_PALETTE.apEmptyDark,
          borderTop: `2px solid ${GOTHIC_PALETTE.outlineDark}`,
          borderBottom: `2px solid ${GOTHIC_PALETTE.outlineDark}`,
          boxShadow: `inset 0 1px 0 0 ${GOTHIC_PALETTE.hpDark}`,
        }}>
        {/* Flat 3-tone brick red fill */}
        <div
          className="h-full"
          style={{
            width: `${pct}%`,
            backgroundColor: GOTHIC_PALETTE.hpMid,
            boxShadow: `inset 0 2px 0 0 ${GOTHIC_PALETTE.hpLight}, inset 0 -2px 0 0 ${GOTHIC_PALETTE.hpDark}`,
          }}
        />
        <span
          className="absolute inset-0 flex items-center justify-center leading-none pointer-events-none"
          style={{
            ...PIXEL_TEXT_STYLE,
            fontSize: '7px',
            color: GOTHIC_PALETTE.bone,
            textShadow: `1px 1px 0 ${GOTHIC_PALETTE.outlineDark}, -1px 0 0 ${GOTHIC_PALETTE.outlineDark}, 0 -1px 0 ${GOTHIC_PALETTE.outlineDark}`,
          }}>
          {hp}/{maxHp}
        </span>
      </div>
      <GoldBarCap side="right" />
    </div>
  );
}

/**
 * Dull gold 5-block Action Point bar with empty dark stone slots & ornate gold end caps.
 * Displays a crisp bone-white numeric tag if current AP > 5.
 */
export function GothicApBar({
  ap,
  maxBlocks = 5,
  height = 14,
}: {
  ap: number;
  maxBlocks?: number;
  height?: number;
}) {
  const filled = Math.max(0, Math.min(maxBlocks, ap));
  return (
    <div className="w-full flex items-center" title={`Action Points: ${ap}`}>
      <GoldBarCap side="left" />
      <div
        className="relative flex-1 min-w-0 flex items-stretch gap-[2px] px-[2px] py-[1px]"
        style={{
          height,
          backgroundColor: GOTHIC_PALETTE.outlineDark,
        }}>
        {Array.from({length: maxBlocks}).map((_, i) => {
          const isFilled = i < filled;
          return (
            <div
              key={i}
              className="flex-1 h-full"
              style={{
                borderRadius: 0,
                backgroundColor: isFilled ? GOTHIC_PALETTE.goldMid : GOTHIC_PALETTE.apEmptyDark,
                boxShadow: isFilled
                  ? `inset 0 2px 0 0 ${GOTHIC_PALETTE.goldLight}, inset 0 -2px 0 0 ${GOTHIC_PALETTE.goldDark}`
                  : `inset 0 1px 0 0 ${GOTHIC_PALETTE.apEmptyLight}, inset 0 -1px 0 0 #121017`,
              }}
            />
          );
        })}
        {ap > maxBlocks && (
          <span
            className="absolute right-1 inset-y-0 flex items-center pointer-events-none leading-none"
            style={{
              ...PIXEL_TEXT_STYLE,
              fontSize: '7px',
              color: GOTHIC_PALETTE.bone,
              textShadow: `1px 1px 0 ${GOTHIC_PALETTE.outlineDark}, -1px 0 0 ${GOTHIC_PALETTE.outlineDark}`,
            }}>
            +{ap - maxBlocks}
          </span>
        )}
      </div>
      <GoldBarCap side="right" />
    </div>
  );
}

/**
 * Muted blue flat chunky Mana bar with ornate dull-gold end caps and crisp bone-white readout.
 */
export function GothicManaBar({
  mana,
  maxMana,
  height = 14,
}: {
  mana: number;
  maxMana: number;
  height?: number;
}) {
  const safeMax = Math.max(1, maxMana);
  const pct = maxMana > 0 ? Math.max(0, Math.min(100, (mana / safeMax) * 100)) : 0;
  return (
    <div className="w-full flex items-center" title={`Mana: ${mana}/${maxMana}`}>
      <GoldBarCap side="left" />
      <div
        className="relative flex-1 min-w-0 overflow-hidden"
        style={{
          height,
          backgroundColor: GOTHIC_PALETTE.apEmptyDark,
          borderTop: `2px solid ${GOTHIC_PALETTE.outlineDark}`,
          borderBottom: `2px solid ${GOTHIC_PALETTE.outlineDark}`,
          boxShadow: `inset 0 1px 0 0 ${GOTHIC_PALETTE.manaDark}`,
        }}>
        <div
          className="h-full"
          style={{
            width: `${pct}%`,
            backgroundColor: GOTHIC_PALETTE.manaMid,
            boxShadow: `inset 0 2px 0 0 ${GOTHIC_PALETTE.manaLight}, inset 0 -2px 0 0 ${GOTHIC_PALETTE.manaDark}`,
          }}
        />
        <span
          className="absolute inset-0 flex items-center justify-center leading-none pointer-events-none"
          style={{
            ...PIXEL_TEXT_STYLE,
            fontSize: '7px',
            color: GOTHIC_PALETTE.bone,
            textShadow: `1px 1px 0 ${GOTHIC_PALETTE.outlineDark}, -1px 0 0 ${GOTHIC_PALETTE.outlineDark}, 0 -1px 0 ${GOTHIC_PALETTE.outlineDark}`,
          }}>
          {maxMana > 0 ? `${mana}/${maxMana}` : '0/0'}
        </span>
      </div>
      <GoldBarCap side="right" />
    </div>
  );
}

export type PixelIconKind =
  | 'move'
  | 'sword'
  | 'crossbow'
  | 'skull'
  | 'spell'
  | 'shield'
  | 'potion'
  | 'chain'
  | 'knockback'
  | 'hourglass'
  | 'eye'
  | 'flame'
  | 'scroll'
  | 'flee'
  | 'menu'
  | 'stats'
  | 'play'
  | 'crown'
  | 'cross'
  | 'mist'
  | 'rat'
  | 'spear'
  | 'rain'
  | 'snow';

/**
 * Maps any tactical action/ability mode directly to its crisp 16×16 pixel icon type.
 */
export function resolveActionIcon(mode: SelectedActionMode, isSpell?: boolean): PixelIconKind {
  switch (mode) {
    case 'move':
      return 'move';
    case 'attack':
    case 'cleave':
    case 'marrow_cleave':
    case 'infected_blade':
    case 'unholy_strength':
    case 'vile_bite':
      return 'sword';
    case 'profane_thrust':
    case 'thrust':
    case 'couch_lance':
      return 'spear';
    case 'ranged':
    case 'throwing_knives':
    case 'mark_target':
    case 'hamstring':
    case 'grapple':
      return 'crossbow';
    case 'consumable':
      return 'potion';
    case 'pull_aux':
      return 'chain';
    case 'overwatch':
    case 'conceal_form':
    case 'spectral_eyes':
      return 'eye';
    case 'shield_self':
    case 'intercept_blow':
    case 'rearm':
    case 'divine_protection':
    case 'reinforce_form':
    case 'save_your_skin':
      return 'shield';
    case 'heal':
    case 'consecrate_ground':
    case 'rally':
    case 'inspire':
      return 'cross';
    case 'conjure_mist':
    case 'spirit_gate':
    case 'wail':
    case 'defile':
      return 'mist';
    case 'ignite_frenzy':
    case 'blood_for_mortar':
    case 'charge':
    case 'pounce':
    case 'repel':
    case 'wave':
      return 'flame';
    case 'raise_dead':
    case 'harvest_bone':
    case 'death_eater':
    case 'explode_corpse':
    case 'mortal_coil':
    case 'life_bane':
    case 'deaths_grasp':
    case 'siphon_soul':
    case 'subdue_spectre':
    case 'imbue_icy_grasp':
    case 'plague':
      return 'skull';
    case 'call_lesser_kin':
    case 'command_rat':
    case 'swap':
      return 'rat';
    default:
      return isSpell ? 'spell' : 'sword';
  }
}

/**
 * Simple chunky 16×16 flat pixel-art SVG icon library (crispEdges, strictly flat fills).
 */
export function PixelIcon({
  kind,
  size = 20,
  color,
  className = '',
}: {
  kind: PixelIconKind;
  size?: number;
  color?: string;
  className?: string;
}) {
  const c = color ?? GOTHIC_PALETTE.bone;
  const gold = GOTHIC_PALETTE.goldLight;
  const red = GOTHIC_PALETTE.hpLight;
  const blue = GOTHIC_PALETTE.manaLight;
  const green = GOTHIC_PALETTE.greenAccent;
  const dark = GOTHIC_PALETTE.outlineDark;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`shrink-0 ${className}`}
      aria-hidden="true">
      {kind === 'move' && (
        <>
          {/* Chunky gothic boot + forward chevron */}
          <rect x="4" y="2" width="5" height="6" fill={c} />
          <rect x="4" y="2" width="5" height="2" fill={gold} />
          <rect x="3" y="8" width="6" height="4" fill={c} />
          <rect x="3" y="12" width="10" height="2" fill={GOTHIC_PALETTE.boneDim} />
          <rect x="9" y="10" width="4" height="2" fill={c} />
          <rect x="11" y="4" width="2" height="1" fill={gold} />
          <rect x="12" y="5" width="2" height="2" fill={gold} />
          <rect x="11" y="7" width="2" height="1" fill={gold} />
          <rect x="9" y="5" width="3" height="2" fill={gold} />
        </>
      )}
      {kind === 'sword' && (
        <>
          <rect x="11" y="1" width="3" height="3" fill={c} />
          <rect x="9" y="3" width="3" height="3" fill={c} />
          <rect x="7" y="5" width="3" height="3" fill={c} />
          <rect x="5" y="7" width="3" height="3" fill={GOTHIC_PALETTE.boneDim} />
          <rect x="10" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="8" y="4" width="2" height="1" fill="#ffffff" />
          {/* Dull gold crossguard */}
          <rect x="3" y="8" width="6" height="2" fill={gold} />
          <rect x="6" y="10" width="2" height="3" fill={gold} />
          {/* Hilt & pommel */}
          <rect x="2" y="11" width="3" height="3" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="1" y="13" width="2" height="2" fill={gold} />
        </>
      )}
      {kind === 'spear' && (
        <>
          <rect x="12" y="1" width="3" height="3" fill={c} />
          <rect x="10" y="3" width="3" height="3" fill={c} />
          <rect x="11" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="9" y="5" width="2" height="2" fill={gold} />
          <rect x="7" y="7" width="2" height="2" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="5" y="9" width="2" height="2" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="3" y="11" width="2" height="2" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="1" y="13" width="2" height="2" fill={gold} />
        </>
      )}
      {kind === 'crossbow' && (
        <>
          <rect x="3" y="3" width="10" height="2" fill={gold} />
          <rect x="2" y="5" width="2" height="3" fill={gold} />
          <rect x="12" y="5" width="2" height="3" fill={gold} />
          <rect x="4" y="6" width="8" height="1" fill={c} />
          <rect x="7" y="1" width="2" height="12" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="6" y="1" width="4" height="2" fill={c} />
          <rect x="7" y="13" width="2" height="2" fill={gold} />
          <rect x="6" y="9" width="4" height="2" fill={red} />
        </>
      )}
      {kind === 'skull' && (
        <>
          <rect x="4" y="2" width="8" height="1" fill={c} />
          <rect x="3" y="3" width="10" height="6" fill={c} />
          <rect x="4" y="9" width="8" height="2" fill={GOTHIC_PALETTE.boneDim} />
          <rect x="4" y="11" width="8" height="3" fill={c} />
          <rect x="4" y="5" width="3" height="3" fill={dark} />
          <rect x="9" y="5" width="3" height="3" fill={dark} />
          <rect x="7" y="8" width="2" height="2" fill={dark} />
          <rect x="5" y="12" width="1" height="2" fill={dark} />
          <rect x="8" y="12" width="1" height="2" fill={dark} />
          <rect x="10" y="12" width="1" height="2" fill={dark} />
        </>
      )}
      {kind === 'spell' && (
        <>
          <rect x="7" y="1" width="2" height="3" fill={GOTHIC_PALETTE.manaLight} />
          <rect x="6" y="4" width="4" height="4" fill={c} />
          <rect x="4" y="5" width="8" height="2" fill={blue} />
          <rect x="7" y="8" width="2" height="7" fill={gold} />
          <rect x="5" y="10" width="6" height="1" fill={GOTHIC_PALETTE.goldDark} />
        </>
      )}
      {kind === 'shield' && (
        <>
          <rect x="2" y="2" width="12" height="2" fill={gold} />
          <rect x="2" y="4" width="12" height="6" fill={GOTHIC_PALETTE.stoneLight} />
          <rect x="3" y="10" width="10" height="2" fill={GOTHIC_PALETTE.stoneLight} />
          <rect x="5" y="12" width="6" height="2" fill={gold} />
          <rect x="7" y="14" width="2" height="1" fill={gold} />
          <rect x="2" y="4" width="1" height="6" fill={gold} />
          <rect x="13" y="4" width="1" height="6" fill={gold} />
          <rect x="7" y="4" width="2" height="8" fill={gold} />
          <rect x="4" y="6" width="8" height="2" fill={c} />
        </>
      )}
      {kind === 'potion' && (
        <>
          <rect x="6" y="1" width="4" height="2" fill={gold} />
          <rect x="5" y="3" width="6" height="2" fill={c} />
          <rect x="6" y="5" width="4" height="2" fill={c} />
          <rect x="3" y="7" width="10" height="6" fill={red} />
          <rect x="4" y="13" width="8" height="2" fill={GOTHIC_PALETTE.hpDark} />
          <rect x="4" y="8" width="2" height="3" fill="#ff9e9e" />
          <rect x="3" y="7" width="1" height="6" fill={c} />
          <rect x="12" y="7" width="1" height="6" fill={GOTHIC_PALETTE.boneDim} />
        </>
      )}
      {kind === 'chain' && (
        <>
          <rect x="2" y="4" width="5" height="8" fill={GOTHIC_PALETTE.chainLight} />
          <rect x="3" y="6" width="3" height="4" fill={dark} />
          <rect x="9" y="4" width="5" height="8" fill={GOTHIC_PALETTE.chainLight} />
          <rect x="10" y="6" width="3" height="4" fill={dark} />
          <rect x="5" y="7" width="6" height="2" fill={gold} />
        </>
      )}
      {kind === 'knockback' && (
        <>
          <rect x="2" y="3" width="3" height="10" fill={c} />
          <rect x="6" y="7" width="6" height="2" fill={gold} />
          <rect x="10" y="4" width="2" height="2" fill={gold} />
          <rect x="12" y="6" width="2" height="4" fill={gold} />
          <rect x="10" y="10" width="2" height="2" fill={gold} />
          <rect x="6" y="4" width="2" height="2" fill={red} />
          <rect x="6" y="10" width="2" height="2" fill={red} />
        </>
      )}
      {kind === 'hourglass' && (
        <>
          <rect x="3" y="1" width="10" height="2" fill={gold} />
          <rect x="3" y="13" width="10" height="2" fill={gold} />
          <rect x="4" y="3" width="8" height="2" fill={c} />
          <rect x="5" y="5" width="6" height="2" fill={GOTHIC_PALETTE.goldLight} />
          <rect x="6" y="7" width="4" height="2" fill={gold} />
          <rect x="5" y="9" width="6" height="2" fill={c} />
          <rect x="4" y="11" width="8" height="2" fill={GOTHIC_PALETTE.goldLight} />
        </>
      )}
      {kind === 'eye' && (
        <>
          <rect x="4" y="4" width="8" height="2" fill={c} />
          <rect x="1" y="6" width="14" height="4" fill={c} />
          <rect x="4" y="10" width="8" height="2" fill={c} />
          <rect x="5" y="5" width="6" height="6" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="6" y="6" width="4" height="4" fill={gold} />
          <rect x="7" y="7" width="2" height="2" fill={dark} />
        </>
      )}
      {kind === 'flame' && (
        <>
          <rect x="7" y="1" width="2" height="3" fill={gold} />
          <rect x="5" y="4" width="6" height="4" fill={red} />
          <rect x="3" y="6" width="10" height="6" fill={red} />
          <rect x="5" y="7" width="6" height="5" fill={gold} />
          <rect x="6" y="9" width="4" height="4" fill={c} />
          <rect x="4" y="12" width="8" height="2" fill={GOTHIC_PALETTE.hpDark} />
        </>
      )}
      {kind === 'scroll' && (
        <>
          <rect x="3" y="2" width="10" height="2" fill={gold} />
          <rect x="4" y="4" width="8" height="8" fill={c} />
          <rect x="3" y="12" width="10" height="2" fill={gold} />
          <rect x="5" y="5" width="6" height="1" fill={dark} />
          <rect x="5" y="7" width="5" height="1" fill={dark} />
          <rect x="5" y="9" width="6" height="1" fill={dark} />
        </>
      )}
      {kind === 'flee' && (
        <>
          <rect x="9" y="2" width="5" height="12" fill={GOTHIC_PALETTE.goldDark} />
          <rect x="10" y="3" width="3" height="10" fill={dark} />
          <rect x="5" y="7" width="6" height="2" fill={red} />
          <rect x="3" y="5" width="3" height="2" fill={red} />
          <rect x="2" y="7" width="3" height="2" fill={c} />
          <rect x="3" y="9" width="3" height="2" fill={red} />
        </>
      )}
      {kind === 'menu' && (
        <>
          <rect x="2" y="3" width="12" height="2" fill={c} />
          <rect x="2" y="7" width="12" height="2" fill={gold} />
          <rect x="2" y="11" width="12" height="2" fill={c} />
        </>
      )}
      {kind === 'stats' && (
        <>
          <rect x="2" y="9" width="3" height="5" fill={red} />
          <rect x="6" y="4" width="4" height="10" fill={gold} />
          <rect x="11" y="7" width="3" height="7" fill={blue} />
          <rect x="1" y="14" width="14" height="1" fill={c} />
        </>
      )}
      {kind === 'play' && (
        <>
          <rect x="4" y="2" width="2" height="12" fill={c} />
          <rect x="6" y="3" width="2" height="10" fill={c} />
          <rect x="8" y="4" width="2" height="8" fill={gold} />
          <rect x="10" y="5" width="2" height="6" fill={gold} />
          <rect x="12" y="7" width="2" height="2" fill={gold} />
        </>
      )}
      {kind === 'crown' && (
        <>
          <rect x="2" y="4" width="2" height="6" fill={gold} />
          <rect x="7" y="2" width="2" height="8" fill={gold} />
          <rect x="12" y="4" width="2" height="6" fill={gold} />
          <rect x="2" y="8" width="12" height="5" fill={gold} />
          <rect x="3" y="10" width="10" height="2" fill={c} />
          <rect x="7" y="6" width="2" height="2" fill={red} />
        </>
      )}
      {kind === 'cross' && (
        <>
          <rect x="6" y="2" width="4" height="12" fill={gold} />
          <rect x="3" y="5" width="10" height="4" fill={gold} />
          <rect x="7" y="3" width="2" height="10" fill={c} />
          <rect x="4" y="6" width="8" height="2" fill={c} />
        </>
      )}
      {kind === 'mist' && (
        <>
          <rect x="2" y="3" width="9" height="2" fill={blue} />
          <rect x="4" y="7" width="10" height="2" fill={c} />
          <rect x="1" y="11" width="9" height="2" fill={green} />
        </>
      )}
      {kind === 'rat' && (
        <>
          <rect x="3" y="3" width="3" height="3" fill={GOTHIC_PALETTE.boneDim} />
          <rect x="10" y="3" width="3" height="3" fill={GOTHIC_PALETTE.boneDim} />
          <rect x="4" y="5" width="8" height="6" fill={c} />
          <rect x="5" y="7" width="2" height="2" fill={red} />
          <rect x="9" y="7" width="2" height="2" fill={red} />
          <rect x="7" y="10" width="2" height="2" fill={red} />
          <rect x="6" y="11" width="4" height="2" fill={GOTHIC_PALETTE.boneDim} />
        </>
      )}
      {kind === 'rain' && (
        <>
          <rect x="4" y="2" width="2" height="4" fill={blue} />
          <rect x="3" y="6" width="2" height="3" fill={blue} />
          <rect x="9" y="1" width="2" height="4" fill={c} />
          <rect x="8" y="5" width="2" height="3" fill={c} />
          <rect x="11" y="9" width="2" height="4" fill={blue} />
          <rect x="6" y="11" width="2" height="3" fill={blue} />
        </>
      )}
      {kind === 'snow' && (
        <>
          <rect x="7" y="1" width="2" height="14" fill={c} />
          <rect x="1" y="7" width="14" height="2" fill={c} />
          <rect x="3" y="3" width="2" height="2" fill={blue} />
          <rect x="11" y="3" width="2" height="2" fill={blue} />
          <rect x="3" y="11" width="2" height="2" fill={blue} />
          <rect x="11" y="11" width="2" height="2" fill={blue} />
        </>
      )}
    </svg>
  );
}

/**
 * Compact flat carved-stone button for top utility actions (Log, Flee, Menu, etc.).
 */
export function GothicUtilityButton({
  onClick,
  ariaLabel,
  title,
  accentColor,
  className = '',
  children,
}: {
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  accentColor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
      className={`relative shrink-0 min-h-[34px] px-2 flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:translate-y-[1px] ${className}`}
      style={{
        ...PIXEL_TEXT_STYLE,
        ...gothicSlabStyle({
          borderColor: accentColor ?? GOTHIC_PALETTE.goldMid,
          innerBg: GOTHIC_PALETTE.stoneMid,
          cracked: false,
          borderPx: 2,
        }),
        color: GOTHIC_PALETTE.bone,
        fontSize: '8px',
      }}>
      {children}
    </button>
  );
}
