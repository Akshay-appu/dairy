import React, { useState } from 'react';
import {
  Image,
  ImageSourcePropType,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const BRAND_ICON_SOURCE: ImageSourcePropType = require('../../assets/icon.png');

export type BrandLogoSize = 'sm' | 'md' | 'lg' | number;

export interface BrandLogoProps {
  size?: BrandLogoSize;
  variant?: 'icon' | 'badge';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

function resolveNumericSize(size: BrandLogoSize): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
    return size;
  }
  switch (size) {
    case 'sm':
      return 32;
    case 'lg':
      return 56;
    case 'md':
    default:
      return 40;
  }
}

/**
 * Official BS Diary (BS Vaani) Book + Mic brand emblem.
 * Renders the crisp Book + Mic icon asset with rounded squircle clipping and subtle
 * emerald-gold ring border, with a pure vector @expo/vector-icons fallback so it
 * never renders blank on any platform.
 */
export function BrandLogo({
  size = 'md',
  variant = 'badge',
  style,
  accessibilityLabel = 'BS Diary — BS Vaani Logo',
}: BrandLogoProps) {
  const px = resolveNumericSize(size);
  const radius = Math.round(px * 0.26);
  const [imageFailed, setImageFailed] = useState(false);

  const ringWidth = variant === 'badge' ? (px >= 48 ? 2 : 1.5) : 0;
  const innerPx = Math.max(16, px - ringWidth * 2);

  return (
    <View
      style={[
        styles.frame,
        {
          width: px,
          height: px,
          borderRadius: radius,
          borderWidth: ringWidth,
          borderColor: variant === 'badge' ? '#D9A72A' : 'transparent',
          backgroundColor: '#14532D',
        },
        variant === 'badge' && styles.badgeShadow,
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {!imageFailed ? (
        <Image
          source={BRAND_ICON_SOURCE}
          style={{
            width: innerPx,
            height: innerPx,
            borderRadius: Math.max(4, radius - ringWidth),
          }}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View style={styles.vectorFallback}>
          <MaterialCommunityIcons
            name="book-open-variant"
            size={Math.round(innerPx * 0.62)}
            color="#FFFFFF"
            style={{ transform: [{ translateY: Math.round(innerPx * 0.1) }] }}
          />
          <View
            style={[
              styles.vectorMicBadge,
              {
                width: Math.round(innerPx * 0.44),
                height: Math.round(innerPx * 0.44),
                borderRadius: Math.round(innerPx * 0.22),
                top: Math.round(innerPx * 0.1),
              },
            ]}
          >
            <MaterialCommunityIcons
              name="microphone"
              size={Math.round(innerPx * 0.28)}
              color="#FACC15"
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeShadow: {
    shadowColor: '#0B2E1A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  vectorFallback: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#14532D',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  vectorMicBadge: {
    position: 'absolute',
    backgroundColor: '#0F3F22',
    borderWidth: 1,
    borderColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
