import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  getOrderedLanguages,
  getOrderedVoiceLocales,
  LANGUAGE_META_BY_CODE,
  LANGUAGE_META_BY_LOCALE,
  languageToVoiceLocale,
  type SupportedLanguageCode,
  type VoiceLocale,
} from '../services/regionLanguage';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';

function LanguageListModal({
  visible,
  title,
  subtitle,
  items,
  selectedCode,
  priorityLang,
  detectedStateName,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  items: SupportedLanguageCode[];
  selectedCode: SupportedLanguageCode;
  priorityLang: SupportedLanguageCode;
  detectedStateName: string | null;
  onSelect: (code: SupportedLanguageCode) => void;
  onClose: () => void;
}) {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {!!subtitle && <Text style={styles.sheetSubtitle}>{subtitle}</Text>}
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close language selector"
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color={MUTED} />
            </TouchableOpacity>
          </View>

          <View style={styles.list}>
            {items.map(code => {
              const meta = LANGUAGE_META_BY_CODE[code];
              const isSelected = code === selectedCode;
              const isLocalPriority = code === priorityLang && code !== 'en';
              return (
                <TouchableOpacity
                  key={code}
                  style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                  onPress={() => {
                    onSelect(code);
                    onClose();
                  }}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <View style={styles.optionLeft}>
                    <View style={styles.optionTitleRow}>
                      <Text
                        style={[
                          styles.optionNative,
                          isSelected && styles.optionNativeSelected,
                        ]}
                      >
                        {meta.nativeLabel}
                      </Text>
                      {code !== 'en' && (
                        <Text style={styles.optionEnglish}>({meta.englishName})</Text>
                      )}
                    </View>
                    <View style={styles.optionMetaRow}>
                      {isLocalPriority ? (
                        <View style={styles.localBadge}>
                          <Ionicons name="location" size={10} color={GREEN} />
                          <Text style={styles.localBadgeText} numberOfLines={1}>
                            {detectedStateName || meta.regionHint}
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.optionRegion}>{meta.regionHint}</Text>
                      )}
                    </View>
                  </View>

                  <View style={styles.optionRight}>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={20} color={GREEN} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={18} color="#CBD5E1" />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * Main App UI Language Dropdown (header pill or full-width settings field).
 * Orders languages with English first, followed immediately by the detected
 * regional state language pinned at the top.
 */
export function AppLanguageDropdown({
  language: propLanguage,
  onSelect: propOnSelect,
  variant = 'header',
  label,
}: {
  language?: Language;
  onSelect?: (next: Language) => void;
  variant?: 'header' | 'field';
  label?: string;
}) {
  const ctx = useActiveLanguage();
  const [open, setOpen] = useState(false);

  const currentLang: Language = propLanguage ?? ctx.language ?? 'en';
  const handleSelect = (code: SupportedLanguageCode) => {
    if (propOnSelect) {
      propOnSelect(code);
    } else {
      ctx.setLanguage(code);
    }
  };

  const ordered = ctx.orderedLanguages?.length
    ? ctx.orderedLanguages
    : getOrderedLanguages(ctx.priorityLang);
  const meta = LANGUAGE_META_BY_CODE[currentLang] ?? LANGUAGE_META_BY_CODE.en;

  return (
    <>
      {variant === 'header' ? (
        <TouchableOpacity
          style={styles.headerTrigger}
          onPress={() => setOpen(true)}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel={`Change app language, current is ${meta.nativeLabel}`}
        >
          <Ionicons name="language-outline" size={14} color={GREEN} />
          <Text style={styles.headerTriggerText} numberOfLines={1}>
            {meta.nativeLabel}
          </Text>
          <Ionicons name="chevron-down" size={13} color={GREEN} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.fieldTrigger}
          onPress={() => setOpen(true)}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel={`Select ${label || ctx.t.language}, current is ${meta.nativeLabel}`}
        >
          <View style={styles.fieldTriggerLeft}>
            <View style={styles.fieldIconBox}>
              <Ionicons name="language-outline" size={18} color={GREEN} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.fieldTriggerPrimary} numberOfLines={1}>
                {meta.nativeLabel}
                {currentLang !== 'en' ? ` (${meta.englishName})` : ''}
              </Text>
              <Text style={styles.fieldTriggerSub} numberOfLines={1}>
                {ctx.detectedStateName
                  ? `${ctx.detectedStateName} · ${LANGUAGE_META_BY_CODE[ctx.priorityLang].nativeLabel}`
                  : meta.regionHint}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-down" size={18} color={MUTED} />
        </TouchableOpacity>
      )}

      <LanguageListModal
        visible={open}
        title={label || ctx.t.language || 'App language'}
        subtitle="English + Regional Indian Languages"
        items={ordered}
        selectedCode={currentLang}
        priorityLang={ctx.priorityLang}
        detectedStateName={ctx.detectedStateName}
        onSelect={handleSelect}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/**
 * Compact 6-Language Voice Dictation Dropdown button (`EN ▾`, `ಕನ್ನಡ ▾`, `తెలుగు ▾`,
 * `தமிழ் ▾`, `മലയാളം ▾`, `हिन्दी ▾`) placed next to every textbox mic icon.
 * Independent of the main app UI language.
 */
export function VoiceLanguageDropdown({
  voiceLocale,
  onSelectLocale,
  dark = false,
  compact = false,
  accessibilityLabel,
}: {
  voiceLocale: VoiceLocale;
  onSelectLocale: (next: VoiceLocale) => void;
  dark?: boolean;
  compact?: boolean;
  accessibilityLabel: string;
}) {
  const ctx = useActiveLanguage();
  const [open, setOpen] = useState(false);

  const activeMeta = LANGUAGE_META_BY_LOCALE[voiceLocale] ?? LANGUAGE_META_BY_LOCALE['en-IN'];
  const orderedLocales = getOrderedVoiceLocales(ctx.priorityLang, { pinStateFirst: true });
  const orderedCodes: SupportedLanguageCode[] = orderedLocales.map(
    loc => LANGUAGE_META_BY_LOCALE[loc].code
  );

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.75}
        style={[
          compact ? styles.voicePillCompact : styles.voicePill,
          dark && styles.voicePillDark,
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      >
        <Text
          style={[
            compact ? styles.voicePillTextCompact : styles.voicePillText,
            dark && styles.voicePillTextDark,
          ]}
          numberOfLines={1}
        >
          {activeMeta.shortBadge} ▾
        </Text>
      </TouchableOpacity>

      <LanguageListModal
        visible={open}
        title={ctx.t.voiceLangSwitchLabel || 'Voice dictation language'}
        subtitle="Speak in any language — types directly in that script"
        items={orderedCodes}
        selectedCode={activeMeta.code}
        priorityLang={ctx.priorityLang}
        detectedStateName={ctx.detectedStateName}
        onSelect={code => onSelectLocale(languageToVoiceLocale(code))}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  headerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    flexShrink: 0,
  },
  headerTriggerText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: GREEN,
    maxWidth: 82,
  },
  fieldTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 8,
  },
  fieldTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  fieldIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldTriggerPrimary: {
    fontSize: 14,
    fontWeight: '700',
    color: INK,
  },
  fieldTriggerSub: {
    fontSize: 11.5,
    color: MUTED,
    marginTop: 1,
  },
  voicePill: {
    paddingHorizontal: 7,
    height: 26,
    borderRadius: 999,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voicePillCompact: {
    paddingHorizontal: 6,
    height: 23,
    borderRadius: 999,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#C8E6C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voicePillDark: {
    backgroundColor: '#1E3A28',
    borderColor: '#2E5C3E',
  },
  voicePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1B5E20',
  },
  voicePillTextCompact: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#1B5E20',
  },
  voicePillTextDark: {
    color: '#86EFAC',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 12px 32px rgba(0, 0, 0, 0.18)' }
      : {
          shadowColor: '#000',
          shadowOpacity: 0.18,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }),
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: INK,
  },
  sheetSubtitle: {
    fontSize: 11.5,
    color: MUTED,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: 7,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#E2EBE4',
  },
  optionRowSelected: {
    backgroundColor: '#EDF7EE',
    borderColor: GREEN,
  },
  optionLeft: {
    flex: 1,
    minWidth: 0,
  },
  optionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  optionNative: {
    fontSize: 14.5,
    fontWeight: '700',
    color: INK,
  },
  optionNativeSelected: {
    color: GREEN,
  },
  optionEnglish: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
  },
  optionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  optionRegion: {
    fontSize: 11,
    color: MUTED,
  },
  localBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  localBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: GREEN,
  },
  optionRight: {
    flexShrink: 0,
  },
});
