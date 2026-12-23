import React from 'react';
import {ASSETS_MANIFEST} from '../constants';
import {
  ActiveGreenCornerAccents,
  CornerRivets,
  CornerSpire,
  CRACKED_STONE_BG,
  GOTHIC_PALETTE,
  gothicSlabStyle,
  IronChainSegment,
  PIXEL_TEXT_STYLE,
  PixelIcon,
  PixelSkull,
  PointedArchCap,
} from './GothicPixelHUD';
import {FactionId} from './types';

/**
 * Extended strict flat 16-bit gothic menu palette.
 * 2–3 flat tones per material ONLY — ZERO gradients, ZERO glow, ZERO blur, ZERO rounded corners.
 */
export const MENU_PALETTE = {
  ...GOTHIC_PALETTE,
  // Literal 160x90 night-city background tones
  citySky: '#110f17',
  citySkyBand: '#171422',
  cityFar: '#1a1724',
  cityMid: '#262133',
  cityIndigoFar: '#1e1930',
  cityIndigoMid: '#2a2342',
  cityIndigoLight: '#383054',
  // Aged parchment (contracts, price tags, stat slips)
  parchmentDark: '#8c7d60',
  parchmentMid: '#b09f7e',
  parchmentLight: '#c7b897',
  ink: '#1a1423',
  inkSoft: '#3a2d40',
  // Brick red (wax seals, HP, torn banners, boss/danger)
  brickDark: '#6e1d1e',
  brickMid: '#9c2a2c',
  brickLight: '#bd3c3c',
  // Muted blue (mana, info tags, magic)
  blueDark: '#273d5e',
  blueMid: '#3c5d8f',
  blueLight: '#557db5',
  // Disabled slate
  slateDark: '#1c1922',
  slateMid: '#2c2836',
  slateText: '#6f677d',
} as const;

/**
 * Crisp jagged aged-parchment border & background style.
 * High-contrast dark ink text (#1a1423) guaranteed on parchment!
 */
export function gothicParchmentStyle(opts?: {
  borderColor?: string;
  outerColor?: string;
  highlight?: boolean;
}): React.CSSProperties {
  const edge = opts?.borderColor ?? MENU_PALETTE.parchmentDark;
  const outer = opts?.outerColor ?? MENU_PALETTE.outlineDark;
  return {
    borderRadius: 0,
    backgroundColor: opts?.highlight
      ? MENU_PALETTE.parchmentLight
      : MENU_PALETTE.parchmentMid,
    color: MENU_PALETTE.ink,
    imageRendering: 'pixelated',
    border: `2px solid ${edge}`,
    boxShadow: [
      `0 0 0 2px ${outer}`,
      `inset 0 2px 0 0 ${MENU_PALETTE.parchmentLight}`,
      `inset 0 -2px 0 0 ${MENU_PALETTE.parchmentDark}`,
      `inset 2px 0 0 0 ${MENU_PALETTE.parchmentLight}`,
      `inset -2px 0 0 0 ${MENU_PALETTE.parchmentDark}`,
    ].join(', '),
  };
}

export function getFactionBannerPalette(faction: FactionId): {
  dark: string;
  mid: string;
  light: string;
  text: string;
} {
  if (faction === 'wererats') {
    return {
      dark: '#2b3d1e',
      mid: '#445e2e',
      light: '#618244',
      text: MENU_PALETTE.bone,
    };
  }
  if (faction === 'barons_men') {
    return {
      dark: MENU_PALETTE.brickDark,
      mid: MENU_PALETTE.brickMid,
      light: MENU_PALETTE.brickLight,
      text: MENU_PALETTE.bone,
    };
  }
  return {
    dark: '#193b3b',
    mid: '#255c5c',
    light: '#38807d',
    text: MENU_PALETTE.bone,
  };
}

/**
 * 1. ChunkyCityBackdrop
 * Literal 160x90 blocky gothic night-city inline SVG.
 * Pure flat dark rectangles — ZERO gradients, ZERO glow, ZERO anti-aliasing.
 */
