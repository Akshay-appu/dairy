import React, { useRef } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { shared } from '../styles/shared';
import { todayDateString } from '../utils/format';
import { VoiceTextInput } from './FormField';
import { useFormModalScroll } from './FormModal';

// Plain YYYY-MM-DD text entry instead of a native date-picker dependency —
// zero new packages, identical behavior on web/Android/iOS, and the format
// is validated before save (see isValidDateString in utils/format).
export function DateField({
  label, value, onChangeText, error, required, todayLabel, onFocus,
}: {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  error?: string;
  required?: boolean;
  todayLabel: string;
  onFocus?: () => void;
}) {
  const containerRef = useRef<View>(null);
  const modalScroll = useFormModalScroll();

  return (
    <View ref={containerRef} collapsable={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={shared.fieldLabel}>{label}{required ? ' *' : ''}</Text>
        <TouchableOpacity onPress={() => onChangeText(todayDateString())} hitSlop={6}>
          <Text style={shared.link}>{todayLabel}</Text>
        </TouchableOpacity>
      </View>
      <VoiceTextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="YYYY-MM-DD"
        containerStyle={[
          { backgroundColor: '#FFFFFF', borderColor: '#D5E2D8', borderRadius: 12, minHeight: 46 },
          !!error && shared.inputError,
        ]}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        onFocus={() => {
          onFocus?.();
          modalScroll?.scrollToNode(containerRef);
        }}
      />
      {!!error && <Text style={shared.fieldError}>{error}</Text>}
    </View>
  );
}
