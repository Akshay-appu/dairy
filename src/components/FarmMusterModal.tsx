import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { subscribeDataChanged } from '../db/dataChangeBus';
import {
  deleteMusterEntry,
  getMusterSummaryByPerson,
  listMusterEntries,
  markMusterSettled,
  markPersonMusterSettled,
  saveMusterEntry,
  type FarmMusterEntry,
  type MusterEntryType,
  type PersonMusterSummary,
} from '../db/farmDiaryProRepo';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { buildUpiPayUri } from '../services/upiService';
import { DANGER, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  buildMusterSettlementWhatsAppText,
  parseVoiceMusterCommand,
} from '../vaani/farmDiaryProEngine';
import { getFarmDiaryProStrings } from '../vaani/farmDiaryProI18n';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLang } from '../vaani/types';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  speakText,
  startVoiceListening,
  stopAllVoiceActivity,
  stopVoiceListening,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';

const PRIMARY_GREEN = '#14532D';

export interface FarmMusterModalProps {
  visible: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  farmName?: string;
  onClose: () => void;
}

export function FarmMusterModal({
  visible,
  db,
  ownerId,
  workspaceId,
  farmName = 'BS Diary',
  onClose,
}: FarmMusterModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { vaaniLang } = useActiveLanguage();
  const ui = getFarmDiaryProStrings(vaaniLang);
  const isWide = width >= 768;

  const [entryType, setEntryType] = useState<MusterEntryType>('labour');
  const [entries, setEntries] = useState<FarmMusterEntry[]>([]);
  const [workerName, setWorkerName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');
  const [taskLabel, setTaskLabel] = useState('');
  const [unitsText, setUnitsText] = useState('1');
  const [rateText, setRateText] = useState('350');
  const [advanceText, setAdvanceText] = useState('');
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  const voiceTranscriptRef = useRef('');
  const voiceProcessedRef = useRef(false);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const reload = useCallback(async () => {
    if (!db) return;
    const rows = await listMusterEntries(db, ownerId, workspaceId, 200).catch(() => []);
    setEntries(rows);
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('farm_diary_pro');
      return;
    }
    let alive = true;
    if (db) {
      void listMusterEntries(db, ownerId, workspaceId, 200)
        .catch(() => [])
        .then((rows) => {
          if (alive) setEntries(rows);
        });
    }
    const unsub = subscribeDataChanged((scope) => {
      if (scope === 'activities' || scope === 'finance' || scope === 'backup' || scope === 'all') {
        void reload();
      }
    });
    const unregYield = registerVoiceOwnerYield('farm_diary_pro', () => {
      setListening(false);
      setVoiceInterim('');
    });
    return () => {
      alive = false;
      unsub();
      unregYield();
      stopAllVoiceActivity('farm_diary_pro');
    };
  }, [db, ownerId, reload, visible, workspaceId]);

  const peopleSummaries = useMemo(() => getMusterSummaryByPerson(entries), [entries]);
  const totalUnpaid = useMemo(
    () => peopleSummaries.reduce((s, p) => s + p.netPayable, 0),
    [peopleSummaries]
  );

  const previewUnits = Math.max(0, Number(unitsText) || 0);
  const previewRate = Math.max(0, Number(rateText) || 0);
  const previewAdvance = Math.max(0, Number(advanceText) || 0);
  const previewNet = Math.max(0, Math.round((previewUnits * previewRate - previewAdvance) * 100) / 100);

  const handleSelectVoiceLang = useCallback((next: VaaniLang) => {
    unlockWebAudio();
    if (listening) {
      stopVoiceListening('farm_diary_pro');
      setListening(false);
      setVoiceInterim('');
    }
    setVoiceLang(next);
  }, [listening, setVoiceLang]);

  const applySpokenMuster = useCallback((transcript: string) => {
    const parsed = parseVoiceMusterCommand(transcript, voiceLangRef.current);
    if (!parsed) {
      if (transcript.trim()) setWorkerName(transcript.trim());
      return;
    }
    setEntryType(parsed.entryType);
    setWorkerName(parsed.workerOrOwnerName);
    setUnitsText(String(parsed.units));
    setRateText(String(parsed.unitRate));
    setAdvanceText(parsed.advancePaid > 0 ? String(parsed.advancePaid) : '');
    setTaskLabel(parsed.taskLabel);
  }, []);

  const handleToggleVoice = async () => {
    unlockWebAudio();
    if (listening) {
      stopVoiceListening('farm_diary_pro');
      setListening(false);
      setVoiceInterim('');
      if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
        voiceProcessedRef.current = true;
        applySpokenMuster(voiceTranscriptRef.current);
      }
      return;
    }
    setErrorMsg('');
    voiceTranscriptRef.current = '';
    voiceProcessedRef.current = false;
    setVoiceInterim('');
    setListening(true);
    await startVoiceListening(
      voiceLangRef.current,
      (transcript, isFinal) => {
        voiceTranscriptRef.current = transcript;
        setVoiceInterim(transcript);
        setWorkerName(transcript);
        if (isFinal && !voiceProcessedRef.current) {
          voiceProcessedRef.current = true;
          setListening(false);
          setVoiceInterim('');
          applySpokenMuster(transcript);
        }
      },
      () => {
        setListening(false);
        setVoiceInterim('');
        if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
          voiceProcessedRef.current = true;
          applySpokenMuster(voiceTranscriptRef.current);
        }
      },
      (err) => {
        setListening(false);
        setVoiceInterim('');
        if (err) setErrorMsg(err);
      },
      { ownerId: 'farm_diary_pro' }
    );
  };

  const handleSave = async () => {
    if (!db) return;
    unlockWebAudio();
    const cleanName = workerName.trim();
    const units = Number(unitsText);
    const rate = Number(rateText);
    if (!cleanName || !Number.isFinite(units) || units <= 0 || !Number.isFinite(rate) || rate < 0) {
      setErrorMsg(ui.workerNameLabel);
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await saveMusterEntry(
        db,
        {
          entryType,
          workerOrOwnerName: cleanName,
          phone: phone.trim() || null,
          upiId: upiId.trim() || null,
          taskLabel: taskLabel.trim() || null,
          units,
          unitRate: rate,
          advancePaid: Math.max(0, Number(advanceText) || 0),
        },
        ownerId,
        workspaceId
      );
      setWorkerName('');
      setPhone('');
      setUpiId('');
      setTaskLabel('');
      setAdvanceText('');
      const targetLang = voiceLangRef.current;
      const savedToast = getFarmDiaryProStrings(targetLang).musterSavedToast;
      setToast(savedToast);
      speakText(
        formatTextForSpeech(savedToast, targetLang),
        targetLang,
        undefined,
        VAANI_RATE_NORMAL,
        'farm_diary_pro'
      );
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const handleShareSlip = async (person: PersonMusterSummary) => {
    unlockWebAudio();
    const upiUri =
      person.upiId && person.netPayable > 0
        ? buildUpiPayUri({
            upiId: person.upiId,
            payeeName: person.workerOrOwnerName,
            amount: person.netPayable,
            note: ui.slipTitle,
          })
        : null;
    const text = buildMusterSettlementWhatsAppText(person, farmName, upiUri, vaaniLang);
    if (person.phone) {
      const digits = person.phone.replace(/\D/g, '');
      const fullPhone = digits.length === 10 ? `91${digits}` : digits;
      const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(text)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      const can = await Linking.canOpenURL(waUrl).catch(() => false);
      if (can) {
        await Linking.openURL(waUrl);
        return;
      }
    }
    await shareTextMessage(ui.slipTitle, text);
  };

  const handleOpenUpiPay = async (person: PersonMusterSummary) => {
    if (!person.upiId || person.netPayable <= 0) return;
    const upiUri = buildUpiPayUri({
      upiId: person.upiId,
      payeeName: person.workerOrOwnerName,
      amount: person.netPayable,
      note: ui.slipTitle,
    });
    if (!upiUri) return;
    await Linking.openURL(upiUri).catch(() => {});
  };

  const handleClose = () => {
    stopAllVoiceActivity('farm_diary_pro');
    setListening(false);
    onClose();
  };

  const unitPresets = entryType === 'tractor' ? ['0.5', '1', '1.5', '2', '2.5', '3'] : ['0.5', '1', '2', '4', '6'];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="people-outline" size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {ui.musterModalTitle}
              </Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={2}>
              {ui.musterModalSubtitle}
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

        {!!toast && (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={16} color={PRIMARY_GREEN} />
            <Text style={styles.toastText}>{toast}</Text>
            <TouchableOpacity onPress={() => setToast('')} hitSlop={8}>
              <Ionicons name="close" size={16} color={PRIMARY_GREEN} />
            </TouchableOpacity>
          </View>
        )}

        {!!errorMsg && (
          <View style={[styles.toastBar, styles.errorBar]}>
            <Ionicons name="alert-circle" size={16} color={DANGER} />
            <Text style={[styles.toastText, { color: DANGER }]}>{errorMsg}</Text>
            <TouchableOpacity onPress={() => setErrorMsg('')} hitSlop={8}>
              <Ionicons name="close" size={16} color={DANGER} />
            </TouchableOpacity>
          </View>
        )}

        <ScrollView
          contentContainerStyle={[
            styles.scrollBody,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.container, isWide && styles.containerWide]}>
            {/* Summary Pill */}
            <View style={styles.summaryStrip}>
              <View>
                <Text style={styles.summaryLabel}>{ui.musterUnpaidLabel}</Text>
                <Text style={styles.summaryValue}>{formatINR(totalUnpaid)}</Text>
              </View>
              <View style={styles.summaryCountPill}>
                <Ionicons name="people" size={14} color={PRIMARY_GREEN} />
                <Text style={styles.summaryCountText}>
                  {peopleSummaries.filter((p) => p.netPayable > 0).length} {ui.musterWorkersLabel}
                </Text>
              </View>
            </View>

            <View style={[styles.gridWrap, isWide && styles.twoColGrid]}>
              {/* Left Column: Quick Add + Voice Muster */}
              <View style={[styles.card, isWide && styles.gridHalf]}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.segmentedRow}>
                    <TouchableOpacity
                      style={[styles.segBtn, entryType === 'labour' && styles.segBtnActive]}
                      onPress={() => {
                        setEntryType('labour');
                        if (rateText === '900') setRateText('350');
                      }}
                    >
                      <Ionicons
                        name="person-outline"
                        size={14}
                        color={entryType === 'labour' ? '#FFFFFF' : PRIMARY_GREEN}
                      />
                      <Text
                        style={[
                          styles.segBtnText,
                          entryType === 'labour' && styles.segBtnTextActive,
                        ]}
                      >
                        {ui.tabLabour}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.segBtn, entryType === 'tractor' && styles.segBtnActive]}
                      onPress={() => {
                        setEntryType('tractor');
                        if (rateText === '350') setRateText('900');
                      }}
                    >
                      <Ionicons
                        name="car-outline"
                        size={14}
                        color={entryType === 'tractor' ? '#FFFFFF' : PRIMARY_GREEN}
                      />
                      <Text
                        style={[
                          styles.segBtnText,
                          entryType === 'tractor' && styles.segBtnTextActive,
                        ]}
                      >
                        {ui.tabTractor}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.voiceBtn, listening && styles.voiceBtnActive]}
                    onPress={() => void handleToggleVoice()}
                    accessibilityRole="button"
                    accessibilityLabel={ui.speakAttendanceBtn}
                  >
                    <Ionicons
                      name={listening ? 'stop-circle' : 'mic'}
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.voiceBtnText}>
                      {listening ? ui.stopListeningBtn : ui.speakAttendanceBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                <VoiceLanguageBar
                  selectedLang={voiceLang}
                  onSelectLang={handleSelectVoiceLang}
                  accessibilityLabel="Select voice language for farm muster"
                />

                {listening && (
                  <View style={styles.listeningBox}>
                    <Ionicons name="radio-outline" size={14} color="#B91C1C" />
                    <Text style={styles.listeningText} numberOfLines={2}>
                      {voiceInterim || ui.speakAttendanceBtn}
                    </Text>
                    <View style={styles.listeningLocaleBadge}>
                      <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                    </View>
                  </View>
                )}

                <Text style={styles.fieldLabel}>{ui.workerNameLabel}</Text>
                <TextInput
                  style={[styles.input, listening && styles.inputListening]}
                  value={workerName}
                  onChangeText={setWorkerName}
                  placeholder={
                    entryType === 'tractor'
                      ? ui.tractorOwnerPlaceholder
                      : ui.workerNamePlaceholder
                  }
                  placeholderTextColor="#94A3B8"
                />

                <Text style={styles.fieldLabel}>{ui.taskLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={taskLabel}
                  onChangeText={setTaskLabel}
                  placeholder={
                    entryType === 'tractor'
                      ? ui.taskPlaceholderTractor
                      : ui.taskPlaceholderLabour
                  }
                  placeholderTextColor="#94A3B8"
                />

                <View style={styles.inlineRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>
                      {entryType === 'tractor' ? ui.hoursLabel : ui.daysLabel}
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={unitsText}
                      onChangeText={setUnitsText}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>{ui.rateLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={rateText}
                      onChangeText={setRateText}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>{ui.advanceLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={advanceText}
                      onChangeText={setAdvanceText}
                      placeholder="0"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                    />
                  </View>
                </View>

                <PortableHorizontalBar wrapOnDesktop>
                  {unitPresets.map((u) => (
                    <TouchableOpacity
                      key={u}
                      onPress={() => setUnitsText(u)}
                      style={[styles.presetChip, unitsText === u && styles.presetChipActive]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          unitsText === u && styles.presetChipTextActive,
                        ]}
                      >
                        {u}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </PortableHorizontalBar>

                <View style={styles.inlineRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>{ui.phoneLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                      placeholder="98XXXXXXXX"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>{ui.upiLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={upiId}
                      onChangeText={setUpiId}
                      autoCapitalize="none"
                      placeholder="name@upi"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>

                <View style={styles.netPreviewRow}>
                  <Text style={styles.fieldLabel}>{ui.netPayableLabel}</Text>
                  <Text style={styles.netPreviewValue}>{formatINR(previewNet)}</Text>
                </View>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleSave()}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>{ui.addMusterBtn}</Text>
                </TouchableOpacity>
              </View>

              {/* Right Column: Per-Person Ledger Cards + Recent Log */}
              <View style={[styles.card, isWide && styles.gridHalf]}>
                {peopleSummaries.length === 0 ? (
                  <Text style={styles.emptyText}>{ui.noMusterYet}</Text>
                ) : (
                  <View style={{ gap: 10 }}>
                    {peopleSummaries.map((person) => {
                      const isSettledAll = person.netPayable <= 0;
                      return (
                        <View key={person.key} style={styles.personCard}>
                          <View style={styles.cardHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                              <Ionicons
                                name={person.entryType === 'tractor' ? 'car-outline' : 'person-outline'}
                                size={16}
                                color={PRIMARY_GREEN}
                              />
                              <Text style={styles.personName} numberOfLines={1}>
                                {person.workerOrOwnerName}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.personNet,
                                isSettledAll && { color: PRIMARY_GREEN },
                              ]}
                            >
                              {isSettledAll ? ui.settledBadge : formatINR(person.netPayable)}
                            </Text>
                          </View>

                          <Text style={styles.personMeta}>
                            {person.totalUnits} × {formatINR(person.avgRate)} · {ui.grossLabel}{' '}
                            {formatINR(person.grossEarned)}
                            {person.totalAdvances > 0
                              ? ` · ${ui.advancesDeductedLabel} -${formatINR(person.totalAdvances)}`
                              : ''}
                          </Text>

                          <View style={styles.actionsWrap}>
                            {!isSettledAll && (
                              <TouchableOpacity
                                style={[styles.miniBtn, styles.miniBtnPrimary]}
                                onPress={() => {
                                  if (!db) return;
                                  unlockWebAudio();
                                  void markPersonMusterSettled(
                                    db,
                                    person.workerOrOwnerName,
                                    person.entryType,
                                    ownerId,
                                    workspaceId
                                  ).then(() => {
                                    setToast(ui.musterSettledToast);
                                    return reload();
                                  });
                                }}
                              >
                                <Ionicons name="checkmark-done" size={14} color="#FFFFFF" />
                                <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                                  {ui.markSettledBtn}
                                </Text>
                              </TouchableOpacity>
                            )}

                            <TouchableOpacity
                              style={styles.miniBtn}
                              onPress={() => void handleShareSlip(person)}
                            >
                              <Ionicons name="logo-whatsapp" size={14} color={PRIMARY_GREEN} />
                              <Text style={styles.miniBtnText}>{ui.whatsappSlipBtn}</Text>
                            </TouchableOpacity>

                            {!!person.upiId && !isSettledAll && (
                              <TouchableOpacity
                                style={styles.miniBtn}
                                onPress={() => void handleOpenUpiPay(person)}
                              >
                                <Ionicons name="card-outline" size={14} color={PRIMARY_GREEN} />
                                <Text style={styles.miniBtnText}>{ui.upiPayBtn}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })}

                    {/* Individual Recent Entries with quick delete/settle */}
                    {entries.slice(0, 8).map((item) => (
                      <View key={item.id} style={styles.entryRow}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.entryTitle} numberOfLines={1}>
                            {item.workerOrOwnerName} · {item.units} × {formatINR(item.unitRate)}
                          </Text>
                          <Text style={styles.entrySub} numberOfLines={1}>
                            {item.workDate}
                            {item.taskLabel ? ` · ${item.taskLabel}` : ''}
                            {item.advancePaid > 0
                              ? ` · ${ui.advancesDeductedLabel} ${formatINR(item.advancePaid)}`
                              : ''}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() =>
                            db &&
                            void markMusterSettled(
                              db,
                              item.id,
                              !item.settled,
                              ownerId,
                              workspaceId
                            ).then(reload)
                          }
                          hitSlop={6}
                        >
                          <Ionicons
                            name={item.settled ? 'checkmark-circle' : 'ellipse-outline'}
                            size={18}
                            color={item.settled ? PRIMARY_GREEN : MUTED}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() =>
                            db &&
                            void deleteMusterEntry(db, item.id, ownerId, workspaceId).then(reload)
                          }
                          hitSlop={6}
                        >
                          <Ionicons name="trash-outline" size={16} color={MUTED} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorBar: {
    backgroundColor: '#FEF2F2',
    borderBottomColor: '#FECACA',
  },
  toastText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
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
    maxWidth: 960,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 14,
  },
  summaryLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: MUTED,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#B45309',
  },
  summaryCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  summaryCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  gridWrap: {
    gap: 12,
  },
  twoColGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gridHalf: {
    flex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 14,
    gap: 9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F2',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  segBtnActive: {
    backgroundColor: PRIMARY_GREEN,
  },
  segBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  segBtnTextActive: {
    color: '#FFFFFF',
  },
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  voiceBtnActive: {
    backgroundColor: DANGER,
  },
  voiceBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: INK,
  },
  input: {
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#D1E2D5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: INK,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#F4FBF5',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  presetChipActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  netPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  netPreviewValue: {
    fontSize: 16,
    fontWeight: '900',
    color: PRIMARY_GREEN,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 11,
    paddingVertical: 11,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  emptyText: {
    fontSize: 12.5,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 18,
  },
  personCard: {
    backgroundColor: '#F8FBF8',
    borderWidth: 1,
    borderColor: '#D8E8DB',
    borderRadius: 12,
    padding: 11,
    gap: 6,
  },
  personName: {
    fontSize: 14,
    fontWeight: '900',
    color: INK,
    flex: 1,
  },
  personNet: {
    fontSize: 15,
    fontWeight: '900',
    color: '#B45309',
  },
  personMeta: {
    fontSize: 11.5,
    color: MUTED,
    fontWeight: '600',
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  miniBtnPrimary: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  miniBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  entryTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: INK,
  },
  entrySub: {
    fontSize: 11,
    color: MUTED,
  },
  listeningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  listeningLocaleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    flexShrink: 0,
  },
  listeningLocaleText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
  },
  inputListening: {
    borderColor: '#DC2626',
    borderWidth: 1.5,
  },
});