export function ChunkyCityBackdrop({className = ''}: {className?: string}) {
  const goldWindows: Array<[number, number]> = [
    [13, 56], [15, 56], [13, 61], [15, 65],
    [28, 48], [30, 52], [32, 48], [28, 60],
    [43, 50], [45, 54], [43, 58],
    [60, 42], [62, 46], [64, 42], [60, 53], [64, 57],
    [77, 36], [82, 36], [79, 44], [80, 49], [77, 56], [82, 56],
    [98, 46], [100, 51], [102, 46], [100, 62],
    [116, 48], [118, 53], [120, 48], [116, 61],
    [133, 52], [135, 57], [137, 52],
    [146, 56], [148, 60], [150, 64],
  ];
  const brightWindows: Array<[number, number]> = [
    [15, 56], [30, 52], [62, 46], [79, 44], [80, 49], [100, 51], [118, 53], [135, 57], [148, 60],
  ];
  const stars: Array<[number, number]> = [
    [9, 8], [21, 14], [36, 7], [49, 19], [64, 10], [72, 22], [89, 12], [103, 6], [114, 18],
    [142, 9], [151, 21], [5, 25], [31, 27], [55, 5], [95, 24], [119, 8],
  ];

  return (
    <svg
      viewBox="0 0 160 90"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{imageRendering: 'pixelated'}}>
      {/* Stepped flat sky bands (NO gradient) */}
      <rect x="0" y="0" width="160" height="90" fill={MENU_PALETTE.citySky} />
      <rect x="0" y="28" width="160" height="62" fill={MENU_PALETTE.citySkyBand} />
      <rect x="0" y="48" width="160" height="42" fill={MENU_PALETTE.cityIndigoFar} />

      {/* Sparse chunky night stars */}
      {stars.map(([x, y], i) => (
        <rect
          key={`st_${i}`}
          x={x}
          y={y}
          width={i % 4 === 0 ? 2 : 1}
          height={1}
          fill={i % 3 === 0 ? MENU_PALETTE.boneDim : MENU_PALETTE.cityIndigoLight}
        />
      ))}

      {/* Chunky stepped pixel moon (flat bone blocks, NO glow) */}
      <rect x="124" y="9" width="10" height="1" fill={MENU_PALETTE.boneDim} />
      <rect x="122" y="10" width="14" height="2" fill={MENU_PALETTE.boneDim} />
      <rect x="121" y="12" width="16" height="8" fill={MENU_PALETTE.boneDim} />
      <rect x="122" y="20" width="14" height="2" fill={MENU_PALETTE.boneDim} />
      <rect x="124" y="22" width="10" height="1" fill={MENU_PALETTE.boneDim} />
      {/* Moon crater & bright face pixels */}
      <rect x="123" y="11" width="11" height="2" fill={MENU_PALETTE.bone} />
      <rect x="122" y="13" width="12" height="5" fill={MENU_PALETTE.bone} />
      <rect x="126" y="13" width="3" height="2" fill={MENU_PALETTE.parchmentDark} />
      <rect x="131" y="16" width="2" height="3" fill={MENU_PALETTE.parchmentDark} />
      <rect x="124" y="18" width="2" height="2" fill={MENU_PALETTE.parchmentDark} />

      {/* Far horizon flat cloud blocks */}
      <rect x="10" y="22" width="24" height="3" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="15" y="20" width="14" height="2" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="86" y="24" width="28" height="3" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="92" y="22" width="16" height="2" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="132" y="26" width="20" height="3" fill={MENU_PALETTE.cityIndigoMid} />

      {/* FAR SILHOUETTE LAYER (deep indigo #1e1930 / #2a2342) */}
      <rect x="0" y="54" width="18" height="36" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="2" y="48" width="12" height="6" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="6" y="42" width="4" height="6" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="7" y="38" width="2" height="4" fill={MENU_PALETTE.cityIndigoMid} />

      <rect x="20" y="46" width="20" height="44" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="24" y="38" width="12" height="8" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="28" y="32" width="4" height="6" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="29" y="26" width="2" height="6" fill={MENU_PALETTE.cityIndigoMid} />

      <rect x="44" y="52" width="14" height="38" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="47" y="46" width="8" height="6" fill={MENU_PALETTE.cityIndigoLight} />

      {/* Distant Central Cathedral */}
      <rect x="68" y="34" width="24" height="56" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="72" y="24" width="16" height="10" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="75" y="18" width="10" height="6" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="77" y="12" width="6" height="6" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="79" y="6" width="2" height="6" fill={MENU_PALETTE.cityIndigoLight} />
      {/* Cathedral twin flanking spires */}
      <rect x="67" y="20" width="4" height="14" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="68" y="14" width="2" height="6" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="89" y="20" width="4" height="14" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="90" y="14" width="2" height="6" fill={MENU_PALETTE.cityIndigoLight} />
      {/* Pointed arch cutout in cathedral */}
      <rect x="78" y="28" width="4" height="6" fill={MENU_PALETTE.citySky} />
      <rect x="79" y="26" width="2" height="2" fill={MENU_PALETTE.citySky} />

      <rect x="96" y="48" width="20" height="42" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="102" y="40" width="8" height="8" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="105" y="34" width="2" height="6" fill={MENU_PALETTE.cityIndigoLight} />

      <rect x="122" y="44" width="18" height="46" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="128" y="36" width="6" height="8" fill={MENU_PALETTE.cityIndigoLight} />
      <rect x="130" y="31" width="2" height="5" fill={MENU_PALETTE.cityIndigoLight} />

      <rect x="142" y="52" width="18" height="38" fill={MENU_PALETTE.cityIndigoMid} />
      <rect x="148" y="46" width="8" height="6" fill={MENU_PALETTE.cityIndigoLight} />

      {/* MID/FOREGROUND GOTHIC TOWN BLOCKS (#1a1724 / #262133 / #110f17) */}
      {/* Left block pitched roof */}
      <rect x="0" y="60" width="22" height="30" fill={MENU_PALETTE.cityFar} />
      <rect x="2" y="56" width="18" height="4" fill={MENU_PALETTE.cityMid} />
      <rect x="6" y="52" width="10" height="4" fill={MENU_PALETTE.cityMid} />
      <rect x="10" y="48" width="2" height="4" fill={MENU_PALETTE.cityMid} />

      {/* Left-inner guildhall */}
      <rect x="23" y="44" width="16" height="46" fill={MENU_PALETTE.cityMid} />
      <rect x="25" y="40" width="12" height="4" fill={MENU_PALETTE.cityFar} />
      <rect x="28" y="36" width="6" height="4" fill={MENU_PALETTE.cityFar} />
      <rect x="30" y="32" width="2" height="4" fill={MENU_PALETTE.cityFar} />
      {/* Roof crenellations */}
      <rect x="23" y="42" width="2" height="2" fill={MENU_PALETTE.cityMid} />
      <rect x="37" y="42" width="2" height="2" fill={MENU_PALETTE.cityMid} />

      {/* Alley tower */}
      <rect x="40" y="47" width="13" height="43" fill={MENU_PALETTE.cityFar} />
      <rect x="42" y="44" width="9" height="3" fill={MENU_PALETTE.cityMid} />
      <rect x="44" y="41" width="5" height="3" fill={MENU_PALETTE.cityMid} />

      {/* Center-left spire */}
      <rect x="55" y="38" width="16" height="52" fill={MENU_PALETTE.cityMid} />
      <rect x="58" y="33" width="10" height="5" fill={MENU_PALETTE.cityFar} />
      <rect x="61" y="27" width="4" height="6" fill={MENU_PALETTE.cityFar} />
      <rect x="62" y="22" width="2" height="5" fill={MENU_PALETTE.cityFar} />
      {/* Pointed arch cutout */}
      <rect x="61" y="48" width="4" height="7" fill={MENU_PALETTE.citySky} />
      <rect x="62" y="46" width="2" height="2" fill={MENU_PALETTE.citySky} />

      {/* Center grand archway hall */}
      <rect x="72" y="33" width="16" height="57" fill={MENU_PALETTE.cityFar} />
      <rect x="74" y="28" width="12" height="5" fill={MENU_PALETTE.cityMid} />
      <rect x="78" y="22" width="4" height="6" fill={MENU_PALETTE.cityMid} />
      <rect x="79" y="17" width="2" height="5" fill={MENU_PALETTE.cityMid} />
      {/* Grand arched street cutout */}
      <rect x="76" y="72" width="8" height="18" fill={MENU_PALETTE.citySky} />
      <rect x="77" y="68" width="6" height="4" fill={MENU_PALETTE.citySky} />
      <rect x="78" y="66" width="4" height="2" fill={MENU_PALETTE.citySky} />

      {/* Center-right gable house */}
      <rect x="90" y="44" width="18" height="46" fill={MENU_PALETTE.cityMid} />
      <rect x="92" y="40" width="14" height="4" fill={MENU_PALETTE.cityFar} />
      <rect x="96" y="36" width="6" height="4" fill={MENU_PALETTE.cityFar} />
      <rect x="98" y="33" width="2" height="3" fill={MENU_PALETTE.cityFar} />

      {/* Right clock-like block tower */}
      <rect x="110" y="43" width="17" height="47" fill={MENU_PALETTE.cityFar} />
      <rect x="113" y="38" width="11" height="5" fill={MENU_PALETTE.cityMid} />
      <rect x="116" y="32" width="5" height="6" fill={MENU_PALETTE.cityMid} />
      <rect x="117" y="27" width="3" height="5" fill={MENU_PALETTE.cityMid} />
      <rect x="118" y="23" width="1" height="4" fill={MENU_PALETTE.cityMid} />
      {/* Square dull-gold clockface */}
      <rect x="116" y="42" width="5" height="4" fill={MENU_PALETTE.citySky} />
      <rect x="118" y="43" width="1" height="2" fill={MENU_PALETTE.goldDark} />

      {/* Right pitched houses */}
      <rect x="129" y="48" width="15" height="42" fill={MENU_PALETTE.cityMid} />
      <rect x="131" y="44" width="11" height="4" fill={MENU_PALETTE.cityFar} />
      <rect x="134" y="40" width="5" height="4" fill={MENU_PALETTE.cityFar} />

      <rect x="145" y="54" width="15" height="36" fill={MENU_PALETTE.cityFar} />
      <rect x="147" y="50" width="11" height="4" fill={MENU_PALETTE.cityMid} />
      <rect x="151" y="46" width="4" height="4" fill={MENU_PALETTE.cityMid} />

      {/* Low near-black cobblestone foreground wall */}
      <rect x="0" y="76" width="160" height="14" fill={MENU_PALETTE.citySky} />
      <rect x="0" y="75" width="28" height="2" fill={MENU_PALETTE.cityMid} />
      <rect x="44" y="75" width="26" height="2" fill={MENU_PALETTE.cityMid} />
      <rect x="92" y="75" width="32" height="2" fill={MENU_PALETTE.cityMid} />
      <rect x="136" y="75" width="24" height="2" fill={MENU_PALETTE.cityMid} />

      {/* Sparse tiny dull-gold lit window pixel blocks */}
      {goldWindows.map(([x, y], i) => (
        <rect
          key={`gw_${i}`}
          x={x}
          y={y}
          width={1}
          height={2}
          fill={MENU_PALETTE.goldDark}
        />
      ))}
      {brightWindows.map(([x, y], i) => (
        <rect
          key={`bw_${i}`}
          x={x}
          y={y}
          width={1}
          height={1}
          fill={MENU_PALETTE.goldLight}
        />
      ))}
    </svg>
  );
}

