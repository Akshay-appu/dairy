import React, { useCallback, useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GREEN, INK, LIGHT_GREEN } from '../theme';
import type { VaaniLang } from '../vaani/types';
import { PortableHorizontalBar } from './PortableHorizontalBar';

export interface VoiceLangOption {
  lang: VaaniLang;
  label: string;
  shortBadge: string;
}

export const VOICE_LANG_OPTIONS: readonly VoiceLangOption[] = [
  { lang: 'en-IN', label: 'English', shortBadge: 'EN' },
  { lang: 'kn-IN', label: 'ಕನ್ನಡ', shortBadge: 'ಕನ್ನಡ' },
  { lang: 'kn-en', label: 'English + ಕನ್ನಡ', shortBadge: 'KN+EN' },
  { lang: 'te-IN', label: 'తెలుగు', shortBadge: 'తెలుగు' },
  { lang: 'ta-IN', label: 'தமிழ்', shortBadge: 'தமிழ்' },
  { lang: 'ml-IN', label: 'മലയാളം', shortBadge: 'മലയാളം' },
  { lang: 'hi-IN', label: 'हिन्दी', shortBadge: 'हिन्दी' },
] as const;

export function getVoiceLangLabel(lang: VaaniLang): string {
  return VOICE_LANG_OPTIONS.find((opt) => opt.lang === lang)?.label ?? 'English';
}

/**
 * Tracks a local 7-language voice override initialized from the global app language.
 * Automatically resets to the new global language whenever the user switches app language,
 * with zero effects and zero cascading renders.
 */
export function useSyncedVoiceLang(
  globalLang: VaaniLang
): [VaaniLang, (next: VaaniLang) => void] {
  const [override, setOverride] = useState<{
    base: VaaniLang;
    selected: VaaniLang;
  } | null>(null);
  const effectiveLang =
    override && override.base === globalLang ? override.selected : globalLang;
  const setVoiceLang = useCallback(
    (next: VaaniLang) => {
      setOverride({ base: globalLang, selected: next });
    },
    [globalLang]
  );
  return [effectiveLang, setVoiceLang];
}

export function mergeDictatedText(
  baseText: string,
  transcript: string,
  separator: 'space' | 'comma' = 'space'
): string {
  const spoken = transcript.trim();
  const base = baseText.trimEnd();
  if (!spoken) return baseText;
  if (!base.trim()) return spoken;
  if (separator === 'comma' && !/[,;\n]$/.test(base)) {
    return `${base}, ${spoken}`;
  }
  return `${base} ${spoken}`;
}

export interface VoiceLanguageBarProps {
  selectedLang: VaaniLang;
  onSelectLang: (lang: VaaniLang) => void;
  variant?: 'light' | 'dark';
  compact?: boolean;
  wrapOnDesktop?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function VoiceLanguageBar({
  selectedLang,
  onSelectLang,
  variant = 'light',
  compact = true,
  wrapOnDesktop = false,
  style,
  accessibilityLabel = 'Select voice language',
}: VoiceLanguageBarProps) {
  const isDark = variant === 'dark';

  return (
    <View style={[styles.wrap, style]}>
      <PortableHorizontalBar
        wrapOnDesktop={wrapOnDesktop}
        contentContainerStyle={styles.rowContent}
        accessibilityLabel={accessibilityLabel}
      >
        <View style={[styles.iconBadge, isDark && styles.iconBadgeDark]}>
          <Ionicons
            name="language-outline"
            size={compact ? 12 : 13}
            color={isDark ? '#DCFCE7' : GREEN}
          />
        </View>
        {VOICE_LANG_OPTIONS.map((opt) => {
          const active = selectedLang === opt.lang;
          return (
            <TouchableOpacity
              key={opt.lang}
              onPress={() => onSelectLang(opt.lang)}
              activeOpacity={0.8}
              style={[
                styles.chip,
                compact && styles.chipCompact,
                isDark && styles.chipDark,
                active && (isDark ? styles.chipDarkActive : styles.chipActive),
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Voice language ${opt.label}`}
            >
              <Text
                style={[
                  styles.chipText,
                  compact && styles.chipTextCompact,
                  isDark && styles.chipTextDark,
                  active && (isDark ? styles.chipTextDarkActive : styles.chipTextActive),
                ]}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </PortableHorizontalBar>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minWidth: 0,
  },
  rowContent: {
    alignItems: 'center',
    gap: 5,
    paddingVertical: 1,
  },
  iconBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconBadgeDark: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F3F8F4',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    flexShrink: 0,
  },
  chipCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  chipDark: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  chipDarkActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: INK,
  },
  chipTextCompact: {
    fontSize: 11,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  chipTextDark: {
    color: '#ECFDF5',
  },
  chipTextDarkActive: {
    color: GREEN,
    fontWeight: '800',
  },
});
