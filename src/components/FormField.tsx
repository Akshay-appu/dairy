import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardTypeOptions,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { shared } from '../styles/shared';
import { useFormModalScroll } from './FormModal';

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
  onStatusChange,
}: {
  value: string;
  onChangeText: (next: string) => void;
  language?: string;
  locale?: string;
  maxLength?: number;
  dark?: boolean;
  compact?: boolean;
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
          : t?.voiceInputStart || 'Start voice input'
      }
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Animated.View
        style={{
          opacity: voice.isListening ? pulse : 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons
          name={voice.isListening ? 'stop-circle' : 'mic-outline'}
          size={compact ? 18 : 20}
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
  enableVoice = !secureTextEntry &&
    keyboardType !== 'numeric' &&
    keyboardType !== 'decimal-pad' &&
    keyboardType !== 'number-pad' &&
    keyboardType !== 'email-address',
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

  const { t } = useActiveLanguage();
  const voice = useVoiceInput({
    language: propLanguage,
    locale: propLocale,
    value,
    onChangeText,
    maxLength,
    t,
  });
  const pulse = usePulseAnimation(voice.isListening);

  const showVoice = Boolean(enableVoice);
  const rightPadding = (secureTextEntry ? 46 : 0) + (showVoice ? 46 : 0);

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
          <TouchableOpacity
            onPress={() => void voice.toggleListening()}
            style={[
              styles.fieldMicBtn,
              {
                right: secureTextEntry ? 46 : 8,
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
                : t?.voiceInputStart || 'Start voice input'
            }
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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
              {voice.isListening ? (
                <Ionicons
                  name="stop-circle"
                  size={22}
                  color={dark ? '#FCA5A5' : '#DC2626'}
                />
              ) : (
                <Ionicons
                  name="mic-outline"
                  size={20}
                  color={dark ? '#86EFAC' : '#2E7D32'}
                />
              )}
            </Animated.View>
          </TouchableOpacity>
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
  fieldMicBtn: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    justifyContent: 'center',
    alignItems: 'center',
    width: 34,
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
    width: 30,
    height: 30,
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