/**
 * 2. GothicStonePanel
 * Carved black stone container with thin dark-purple outer outline, dull-gold trim border,
 * cracked-stone pixel blocks, corner rivets, and optional arch top, spires, skulls, and boss double frame.
 */
export function GothicStonePanel({
  children,
  className = '',
  innerClassName = '',
  style,
  pointedArch = false,
  archWidth = 104,
  archHeight = 16,
  archWithSkull = true,
  spires = false,
  skulls = false,
  active = false,
  boss = false,
  borderColor,
  innerBg,
  cracked = true,
  rivets = true,
}: {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  style?: React.CSSProperties;
  pointedArch?: boolean;
  archWidth?: number;
  archHeight?: number;
  archWithSkull?: boolean;
  spires?: boolean;
  skulls?: boolean;
  active?: boolean;
  boss?: boolean;
  borderColor?: string;
  innerBg?: string;
  cracked?: boolean;
  rivets?: boolean;
}) {
  const resolvedBorder =
    borderColor ??
    (boss
      ? MENU_PALETTE.brickLight
      : active
      ? MENU_PALETTE.goldBright
      : MENU_PALETTE.goldMid);
  const resolvedOuter = boss ? MENU_PALETTE.brickDark : MENU_PALETTE.outlineDark;

  return (
    <div
      className={`relative ${className}`}
      style={{
        ...gothicSlabStyle({
          active,
          borderColor: resolvedBorder,
          outerColor: resolvedOuter,
          innerBg: innerBg ?? (boss ? '#1d1116' : MENU_PALETTE.stoneDeep),
          cracked,
          borderPx: 2,
        }),
        ...(boss
          ? {
              boxShadow: [
                `0 0 0 2px ${MENU_PALETTE.outlineDark}`,
                `0 0 0 4px ${MENU_PALETTE.brickDark}`,
                `0 0 0 6px ${MENU_PALETTE.outlineDark}`,
                `inset 0 0 0 2px ${MENU_PALETTE.brickMid}`,
                `inset 0 2px 0 0 ${MENU_PALETTE.goldMid}`,
              ].join(', '),
            }
          : {}),
        ...style,
      }}>
      {pointedArch && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-10 flex items-end"
          style={{top: -archHeight}}>
          <PointedArchCap
            width={archWidth}
            height={archHeight}
            active={active || boss}
            withSkull={archWithSkull}
          />
        </div>
      )}
      {spires && (
        <>
          <CornerSpire
            width={11}
            height={16}
            active={active || boss}
            className="absolute -top-[16px] -left-[5px] z-10"
          />
          <CornerSpire
            width={11}
            height={16}
            active={active || boss}
            className="absolute -top-[16px] -right-[5px] z-10"
          />
        </>
      )}
      {rivets && (
        <CornerRivets
          size={3}
          offset={3}
          color={boss ? MENU_PALETTE.goldLight : active ? MENU_PALETTE.goldBright : MENU_PALETTE.boneDim}
        />
      )}
      {skulls && (
        <>
          <PixelSkull size={10} className="pointer-events-none absolute bottom-[3px] left-[3px] z-10" />
          <PixelSkull size={10} className="pointer-events-none absolute bottom-[3px] right-[3px] z-10" />
        </>
      )}
      <div className={innerClassName}>{children}</div>
    </div>
  );
}

