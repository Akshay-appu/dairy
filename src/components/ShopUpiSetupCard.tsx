import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  getUpiSettings,
  getUpiUiStrings,
  saveUpiSettings,
  subscribeUpiSettings,
  validateUpiId,
  type UpiSettings,
} from '../services/upiService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import type { VaaniLang } from '../vaani/types';

export interface ShopUpiSetupCardProps {
  variant?: 'card' | 'inline';
  langOverride?: VaaniLang;
  defaultPayeeName?: string;
  initialOpen?: boolean;
  onSaved?: (settings: UpiSettings) => void | Promise<void>;
}

export function ShopUpiSetupCard({
  variant = 'card',
  langOverride,
  defaultPayeeName = '',
  initialOpen = false,
  onSaved,
}: ShopUpiSetupCardProps) {
  const { vaaniLang } = useActiveLanguage();
  const activeLang: VaaniLang = langOverride ?? vaaniLang;
  const ui = getUpiUiStrings(activeLang);

  const [expanded, setExpanded] = useState(variant === 'card' || initialOpen);
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState(defaultPayeeName);
  const [defaultNote, setDefaultNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    let alive = true;
    const apply = (s: UpiSettings) => {
      if (!alive) return;
      setUpiId(s.upiId);
      setPayeeName(s.payeeName || defaultPayeeName);
      setDefaultNote(s.defaultNote);
    };
    void getUpiSettings().then(apply);
    const unsub = subscribeUpiSettings(apply);
    return () => {
      alive = false;
      unsub();
    };
  }, [defaultPayeeName]);

  const handleSave = async () => {
    setErrorMsg('');
    setSavedMsg('');
    const cleanUpi = upiId.trim();

    if (variant === 'inline' && !cleanUpi) {
      setErrorMsg(ui.requiredUpiError);
      return;
    }

    if (cleanUpi && !validateUpiId(cleanUpi)) {
      setErrorMsg(ui.invalidUpiError);
      return;
    }

    setSaving(true);
    try {
      const saved = await saveUpiSettings({
        upiId: cleanUpi,
        payeeName: payeeName.trim() || defaultPayeeName.trim(),
        defaultNote: defaultNote.trim(),
      });
      await onSaved?.(saved);
      setSavedMsg(cleanUpi ? ui.savedMsg : ui.clearedMsg);
      if (variant === 'inline' && cleanUpi) {
        setExpanded(false);
      }
    } finally {
      setSaving(false);
    }
  };

  if (variant === 'inline' && !expanded) {
    return (
      <TouchableOpacity
        onPress={() => {
          setErrorMsg('');
          setSavedMsg('');
          setExpanded(true);
        }}
        style={styles.inlineTriggerBtn}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={ui.setUpiTriggerBtn}
      >
        <Ionicons name="qr-code-outline" size={14} color={GREEN} />
        <Text style={styles.inlineTriggerText}>{ui.setUpiTriggerBtn}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={variant === 'card' ? styles.card : styles.inlineBox}>
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Ionicons name="flash-outline" size={variant === 'card' ? 20 : 16} color={GREEN} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={variant === 'card' ? styles.cardTitle : styles.inlineTitle} numberOfLines={1}>
              {ui.cardTitle}
            </Text>
            <View style={styles.zeroFeePill}>
              <Ionicons name="shield-checkmark-outline" size={11} color="#15803D" />
              <Text style={styles.zeroFeePillText}>{ui.zeroFeeBadge}</Text>
            </View>
          </View>
          {variant === 'card' && (
            <Text style={styles.cardSubtitle}>{ui.cardSubtitle}</Text>
          )}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{ui.upiIdLabel}</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="at-outline" size={16} color={MUTED} style={{ marginRight: 7 }} />
          <TextInput
            value={upiId}
            onChangeText={(v) => {
              setUpiId(v);
              if (errorMsg) setErrorMsg('');
              if (savedMsg) setSavedMsg('');
            }}
            placeholder={ui.upiIdPlaceholder}
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            style={styles.input}
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{ui.payeeNameLabel}</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="storefront-outline" size={16} color={MUTED} style={{ marginRight: 7 }} />
          <TextInput
            value={payeeName}
            onChangeText={(v) => {
              setPayeeName(v);
              if (savedMsg) setSavedMsg('');
            }}
            placeholder={ui.payeeNamePlaceholder}
            placeholderTextColor="#94A3B8"
            maxLength={60}
            style={styles.input}
          />
        </View>
      </View>

      {variant === 'card' && (
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{ui.defaultNoteLabel}</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="create-outline" size={16} color={MUTED} style={{ marginRight: 7 }} />
            <TextInput
              value={defaultNote}
              onChangeText={(v) => {
                setDefaultNote(v);
                if (savedMsg) setSavedMsg('');
              }}
              placeholder={ui.defaultNotePlaceholder}
              placeholderTextColor="#94A3B8"
              maxLength={50}
              style={styles.input}
            />
          </View>
        </View>
      )}

      {!!errorMsg && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={15} color={DANGER} />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {!!savedMsg && (
        <View style={styles.successBox}>
          <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} />
          <Text style={styles.successText}>{savedMsg}</Text>
        </View>
      )}

      <View style={styles.actionsRow}>
        {variant === 'inline' && (
          <TouchableOpacity
            onPress={() => {
              setErrorMsg('');
              setExpanded(false);
            }}
            disabled={saving}
            style={styles.cancelBtn}
          >
            <Text style={styles.cancelBtnText}>{ui.cancelBtn}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => void handleSave()}
          disabled={saving}
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
          )}
          <Text style={styles.saveBtnText}>{saving ? ui.savingBtn : ui.saveBtn}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    marginTop: 14,
    gap: 10,
  },
  inlineBox: {
    backgroundColor: '#F4FAF5',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    width: '100%',
    gap: 8,
    marginTop: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  inlineTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  cardSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
    lineHeight: 16,
  },
  zeroFeePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  zeroFeePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803D',
  },
  fieldGroup: {
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
  },
  input: {
    flex: 1,
    height: 40,
    fontSize: 14,
    color: INK,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: DANGER,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: GREEN,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  inlineTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineTriggerText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
});
