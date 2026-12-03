import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

export interface BsVaaniLogoProps {
  size?: number;
  variant?: 'badge' | 'monochrome';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Reusable BS Vaani brand mark combining a sleek agricultural sprout leaf
 * with a crisp studio microphone badge in emerald green (#1B5E20 / #2E7D32),
 * pure white, and warm harvest gold (#FFD54F).
 */
export function BsVaaniLogo({
  size = 40,
  variant = 'badge',
  style,
  accessibilityLabel = 'BS Vaani Logo',
}: BsVaaniLogoProps) {
  const isMono = variant === 'monochrome';
  const radius = Math.round(size * 0.27);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={size} height={size} viewBox="0 0 128 128">
        <Defs>
          <LinearGradient id="bsvBgGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#2E7D32" />
            <Stop offset="0.55" stopColor="#1B5E20" />
            <Stop offset="1" stopColor="#134618" />
          </LinearGradient>
          <LinearGradient id="bsvLeafGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#81C784" />
            <Stop offset="1" stopColor="#43A047" />
          </LinearGradient>
          <LinearGradient id="bsvGoldGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFE082" />
            <Stop offset="1" stopColor="#FFB300" />
          </LinearGradient>
        </Defs>

        {!isMono && (
          <>
            {/* Rounded emerald emblem background */}
            <Rect x="2" y="2" width="124" height="124" rx="30" fill="url(#bsvBgGrad)" />
            {/* Subtle luminous inner rim */}
            <Rect
              x="7"
              y="7"
              width="114"
              height="114"
              rx="25"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="2"
            />
          </>
        )}

        {/* Warm acoustic sound waves flanking the studio mic */}
        <Path
          d="M 27 42 C 21 50 21 63 27 71"
          fill="none"
          stroke={isMono ? '#FFFFFF' : 'url(#bsvGoldGrad)'}
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity={isMono ? 0.9 : 0.92}
        />
        <Path
          d="M 101 42 C 107 50 107 63 101 71"
          fill="none"
          stroke={isMono ? '#FFFFFF' : 'url(#bsvGoldGrad)'}
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity={isMono ? 0.9 : 0.92}
        />

        {/* Sprout leaf curving gracefully from the right side of the microphone stem */}
        <Path
          d="M 66 84 C 69 68 85 57 104 59 C 101 77 88 89 67 88 Z"
          fill={isMono ? '#FFFFFF' : 'url(#bsvLeafGrad)'}
        />
        {!isMono && (
          <Path
            d="M 68 85 C 77 77 88 69 99 63"
            fill="none"
            stroke="#FFD54F"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}

        {/* Smaller counter-sprout bud on left base for balanced agricultural emblem */}
        <Path
          d="M 61 88 C 50 88 38 80 33 68 C 46 67 57 74 62 85 Z"
          fill={isMono ? '#FFFFFF' : '#66BB6A'}
          opacity={isMono ? 0.95 : 0.92}
        />

        {/* Studio Microphone Capsule */}
        <Rect
          x="48"
          y="22"
          width="32"
          height="50"
          rx="16"
          fill="#FFFFFF"
        />

        {/* Subtle microphone grille lines (emerald cutout on badge, transparent look via stroke) */}
        {!isMono && (
          <>
            <Line
              x1="56"
              y1="35"
              x2="72"
              y2="35"
              stroke="#1B5E20"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity={0.35}
            />
            <Line
              x1="54"
              y1="44"
              x2="74"
              y2="44"
              stroke="#1B5E20"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity={0.35}
            />
            <Line
              x1="56"
              y1="53"
              x2="72"
              y2="53"
              stroke="#1B5E20"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity={0.35}
            />
          </>
        )}

        {/* Studio Microphone Cradle / Yoke */}
        <Path
          d="M 38 56 C 38 72 49 82 64 82 C 79 82 90 72 90 56"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="6"
          strokeLinecap="round"
        />

        {/* Microphone Stem & Stand Base */}
        <Line
          x1="64"
          y1="82"
          x2="64"
          y2="100"
          stroke="#FFFFFF"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <Line
          x1="47"
          y1="101"
          x2="81"
          y2="101"
          stroke="#FFFFFF"
          strokeWidth="6.5"
          strokeLinecap="round"
        />

        {/* Warm gold accent dot at top of emblem */}
        {!isMono && <Circle cx="94" cy="28" r="4" fill="#FFD54F" />}
      </Svg>
    </View>
  );
}