/**
 * Clean arch wrapper that doesn't double-render the arch cap.
 * (GothicStonePanel above renders a single crisp PointedArchCap when we keep it clean.)
 */
export function GothicArchFrame({
  children,
  className = '',
  style,
  archWidth = 104,
  archHeight = 16,
  archWithSkull = true,
  spires = true,
  skulls = true,
  active = false,
  boss = false,
  crownSkull = false,
  borderColor,
  innerBg,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  archWidth?: number;
  archHeight?: number;
  archWithSkull?: boolean;
  spires?: boolean;
  skulls?: boolean;
  active?: boolean;
  boss?: boolean;
  crownSkull?: boolean;
  borderColor?: string;
  innerBg?: string;
}) {
  const resolvedBorder =
    borderColor ??
    (boss
      ? MENU_PALETTE.brickLight
      : active
      ? MENU_PALETTE.goldBright
      : MENU_PALETTE.goldMid);

  return (
    <div
      className={`relative ${className}`}
      style={{
        ...gothicSlabStyle({
          active,
          borderColor: resolvedBorder,
          outerColor: boss ? MENU_PALETTE.brickDark : MENU_PALETTE.outlineDark,
          innerBg: innerBg ?? (boss ? '#1f1116' : MENU_PALETTE.stoneDeep),
          cracked: true,
          borderPx: 2,
        }),
        ...(boss
          ? {
              boxShadow: [
                `0 0 0 2px ${MENU_PALETTE.outlineDark}`,
                `0 0 0 4px ${MENU_PALETTE.brickMid}`,
                `0 0 0 6px ${MENU_PALETTE.outlineDark}`,
                `inset 0 2px 0 0 ${MENU_PALETTE.goldMid}`,
              ].join(', '),
            }
          : {}),
        ...style,
      }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center"
        style={{top: -archHeight}}>
        {crownSkull && (
          <div className="flex flex-col items-center -mb-[2px]">
            <PixelIcon kind="crown" size={14} />
          </div>
        )}
        <PointedArchCap
          width={archWidth}
          height={archHeight}
          active={active || boss}
          withSkull={archWithSkull && !crownSkull}
        />
      </div>
      {spires && (
        <>
          <CornerSpire
            width={11}
            height={16}
            active={active || boss}
            className="absolute -top-[16px] -left-[5px] z-10"
          />
          <CornerSpire
            width={11}
            height={16}
            active={active || boss}
            className="absolute -top-[16px] -right-[5px] z-10"
          />
        </>
      )}
      <CornerRivets
        size={3}
        offset={3}
        color={boss ? MENU_PALETTE.goldBright : active ? MENU_PALETTE.goldBright : MENU_PALETTE.boneDim}
      />
      {skulls && (
        <>
          <PixelSkull size={9} className="pointer-events-none absolute bottom-[3px] left-[3px] z-10" />
          <PixelSkull size={9} className="pointer-events-none absolute bottom-[3px] right-[3px] z-10" />
        </>
      )}
      {children}
    </div>
  );
}

/**
 * 3. GothicChainLink
 * Horizontal or vertical thin pixel iron chains linking panels, header bar, and cards.
 */
export function GothicChainLink({
  direction = 'horizontal',
  links = 3,
  className = '',
}: {
  direction?: 'horizontal' | 'vertical';
  links?: number;
  className?: string;
}) {
  if (direction === 'horizontal') {
    return <IronChainSegment links={links} className={className} />;
  }
  const totalH = links * 8;
  return (
    <svg
      width={8}
      height={totalH}
      viewBox={`0 0 8 ${totalH}`}
      shapeRendering="crispEdges"
      className={`pointer-events-none shrink-0 ${className}`}
      aria-hidden="true">
      {Array.from({length: links}).map((_, i) => {
        const y = i * 8;
        return i % 2 === 0 ? (
          <g key={i}>
            <rect x={1} y={y} width={6} height={8} fill={MENU_PALETTE.outlineDark} />
            <rect x={2} y={y + 1} width={4} height={6} fill={MENU_PALETTE.chainMid} />
            <rect x={2} y={y + 1} width={1} height={5} fill={MENU_PALETTE.chainLight} />
            <rect x={3} y={y + 2} width={2} height={4} fill={MENU_PALETTE.stoneDeep} />
          </g>
        ) : (
          <g key={i}>
            <rect x={2} y={y - 1} width={4} height={10} fill={MENU_PALETTE.outlineDark} />
            <rect x={3} y={y} width={2} height={8} fill={MENU_PALETTE.chainLight} />
            <rect x={4} y={y + 1} width={1} height={6} fill={MENU_PALETTE.chainDark} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Dramatic crossed diagonal chunky pixel iron chains for the sealed/closed Market vault plaque.
 */
export function GothicCrossedChains({className = ''}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 120 80"
      shapeRendering="crispEdges"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}>
      {Array.from({length: 16}).map((_, i) => {
        const x1 = i * 7 + 2;
        const y1 = i * 4.5 + 2;
        const x2 = 112 - i * 7;
        const y2 = i * 4.5 + 2;
        return (
          <g key={i}>
            {/* Chain diagonal 1 */}
            <rect x={Math.round(x1)} y={Math.round(y1)} width={8} height={5} fill={MENU_PALETTE.outlineDark} />
            <rect x={Math.round(x1) + 1} y={Math.round(y1) + 1} width={6} height={3} fill={MENU_PALETTE.chainMid} />
            <rect x={Math.round(x1) + 1} y={Math.round(y1) + 1} width={4} height={1} fill={MENU_PALETTE.chainLight} />
            {/* Chain diagonal 2 */}
            <rect x={Math.round(x2)} y={Math.round(y2)} width={8} height={5} fill={MENU_PALETTE.outlineDark} />
            <rect x={Math.round(x2) + 1} y={Math.round(y2) + 1} width={6} height={3} fill={MENU_PALETTE.chainMid} />
            <rect x={Math.round(x2) + 1} y={Math.round(y2) + 1} width={4} height={1} fill={MENU_PALETTE.chainLight} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * 4. GothicTornBanner
 * Notched jagged pixel banner pennant with dull-gold hanging rod & trim.
 */
export function GothicTornBanner({
  children,
  tone = 'brick',
  faction,
  compact = false,
  withRod = false,
  className = '',
  style,
}: {
  children: React.ReactNode;
  tone?: 'brick' | 'indigo' | 'blue' | 'gold' | 'green' | 'olive';
  faction?: FactionId;
  compact?: boolean;
  withRod?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const palette = faction
    ? getFactionBannerPalette(faction)
    : tone === 'indigo'
    ? {dark: MENU_PALETTE.indigoDeep, mid: MENU_PALETTE.indigoMid, light: MENU_PALETTE.cityIndigoLight, text: MENU_PALETTE.bone}
    : tone === 'blue'
    ? {dark: MENU_PALETTE.blueDark, mid: MENU_PALETTE.blueMid, light: MENU_PALETTE.blueLight, text: MENU_PALETTE.bone}
    : tone === 'gold'
    ? {dark: MENU_PALETTE.goldDark, mid: MENU_PALETTE.goldMid, light: MENU_PALETTE.goldLight, text: MENU_PALETTE.ink}
    : tone === 'green'
    ? {dark: '#1f5425', mid: '#32823b', light: MENU_PALETTE.greenAccent, text: MENU_PALETTE.bone}
    : tone === 'olive'
    ? {dark: '#2b3d1e', mid: '#445e2e', light: '#618244', text: MENU_PALETTE.bone}
    : {dark: MENU_PALETTE.brickDark, mid: MENU_PALETTE.brickMid, light: MENU_PALETTE.brickLight, text: MENU_PALETTE.bone};

  // Crisp stepped pixel pennant notch clip-path
  const notchClip = compact
    ? 'polygon(0 0, 100% 0, 100% 100%, calc(100% - 4px) 100%, calc(100% - 4px) calc(100% - 3px), calc(100% - 8px) calc(100% - 3px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 3px), 4px calc(100% - 3px), 4px 100%, 0 100%)'
    : 'polygon(0 0, 100% 0, 100% 100%, calc(100% - 6px) 100%, calc(100% - 6px) calc(100% - 4px), calc(100% - 14px) calc(100% - 4px), calc(100% - 14px) calc(100% - 7px), calc(100% - 22px) calc(100% - 7px), calc(100% - 22px) 100%, 22px 100%, 22px calc(100% - 7px), 14px calc(100% - 7px), 14px calc(100% - 4px), 6px calc(100% - 4px), 6px 100%, 0 100%)';

  return (
    <div className={`inline-flex flex-col items-center ${className}`} style={style}>
      {withRod && (
        <div className="flex items-center w-[calc(100%+12px)] -mb-[1px] z-10" aria-hidden="true">
          <span className="w-[6px] h-[6px] shrink-0" style={{backgroundColor: MENU_PALETTE.goldLight, border: `1px solid ${MENU_PALETTE.outlineDark}`}} />
          <span className="flex-1 h-[4px]" style={{backgroundColor: MENU_PALETTE.goldMid, borderTop: `1px solid ${MENU_PALETTE.goldLight}`, borderBottom: `1px solid ${MENU_PALETTE.outlineDark}`}} />
          <span className="w-[6px] h-[6px] shrink-0" style={{backgroundColor: MENU_PALETTE.goldLight, border: `1px solid ${MENU_PALETTE.outlineDark}`}} />
        </div>
      )}
      <div
        className={`relative flex items-center justify-center gap-1.5 ${
          compact ? 'px-2 py-[3px] pb-[5px]' : 'px-4 py-1.5 pb-2.5'
        }`}
        style={{
          ...PIXEL_TEXT_STYLE,
          borderRadius: 0,
          backgroundColor: palette.mid,
          color: palette.text,
          borderLeft: `2px solid ${MENU_PALETTE.goldMid}`,
          borderRight: `2px solid ${MENU_PALETTE.goldMid}`,
          borderTop: `2px solid ${palette.light}`,
          borderBottom: `2px solid ${palette.dark}`,
          boxShadow: `inset 0 0 0 1px ${MENU_PALETTE.outlineDark}, 0 2px 0 0 ${MENU_PALETTE.outlineDark}`,
          clipPath: withRod ? notchClip : undefined,
          textShadow: palette.text === MENU_PALETTE.bone ? `1px 1px 0 ${MENU_PALETTE.outlineDark}` : undefined,
        }}>
        {children}
      </div>
    </div>
  );
}

/**
 * 5. GothicParchmentCard
 * Aged parchment card with jagged pixel edges, dark-purple border, high-contrast dark ink text,
 * and optional chunky brick-red wax seal.
 */
export function GothicParchmentCard({
  children,
  className = '',
  style,
  waxSealLabel,
  highlight = false,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  waxSealLabel?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`relative ${className}`}
      style={{
        ...gothicParchmentStyle({
          highlight,
          borderColor: MENU_PALETTE.parchmentDark,
          outerColor: MENU_PALETTE.outlineDark,
        }),
        ...style,
      }}>
      {/* Tiny corner jagged ink notches simulating aged cut parchment */}
      <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-[4px] h-[4px]" style={{backgroundColor: MENU_PALETTE.outlineDark}} />
      <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-[4px] h-[4px]" style={{backgroundColor: MENU_PALETTE.outlineDark}} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-[4px] h-[4px]" style={{backgroundColor: MENU_PALETTE.outlineDark}} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-[4px] h-[4px]" style={{backgroundColor: MENU_PALETTE.outlineDark}} />
      {/* Inner ink rule */}
      <div
        className="w-full h-full"
        style={{
          border: `1px solid ${MENU_PALETTE.inkSoft}`,
          padding: 0,
        }}>
        {children}
      </div>
      {waxSealLabel && (
        <div className="absolute -bottom-2.5 -right-2 z-10 pointer-events-none">
          <GothicWaxSeal label={waxSealLabel} size={32} />
        </div>
      )}
    </div>
  );
}

/**
 * 6. GothicWaxSeal
 * Chunky pixel brick-red stamped wax seal for Contracts, Boss warnings, price tags, SOLD/DEPLOY stamps.
 */
export function GothicWaxSeal({
  label,
  size = 30,
  tone = 'brick',
  className = '',
}: {
  label?: string;
  size?: number;
  tone?: 'brick' | 'gold' | 'green';
  className?: string;
}) {
  const c =
    tone === 'gold'
      ? {dark: MENU_PALETTE.goldDark, mid: MENU_PALETTE.goldMid, light: MENU_PALETTE.goldBright, ink: MENU_PALETTE.ink}
      : tone === 'green'
      ? {dark: '#1f5425', mid: '#32823b', light: MENU_PALETTE.greenBright, ink: MENU_PALETTE.bone}
      : {dark: MENU_PALETTE.brickDark, mid: MENU_PALETTE.brickMid, light: MENU_PALETTE.brickLight, ink: MENU_PALETTE.bone};

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center ${className}`}
      style={{width: size, height: size}}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="absolute inset-0">
        {/* Stepped octagonal pixel wax blob */}
        <rect x="4" y="0" width="8" height="2" fill={MENU_PALETTE.outlineDark} />
        <rect x="2" y="2" width="12" height="2" fill={MENU_PALETTE.outlineDark} />
        <rect x="0" y="4" width="16" height="8" fill={MENU_PALETTE.outlineDark} />
        <rect x="2" y="12" width="12" height="2" fill={MENU_PALETTE.outlineDark} />
        <rect x="4" y="14" width="8" height="2" fill={MENU_PALETTE.outlineDark} />
        {/* Wax body */}
        <rect x="4" y="1" width="8" height="14" fill={c.dark} />
        <rect x="2" y="3" width="12" height="10" fill={c.dark} />
        <rect x="1" y="5" width="14" height="6" fill={c.dark} />
        {/* Mid fill */}
        <rect x="4" y="2" width="8" height="11" fill={c.mid} />
        <rect x="2" y="4" width="12" height="8" fill={c.mid} />
        {/* Top-left stepped highlight */}
        <rect x="4" y="2" width="6" height="1" fill={c.light} />
        <rect x="3" y="3" width="3" height="1" fill={c.light} />
        <rect x="2" y="4" width="1" height="4" fill={c.light} />
        {/* Inner stamp ring */}
        <rect x="4" y="4" width="8" height="8" fill={c.dark} />
        <rect x="5" y="5" width="6" height="6" fill={c.mid} />
      </svg>
      <span
        className="relative z-10 leading-none text-center"
        style={{
          ...PIXEL_TEXT_STYLE,
          fontSize: label && label.length > 3 ? '5px' : '6px',
          color: c.ink,
          textShadow: tone === 'gold' ? undefined : `1px 1px 0 ${MENU_PALETTE.outlineDark}`,
        }}>
        {label ?? '✦'}
      </span>
    </div>
  );
}

/**
 * 7. GothicStoneButton
 * Chunky carved stone-slab button with dull-gold border, pixel corner rivets,
 * bright green pixel notch/pip when active/primary, and flat muted slate when disabled.
 */
export function GothicStoneButton({
  children,
  onClick,
  disabled = false,
  active = false,
  primary = false,
  danger = false,
  className = '',
  style,
  title,
  ariaLabel,
  type = 'button',
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  active?: boolean;
  primary?: boolean;
  danger?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  ariaLabel?: string;
  type?: 'button' | 'submit' | 'reset';
}) {
  const showGreen = (active || primary) && !disabled && !danger;
  const borderColor = disabled
    ? MENU_PALETTE.slateMid
    : danger
    ? MENU_PALETTE.brickLight
    : showGreen
    ? MENU_PALETTE.goldBright
    : MENU_PALETTE.goldMid;
  const innerBg = disabled
    ? MENU_PALETTE.slateDark
    : danger
    ? MENU_PALETTE.brickDark
    : active
    ? MENU_PALETTE.indigoMid
    : primary
    ? '#1f3624'
    : MENU_PALETTE.stoneMid;
  const textColor = disabled
    ? MENU_PALETTE.slateText
    : showGreen
    ? MENU_PALETTE.bone
    : danger
    ? MENU_PALETTE.bone
    : MENU_PALETTE.bone;

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={`relative inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed hover:brightness-110 active:translate-y-[1px] disabled:hover:brightness-100 ${className}`}
      style={{
        ...PIXEL_TEXT_STYLE,
        ...gothicSlabStyle({
          active: showGreen,
          borderColor,
          outerColor: MENU_PALETTE.outlineDark,
          innerBg,
          cracked: !disabled,
          borderPx: 2,
        }),
        color: textColor,
        textShadow: disabled ? undefined : `1px 1px 0 ${MENU_PALETTE.outlineDark}`,
        ...style,
      }}>
      {showGreen && <ActiveGreenCornerAccents />}
      {!showGreen && !disabled && (
        <CornerRivets
          size={2}
          offset={2}
          color={danger ? MENU_PALETTE.goldLight : MENU_PALETTE.boneDim}
        />
      )}
      {showGreen && (
        <span
          aria-hidden="true"
          className="w-[5px] h-[5px] shrink-0"
          style={{backgroundColor: MENU_PALETTE.greenBright}}
        />
      )}
      {children}
    </button>
  );
}

/**
 * Ornate stepped dull-gold pixel end cap for horizontal bars.
 */
function BarEndCap({side}: {side: 'left' | 'right'}) {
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
          <rect x="0" y="0" width="6" height="14" fill={MENU_PALETTE.outlineDark} />
          <rect x="2" y="1" width="4" height="12" fill={MENU_PALETTE.goldMid} />
          <rect x="1" y="3" width="2" height="8" fill={MENU_PALETTE.goldLight} />
          <rect x="3" y="2" width="2" height="10" fill={MENU_PALETTE.goldDark} />
          <rect x="2" y="6" width="2" height="2" fill={MENU_PALETTE.bone} />
        </>
      ) : (
        <>
          <rect x="0" y="0" width="6" height="14" fill={MENU_PALETTE.outlineDark} />
          <rect x="0" y="1" width="4" height="12" fill={MENU_PALETTE.goldMid} />
          <rect x="3" y="3" width="2" height="8" fill={MENU_PALETTE.goldDark} />
          <rect x="1" y="2" width="2" height="10" fill={MENU_PALETTE.goldLight} />
          <rect x="2" y="6" width="2" height="2" fill={MENU_PALETTE.bone} />
        </>
      )}
    </svg>
  );
}

/**
 * 8. GothicPixelBar
 * Chunky flat bar with ornate dull-gold pixel end-caps for HP, AP (5 blocks), Mana, and XP.
 */
export function GothicPixelBar({
  variant,
  value,
  max,
  label,
  height = 14,
  blocks = 5,
}: {
  variant: 'hp' | 'mana' | 'xp' | 'xp_ready' | 'ap';
  value: number;
  max: number;
  label?: string;
  height?: number;
  blocks?: number;
}) {
  if (variant === 'ap') {
    const filled = Math.max(0, Math.min(blocks, value));
    return (
      <div className="w-full flex items-center" title={label ?? `AP: ${value}`}>
        <BarEndCap side="left" />
        <div
          className="relative flex-1 min-w-0 flex items-stretch gap-[2px] px-[2px] py-[1px]"
          style={{height, backgroundColor: MENU_PALETTE.outlineDark}}>
          {Array.from({length: blocks}).map((_, i) => {
            const on = i < filled;
            return (
              <div
                key={i}
                className="flex-1 h-full"
                style={{
                  borderRadius: 0,
                  backgroundColor: on ? MENU_PALETTE.goldMid : MENU_PALETTE.apEmptyDark,
                  boxShadow: on
                    ? `inset 0 2px 0 0 ${MENU_PALETTE.goldLight}, inset 0 -2px 0 0 ${MENU_PALETTE.goldDark}`
                    : `inset 0 1px 0 0 ${MENU_PALETTE.apEmptyLight}`,
                }}
              />
            );
          })}
          {label && (
            <span
              className="absolute inset-0 flex items-center justify-center pointer-events-none leading-none"
              style={{
                ...PIXEL_TEXT_STYLE,
                fontSize: '6px',
                color: MENU_PALETTE.bone,
                textShadow: `1px 1px 0 ${MENU_PALETTE.outlineDark}, -1px 0 0 ${MENU_PALETTE.outlineDark}`,
              }}>
              {label}
            </span>
          )}
        </div>
        <BarEndCap side="right" />
      </div>
    );
  }

  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const tones =
    variant === 'hp'
      ? {dark: MENU_PALETTE.brickDark, mid: MENU_PALETTE.brickMid, light: MENU_PALETTE.brickLight}
      : variant === 'mana'
      ? {dark: MENU_PALETTE.blueDark, mid: MENU_PALETTE.blueMid, light: MENU_PALETTE.blueLight}
      : variant === 'xp_ready'
      ? {dark: '#225e28', mid: MENU_PALETTE.greenAccent, light: MENU_PALETTE.greenBright}
      : {dark: MENU_PALETTE.goldDark, mid: MENU_PALETTE.goldMid, light: MENU_PALETTE.goldBright};

  return (
    <div className="w-full flex items-center" title={label}>
      <BarEndCap side="left" />
      <div
        className="relative flex-1 min-w-0 overflow-hidden"
        style={{
          height,
          backgroundColor: MENU_PALETTE.apEmptyDark,
          borderTop: `2px solid ${MENU_PALETTE.outlineDark}`,
          borderBottom: `2px solid ${MENU_PALETTE.outlineDark}`,
          boxShadow: `inset 0 1px 0 0 ${tones.dark}`,
        }}>
        <div
          className="h-full"
          style={{
            width: `${pct}%`,
            backgroundColor: tones.mid,
            boxShadow: `inset 0 2px 0 0 ${tones.light}, inset 0 -2px 0 0 ${tones.dark}`,
          }}
        />
        {label && (
          <span
            className="absolute inset-0 flex items-center justify-center leading-none pointer-events-none truncate px-1"
            style={{
              ...PIXEL_TEXT_STYLE,
              fontSize: '6px',
              color: MENU_PALETTE.bone,
              textShadow: `1px 1px 0 ${MENU_PALETTE.outlineDark}, -1px 0 0 ${MENU_PALETTE.outlineDark}, 0 -1px 0 ${MENU_PALETTE.outlineDark}`,
            }}>
            {label}
          </span>
        )}
      </div>
      <BarEndCap side="right" />
    </div>
  );
}

/**
 * Crisp square carved stone sprite frame with image-rendering: pixelated.
 */
export function GothicSpriteFrame({
  assetKey,
  size = 48,
  active = false,
  dead = false,
  borderColor,
  innerBg,
  className = '',
}: {
  assetKey: string;
  size?: number;
  active?: boolean;
  dead?: boolean;
  borderColor?: string;
  innerBg?: string;
  className?: string;
}) {
  const src = ASSETS_MANIFEST[assetKey];
  return (
    <div
      className={`relative shrink-0 flex items-center justify-center overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: 0,
        backgroundColor: innerBg ?? MENU_PALETTE.indigoDeep,
        border: `2px solid ${
          borderColor ?? (active ? MENU_PALETTE.goldBright : MENU_PALETTE.goldMid)
        }`,
        boxShadow: `0 0 0 2px ${MENU_PALETTE.outlineDark}, inset 0 0 0 1px ${MENU_PALETTE.outlinePurple}`,
      }}>
      {src ? (
        <img
          src={src}
          alt={assetKey}
          className="w-[88%] h-[88%] object-contain"
          style={{
            imageRendering: 'pixelated',
            filter: dead ? 'grayscale(1) brightness(0.65)' : undefined,
          }}
        />
      ) : (
        <PixelIcon kind="shield" size={Math.max(14, Math.floor(size * 0.45))} />
      )}
    </div>
  );
}

/**
 * Small crisp bone & plaque badge for treasury / mission / difficulty readouts.
 */
export function GothicPlaque({
  label,
  value,
  tone = 'gold',
  className = '',
}: {
  label?: string;
  value: string | number;
  tone?: 'gold' | 'stone' | 'blue' | 'brick' | 'green';
  className?: string;
}) {
  const colors =
    tone === 'gold'
      ? {border: MENU_PALETTE.goldMid, bg: MENU_PALETTE.indigoDeep, val: MENU_PALETTE.goldBright}
      : tone === 'blue'
      ? {border: MENU_PALETTE.blueLight, bg: MENU_PALETTE.blueDark, val: MENU_PALETTE.bone}
      : tone === 'brick'
      ? {border: MENU_PALETTE.brickLight, bg: '#261116', val: MENU_PALETTE.bone}
      : tone === 'green'
      ? {border: MENU_PALETTE.greenAccent, bg: '#132616', val: MENU_PALETTE.greenBright}
      : {border: MENU_PALETTE.outlinePurple, bg: MENU_PALETTE.stoneMid, val: MENU_PALETTE.bone};

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap ${className}`}
      style={{
        ...PIXEL_TEXT_STYLE,
        ...gothicSlabStyle({
          borderColor: colors.border,
          innerBg: colors.bg,
          cracked: false,
          borderPx: 2,
        }),
        fontSize: '7px',
      }}>
      {label && (
        <span style={{color: MENU_PALETTE.boneDim}}>{label}</span>
      )}
      <span style={{color: colors.val}}>{value}</span>
    </div>
  );
}

/**
 * Decorative horizontal divider made of iron chain segments + centered skull ornament.
 */
export function GothicChainDivider({
  withSkull = true,
  className = '',
}: {
  withSkull?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none w-full flex items-center justify-center gap-2 ${className}`}>
      <div
        className="flex-1 h-[4px]"
        style={{
          backgroundColor: MENU_PALETTE.chainMid,
          borderTop: `1px solid ${MENU_PALETTE.chainLight}`,
          borderBottom: `2px solid ${MENU_PALETTE.outlineDark}`,
        }}
      />
      {withSkull && <PixelSkull size={10} />}
      <div
        className="flex-1 h-[4px]"
        style={{
          backgroundColor: MENU_PALETTE.chainMid,
          borderTop: `1px solid ${MENU_PALETTE.chainLight}`,
          borderBottom: `2px solid ${MENU_PALETTE.outlineDark}`,
        }}
      />
    </div>
  );
}

/**
 * Shell container wrapping Campaign Hub, Mustering, and Aftermath with the literal 160x90 night-city backdrop.
 */
export function GothicPageShell({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative flex-1 w-full min-h-0 overflow-hidden bg-[#110f17] ${className}`}
      style={{
        borderRadius: 0,
        backgroundImage: CRACKED_STONE_BG,
        color: MENU_PALETTE.bone,
      }}>
      {/* Fixed 160x90 chunky flat gothic city backdrop filling the viewport */}
      <ChunkyCityBackdrop className="absolute inset-0 w-full h-full z-0" />
      {/* Scrollable foreground content */}
      <div className="relative z-10 w-full h-full overflow-y-auto touch-auto p-2.5 sm:p-4">
        {children}
      </div>
    </div>
  );
}
