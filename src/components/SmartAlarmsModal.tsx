import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';
import { subscribeDataChanged } from '../db/dataChangeBus';
import {
  listSmartAlarms,
  normalizeHhmm,
  type SmartAlarmRecord,
  type SmartAlarmRoleScope,
} from '../db/smartAlarmsRepo';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  ALARM_RINGTONE_IDS,
  ALARM_RINGTONE_PROFILES,
  DEFAULT_ALARM_RINGTONE_ID,
  getAlarmRingtoneUiStrings,
  loadDefaultAlarmRingtone,
  playAlarmRingtonePreview,
  saveDefaultAlarmRingtone,
  stopAlarmRingtonePreview,
  type AlarmRingtoneId,
} from '../services/alarmRingtoneService';
import {
  activateRolePresetPack,
  buildDynamicAlarmSuggestions,
  deleteAndCancelSmartAlarm,
  parseVoiceAlarmCommand,
  saveAndScheduleSmartAlarm,
  toggleAndSyncSmartAlarm,
  updateAlarmRingtoneAndReschedule,
  vaaniRoleToAlarmRole,
  type DynamicSuggestedAlarm,
} from '../services/smartAlarmsService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { getDailyPulseUiStrings } from '../vaani/dailyPulseI18n';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLang, VaaniRole } from '../vaani/types';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  speakText,
  startVoiceListening,
  stopAllVoiceActivity,
  stopSpeaking,
  stopVoiceListening,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';

const PRIMARY_GREEN = '#1B5E20';
const ROLE_FILTERS: SmartAlarmRoleScope[] = [
  'wholesaler',
  'retailer',
  'farmer',
  'marketer',
  'customer',
  'all',
];

export interface SmartAlarmsModalProps {
  visible: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  activeVaaniRole: VaaniRole;
  onClose: () => void;
}

