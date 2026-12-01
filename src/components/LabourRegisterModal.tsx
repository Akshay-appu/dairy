import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import { shiftDateYmd } from '../db/customerBillsRepo';
import {
  computeWorkerWageSummary,
  createFarmWorker,
  deleteFarmWorker,
  listAllWorkspaceAttendance,
  listFarmWorkers,
  settleWorkerWages,
  upsertWorkerAttendanceForDate,
  type AttendanceStatus,
  type FarmWorker,
  type WorkerAttendance,
  type WorkerWageSummary,
} from '../db/farmOpsRepo';
import type { Copy, Language } from '../i18n/copy';
import { normalizeWhatsAppPhone } from '../services/billPdf';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { extractSpokenPrice, sanitizeTypedPrice } from '../utils/billing';
import {
  formatINR,
  formatShortDate,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { copyToClipboard, shareTextMessage } from '../utils/share';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { VoiceMicButton, VoiceTextInput } from './FormField';

export function LabourRegisterModal({
  visible,
  isMobile,
  db,
  workspaceId,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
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
  const yesterday = shiftDateYmd(today, -1);

  const [workers, setWorkers] = useState<FarmWorker[]>([]);
  const [attendanceList, setAttendanceList] = useState<WorkerAttendance[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Add worker fields
  const [workerName, setWorkerName] = useState('');
  const [dailyWageText, setDailyWageText] = useState('');
  const [workerPhone, setWorkerPhone] = useState('');

  // Per-worker advance input drafts for selected date
  const [advanceDrafts, setAdvanceDrafts] = useState<Record<string, string>>({});
  const [confirmSettleWorkerId, setConfirmSettleWorkerId] = useState<string | null>(null);
  const [confirmDeleteWorkerId, setConfirmDeleteWorkerId] = useState<string | null>(null);

  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setSelectedDate(todayDateString());
      setConfirmSettleWorkerId(null);
      setConfirmDeleteWorkerId(null);
      setFormError('');
      setToastMsg('');
      if (db) setLoading(true);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3000);
  }, []);

  const refreshData = useCallback(async () => {
    if (!db) return;
    try {
      const [loadedWorkers, loadedAttendance] = await Promise.all([
        listFarmWorkers(db, workspaceId),
        listAllWorkspaceAttendance(db, workspaceId),
      ]);
      setWorkers(loadedWorkers);
      setAttendanceList(loadedAttendance);
      if (loadedWorkers.length === 0) {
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
    Promise.all([
      listFarmWorkers(db, workspaceId),
      listAllWorkspaceAttendance(db, workspaceId),
    ])
      .then(([loadedWorkers, loadedAttendance]) => {
        if (cancelled) return;
        setWorkers(loadedWorkers);
        setAttendanceList(loadedAttendance);
        if (loadedWorkers.length === 0) {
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

  const attendanceByWorker = useMemo(() => {
    const map: Record<string, WorkerAttendance[]> = {};
    for (const rec of attendanceList) {
      if (!map[rec.workerId]) map[rec.workerId] = [];
      map[rec.workerId].push(rec);
    }
    return map;
  }, [attendanceList]);

  const workerSummaries = useMemo(() => {
    const map: Record<string, WorkerWageSummary> = {};
    for (const w of workers) {
      map[w.id] = computeWorkerWageSummary(w, attendanceByWorker[w.id] ?? []);
    }
    return map;
  }, [workers, attendanceByWorker]);

  const totalPendingPayable = useMemo(() => {
    return workers.reduce((sum, w) => {
      const net = workerSummaries[w.id]?.netPayable ?? 0;
      return sum + (net > 0 ? net : 0);
    }, 0);
  }, [workers, workerSummaries]);

  function getRecordForDate(workerId: string, date: string): WorkerAttendance | null {
    const list = attendanceByWorker[workerId] ?? [];
    // Prefer unsettled record for that date if one exists, otherwise settled record
    const unsettled = list.find(r => r.date === date && !r.settled);
    if (unsettled) return unsettled;
    return list.find(r => r.date === date) ?? null;
  }

  async function handleCreateWorker() {
    if (!db) return;
    setFormError('');
    const trimmed = workerName.trim();
    if (!trimmed) {
      setFormError(t.labourErrName);
      return;
    }
    const wage = parseAmount(dailyWageText);
    if (wage === null || wage <= 0) {
      setFormError(t.labourErrWage);
      return;
    }

    setSaving(true);
    try {
      await createFarmWorker(
        db,
        {
          name: trimmed,
          dailyWage: wage,
          phone: workerPhone.trim() || null,
        },
        workspaceId
      );
      setWorkerName('');
      setDailyWageText('');
      setWorkerPhone('');
      setShowAddForm(false);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkAttendance(worker: FarmWorker, status: AttendanceStatus) {
    if (!db) return;
    const existing = getRecordForDate(worker.id, selectedDate);
    const currentAdvance =
      existing && !existing.settled
        ? existing.advancePaid
        : parseAmount(advanceDrafts[`${worker.id}:${selectedDate}`] ?? '') ?? 0;
    try {
      await upsertWorkerAttendanceForDate(db, {
        workerId: worker.id,
        date: selectedDate,
        status,
        advancePaid: Math.max(0, currentAdvance),
      });
      setConfirmSettleWorkerId(null);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleSaveAdvance(worker: FarmWorker) {
    if (!db) return;
    const draftKey = `${worker.id}:${selectedDate}`;
    const raw = advanceDrafts[draftKey];
    const parsed = raw != null && raw.trim() !== '' ? parseAmount(raw) : 0;
    if (parsed === null || parsed < 0) {
      showToast(t.cropOpErrValidNumber);
      return;
    }
    const existing = getRecordForDate(worker.id, selectedDate);
    const status: AttendanceStatus =
      existing && !existing.settled ? existing.status : 'full';
    try {
      await upsertWorkerAttendanceForDate(db, {
        workerId: worker.id,
        date: selectedDate,
        status,
        advancePaid: parsed,
      });
      showToast(t.labourAdvanceSaved);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleSettleWorker(worker: FarmWorker) {
    if (!db) return;
    if (confirmSettleWorkerId !== worker.id) {
      setConfirmSettleWorkerId(worker.id);
      return;
    }
    try {
      await settleWorkerWages(db, worker.id);
      setConfirmSettleWorkerId(null);
      showToast(`${worker.name} — ${t.labourSettledToast}`);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  async function handleDeleteWorker(workerId: string) {
    if (!db) return;
    if (confirmDeleteWorkerId !== workerId) {
      setConfirmDeleteWorkerId(workerId);
      return;
    }
    try {
      await deleteFarmWorker(db, workerId, workspaceId);
      setConfirmDeleteWorkerId(null);
      await refreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.farmOpsSaveError);
    }
  }

  function buildWageSlipText(worker: FarmWorker, summary: WorkerWageSummary): string {
    const lines = [
      `${t.labourSlipHeader}: ${worker.name}`,
      `${t.labourDailyWageLabel}: ${formatINR(worker.dailyWage)}`,
      `${t.labourFullDay}: ${summary.fullDays} | ${t.labourHalfDay}: ${summary.halfDays} | ${t.labourAbsent}: ${summary.absentDays}`,
      `${t.labourEarned}: ${formatINR(summary.earnedWages)}`,
      `${t.labourAdvances}: ${formatINR(summary.totalAdvances)}`,
      `${t.labourNetPayable}: ${formatINR(summary.netPayable)}`,
      `${t.date}: ${formatShortDate(todayDateString(), locale)}`,
    ];
    return lines.join('\n');
  }

  async function handleShareWageSlip(worker: FarmWorker, summary: WorkerWageSummary) {
    const message = buildWageSlipText(worker, summary);
    const waPhone = normalizeWhatsAppPhone(worker.phone ?? '');
    try {
      if (waPhone) {
        const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
        const supported = Platform.OS === 'web' || (await Linking.canOpenURL(waUrl));
        if (supported) {
          await Linking.openURL(waUrl);
          return;
        }
      }
      if (Platform.OS === 'web') {
        const copied = await copyToClipboard(message);
        if (copied) {
          showToast(t.labourSlipCopied);
          return;
        }
      }
      await shareTextMessage(message, `${t.labourSlipHeader} - ${worker.name}`);
    } catch {
      const copied = await copyToClipboard(message);
      if (copied) showToast(t.labourSlipCopied);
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
              {t.labourTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.labourSubtitle}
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
            <Ionicons name={showAddForm ? 'chevron-up' : 'person-add-outline'} size={16} color="#fff" />
            <Text style={styles.headerAddBtnText}>{t.labourAddWorker}</Text>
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
          {/* Total Pending Summary + Date Switcher */}
          <View style={styles.summaryStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>{t.labourTotalPending}</Text>
              <Text style={styles.summaryAmount}>
                {formatINR(totalPendingPayable)}
              </Text>
            </View>
            <View style={styles.workerCountPill}>
              <Ionicons name="people-outline" size={15} color={GREEN} />
              <Text style={styles.workerCountText}>
                {workers.length} {t.labourWorkersCount}
              </Text>
            </View>
          </View>

          <View style={styles.dateCard}>
            <View style={styles.dateNavRow}>
              <TouchableOpacity
                onPress={() => setSelectedDate(prev => shiftDateYmd(prev, -1))}
                style={styles.dateStepBtn}
              >
                <Ionicons name="chevron-back" size={18} color={INK} />
              </TouchableOpacity>
              <View style={styles.dateCenter}>
                <Ionicons name="calendar-outline" size={16} color={GREEN} />
                <Text style={styles.dateLabel}>
                  {formatShortDate(selectedDate, locale)}
                </Text>
                <Text style={styles.dateYmd}>({selectedDate})</Text>
              </View>
              <TouchableOpacity
                onPress={() => setSelectedDate(prev => shiftDateYmd(prev, 1))}
                style={styles.dateStepBtn}
              >
                <Ionicons name="chevron-forward" size={18} color={INK} />
              </TouchableOpacity>
            </View>
            <View style={styles.dateQuickRow}>
              <TouchableOpacity
                onPress={() => setSelectedDate(today)}
                style={[styles.dateQuickPill, selectedDate === today && styles.dateQuickPillActive]}
              >
                <Text
                  style={[
                    styles.dateQuickText,
                    selectedDate === today && styles.dateQuickTextActive,
                  ]}
                >
                  {t.labourToday}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSelectedDate(yesterday)}
                style={[
                  styles.dateQuickPill,
                  selectedDate === yesterday && styles.dateQuickPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.dateQuickText,
                    selectedDate === yesterday && styles.dateQuickTextActive,
                  ]}
                >
                  {t.labourYesterday}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Add Worker Form */}
          {showAddForm ? (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="person-add-outline" size={18} color={GREEN} />
                <Text style={styles.cardTitle}>{t.labourAddWorkerTitle}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t.labourWorkerNameLabel}</Text>
              <View style={styles.inputWithMic}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={workerName}
                  onChangeText={setWorkerName}
                  placeholder={t.labourWorkerNamePlaceholder}
                  placeholderTextColor="#94a3b8"
                />
                <VoiceMicButton
                  value={workerName}
                  language={language}
                  onChangeText={spoken => setWorkerName(spoken)}
                  onStatusChange={setVoiceStatus}
                />
              </View>

              <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.labourDailyWageLabel}</Text>
                  <View style={styles.inputWithMic}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={dailyWageText}
                      onChangeText={txt => setDailyWageText(sanitizeTypedPrice(txt))}
                      keyboardType="decimal-pad"
                      placeholder="500"
                      placeholderTextColor="#94a3b8"
                    />
                    <VoiceMicButton
                      value=""
                      language={language}
                      onChangeText={spoken => {
                        const num = extractSpokenPrice(spoken);
                        if (num) setDailyWageText(num);
                      }}
                      onStatusChange={setVoiceStatus}
                    />
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>{t.labourPhoneOptional}</Text>
                  <VoiceTextInput
                    value={workerPhone}
                    onChangeText={setWorkerPhone}
                    numericMode="phone"
                    placeholder="9876543210"
                    language={language}
                    onStatusChange={setVoiceStatus}
                  />
                </View>
              </View>

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <View style={styles.actionRow}>
                <PrimaryButton
                  label={saving ? t.saving : t.labourSaveWorker}
                  onPress={() => {
                    if (!saving) void handleCreateWorker();
                  }}
                />
                {workers.length > 0 ? (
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

          {workers.length === 0 && !loading ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={32} color={MUTED} />
              <Text style={styles.emptyTitle}>{t.labourEmptyTitle}</Text>
              <Text style={styles.emptySub}>{t.labourEmptySub}</Text>
            </View>
          ) : (
            workers.map(worker => {
              const summary = workerSummaries[worker.id] ?? {
                fullDays: 0,
                halfDays: 0,
                absentDays: 0,
                earnedWages: 0,
                totalAdvances: 0,
                netPayable: 0,
                unsettledCount: 0,
              };
              const dateRec = getRecordForDate(worker.id, selectedDate);
              const isDateSettled = Boolean(dateRec?.settled);
              const activeStatus = dateRec && !dateRec.settled ? dateRec.status : null;
              const draftKey = `${worker.id}:${selectedDate}`;
              const advanceValue =
                advanceDrafts[draftKey] ??
                (dateRec && !dateRec.settled && dateRec.advancePaid > 0
                  ? String(dateRec.advancePaid)
                  : '');

              return (
                <View key={worker.id} style={styles.workerCard}>
                  <View style={styles.workerTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.workerName}>{worker.name}</Text>
                      <Text style={styles.workerSub}>
                        {formatINR(worker.dailyWage)}/{t.labourDayUnit}
                        {worker.phone ? ` · ${worker.phone}` : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.payableBadge,
                        summary.netPayable > 0
                          ? styles.payableBadgeDue
                          : summary.netPayable < 0
                            ? styles.payableBadgeAdvance
                            : styles.payableBadgeClear,
                      ]}
                    >
                      <Text style={styles.payableLabel}>{t.labourNetPayable}</Text>
                      <Text
                        style={[
                          styles.payableValue,
                          summary.netPayable > 0
                            ? { color: '#92400e' }
                            : summary.netPayable < 0
                              ? { color: '#1d4ed8' }
                              : { color: GREEN },
                        ]}
                      >
                        {formatINR(summary.netPayable)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.breakdownText}>
                    {summary.unsettledCount > 0
                      ? `${summary.fullDays} ${t.labourFullShort} · ${summary.halfDays} ${t.labourHalfShort} · ${t.labourEarned}: ${formatINR(summary.earnedWages)} − ${t.labourAdvances}: ${formatINR(summary.totalAdvances)}`
                      : t.labourAllSettled}
                  </Text>

                  {isDateSettled ? (
                    <View style={styles.settledDateBanner}>
                      <Ionicons name="checkmark-done-outline" size={15} color={GREEN} />
                      <Text style={styles.settledDateText}>
                        {t.labourDateAlreadySettled} ({dateRec?.status})
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.dateActionLabel}>
                        {t.labourMarkForDate}: {formatShortDate(selectedDate, locale)}
                      </Text>
                      <View style={styles.attendanceRow}>
                        <TouchableOpacity
                          onPress={() => void handleMarkAttendance(worker, 'full')}
                          style={[
                            styles.attBtn,
                            activeStatus === 'full' && styles.attBtnFullActive,
                          ]}
                        >
                          <Ionicons
                            name="checkmark-circle-outline"
                            size={15}
                            color={activeStatus === 'full' ? '#fff' : GREEN}
                          />
                          <Text
                            style={[
                              styles.attBtnText,
                              activeStatus === 'full' && styles.attBtnTextActive,
                            ]}
                          >
                            {t.labourFullDay}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleMarkAttendance(worker, 'half')}
                          style={[
                            styles.attBtn,
                            activeStatus === 'half' && styles.attBtnHalfActive,
                          ]}
                        >
                          <Ionicons
                            name="contrast-outline"
                            size={15}
                            color={activeStatus === 'half' ? '#fff' : '#b45309'}
                          />
                          <Text
                            style={[
                              styles.attBtnText,
                              activeStatus === 'half' && styles.attBtnTextActive,
                            ]}
                          >
                            {t.labourHalfDay}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleMarkAttendance(worker, 'absent')}
                          style={[
                            styles.attBtn,
                            activeStatus === 'absent' && styles.attBtnAbsentActive,
                          ]}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={15}
                            color={activeStatus === 'absent' ? '#fff' : '#dc2626'}
                          />
                          <Text
                            style={[
                              styles.attBtnText,
                              activeStatus === 'absent' && styles.attBtnTextActive,
                            ]}
                          >
                            {t.labourAbsent}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.advanceRow}>
                        <VoiceTextInput
                          value={advanceValue}
                          onChangeText={txt =>
                            setAdvanceDrafts(prev => ({
                              ...prev,
                              [draftKey]: txt,
                            }))
                          }
                          numericMode="decimal"
                          placeholder={t.labourAdvancePlaceholder}
                          language={language}
                          onStatusChange={setVoiceStatus}
                          containerStyle={{ flex: 1, minHeight: 38 }}
                        />
                        <TouchableOpacity
                          onPress={() => void handleSaveAdvance(worker)}
                          style={styles.advanceSaveBtn}
                        >
                          <Ionicons name="cash-outline" size={15} color={INK} />
                          <Text style={styles.advanceSaveText}>{t.labourSaveAdvance}</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}

                  <View style={styles.workerFooterRow}>
                    <TouchableOpacity
                      onPress={() => void handleShareWageSlip(worker, summary)}
                      style={styles.slipBtn}
                    >
                      <Ionicons name="share-social-outline" size={15} color={GREEN} />
                      <Text style={styles.slipBtnText}>{t.labourShareSlip}</Text>
                    </TouchableOpacity>

                    {summary.unsettledCount > 0 ? (
                      <TouchableOpacity
                        onPress={() => void handleSettleWorker(worker)}
                        style={[
                          styles.settleBtn,
                          confirmSettleWorkerId === worker.id && styles.settleBtnConfirm,
                        ]}
                      >
                        <Ionicons name="checkmark-done-outline" size={15} color="#fff" />
                        <Text style={styles.settleBtnText}>
                          {confirmSettleWorkerId === worker.id
                            ? t.labourConfirmSettled
                            : t.labourMarkSettled}
                        </Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      onPress={() => void handleDeleteWorker(worker.id)}
                      style={styles.deleteInlineBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#dc2626" />
                      {confirmDeleteWorkerId === worker.id ? (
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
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
    gap: 5,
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
  summaryStrip: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#fde68a',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryLabel: { fontSize: 12, fontWeight: '700', color: MUTED },
  summaryAmount: { fontSize: 22, fontWeight: '900', color: '#92400e', marginTop: 2 },
  workerCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  workerCountText: { fontSize: 12, fontWeight: '700', color: GREEN },
  dateCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  dateNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateLabel: { fontSize: 15, fontWeight: '800', color: INK },
  dateYmd: { fontSize: 12, color: MUTED },
  dateQuickRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dateQuickPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  dateQuickPillActive: { backgroundColor: LIGHT_GREEN },
  dateQuickText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  dateQuickTextActive: { color: GREEN },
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
  twoColRow: { flexDirection: 'row', gap: 10 },
  twoColRowStack: { flexDirection: 'column', gap: 8 },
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
  workerCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  workerTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  workerName: { fontSize: 16, fontWeight: '800', color: INK },
  workerSub: { fontSize: 12, color: MUTED, marginTop: 2 },
  payableBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'flex-end',
  },
  payableBadgeDue: { backgroundColor: '#fef3c7' },
  payableBadgeAdvance: { backgroundColor: '#dbeafe' },
  payableBadgeClear: { backgroundColor: LIGHT_GREEN },
  payableLabel: { fontSize: 10, fontWeight: '700', color: MUTED },
  payableValue: { fontSize: 15, fontWeight: '900' },
  breakdownText: { fontSize: 12, color: '#475569' },
  settledDateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderRadius: 10,
    padding: 9,
  },
  settledDateText: { fontSize: 12, fontWeight: '700', color: GREEN },
  dateActionLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  attendanceRow: { flexDirection: 'row', gap: 8 },
  attBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  attBtnFullActive: { backgroundColor: GREEN, borderColor: GREEN },
  attBtnHalfActive: { backgroundColor: '#b45309', borderColor: '#b45309' },
  attBtnAbsentActive: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  attBtnText: { fontSize: 12, fontWeight: '700', color: INK },
  attBtnTextActive: { color: '#fff' },
  advanceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  advanceInput: { flex: 1, paddingVertical: 7 },
  advanceSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  advanceSaveText: { fontSize: 12, fontWeight: '700', color: INK },
  workerFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  slipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  slipBtnText: { fontSize: 12, fontWeight: '700', color: GREEN },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  settleBtnConfirm: { backgroundColor: '#b45309' },
  settleBtnText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  deleteInlineBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  deleteConfirmText: { fontSize: 11, fontWeight: '700', color: '#dc2626' },
});
