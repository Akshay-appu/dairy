import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import {
  computeSafeHarvestDate,
  createSprayLog,
  daysRemainingUntilSafeHarvest,
  deleteSprayLog,
  listSprayLogs,
  setSprayReminderScheduled,
  type SprayLog,
} from '../db/farmOpsRepo';
import type { Crop, FarmProfile, Plot } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import {
  cancelSprayPhiNotification,
  scheduleSprayPhiNotification,
} from '../services/notifications';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  formatShortDate,
  isValidDateString,
  todayDateString,
} from '../utils/format';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton, VoiceTextInput } from './FormField';
import { SafeHarvestPassportModal } from './SafeHarvestPassportModal';
import { TankMixCalculatorModal } from './TankMixCalculatorModal';

const PHI_PRESETS = [3, 5, 7, 14] as const;

export function SpraySafetyModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
  crops,
  plots,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
  crops?: Crop[];
  plots?: Plot[];
  t: Copy;
  language: Language;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const today = todayDateString();

  const [logs, setLogs] = useState<SprayLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showTankCalc, setShowTankCalc] = useState(false);
  const [passportCropPrefill, setPassportCropPrefill] = useState<string | null>(null);

  // Add spray form fields
  const [cropName, setCropName] = useState('');
  const [plotName, setPlotName] = useState('');
  const [chemicalName, setChemicalName] = useState('');
  const [sprayDate, setSprayDate] = useState(today);
  const [phiDaysText, setPhiDaysText] = useState('7');
  const [note, setNote] = useState('');

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setSprayDate(todayDateString());
      setConfirmDeleteId(null);
      setFormError('');
      setToastMsg('');
      if (db) setLoading(true);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const refreshLogs = useCallback(async () => {
    if (!db) return;
    try {
      const loaded = await listSprayLogs(db, workspaceId);
      setLogs(loaded);
      if (loaded.length === 0) {
        setShowAddForm(true);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsLoadError);
    } finally {
      setLoading(false);
    }
  }, [db, workspaceId, onError, t.farmOpsLoadError]);

  useEffect(() => {
    if (!visible || !db) return;
    let cancelled = false;
    listSprayLogs(db, workspaceId)
      .then(loaded => {
        if (cancelled) return;
        setLogs(loaded);
        if (loaded.length === 0) {
          setShowAddForm(true);
        }
      })
      .catch(err => {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : t.farmOpsLoadError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, db, workspaceId, onError, t.farmOpsLoadError]);

  const cropQuickChips = useMemo(() => {
    const set = new Set<string>();
    const list: string[] = [];
    for (const c of crops ?? []) {
      const name = c.cropName.trim();
      if (name && !set.has(name.toLowerCase())) {
        set.add(name.toLowerCase());
        list.push(name);
      }
    }
    for (const veg of quickVegetableNames[language].slice(0, 8)) {
      if (!set.has(veg.toLowerCase())) {
        set.add(veg.toLowerCase());
        list.push(veg);
      }
    }
    return list.slice(0, 10);
  }, [crops, language]);

  const plotQuickChips = useMemo(() => {
    const set = new Set<string>();
    const list: string[] = [];
    for (const p of plots ?? []) {
      const name = p.name.trim();
      if (name && !set.has(name.toLowerCase())) {
        set.add(name.toLowerCase());
        list.push(name);
      }
    }
    return list.slice(0, 8);
  }, [plots]);

  const parsedPhiDays = useMemo(() => {
    const num = Number.parseInt(phiDaysText.trim(), 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [phiDaysText]);

  const previewSafeDate = useMemo(() => {
    const base = isValidDateString(sprayDate.trim()) ? sprayDate.trim() : today;
    return computeSafeHarvestDate(base, parsedPhiDays);
  }, [sprayDate, parsedPhiDays, today]);

  // Sort active waiting-period logs first (soonest safe date first), then safe logs
  const sortedLogs = useMemo(() => {
    return [...logs].sort((a, b) => {
      const aDays = daysRemainingUntilSafeHarvest(a.safeHarvestDate, today);
      const bDays = daysRemainingUntilSafeHarvest(b.safeHarvestDate, today);
      const aActive = aDays > 0 ? 1 : 0;
      const bActive = bDays > 0 ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      if (aActive === 1) return aDays - bDays;
      return b.safeHarvestDate.localeCompare(a.safeHarvestDate);
    });
  }, [logs, today]);

  const activeRestrictedCount = useMemo(
    () =>
      logs.filter(l => daysRemainingUntilSafeHarvest(l.safeHarvestDate, today) > 0).length,
    [logs, today]
  );

  async function handleSaveSpray() {
    if (!db) return;
    setFormError('');
    const cleanCrop = cropName.trim();
    const cleanChem = chemicalName.trim();
    const cleanDate = sprayDate.trim() || todayDateString();

    if (!cleanCrop) {
      setFormError(t.sprayErrCrop);
      return;
    }
    if (!cleanChem) {
      setFormError(t.sprayErrChemical);
      return;
    }
    if (!isValidDateString(cleanDate)) {
      setFormError(t.cropOpErrDate);
      return;
    }
    const phiDays = Number.parseInt(phiDaysText.trim(), 10);
    if (!Number.isFinite(phiDays) || phiDays < 0 || phiDays > 180) {
      setFormError(t.sprayErrPhiDays);
      return;
    }

    setSaving(true);
    try {
      const created = await createSprayLog(
        db,
        {
          cropName: cleanCrop,
          plotName: plotName.trim() || null,
          chemicalName: cleanChem,
          sprayDate: cleanDate,
          phiDays,
          reminderScheduled: false,
          note: note.trim() || null,
        },
        workspaceId
      );

      let reminderSet = false;
      if (phiDays > 0 && daysRemainingUntilSafeHarvest(created.safeHarvestDate) > 0) {
        reminderSet = await scheduleSprayPhiNotification(created, language, t);
        if (reminderSet) {
          await setSprayReminderScheduled(db, created.id, true);
        }
      }

      setCropName('');
      setPlotName('');
      setChemicalName('');
      setNote('');
      setShowAddForm(false);
      showToast(reminderSet ? t.spraySavedWithReminder : t.spraySavedToast);
      await refreshLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLog(logId: string) {
    if (!db) return;
    if (confirmDeleteId !== logId) {
      setConfirmDeleteId(logId);
      return;
    }
    try {
      await cancelSprayPhiNotification(logId);
      await deleteSprayLog(db, logId, workspaceId);
      setConfirmDeleteId(null);
      await refreshLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: topInset + 10 }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t.sprayTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.spraySubtitle}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setShowAddForm(prev => !prev);
              setFormError('');
            }}
            style={styles.headerAddBtn}
            activeOpacity={0.85}
          >
            <Ionicons name={showAddForm ? 'chevron-up' : 'add'} size={18} color="#fff" />
            <Text style={styles.headerAddBtnText}>{t.sprayLogNew}</Text>
          </TouchableOpacity>
        </View>

        {toastMsg ? (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={16} color={GREEN} />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        ) : null}

        {voiceStatus.isListening || voiceStatus.errorMessage ? (
          <View
            style={[
              styles.voiceBanner,
              voiceStatus.errorMessage ? styles.voiceBannerErr : styles.voiceBannerActive,
            ]}
          >
            <Ionicons
              name={voiceStatus.errorMessage ? 'alert-circle-outline' : 'mic'}
              size={16}
              color={voiceStatus.errorMessage ? '#991b1b' : GREEN}
            />
            <Text
              style={[
                styles.voiceBannerText,
                voiceStatus.errorMessage ? { color: '#991b1b' } : { color: GREEN },
              ]}
            >
              {voiceStatus.errorMessage ||
                `${t.voiceListening}: ${voiceStatus.listeningLabel}`}
            </Text>
          </View>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Quick Link to Tank-Mix Dosage Calculator */}
          <TouchableOpacity
            onPress={() => setShowTankCalc(true)}
            style={styles.tankCalcBanner}
            activeOpacity={0.85}
          >
            <Ionicons name="flask-outline" size={18} color="#7e22ce" />
            <View style={{ flex: 1 }}>
              <Text style={styles.tankCalcBannerTitle}>{t.tankCalcBtnTitle}</Text>
              <Text style={styles.tankCalcBannerSub}>{t.tankCalcSubtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#7e22ce" />
          </TouchableOpacity>

          {/* Active Waiting Period Warning Banner */}
          {activeRestrictedCount > 0 ? (
            <View style={styles.activeAlertBanner}>
              <Ionicons name="warning-outline" size={20} color="#991b1b" />
              <View style={{ flex: 1 }}>
                <Text style={styles.activeAlertTitle}>
                  {t.sprayActiveAlertBanner.replace('{count}', String(activeRestrictedCount))}
                </Text>
                <Text style={styles.activeAlertSub}>{t.sprayActiveAlertSub}</Text>
              </View>
            </View>
          ) : null}

          {/* Add Spray Form */}
          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="shield-checkmark-outline" size={19} color={GREEN} />
                <Text style={styles.cardTitle}>{t.sprayAddFormTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.cropOpCropNameLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={cropName}
                  onChangeText={setCropName}
                  placeholder={t.cropOpCropNamePlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={cropName}
                  language={language}
                  onChangeText={spoken => setCropName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>
              {cropQuickChips.length > 0 ? (
                <View style={styles.chipWrap}>
                  {cropQuickChips.map(name => (
                    <TouchableOpacity
                      key={name}
                      onPress={() => setCropName(name)}
                      style={[
                        styles.quickChip,
                        cropName.trim().toLowerCase() === name.toLowerCase() &&
                          styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          cropName.trim().toLowerCase() === name.toLowerCase() &&
                            styles.quickChipTextActive,
                        ]}
                      >
                        {name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>{t.sprayPlotOptionalLabel}</Text>
              <VoiceTextInput
                value={plotName}
                onChangeText={setPlotName}
                placeholder={t.sprayPlotPlaceholder}
                language={language}
                onStatusChange={setVoiceStatus}
              />
              {plotQuickChips.length > 0 ? (
                <View style={styles.chipWrap}>
                  {plotQuickChips.map(name => (
                    <TouchableOpacity
                      key={name}
                      onPress={() => setPlotName(name)}
                      style={[
                        styles.quickChip,
                        plotName.trim().toLowerCase() === name.toLowerCase() &&
                          styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          plotName.trim().toLowerCase() === name.toLowerCase() &&
                            styles.quickChipTextActive,
                        ]}
                      >
                        {name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>{t.sprayChemicalLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={chemicalName}
                  onChangeText={setChemicalName}
                  placeholder={t.sprayChemicalPlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={chemicalName}
                  language={language}
                  onChangeText={spoken => setChemicalName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.sprayDateLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={sprayDate}
                    onChangeText={setSprayDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.sprayPhiDaysLabel}</Text>
                  <VoiceTextInput
                    value={phiDaysText}
                    onChangeText={setPhiDaysText}
                    numericMode="integer"
                    placeholder="7"
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
              </View>

              <View style={styles.chipWrap}>
                {PHI_PRESETS.map(days => {
                  const active = parsedPhiDays === days;
                  return (
                    <TouchableOpacity
                      key={days}
                      onPress={() => setPhiDaysText(String(days))}
                      style={[styles.phiPresetChip, active && styles.phiPresetChipActive]}
                    >
                      <Text
                        style={[
                          styles.phiPresetText,
                          active && styles.phiPresetTextActive,
                        ]}
                      >
                        {days} {t.sprayDaysUnit}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Safe Harvest Date Preview Box */}
              <View style={styles.previewBox}>
                <Ionicons name="calendar-outline" size={18} color="#92400e" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.previewTitle}>
                    {t.spraySafeHarvestOn}: {formatShortDate(previewSafeDate, locale)} ({previewSafeDate})
                  </Text>
                  <Text style={styles.previewHint}>{t.sprayReminderHint}</Text>
                </View>
              </View>

              <Text style={styles.fieldLabel}>{t.notesOptional}</Text>
              <VoiceTextInput
                value={note}
                onChangeText={setNote}
                placeholder={t.sprayNotePlaceholder}
                language={language}
                onStatusChange={setVoiceStatus}
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.spraySaveBtn}
                  onPress={() => {
                    if (!saving) void handleSaveSpray();
                  }}
                />
                {logs.length > 0 ? (
                  <SecondaryButton
                    label={t.cancel}
                    onPress={() => {
                      setShowAddForm(false);
                      setFormError('');
                    }}
                  />
                ) : null}
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={GREEN} />
            </View>
          ) : null}

          {sortedLogs.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="shield-checkmark-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.sprayEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.sprayEmptySub}</Text>
            </View>
          ) : (
            sortedLogs.map(log => {
              const daysLeft = daysRemainingUntilSafeHarvest(log.safeHarvestDate, today);
              const isRestricted = daysLeft > 0;
              return (
                <View
                  key={log.id}
                  style={[
                    styles.logCard,
                    isRestricted ? styles.logCardRestricted : styles.logCardSafe,
                  ]}
                >
                  <View style={styles.logTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logCropName}>
                        {log.cropName}
                        {log.plotName ? ` · ${log.plotName}` : ''}
                      </Text>
                      <Text style={styles.logChemical}>{log.chemicalName}</Text>
                    </View>
                    <View
                      style={[
                        styles.phiStatusBadge,
                        isRestricted ? styles.phiBadgeDanger : styles.phiBadgeSafe,
                      ]}
                    >
                      <Ionicons
                        name={isRestricted ? 'hand-left-outline' : 'checkmark-circle'}
                        size={14}
                        color={isRestricted ? '#991b1b' : GREEN}
                      />
                      <Text
                        style={[
                          styles.phiStatusText,
                          isRestricted ? { color: '#991b1b' } : { color: GREEN },
                        ]}
                      >
                        {isRestricted
                          ? t.sprayDaysLeftBadge.replace('{days}', String(daysLeft))
                          : t.spraySafeToHarvest}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.harvestBanner,
                      isRestricted ? styles.harvestBannerWarn : styles.harvestBannerSafe,
                    ]}
                  >
                    <Ionicons
                      name={isRestricted ? 'alert-circle-outline' : 'leaf-outline'}
                      size={16}
                      color={isRestricted ? '#92400e' : GREEN}
                    />
                    <Text
                      style={[
                        styles.harvestBannerText,
                        isRestricted ? { color: '#92400e' } : { color: GREEN },
                      ]}
                    >
                      {isRestricted
                        ? `${t.sprayDoNotHarvestUntil}: ${formatShortDate(log.safeHarvestDate, locale)}`
                        : `${t.spraySafeSince}: ${formatShortDate(log.safeHarvestDate, locale)}`}
                    </Text>
                  </View>

                  <View style={styles.logMetaRow}>
                    <Text style={styles.logMetaText}>
                      {t.spraySprayedOn}: {formatShortDate(log.sprayDate, locale)} · PHI: {log.phiDays} {t.sprayDaysUnit}
                    </Text>
                  </View>

                  {log.note ? <Text style={styles.logNoteText}>{log.note}</Text> : null}

                  <View style={styles.logFooterRow}>
                    {log.reminderScheduled && isRestricted ? (
                      <View style={styles.reminderPill}>
                        <Ionicons name="notifications-outline" size={13} color={GREEN} />
                        <Text style={styles.reminderPillText}>{t.sprayReminderScheduled}</Text>
                      </View>
                    ) : !isRestricted ? (
                      <TouchableOpacity
                        onPress={() => setPassportCropPrefill(log.cropName)}
                        style={styles.createPassportBtn}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="qr-code-outline" size={14} color="#fff" />
                        <Text style={styles.createPassportBtnText}>
                          {t.sprayCreatePassportQrBtn}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View />
                    )}

                    <TouchableOpacity
                      onPress={() => void handleDeleteLog(log.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      {confirmDeleteId === log.id ? (
                        <Text style={styles.deleteConfirmText}>{t.confirmDelete}</Text>
                      ) : null}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <TankMixCalculatorModal
        visible={showTankCalc}
        isMobile={isMobile}
        t={t}
        onClose={() => setShowTankCalc(false)}
      />
      <SafeHarvestPassportModal
        visible={passportCropPrefill !== null}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops}
        initialCropName={passportCropPrefill ?? undefined}
        t={t}
        language={language}
        onClose={() => setPassportCropPrefill(null)}
        onError={onError}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  tankCalcBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#faf5ff',
    borderWidth: 1,
    borderColor: '#e9d5ff',
    borderRadius: 14,
    padding: 12,
  },
  tankCalcBannerTitle: { fontSize: 13, fontWeight: '800', color: '#6b21a8' },
  tankCalcBannerSub: { fontSize: 11, color: '#7e22ce', marginTop: 1 },
  header: {
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1 },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: '#dcfce7', fontSize: 12, marginTop: 2 },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  headerAddBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: GREEN, fontSize: 13, fontWeight: '700', flex: 1 },
  voiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  voiceBannerActive: { backgroundColor: LIGHT_GREEN },
  voiceBannerErr: { backgroundColor: '#fee2e2' },
  voiceBannerText: { fontSize: 12, fontWeight: '600', flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  activeAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1.5,
    borderColor: '#fecaca',
    borderRadius: 14,
    padding: 12,
  },
  activeAlertTitle: { fontSize: 13, fontWeight: '800', color: '#991b1b' },
  activeAlertSub: { fontSize: 12, color: '#7f1d1d', marginTop: 2 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: INK },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: INK,
  },
  inputWithMic: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  quickChipActive: { backgroundColor: LIGHT_GREEN, borderColor: GREEN },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  quickChipTextActive: { color: GREEN, fontWeight: '700' },
  phiPresetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  phiPresetChipActive: { backgroundColor: '#b45309', borderColor: '#b45309' },
  phiPresetText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  phiPresetTextActive: { color: '#fff' },
  twoColRow: { flexDirection: 'row', gap: 10 },
  twoColRowStack: { flexDirection: 'column', gap: 8 },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 11,
    marginTop: 4,
  },
  previewTitle: { fontSize: 13, fontWeight: '800', color: '#92400e' },
  previewHint: { fontSize: 11, color: '#78350f', marginTop: 2 },
  errorText: { color: '#dc2626', fontSize: 12, fontWeight: '600', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  loadingWrap: { paddingVertical: 20, alignItems: 'center' },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: INK, textAlign: 'center' },
  emptySub: { fontSize: 13, color: MUTED, textAlign: 'center' },
  logCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    gap: 9,
  },
  logCardRestricted: { borderColor: '#fecaca' },
  logCardSafe: { borderColor: '#bbf7d0' },
  logTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  logCropName: { fontSize: 16, fontWeight: '800', color: INK },
  logChemical: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 2 },
  phiStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  phiBadgeDanger: { backgroundColor: '#fee2e2' },
  phiBadgeSafe: { backgroundColor: LIGHT_GREEN },
  phiStatusText: { fontSize: 11, fontWeight: '800' },
  harvestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  harvestBannerWarn: { backgroundColor: '#fffbeb' },
  harvestBannerSafe: { backgroundColor: '#f0fdf4' },
  harvestBannerText: { fontSize: 13, fontWeight: '800', flex: 1 },
  logMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logMetaText: { fontSize: 12, color: MUTED, fontWeight: '600' },
  logNoteText: { fontSize: 12, color: '#334155', fontStyle: 'italic' },
  logFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  reminderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  reminderPillText: { fontSize: 11, fontWeight: '700', color: GREEN },
  createPassportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  createPassportBtnText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  deleteInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
});
