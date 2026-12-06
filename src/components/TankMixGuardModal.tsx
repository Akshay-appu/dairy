import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { DANGER, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  ALL_TANK_CHEMICAL_IDS,
  checkTankMixCompatibility,
  type LiveSprayWindowVerdict,
} from '../vaani/farmDiaryProEngine';
import {
  getFarmDiaryProStrings,
  type TankChemicalId,
} from '../vaani/farmDiaryProI18n';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import {
  registerVoiceOwnerYield,
  speakText,
  stopAllVoiceActivity,
  stopSpeaking,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#14532D';

export interface TankMixGuardModalProps {
  visible: boolean;
  sprayWindow: LiveSprayWindowVerdict | null;
  onClose: () => void;
}

export function TankMixGuardModal({
  visible,
  sprayWindow,
  onClose,
}: TankMixGuardModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { vaaniLang } = useActiveLanguage();
  const ui = getFarmDiaryProStrings(vaaniLang);
  const isWide = width >= 768;

  const [selected, setSelected] = useState<TankChemicalId[]>([]);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('farm_diary_pro');
      return;
    }
    const unreg = registerVoiceOwnerYield('farm_diary_pro', () => {
      setSpeaking(false);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('farm_diary_pro');
    };
  }, [visible]);

  const toggleChem = (id: TankChemicalId) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const result = useMemo(() => {
    if (selected.length < 2) return null;
    return checkTankMixCompatibility(selected, vaaniLang, sprayWindow?.tempC);
  }, [selected, sprayWindow?.tempC, vaaniLang]);

  const handleSpeakAdvice = () => {
    unlockWebAudio();
    if (speaking) {
      stopSpeaking('farm_diary_pro');
      setSpeaking(false);
      return;
    }
    const textToSpeak = result
      ? result.spokenAdvice
      : sprayWindow
        ? sprayWindow.spokenVerdict
        : ui.selectAtLeastTwo;
    setSpeaking(true);
    speakText(
      formatTextForSpeech(textToSpeak, vaaniLang),
      vaaniLang,
      () => setSpeaking(false),
      VAANI_RATE_NORMAL,
      'farm_diary_pro'
    );
  };

  const handleClose = () => {
    stopAllVoiceActivity('farm_diary_pro');
    setSpeaking(false);
    onClose();
  };

  const verdictStyle =
    result?.verdict === 'DO_NOT_MIX'
      ? { bg: '#FEF2F2', border: '#FECACA', fg: DANGER, icon: 'close-circle' as const }
      : result?.verdict === 'CAUTION'
        ? { bg: '#FFFBEB', border: '#FDE68A', fg: '#B45309', icon: 'warning' as const }
        : { bg: '#F0FDF4', border: '#BBF7D0', fg: PRIMARY_GREEN, icon: 'checkmark-circle' as const };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="flask-outline" size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {ui.tankMixModalTitle}
              </Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={2}>
              {ui.tankMixSubtitle}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={ui.closeBtn}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollBody,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
        >
          <View style={[styles.container, isWide && styles.containerWide]}>
            {/* Live Spray-Wind Weather Banner */}
            {sprayWindow && (
              <View
                style={[
                  styles.weatherStrip,
                  sprayWindow.level === 'RED'
                    ? styles.weatherRed
                    : sprayWindow.level === 'AMBER'
                      ? styles.weatherAmber
                      : styles.weatherGreen,
                ]}
              >
                <Ionicons
                  name={
                    sprayWindow.level === 'RED'
                      ? 'alert-circle'
                      : sprayWindow.level === 'AMBER'
                        ? 'warning'
                        : 'checkmark-circle'
                  }
                  size={18}
                  color={
                    sprayWindow.level === 'RED'
                      ? DANGER
                      : sprayWindow.level === 'AMBER'
                        ? '#B45309'
                        : PRIMARY_GREEN
                  }
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.weatherLabel}>
                    {sprayWindow.label} · {sprayWindow.locationLabel}
                  </Text>
                  <Text style={styles.weatherMeta}>
                    {ui.windLabel}: {sprayWindow.windKmh} km/h · {ui.tempLabel}: {sprayWindow.tempC}°C ·{' '}
                    {ui.rain6hLabel}: {sprayWindow.rainProbNext6h}%
                  </Text>
                </View>
              </View>
            )}

            {/* Chemical Selector Grid */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>
                  {ui.tankMixModalTitle} ({selected.length})
                </Text>
                {selected.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSelected([])}
                    style={styles.clearBtn}
                    accessibilityRole="button"
                    accessibilityLabel={ui.clearSelectionBtn}
                  >
                    <Ionicons name="refresh-outline" size={14} color={MUTED} />
                    <Text style={styles.clearBtnText}>{ui.clearSelectionBtn}</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.chemGrid}>
                {ALL_TANK_CHEMICAL_IDS.map((id) => {
                  const active = selected.includes(id);
                  return (
                    <TouchableOpacity
                      key={id}
                      onPress={() => toggleChem(id)}
                      style={[styles.chemChip, active && styles.chemChipActive]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                    >
                      <Ionicons
                        name={active ? 'checkmark-circle' : 'flask-outline'}
                        size={15}
                        color={active ? '#FFFFFF' : PRIMARY_GREEN}
                      />
                      <Text style={[styles.chemChipText, active && styles.chemChipTextActive]}>
                        {ui.chemLabels[id]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Compatibility Verdict Card */}
            {!result ? (
              <View style={styles.promptBox}>
                <Ionicons name="information-circle-outline" size={18} color={PRIMARY_GREEN} />
                <Text style={styles.promptText}>{ui.selectAtLeastTwo}</Text>
              </View>
            ) : (
              <View
                style={[
                  styles.verdictCard,
                  { backgroundColor: verdictStyle.bg, borderColor: verdictStyle.border },
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                    <Ionicons name={verdictStyle.icon} size={22} color={verdictStyle.fg} />
                    <Text style={[styles.verdictTitle, { color: verdictStyle.fg }]}>
                      {result.verdictLabel}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleSpeakAdvice}
                    style={[styles.speakBtn, speaking && styles.speakBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={ui.speakAdviceBtn}
                  >
                    <Ionicons
                      name={speaking ? 'stop-circle' : 'volume-high'}
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.speakBtnText}>
                      {speaking ? ui.stopAudioBtn : ui.speakAdviceBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                {result.warnings.length === 0 ? (
                  <Text style={styles.verdictBody}>{ui.verdictSafeDesc}</Text>
                ) : (
                  <View style={{ gap: 6 }}>
                    {result.warnings.map((w, idx) => (
                      <View key={idx} style={styles.warningRow}>
                        <Ionicons name="alert-circle-outline" size={15} color={verdictStyle.fg} />
                        <Text style={[styles.verdictBody, { flex: 1 }]}>{w}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* Exact WALES Tank-Mixing Order */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Ionicons name="list-outline" size={17} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{ui.walesHeading}</Text>
                </View>
              </View>
              <View style={{ gap: 7 }}>
                {ui.walesSteps.map((step, idx) => (
                  <View key={idx} style={styles.walesRow}>
                    <Ionicons name="water-outline" size={14} color={PRIMARY_GREEN} />
                    <Text style={styles.walesText}>{step}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F7F5',
  },
  header: {
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    flex: 1,
  },
  headerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 3,
    lineHeight: 16,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    padding: 14,
  },
  container: {
    width: '100%',
    gap: 12,
    alignSelf: 'center',
  },
  containerWide: {
    maxWidth: 860,
  },
  weatherStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  weatherGreen: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  weatherAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  weatherRed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  weatherLabel: {
    fontSize: 13,
    fontWeight: '900',
    color: INK,
  },
  weatherMeta: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 14,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: INK,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  clearBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MUTED,
  },
  chemGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  chemChipActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  chemChipText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  chemChipTextActive: {
    color: '#FFFFFF',
  },
  promptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E7D9',
    borderRadius: 12,
    padding: 12,
  },
  promptText: {
    flex: 1,
    fontSize: 12.5,
    color: MUTED,
    fontWeight: '700',
  },
  verdictCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  verdictTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  verdictBody: {
    fontSize: 13,
    color: INK,
    lineHeight: 19,
    fontWeight: '600',
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  speakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  speakBtnActive: {
    backgroundColor: DANGER,
  },
  speakBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  walesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  walesText: {
    flex: 1,
    fontSize: 12.5,
    color: INK,
    lineHeight: 18,
  },
});