export function SmartAlarmsModal({
  visible,
  db,
  ownerId,
  workspaceId,
  activeVaaniRole,
  onClose,
}: SmartAlarmsModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 768;
  const { vaaniLang } = useActiveLanguage();
  const ui = getDailyPulseUiStrings(vaaniLang);
  const toneUi = getAlarmRingtoneUiStrings(vaaniLang);

  const [roleFilter, setRoleFilter] = useState<SmartAlarmRoleScope>(() =>
    vaaniRoleToAlarmRole(activeVaaniRole)
  );
  const [alarms, setAlarms] = useState<SmartAlarmRecord[]>([]);
  const [suggestions, setSuggestions] = useState<DynamicSuggestedAlarm[]>([]);
  const [defaultRingtone, setDefaultRingtone] = useState<AlarmRingtoneId>(DEFAULT_ALARM_RINGTONE_ID);
  const [customRingtone, setCustomRingtone] = useState<AlarmRingtoneId>(DEFAULT_ALARM_RINGTONE_ID);
  const [previewingToneKey, setPreviewingToneKey] = useState<string | null>(null);
  const [editingToneAlarmId, setEditingToneAlarmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activatingPack, setActivatingPack] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);
  const [speakingAlarmId, setSpeakingAlarmId] = useState<string | null>(null);
  const [listeningAlarm, setListeningAlarm] = useState(false);
  const [alarmInterim, setAlarmInterim] = useState('');
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Custom Alarm Form
  const [customTitle, setCustomTitle] = useState('');
  const [customTime, setCustomTime] = useState('21:00');
  const [customMessage, setCustomMessage] = useState('');
  const [customRepeatDaily, setCustomRepeatDaily] = useState(true);

  const vaaniLangRef = useRef(vaaniLang);
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  const activeRoleRef = useRef(activeVaaniRole);
  const voiceTranscriptRef = useRef('');
  const voiceProcessedRef = useRef(false);

  useEffect(() => {
    vaaniLangRef.current = vaaniLang;
    voiceLangRef.current = voiceLang;
    activeRoleRef.current = activeVaaniRole;
  }, [vaaniLang, voiceLang, activeVaaniRole]);

  // Sync default role filter when modal opens
  const [prevOpenSig, setPrevOpenSig] = useState<string | null>(null);
  const openSig = visible ? `open::${activeVaaniRole}` : null;
  if (openSig !== prevOpenSig) {
    setPrevOpenSig(openSig);
    if (visible) {
      setRoleFilter(vaaniRoleToAlarmRole(activeVaaniRole));
      setErrorMsg('');
    }
  }

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToast(msg);
  }, []);

  const reloadAlarms = useCallback(async () => {
    if (!db) return;
    const [allAlarms, dynSugs] = await Promise.all([
      listSmartAlarms(db, workspaceId).catch(() => []),
      buildDynamicAlarmSuggestions(db, ownerId, workspaceId, vaaniLangRef.current).catch(() => []),
    ]);
    setAlarms(allAlarms);
    setSuggestions(dynSugs);
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    if (!visible) {
      stopAlarmRingtonePreview();
      stopAllVoiceActivity('smart_alarms');
      return;
    }
    let alive = true;
    void loadDefaultAlarmRingtone().then((savedTone) => {
      if (!alive) return;
      setDefaultRingtone(savedTone);
      setCustomRingtone(savedTone);
    });
    if (db) {
      void Promise.all([
        listSmartAlarms(db, workspaceId).catch(() => []),
        buildDynamicAlarmSuggestions(db, ownerId, workspaceId, vaaniLangRef.current).catch(() => []),
      ]).then(([allAlarms, dynSugs]) => {
        if (!alive) return;
        setAlarms(allAlarms);
        setSuggestions(dynSugs);
        setLoading(false);
      });
    }
    const unsub = subscribeDataChanged((scope) => {
      if (scope === 'alarms' || scope === 'dairy' || scope === 'phi' || scope === 'backup' || scope === 'all') {
        void reloadAlarms();
      }
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [visible, db, ownerId, workspaceId, reloadAlarms]);

  useEffect(() => {
    const unreg = registerVoiceOwnerYield('smart_alarms', () => {
      stopAlarmRingtonePreview();
      setPreviewingToneKey(null);
      setSpeakingAlarmId(null);
      setListeningAlarm(false);
      setAlarmInterim('');
    });
    return () => {
      unreg();
      stopAlarmRingtonePreview();
      stopAllVoiceActivity('smart_alarms');
    };
  }, []);

  const filteredAlarms = useMemo(() => {
    if (roleFilter === 'all') return alarms;
    return alarms.filter((a) => a.roleScope === roleFilter || a.roleScope === 'all');
  }, [alarms, roleFilter]);

  const handleActivateRolePack = async () => {
    if (!db) return;
    unlockWebAudio();
    const targetRole: Exclude<SmartAlarmRoleScope, 'all'> =
      roleFilter === 'all' ? vaaniRoleToAlarmRole(activeVaaniRole) : roleFilter;
    setActivatingPack(true);
    try {
      await activateRolePresetPack(db, targetRole, vaaniLang, ownerId, workspaceId);
      showToast(ui.rolePackActivatedToast);
      speakText(
        formatTextForSpeech(ui.rolePackActivatedToast, vaaniLang),
        vaaniLang,
        undefined,
        VAANI_RATE_NORMAL,
        'smart_alarms'
      );
      await reloadAlarms();
    } finally {
      setActivatingPack(false);
    }
  };

  const handleSelectVoiceLang = useCallback(
    (next: VaaniLang) => {
      unlockWebAudio();
      if (listeningAlarm) {
        stopVoiceListening('smart_alarms');
        setListeningAlarm(false);
        setAlarmInterim('');
      }
      if (speakingAlarmId) {
        stopSpeaking('smart_alarms');
        setSpeakingAlarmId(null);
      }
      setVoiceLang(next);
    },
    [listeningAlarm, setVoiceLang, speakingAlarmId]
  );

  const applySpokenAlarm = useCallback((transcript: string) => {
    const parsed = parseVoiceAlarmCommand(
      transcript,
      activeRoleRef.current,
      voiceLangRef.current
    );
    if (parsed) {
      setCustomTitle(parsed.title);
      setCustomTime(parsed.triggerTimeHhmm);
      setCustomMessage(parsed.voiceMessage);
      setCustomRepeatDaily(parsed.repeatDaily);
    } else if (transcript.trim()) {
      setCustomTitle(transcript.trim());
    }
  }, []);

  const handleToggleSpeakAlarm = async () => {
    unlockWebAudio();
    if (listeningAlarm) {
      stopVoiceListening('smart_alarms');
      setListeningAlarm(false);
      setAlarmInterim('');
      if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
        voiceProcessedRef.current = true;
        applySpokenAlarm(voiceTranscriptRef.current);
      }
      return;
    }
    if (speakingAlarmId) {
      stopSpeaking('smart_alarms');
      setSpeakingAlarmId(null);
    }
    voiceTranscriptRef.current = '';
    voiceProcessedRef.current = false;
    setAlarmInterim('');
    setListeningAlarm(true);
    await startVoiceListening(
      voiceLangRef.current,
      (transcript, isFinal) => {
        voiceTranscriptRef.current = transcript;
        setAlarmInterim(transcript);
        setCustomTitle(transcript);
        if (isFinal && !voiceProcessedRef.current) {
          voiceProcessedRef.current = true;
          setListeningAlarm(false);
          setAlarmInterim('');
          applySpokenAlarm(transcript);
        }
      },
      () => {
        setListeningAlarm(false);
        setAlarmInterim('');
        if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
          voiceProcessedRef.current = true;
          applySpokenAlarm(voiceTranscriptRef.current);
        }
      },
      (err) => {
        setListeningAlarm(false);
        setAlarmInterim('');
        if (err) setErrorMsg(err);
      },
      { ownerId: 'smart_alarms' }
    );
  };

  const handleSaveCustomAlarm = async () => {
    if (!db) return;
    unlockWebAudio();
    const title = customTitle.trim();
    if (!title || !/^\d{1,2}:\d{2}$/.test(customTime.trim())) {
      setErrorMsg(ui.alarmValidationErr);
      return;
    }
    setSavingCustom(true);
    setErrorMsg('');
    try {
      await saveAndScheduleSmartAlarm(
        db,
        {
          roleScope: roleFilter,
          category: 'custom',
          title,
          voiceMessage: customMessage.trim() || title,
          triggerTimeHhmm: normalizeHhmm(customTime.trim()),
          repeatDaily: customRepeatDaily,
          enabled: true,
          ringtoneId: customRingtone,
        },
        ownerId,
        workspaceId
      );
      setCustomTitle('');
      setCustomMessage('');
      showToast(ui.alarmSavedToast);
      await reloadAlarms();
    } finally {
      setSavingCustom(false);
    }
  };

  const handlePreviewRingtone = (toneId: AlarmRingtoneId, previewKey: string) => {
    unlockWebAudio();
    if (previewingToneKey === previewKey) {
      stopAlarmRingtonePreview();
      stopSpeaking('smart_alarms');
      setPreviewingToneKey(null);
      return;
    }
    stopSpeaking('smart_alarms');
    setSpeakingAlarmId(null);
    setPreviewingToneKey(previewKey);
    if (toneId === 'voice_only') {
      speakText(
        formatTextForSpeech(toneUi.labels.voice_only, vaaniLang),
        vaaniLang,
        () => setPreviewingToneKey((cur) => (cur === previewKey ? null : cur)),
        VAANI_RATE_NORMAL,
        'smart_alarms'
      );
      return;
    }
    playAlarmRingtonePreview(toneId, () => {
      setPreviewingToneKey((cur) => (cur === previewKey ? null : cur));
    });
  };

  const handleSelectDefaultRingtone = async (toneId: AlarmRingtoneId) => {
    unlockWebAudio();
    setDefaultRingtone(toneId);
    setCustomRingtone(toneId);
    await saveDefaultAlarmRingtone(toneId);
  };

  const handleChangeAlarmRingtone = async (alarm: SmartAlarmRecord, toneId: AlarmRingtoneId) => {
    if (!db) return;
    unlockWebAudio();
    await updateAlarmRingtoneAndReschedule(db, alarm, toneId, workspaceId);
    setEditingToneAlarmId(null);
    await reloadAlarms();
  };

  const handleTestSpeakAlarm = (alarm: SmartAlarmRecord) => {
    unlockWebAudio();
    stopAlarmRingtonePreview();
    setPreviewingToneKey(null);
    if (speakingAlarmId === alarm.id) {
      stopSpeaking('smart_alarms');
      setSpeakingAlarmId(null);
      return;
    }
    setSpeakingAlarmId(alarm.id);
    if (alarm.ringtoneId !== 'voice_only' && alarm.ringtoneId !== 'vibrate_silent') {
      playAlarmRingtonePreview(alarm.ringtoneId);
    }
    const targetLang = voiceLangRef.current;
    speakText(
      formatTextForSpeech(alarm.voiceMessage || alarm.title, targetLang),
      targetLang,
      () => setSpeakingAlarmId((cur) => (cur === alarm.id ? null : cur)),
      VAANI_RATE_NORMAL,
      'smart_alarms'
    );
  };

  const handleClose = () => {
    stopAlarmRingtonePreview();
    stopAllVoiceActivity('smart_alarms');
    setPreviewingToneKey(null);
    setSpeakingAlarmId(null);
    setListeningAlarm(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {ui.alarmsModalTitle}
              </Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {ui.alarmsModalSubtitle}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Role Filter Bar */}
        <View style={styles.filterBar}>
          <PortableHorizontalBar wrapOnDesktop>
            {ROLE_FILTERS.map((rf) => {
              const active = roleFilter === rf;
              return (
                <TouchableOpacity
                  key={rf}
                  onPress={() => setRoleFilter(rf)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {ui.roleFilterLabels[rf]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </PortableHorizontalBar>
        </View>

        {!!toast && (
          <View style={styles.toastBanner}>
            <Ionicons name="checkmark-circle" size={16} color={PRIMARY_GREEN} />
            <Text style={styles.toastText}>{toast}</Text>
            <TouchableOpacity onPress={() => setToast('')} hitSlop={8}>
              <Ionicons name="close" size={16} color={PRIMARY_GREEN} />
            </TouchableOpacity>
          </View>
        )}

        {!!errorMsg && (
          <View style={[styles.toastBanner, styles.errorBanner]}>
            <Ionicons name="alert-circle" size={16} color={DANGER} />
            <Text style={[styles.toastText, { color: DANGER }]}>{errorMsg}</Text>
            <TouchableOpacity onPress={() => setErrorMsg('')} hitSlop={8}>
              <Ionicons name="close" size={16} color={DANGER} />
            </TouchableOpacity>
          </View>
        )}

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.container, isWide && styles.containerWide]}>
            {loading && <ActivityIndicator size="small" color={PRIMARY_GREEN} />}

            {/* Alarm Ringtone Selector (Default Tone + 1-Tap Play/Stop Preview) */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Ionicons name="musical-notes-outline" size={17} color={PRIMARY_GREEN} />
                  <Text style={styles.cardTitle}>{toneUi.sectionTitle}</Text>
                </View>
                <View style={styles.metaBadge}>
                  <Text style={styles.metaBadgeText}>{toneUi.labels[defaultRingtone]}</Text>
                </View>
              </View>
              <Text style={styles.rowMeta}>{toneUi.defaultToneHint}</Text>
              <PortableHorizontalBar wrapOnDesktop>
                {ALARM_RINGTONE_IDS.map((toneId) => {
                  const selected = defaultRingtone === toneId;
                  const pKey = `default-${toneId}`;
                  const playing = previewingToneKey === pKey;
                  const profile = ALARM_RINGTONE_PROFILES[toneId];
                  return (
                    <View
                      key={toneId}
                      style={[styles.tonePillWrap, selected && styles.tonePillWrapActive]}
                    >
                      <TouchableOpacity
                        style={styles.toneSelectArea}
                        onPress={() => void handleSelectDefaultRingtone(toneId)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={toneUi.labels[toneId]}
                      >
                        <Ionicons
                          name={profile.icon}
                          size={14}
                          color={selected ? '#FFFFFF' : PRIMARY_GREEN}
                        />
                        <Text
                          style={[styles.toneLabelText, selected && styles.toneLabelTextActive]}
                          numberOfLines={1}
                        >
                          {toneUi.labels[toneId]}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.tonePlayBtn,
                          selected && styles.tonePlayBtnOnActive,
                          playing && styles.tonePlayBtnPlaying,
                        ]}
                        onPress={() => handlePreviewRingtone(toneId, pKey)}
                        accessibilityRole="button"
                        accessibilityLabel={
                          playing
                            ? `${toneUi.stopLabel} ${toneUi.labels[toneId]}`
                            : `${toneUi.previewLabel} ${toneUi.labels[toneId]}`
                        }
                        hitSlop={4}
                      >
                        <Ionicons
                          name={playing ? 'stop-circle' : 'volume-high'}
                          size={14}
                          color={playing ? '#FFFFFF' : selected ? '#FFFFFF' : PRIMARY_GREEN}
                        />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </PortableHorizontalBar>
            </View>

            {/* 1-Tap Activate Smart Role Pack */}
            <TouchableOpacity
              onPress={() => void handleActivateRolePack()}
              disabled={activatingPack}
              style={styles.packBtn}
            >
              {activatingPack ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="sparkles" size={17} color="#FFFFFF" />
              )}
              <Text style={styles.packBtnText}>
                {ui.activateRolePackBtn} (
                {ui.roleFilterLabels[
                  roleFilter === 'all' ? vaaniRoleToAlarmRole(activeVaaniRole) : roleFilter
                ]}
                )
              </Text>
            </TouchableOpacity>

            <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
              {/* Active Alarms List */}
              <View style={[styles.card, isWide && styles.gridHalf]}>
                {filteredAlarms.length === 0 ? (
                  <Text style={styles.emptyText}>{ui.noAlarmsYet}</Text>
                ) : (
                  <View style={{ gap: 9 }}>
                    {filteredAlarms.map((alarm) => {
                      const isSpeakingThis = speakingAlarmId === alarm.id;
                      return (
                        <View key={alarm.id} style={styles.alarmCard}>
                          <View style={styles.cardHeaderRow}>
                            <View style={styles.timeBadge}>
                              <Ionicons name="alarm-outline" size={14} color={PRIMARY_GREEN} />
                              <Text style={styles.timeBadgeText}>{alarm.triggerTimeHhmm}</Text>
                            </View>
                            <View style={styles.metaBadge}>
                              <Text style={styles.metaBadgeText}>
                                {alarm.repeatDaily
                                  ? ui.dailyBadge
                                  : alarm.triggerDate || ui.oneShotBadge}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }} />
                            <Switch
                              value={alarm.enabled}
                              onValueChange={(next) => {
                                if (!db) return;
                                void toggleAndSyncSmartAlarm(db, alarm, next, workspaceId).then(
                                  reloadAlarms
                                );
                              }}
                              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                              thumbColor={alarm.enabled ? PRIMARY_GREEN : '#F8FAFC'}
                            />
                          </View>

                          <Text style={styles.rowTitle}>{alarm.title}</Text>
                          {!!alarm.voiceMessage && alarm.voiceMessage !== alarm.title && (
                            <Text style={styles.rowMeta}>{alarm.voiceMessage}</Text>
                          )}

                          <View style={styles.rowWrap}>
                            <TouchableOpacity
                              onPress={() => handleTestSpeakAlarm(alarm)}
                              style={[styles.miniBtn, isSpeakingThis && styles.miniBtnActive]}
                            >
                              <Ionicons
                                name={isSpeakingThis ? 'stop-circle-outline' : 'volume-high-outline'}
                                size={14}
                                color={isSpeakingThis ? '#FFFFFF' : PRIMARY_GREEN}
                              />
                              <Text
                                style={[
                                  styles.miniBtnText,
                                  isSpeakingThis && { color: '#FFFFFF' },
                                ]}
                              >
                                {isSpeakingThis ? ui.stopBriefBtn : ui.testSpeakBtn}
                              </Text>
                            </TouchableOpacity>
                            <View style={styles.metaBadge}>
                              <Text style={styles.metaBadgeText}>
                                {ui.roleFilterLabels[alarm.roleScope]}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() =>
                                setEditingToneAlarmId((cur) => (cur === alarm.id ? null : alarm.id))
                              }
                              style={styles.toneBadgeBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`${toneUi.sectionTitle}: ${toneUi.labels[alarm.ringtoneId]}`}
                            >
                              <Ionicons
                                name={ALARM_RINGTONE_PROFILES[alarm.ringtoneId].icon}
                                size={12}
                                color={PRIMARY_GREEN}
                              />
                              <Text style={styles.toneBadgeText} numberOfLines={1}>
                                {toneUi.labels[alarm.ringtoneId]}
                              </Text>
                              <Ionicons
                                name={editingToneAlarmId === alarm.id ? 'chevron-up' : 'chevron-down'}
                                size={11}
                                color={MUTED}
                              />
                            </TouchableOpacity>
                            <View style={{ flex: 1 }} />
                            <TouchableOpacity
                              onPress={() =>
                                db &&
                                void deleteAndCancelSmartAlarm(db, alarm, workspaceId).then(() => {
                                  showToast(ui.alarmDeletedToast);
                                  return reloadAlarms();
                                })
                              }
                              hitSlop={6}
                            >
                              <Ionicons name="trash-outline" size={16} color={MUTED} />
                            </TouchableOpacity>
                          </View>

                          {editingToneAlarmId === alarm.id && (
                            <PortableHorizontalBar wrapOnDesktop>
                              {ALARM_RINGTONE_IDS.map((toneId) => {
                                const selected = alarm.ringtoneId === toneId;
                                const pKey = `alarm-${alarm.id}-${toneId}`;
                                const playing = previewingToneKey === pKey;
                                return (
                                  <View
                                    key={toneId}
                                    style={[
                                      styles.tonePillWrap,
                                      selected && styles.tonePillWrapActive,
                                    ]}
                                  >
                                    <TouchableOpacity
                                      style={styles.toneSelectArea}
                                      onPress={() => void handleChangeAlarmRingtone(alarm, toneId)}
                                    >
                                      <Text
                                        style={[
                                          styles.toneLabelText,
                                          selected && styles.toneLabelTextActive,
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {toneUi.labels[toneId]}
                                      </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={[
                                        styles.tonePlayBtn,
                                        selected && styles.tonePlayBtnOnActive,
                                        playing && styles.tonePlayBtnPlaying,
                                      ]}
                                      onPress={() => handlePreviewRingtone(toneId, pKey)}
                                    >
                                      <Ionicons
                                        name={playing ? 'stop-circle' : 'volume-high'}
                                        size={13}
                                        color={
                                          playing ? '#FFFFFF' : selected ? '#FFFFFF' : PRIMARY_GREEN
                                        }
                                      />
                                    </TouchableOpacity>
                                  </View>
                                );
                              })}
                            </PortableHorizontalBar>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Right Column: Add Custom Alarm + Dynamic Auto-Suggested Alerts */}
              <View style={[styles.sectionWrap, isWide && styles.gridHalf]}>
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>{ui.addCustomAlarmHeading}</Text>
                    <TouchableOpacity
                      onPress={() => void handleToggleSpeakAlarm()}
                      style={[
                        styles.miniBtn,
                        listeningAlarm ? styles.miniBtnActive : styles.miniBtnPrimary,
                      ]}
                    >
                      <Ionicons
                        name={listeningAlarm ? 'stop-circle-outline' : 'mic-outline'}
                        size={14}
                        color="#FFFFFF"
                      />
                      <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                        {listeningAlarm ? ui.stopListeningBtn : ui.speakAlarmBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <VoiceLanguageBar
                    selectedLang={voiceLang}
                    onSelectLang={handleSelectVoiceLang}
                    accessibilityLabel="Select voice language for smart alarm"
                  />

                  {listeningAlarm && (
                    <View style={styles.listeningBox}>
                      <Ionicons name="radio-outline" size={14} color="#B91C1C" />
                      <Text style={styles.listeningText} numberOfLines={2}>
                        {alarmInterim || ui.speakAlarmBtn}
                      </Text>
                      <View style={styles.listeningLocaleBadge}>
                        <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                      </View>
                    </View>
                  )}

                  <TextInput
                    value={customTitle}
                    onChangeText={setCustomTitle}
                    placeholder={ui.alarmTitlePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={[styles.textInput, listeningAlarm && styles.textInputListening]}
                  />
                  <TextInput
                    value={customTime}
                    onChangeText={setCustomTime}
                    placeholder={ui.alarmTimePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textInput}
                  />
                  <TextInput
                    value={customMessage}
                    onChangeText={setCustomMessage}
                    placeholder={ui.alarmMessagePlaceholder}
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={2}
                    style={[styles.textInput, { minHeight: 54, textAlignVertical: 'top' }]}
                  />

                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.rowTitle}>{ui.alarmRepeatDailyLabel}</Text>
                    <Switch
                      value={customRepeatDaily}
                      onValueChange={setCustomRepeatDaily}
                      trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                      thumbColor={customRepeatDaily ? PRIMARY_GREEN : '#F8FAFC'}
                    />
                  </View>

                  <Text style={styles.rowMeta}>{toneUi.toneForNewAlarm}</Text>
                  <PortableHorizontalBar wrapOnDesktop>
                    {ALARM_RINGTONE_IDS.map((toneId) => {
                      const selected = customRingtone === toneId;
                      const pKey = `custom-${toneId}`;
                      const playing = previewingToneKey === pKey;
                      return (
                        <View
                          key={toneId}
                          style={[styles.tonePillWrap, selected && styles.tonePillWrapActive]}
                        >
                          <TouchableOpacity
                            style={styles.toneSelectArea}
                            onPress={() => {
                              unlockWebAudio();
                              setCustomRingtone(toneId);
                            }}
                          >
                            <Text
                              style={[styles.toneLabelText, selected && styles.toneLabelTextActive]}
                              numberOfLines={1}
                            >
                              {toneUi.labels[toneId]}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.tonePlayBtn,
                              selected && styles.tonePlayBtnOnActive,
                              playing && styles.tonePlayBtnPlaying,
                            ]}
                            onPress={() => handlePreviewRingtone(toneId, pKey)}
                          >
                            <Ionicons
                              name={playing ? 'stop-circle' : 'volume-high'}
                              size={13}
                              color={playing ? '#FFFFFF' : selected ? '#FFFFFF' : PRIMARY_GREEN}
                            />
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </PortableHorizontalBar>

                  <TouchableOpacity
                    onPress={() => void handleSaveCustomAlarm()}
                    disabled={savingCustom}
                    style={styles.primaryBtn}
                  >
                    {savingCustom ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="notifications-circle-outline" size={17} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>{ui.saveAlarmBtn}</Text>
                  </TouchableOpacity>
                </View>

                {suggestions.length > 0 && (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>{ui.dynamicSuggestionsHeading}</Text>
                    <View style={{ gap: 8 }}>
                      {suggestions.map((sug) => (
                        <View key={sug.key} style={styles.alarmCard}>
                          <Text style={styles.rowTitle}>{sug.title}</Text>
                          <Text style={styles.rowMeta}>{sug.voiceMessage}</Text>
                          <TouchableOpacity
                            onPress={() => {
                              if (!db) return;
                              unlockWebAudio();
                              void saveAndScheduleSmartAlarm(
                                db,
                                {
                                  roleScope: sug.roleScope,
                                  category: sug.category,
                                  title: sug.title,
                                  voiceMessage: sug.voiceMessage,
                                  triggerTimeHhmm: sug.triggerTimeHhmm,
                                  triggerDate: sug.triggerDate,
                                  repeatDaily: false,
                                  enabled: true,
                                  linkedEntityType: sug.linkedEntityType,
                                  linkedEntityId: sug.linkedEntityId,
                                },
                                ownerId,
                                workspaceId
                              ).then(() => {
                                showToast(ui.alarmSavedToast);
                                return reloadAlarms();
                              });
                            }}
                            style={[styles.miniBtn, styles.miniBtnPrimary, { alignSelf: 'flex-start' }]}
                          >
                            <Ionicons name="add-circle-outline" size={14} color="#FFFFFF" />
                            <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                              {ui.addSuggestedAlarmBtn}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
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
    backgroundColor: '#F3F7F4',
  },
  header: {
    backgroundColor: PRIMARY_GREEN,
    paddingHorizontal: 14,
    paddingBottom: 12,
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
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
  },
  headerSub: {
    color: '#D4F5DA',
    fontSize: 11,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DF',
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBDAD0',
    backgroundColor: '#F5FAF6',
  },
  chipActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  container: {
    width: '100%',
    gap: 12,
  },
  containerWide: {
    maxWidth: 960,
    alignSelf: 'center',
  },
  packBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1B5E20',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 13,
  },
  packBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  sectionWrap: {
    gap: 12,
  },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  gridHalf: {
    flexBasis: '48.5%',
    flexGrow: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DFEAE2',
    gap: 10,
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: INK,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  alarmCard: {
    borderWidth: 1,
    borderColor: '#DCE8DF',
    borderRadius: 13,
    padding: 11,
    backgroundColor: '#FAFDFB',
    gap: 6,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  timeBadgeText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: PRIMARY_GREEN,
  },
  metaBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  metaBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
  },
  rowMeta: {
    fontSize: 12,
    color: MUTED,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#CBDAD0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: INK,
    backgroundColor: '#FAFDFB',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    backgroundColor: LIGHT_GREEN,
  },
  miniBtnPrimary: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  miniBtnActive: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  miniBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  emptyText: {
    fontSize: 12.5,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 14,
  },
  tonePillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4FBF5',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    overflow: 'hidden',
  },
  tonePillWrapActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  toneSelectArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 6,
  },
  toneLabelText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  toneLabelTextActive: {
    color: '#FFFFFF',
  },
  tonePlayBtn: {
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(27,94,32,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tonePlayBtnOnActive: {
    borderLeftColor: 'rgba(255,255,255,0.28)',
  },
  tonePlayBtnPlaying: {
    backgroundColor: '#C62828',
  },
  toneBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 170,
  },
  toneBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    flexShrink: 1,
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
  textInputListening: {
    borderColor: '#DC2626',
    borderWidth: 1.5,
  },
});
