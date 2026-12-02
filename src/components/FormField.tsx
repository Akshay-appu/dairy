import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardTypeOptions,
  Platform,
  ReturnKeyTypeOptions,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { shared } from '../styles/shared';
import {
  extractSpokenPhone,
  extractSpokenPrice,
  normalizeIndicDigits,
  sanitizeTypedPrice,
} from '../utils/billing';
import { useFormModalScroll } from './FormModal';
import { VoiceLanguageDropdown } from './LanguageDropdown';

function usePulseAnimation(active: boolean): Animated.Value {
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }

    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 550,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 550,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    anim.start();

    return () => {
      anim.stop();
      pulse.setValue(1);
    };
  }, [active, pulse]);

  return pulse;
}

export function VoiceMicButton({
  value,
  onChangeText,
  language,
  locale,
  maxLength,
  dark = false,
  compact = false,
  showLocalePill = true,
  onStatusChange,
}: {
  value: string;
  onChangeText: (next: string) => void;
  language?: string;
  locale?: string;
  maxLength?: number;
  dark?: boolean;
  compact?: boolean;
  showLocalePill?: boolean;
  onStatusChange?: (status: {
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }) => void;
}) {
  const { t } = useActiveLanguage();
  const voice = useVoiceInput({
    language,
    locale,
    value,
    onChangeText,
    maxLength,
    t,
  });
  const pulse = usePulseAnimation(voice.isListening);

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    onStatusChange?.({
      isListening: voice.isListening,
      listeningLabel: voice.listeningLabel,
      errorMessage: voice.errorMessage,
    });
  }, [onStatusChange, voice.errorMessage, voice.isListening, voice.listeningLabel]);

  return (
    <View style={styles.voiceControlsRow}>
      {showLocalePill && (
        <VoiceLanguageDropdown
          voiceLocale={voice.locale}
          onSelectLocale={next => {
            voice.setVoiceLocale(next);
          }}
          dark={dark}
          compact={compact}
          accessibilityLabel={`${t?.voiceLangSwitchLabel || 'Switch voice language'}: ${voice.languageBadge}`}
        />
      )}
      <TouchableOpacity
        onPress={() => void voice.toggleListening()}
        style={[
          compact ? styles.compactMicBtn : styles.inlineMicBtn,
          voice.isListening && {
            backgroundColor: dark ? '#4A1D1D' : '#FEE2E2',
            borderColor: dark ? '#F87171' : '#DC2626',
            borderWidth: 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={
          voice.isListening
            ? t?.voiceInputStop || 'Stop voice input'
            : `${t?.voiceInputStart || 'Start voice input'} (${voice.languageBadge})`
        }
        hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
      >
        <Animated.View
          style={{
            opacity: voice.isListening ? pulse : 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={voice.isListening ? 'mic' : 'mic-outline'}
            size={compact ? 17 : 19}
            color={
              voice.isListening
                ? dark
                  ? '#FCA5A5'
                  : '#DC2626'
                : dark
                  ? '#86EFAC'
                  : '#2E7D32'
            }
          />
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
}

export type VoiceNumericMode = 'decimal' | 'integer' | 'phone';

export function extractVoiceNumericValue(spoken: string, mode: VoiceNumericMode): string {
  if (mode === 'phone') {
    return extractSpokenPhone(spoken);
  }
  const extracted = extractSpokenPrice(spoken);
  if (!extracted) return '';
  if (mode === 'integer') {
    const num = Math.round(Number(extracted));
    return Number.isFinite(num) && num >= 0 ? String(num) : '';
  }
  return extracted;
}

export function VoiceTextInput({
  value,
  onChangeText,
  placeholder,
  placeholderTextColor = '#94a3b8',
  keyboardType,
  maxLength,
  multiline,
  numericMode,
  language,
  locale,
  dark = false,
  compact = true,
  enableVoice = true,
  secureTextEntry,
  autoCapitalize,
  autoCorrect,
  returnKeyType,
  onSubmitEditing,
  onFocus,
  onBlur,
  textAlignVertical,
  editable,
  leftAdornment,
  rightAdornment,
  onStatusChange,
  containerStyle,
  inputStyle,
}: {
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  placeholderTextColor?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  multiline?: boolean;
  numericMode?: VoiceNumericMode;
  language?: string;
  locale?: string;
  dark?: boolean;
  compact?: boolean;
  enableVoice?: boolean;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  textAlignVertical?: 'auto' | 'top' | 'bottom' | 'center';
  editable?: boolean;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  onStatusChange?: (status: {
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }) => void;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}) {
  const [isListening, setIsListening] = useState(false);

  const handleStatusChange = useCallback(
    (status: { isListening: boolean; listeningLabel: string; errorMessage: string | null }) => {
      setIsListening(status.isListening);
      onStatusChange?.(status);
    },
    [onStatusChange]
  );

  const handleTypedChange = (txt: string) => {
    if (numericMode === 'decimal') {
      onChangeText(sanitizeTypedPrice(txt));
    } else if (numericMode === 'integer') {
      onChangeText(sanitizeTypedPrice(txt).replace(/\./g, ''));
    } else if (numericMode === 'phone') {
      onChangeText(normalizeIndicDigits(txt).replace(/[^0-9+ -]/g, ''));
    } else {
      onChangeText(txt);
    }
  };

  const handleVoiceChange = (spoken: string) => {
    if (numericMode) {
      const parsed = extractVoiceNumericValue(spoken, numericMode);
      if (parsed) {
        const clamped =
          typeof maxLength === 'number' && maxLength > 0 ? parsed.slice(0, maxLength) : parsed;
        onChangeText(clamped);
      }
      return;
    }
    onChangeText(spoken);
  };

  const showVoice = Boolean(enableVoice && !secureTextEntry);

  return (
    <View
      style={[
        styles.voiceInputBox,
        dark && styles.voiceInputBoxDark,
        isListening && {
          borderColor: dark ? '#F87171' : '#DC2626',
          borderWidth: 1.5,
        },
        containerStyle,
      ]}
    >
      {leftAdornment}
      <TextInput
        value={value}
        onChangeText={handleTypedChange}
        placeholder={placeholder}
        placeholderTextColor={placeholderTextColor}
        keyboardType={
          keyboardType ??
          (numericMode === 'decimal'
            ? 'decimal-pad'
            : numericMode === 'integer'
              ? 'number-pad'
              : numericMode === 'phone'
                ? 'phone-pad'
                : undefined)
        }
        maxLength={maxLength}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        onFocus={onFocus}
        onBlur={onBlur}
        textAlignVertical={textAlignVertical ?? (multiline ? 'top' : 'center')}
        editable={editable}
        style={[styles.voiceInputText, dark && { color: '#EEF7F0' }, inputStyle]}
      />
      {rightAdornment}
      {showVoice && (
        <VoiceMicButton
          value={numericMode ? '' : value}
          onChangeText={handleVoiceChange}
          language={language}
          locale={locale}
          maxLength={maxLength}
          dark={dark}
          compact={compact}
          onStatusChange={handleStatusChange}
        />
      )}
    </View>
  );
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  maxLength,
  error,
  required,
  secureTextEntry,
  enableVoice = !secureTextEntry && keyboardType !== 'email-address',
  language: propLanguage,
  locale: propLocale,
  onFocus,
  dark = false,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  error?: string;
  required?: boolean;
  secureTextEntry?: boolean;
  enableVoice?: boolean;
  language?: string;
  locale?: string;
  onFocus?: () => void;
  dark?: boolean;
  autoFocus?: boolean;
}) {
  const containerRef = useRef<View>(null);
  const modalScroll = useFormModalScroll();
  const [isRevealed, setIsRevealed] = useState(false);
  const shouldMask = Boolean(secureTextEntry && !isRevealed);

  const numericMode: VoiceNumericMode | undefined =
    keyboardType === 'numeric' || keyboardType === 'decimal-pad'
      ? 'decimal'
      : keyboardType === 'number-pad'
        ? 'integer'
        : keyboardType === 'phone-pad'
          ? 'phone'
          : undefined;

  const { t } = useActiveLanguage();
  const voice = useVoiceInput({
    language: propLanguage,
    locale: propLocale,
    value: numericMode ? '' : value,
    onChangeText: spoken => {
      if (numericMode) {
        const parsed = extractVoiceNumericValue(spoken, numericMode);
        if (parsed) {
          const clamped =
            typeof maxLength === 'number' && maxLength > 0 ? parsed.slice(0, maxLength) : parsed;
          onChangeText(clamped);
        }
        return;
      }
      onChangeText(spoken);
    },
    maxLength,
    t,
  });
  const pulse = usePulseAnimation(voice.isListening);

  const showVoice = Boolean(enableVoice);
  const rightPadding = (secureTextEntry ? 46 : 0) + (showVoice ? 112 : 0);

  return (
    <View ref={containerRef} collapsable={false}>
      <Text style={[shared.fieldLabel, dark && { color: '#C8E6C9' }]}>
        {label}
        {required ? ' *' : ''}
      </Text>
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          value={value}
          onChangeText={next => {
            if (voice.errorMessage) voice.clearError();
            onChangeText(next);
          }}
          placeholder={placeholder}
          placeholderTextColor={dark ? '#7E9C87' : undefined}
          style={[
            shared.input,
            dark && {
              backgroundColor: '#16281E',
              borderColor: '#2E4C3A',
              color: '#EEF7F0',
            },
            multiline && shared.notesInput,
            voice.isListening && {
              borderColor: dark ? '#F87171' : '#DC2626',
              borderWidth: 1.5,
            },
            !!error && shared.inputError,
            rightPadding > 0 && { paddingRight: rightPadding },
          ]}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          keyboardType={keyboardType}
          maxLength={maxLength}
          secureTextEntry={shouldMask}
          autoFocus={autoFocus}
          autoCapitalize={secureTextEntry ? 'none' : undefined}
          autoCorrect={secureTextEntry ? false : undefined}
          onFocus={() => {
            onFocus?.();
            modalScroll?.scrollToNode(containerRef);
          }}
        />
        {showVoice && (
          <View
            style={[
              styles.fieldVoiceGroup,
              { right: secureTextEntry ? 46 : 6 },
            ]}
          >
            <VoiceLanguageDropdown
              voiceLocale={voice.locale}
              onSelectLocale={next => {
                voice.setVoiceLocale(next);
              }}
              dark={dark}
              compact
              accessibilityLabel={`${t?.voiceLangSwitchLabel || 'Switch voice language'}: ${voice.languageBadge}`}
            />
            <TouchableOpacity
              onPress={() => void voice.toggleListening()}
              style={[
                styles.fieldMicBtn,
                {
                  backgroundColor: voice.isListening
                    ? dark
                      ? '#4A1D1D'
                      : '#FEE2E2'
                    : 'transparent',
                  borderColor: voice.isListening
                    ? dark
                      ? '#F87171'
                      : '#DC2626'
                    : 'transparent',
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                voice.isListening
                  ? t?.voiceInputStop || 'Stop voice input'
                  : `${t?.voiceInputStart || 'Start voice input'} (${voice.languageBadge})`
              }
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
            >
              <Animated.View
                style={{
                  width: 24,
                  height: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: voice.isListening ? pulse : 1,
                }}
              >
                <Ionicons
                  name={voice.isListening ? 'mic' : 'mic-outline'}
                  size={20}
                  color={
                    voice.isListening
                      ? dark
                        ? '#FCA5A5'
                        : '#DC2626'
                      : dark
                        ? '#86EFAC'
                        : '#2E7D32'
                  }
                />
              </Animated.View>
            </TouchableOpacity>
          </View>
        )}
        {secureTextEntry && (
          <TouchableOpacity
            onPress={() => setIsRevealed(v => !v)}
            style={styles.passwordToggleBtn}
            accessibilityRole="button"
            accessibilityLabel={isRevealed ? 'Hide password' : 'Show password'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name={isRevealed ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color="#66756B"
              />
            </View>
          </TouchableOpacity>
        )}
      </View>

      {voice.isListening && (
        <TouchableOpacity
          onPress={voice.stopListening}
          activeOpacity={0.75}
          style={[
            styles.listeningBanner,
            dark && {
              backgroundColor: '#3B1818',
              borderColor: '#7F1D1D',
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t?.voiceInputStop || 'Stop voice input'}
        >
          <Animated.View
            style={[
              styles.listeningDot,
              {
                opacity: pulse,
                backgroundColor: dark ? '#FCA5A5' : '#DC2626',
              },
            ]}
          />
          <Text
            style={[
              styles.listeningText,
              dark && { color: '#FECACA' },
            ]}
            numberOfLines={2}
          >
            {voice.listeningLabel}
          </Text>
        </TouchableOpacity>
      )}

      {!voice.isListening && !!voice.errorMessage && (
        <View
          style={[
            styles.voiceErrorBanner,
            dark && {
              backgroundColor: '#3A2812',
              borderColor: '#78350F',
            },
          ]}
        >
          <Ionicons
            name="information-circle-outline"
            size={15}
            color={dark ? '#FCD34D' : '#B45309'}
            style={{ marginTop: 1 }}
          />
          <Text
            style={[
              styles.voiceErrorText,
              dark && { color: '#FDE68A' },
            ]}
          >
            {voice.errorMessage}
          </Text>
        </View>
      )}

      {!!error && <Text style={shared.fieldError}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  voiceInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingLeft: 10,
    paddingRight: 4,
    minHeight: 42,
    gap: 4,
  },
  voiceInputBoxDark: {
    backgroundColor: '#16281E',
    borderColor: '#2E4C3A',
  },
  voiceInputText: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: '#0f172a',
    paddingVertical: 8,
  },
  voiceControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  fieldVoiceGroup: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  localePill: {
    paddingHorizontal: 7,
    height: 26,
    borderRadius: 999,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  localePillCompact: {
    paddingHorizontal: 6,
    height: 23,
    borderRadius: 999,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  localePillDark: {
    backgroundColor: '#1E3A28',
    borderColor: '#2E5C3E',
  },
  localePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1B5E20',
  },
  localePillTextCompact: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#1B5E20',
  },
  localePillTextDark: {
    color: '#86EFAC',
  },
  fieldMicBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
  },
  inlineMicBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactMicBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passwordToggleBtn: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    width: 32,
  },
  listeningBanner: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  listeningDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  voiceErrorBanner: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  voiceErrorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: '#92400E',
  },
});
