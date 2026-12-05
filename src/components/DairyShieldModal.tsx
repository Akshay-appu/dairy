import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import {
  addMilkPour,
  DEFAULT_GOVT_SUBSIDY_PER_LITRE,
  deleteDairyCow,
  deleteMilkPour,
  listDairyCows,
  listMilkPours,
  loadDairyPrefs,
  saveDairyPrefs,
  toggleMilkPourAmcsSynced,
  upsertDairyCow,
  type DairyCowRecord,
  type DairyPrefs,
  type DairySpecies,
  type MilkPourRecord,
  type MilkShift,
} from '../db/dairyShieldRepo';
import { addFinanceEntry, listFinanceEntries } from '../db/financeRepo';
import type { FarmProfile, FinanceEntry } from '../db/schema';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { scheduleDairyCowReminder } from '../services/notifications';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import { formatINR, todayDateString } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  addDaysToYmd,
  buildAmcsDisputeSlip,
  buildDairyVetBriefSlip,
  buildWithdrawalWarningText,
  computeCowBreedingRadar,
  computeMonthlyDairyProfit,
  computeRichmondSnf,
  diagnoseMilkSlip,
  evaluateDairyHeatStress,
  getActiveWithdrawalCows,
  parseDairyVoiceCommand,
} from '../vaani/dairyShieldEngine';
import { getDairyUiStrings } from '../vaani/dairyShieldI18n';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLocation } from '../vaani/types';
import {
  speakText,
  startVoiceListening,
  stopSpeaking,
  stopVoiceListening,
  unlockWebAudio,
} from '../vaani/voiceService';
import { fetchLiveWeather, type WeatherSummary } from '../vaani/weatherService';

type DairyTab = 'today' | 'monthly' | 'cows' | 'doctor';

export interface DairyShieldModalProps {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  farmProfile?: FarmProfile | null;
  userLocation?: VaaniLocation | null;
  onClose: () => void;
  onDataChanged?: () => void;
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const dt = new Date(y, m + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function DairyShieldModal({
  visible,
  isMobile,
  db,
  ownerId,
  workspaceId,
  farmProfile,
  userLocation,
  onClose,
  onDataChanged,
}: DairyShieldModalProps) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const { vaaniLang } = useActiveLanguage();
  const ui = getDairyUiStrings(vaaniLang);
  const today = todayDateString();

  const [activeTab, setActiveTab] = useState<DairyTab>('today');
  const [loading, setLoading] = useState(false);
  const [pours, setPours] = useState<MilkPourRecord[]>([]);
  const [cows, setCows] = useState<DairyCowRecord[]>([]);
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>([]);
  const [prefs, setPrefs] = useState<DairyPrefs>({
    subsidyPerLitre: DEFAULT_GOVT_SUBSIDY_PER_LITRE,
    societyName: '',
    paidIncentiveMonths: {},
  });
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Tab 1: Today & Passbook Logger
  const [shift, setShift] = useState<MilkShift>(() =>
    new Date().getHours() >= 14 ? 'evening' : 'morning'
  );
  const [animalType, setAnimalType] = useState<DairySpecies>('cow');
  const [litresText, setLitresText] = useState('');
  const [fatText, setFatText] = useState('');
  const [snfText, setSnfText] = useState('');
  const [clrText, setClrText] = useState('');
  const [rateText, setRateText] = useState('34');
  const [savingPour, setSavingPour] = useState(false);
  const [listeningPour, setListeningPour] = useState(false);
  const [pourInterim, setPourInterim] = useState('');
  const pourTranscriptRef = useRef('');
  const pourProcessedRef = useRef(false);

  // Tab 2: Monthly & Profit
  const [selectedMonth, setSelectedMonth] = useState(() => todayDateString().slice(0, 7));
  const [subsidyRateText, setSubsidyRateText] = useState(String(DEFAULT_GOVT_SUBSIDY_PER_LITRE));
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expenseAmtText, setExpenseAmtText] = useState('');
  const [expenseNoteText, setExpenseNoteText] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  // Tab 3: Cows & Health
  const [cowNameText, setCowNameText] = useState('');
  const [cowSpecies, setCowSpecies] = useState<DairySpecies>('cow');
  const [cowBreedText, setCowBreedText] = useState('');
  const [cowAiDateText, setCowAiDateText] = useState('');
  const [cowWithdrawalDaysText, setCowWithdrawalDaysText] = useState('');
  const [cowMedText, setCowMedText] = useState('');
  const [savingCow, setSavingCow] = useState(false);

  // Tab 4: Slip-Doctor TTS
  const [speakingDoctor, setSpeakingDoctor] = useState(false);

  const fetchSnapshot = useCallback(async () => {
    const [loadedPours, loadedCows, loadedFin, loadedPrefs, loadedWeather] = await Promise.all([
      db ? listMilkPours(db, ownerId, workspaceId, 250).catch(() => []) : Promise.resolve([]),
      db ? listDairyCows(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
      db ? listFinanceEntries(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
      loadDairyPrefs(),
      fetchLiveWeather({ userLocation }).catch(() => null),
    ]);
    return { loadedPours, loadedCows, loadedFin, loadedPrefs, loadedWeather };
  }, [db, ownerId, userLocation, workspaceId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchSnapshot();
      setPours(snap.loadedPours);
      setCows(snap.loadedCows);
      setFinanceEntries(snap.loadedFin);
      setPrefs(snap.loadedPrefs);
      setSubsidyRateText(String(snap.loadedPrefs.subsidyPerLitre));
      if (snap.loadedWeather) setWeather(snap.loadedWeather);
    } finally {
      setLoading(false);
    }
  }, [fetchSnapshot]);

  useEffect(() => {
    if (!visible) {
      stopVoiceListening();
      stopSpeaking();
      return;
    }
    let alive = true;
    void fetchSnapshot().then((snap) => {
      if (!alive) return;
      setPours(snap.loadedPours);
      setCows(snap.loadedCows);
      setFinanceEntries(snap.loadedFin);
      setPrefs(snap.loadedPrefs);
      setSubsidyRateText(String(snap.loadedPrefs.subsidyPerLitre));
      if (snap.loadedWeather) setWeather(snap.loadedWeather);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [visible, fetchSnapshot]);

  useEffect(() => {
    return () => {
      stopVoiceListening();
      stopSpeaking();
    };
  }, []);

  const activeWithdrawalLocks = useMemo(
    () => getActiveWithdrawalCows(cows, today),
    [cows, today]
  );
  const withdrawalWarningText = useMemo(
    () => buildWithdrawalWarningText(activeWithdrawalLocks, vaaniLang),
    [activeWithdrawalLocks, vaaniLang]
  );

  const heatStress = useMemo(() => {
    const temp = weather?.tempC ?? 31;
    const hum = weather?.humidity ?? 65;
    return evaluateDairyHeatStress(temp, hum, vaaniLang);
  }, [vaaniLang, weather]);

  const parsedLitres = Number(litresText) || 0;
  const parsedFat = Number(fatText) || 0;
  const parsedClr = Number(clrText) || 0;
  const parsedSnf = Number(snfText) || (computeRichmondSnf(parsedClr, parsedFat) ?? 0);
  const parsedRate = Number(rateText) || 0;
  const computedAmount = Math.round(parsedLitres * parsedRate * 100) / 100;

  const liveSlipDiagnosis = useMemo(() => {
    const latest = pours[0];
    const fatVal = parsedFat > 0 ? parsedFat : (latest?.fat ?? 0);
    const snfVal = parsedSnf > 0 ? parsedSnf : (latest?.snf ?? 0);
    const clrVal = parsedClr > 0 ? parsedClr : (latest?.clr ?? 0);
    const speciesVal = parsedFat > 0 ? animalType : (latest?.animalType ?? animalType);
    return diagnoseMilkSlip({
      fat: fatVal,
      snf: snfVal,
      clr: clrVal,
      animalType: speciesVal,
      thi: heatStress.thi,
      lang: vaaniLang,
    });
  }, [animalType, heatStress.thi, parsedClr, parsedFat, parsedSnf, pours, vaaniLang]);

  const monthlySummary = useMemo(
    () =>
      computeMonthlyDairyProfit({
        pours,
        financeEntries,
        yearMonth: selectedMonth,
        subsidyPerLitre: prefs.subsidyPerLitre,
      }),
    [financeEntries, pours, prefs.subsidyPerLitre, selectedMonth]
  );

  const isSelectedMonthSubsidyPaid = Boolean(prefs.paidIncentiveMonths[selectedMonth]);

  const showTempToast = (msg: string) => {
    setErrorMsg('');
    setToast(msg);
  };

  const applySpokenPour = useCallback(
    (transcript: string) => {
      const cmd = parseDairyVoiceCommand(transcript, vaaniLang);
      if (cmd && cmd.kind === 'log_pour') {
        setShift(cmd.shift);
        setAnimalType(cmd.animalType);
        setLitresText(String(cmd.litres));
        if (cmd.fat > 0) setFatText(String(cmd.fat));
        if (cmd.snf > 0) setSnfText(String(cmd.snf));
        if (cmd.clr > 0) setClrText(String(cmd.clr));
        if (cmd.ratePerLitre > 0) setRateText(String(cmd.ratePerLitre));
        setErrorMsg('');
      }
    },
    [vaaniLang]
  );

  const handleToggleSpeakPour = async () => {
    unlockWebAudio();
    if (listeningPour) {
      stopVoiceListening();
      setListeningPour(false);
      if (!pourProcessedRef.current && pourTranscriptRef.current.trim()) {
        pourProcessedRef.current = true;
        applySpokenPour(pourTranscriptRef.current);
      }
      setPourInterim('');
      return;
    }

    pourTranscriptRef.current = '';
    pourProcessedRef.current = false;
    setPourInterim('');
    setListeningPour(true);

    await startVoiceListening(
      vaaniLang,
      (transcript, isFinal) => {
        pourTranscriptRef.current = transcript;
        setPourInterim(transcript);
        if (isFinal && !pourProcessedRef.current) {
          pourProcessedRef.current = true;
          setListeningPour(false);
          setPourInterim('');
          applySpokenPour(transcript);
        }
      },
      () => {
        setListeningPour(false);
        if (!pourProcessedRef.current && pourTranscriptRef.current.trim()) {
          pourProcessedRef.current = true;
          applySpokenPour(pourTranscriptRef.current);
        }
        setPourInterim('');
      },
      (err) => {
        setListeningPour(false);
        setPourInterim('');
        if (err) setErrorMsg(err);
      }
    );
  };

  const handleSavePour = async () => {
    if (!db) return;
    if (parsedLitres <= 0) {
      setErrorMsg(ui.invalidLitresError);
      return;
    }
    if (activeWithdrawalLocks.length > 0) {
      unlockWebAudio();
      speakText(formatTextForSpeech(withdrawalWarningText, vaaniLang), vaaniLang);
    }
    setSavingPour(true);
    setErrorMsg('');
    try {
      await addMilkPour(
        db,
        {
          pourDate: today,
          shift,
          animalType,
          litres: parsedLitres,
          fat: parsedFat,
          snf: parsedSnf,
          clr: parsedClr,
          ratePerLitre: parsedRate,
          totalAmount: computedAmount,
          amcsSynced: false,
          societyName: prefs.societyName,
        },
        ownerId,
        workspaceId
      );
      setLitresText('');
      setFatText('');
      setSnfText('');
      setClrText('');
      showTempToast(ui.pourSavedToast);
      onDataChanged?.();
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : ui.invalidLitresError);
    } finally {
      setSavingPour(false);
    }
  };

  const handleToggleAmcsSync = async (pour: MilkPourRecord) => {
    if (!db) return;
    await toggleMilkPourAmcsSynced(db, pour.id, !pour.amcsSynced, workspaceId);
    setPours((prev) =>
      prev.map((p) => (p.id === pour.id ? { ...p, amcsSynced: !p.amcsSynced } : p))
    );
    onDataChanged?.();
  };

  const handleDeletePour = async (pourId: string) => {
    if (!db) return;
    await deleteMilkPour(db, pourId, workspaceId);
    setPours((prev) => prev.filter((p) => p.id !== pourId));
    onDataChanged?.();
  };

  const handleShareWhatsAppText = async (title: string, text: string) => {
    try {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        showTempToast(ui.sharedToast);
        return;
      }
      const canOpen = await Linking.canOpenURL(waUrl).catch(() => false);
      if (canOpen) {
        await Linking.openURL(waUrl);
        showTempToast(ui.sharedToast);
        return;
      }
      const outcome = await shareTextMessage(title, text);
      showTempToast(outcome === 'copied' ? ui.copiedToast : ui.sharedToast);
    } catch {
      const outcome = await shareTextMessage(title, text).catch(() => 'dismissed');
      if (outcome === 'copied') showTempToast(ui.copiedToast);
    }
  };

  const handleShareAmcsProof = async () => {
    const pending = pours.filter((p) => !p.amcsSynced);
    if (pending.length === 0) {
      showTempToast(ui.amcsNoPendingToast);
      return;
    }
    const slip = buildAmcsDisputeSlip({
      farmerName: farmProfile?.farmerName || farmProfile?.ownerName || '',
      societyName: prefs.societyName,
      pendingPours: pending,
      lang: vaaniLang,
    });
    await handleShareWhatsAppText(ui.shareAmcsDisputeBtn, slip);
  };

  const handleUpdateSubsidyRate = async (raw: string) => {
    const clean = sanitizeTypedPrice(raw);
    setSubsidyRateText(clean);
    const val = Number(clean);
    if (Number.isFinite(val) && val >= 0) {
      const updated = await saveDairyPrefs({ subsidyPerLitre: val });
      setPrefs(updated);
    }
  };

  const handleToggleSubsidyPaid = async (paid: boolean) => {
    const updated = await saveDairyPrefs({
      paidIncentiveMonths: { [selectedMonth]: paid },
    });
    setPrefs(updated);
  };

  const handleSaveDairyExpense = async () => {
    if (!db) return;
    const amt = Number(expenseAmtText) || 0;
    if (amt <= 0) return;
    setSavingExpense(true);
    try {
      const note = expenseNoteText.trim() || 'Dairy cattle feed / vet';
      await addFinanceEntry(
        db,
        {
          type: 'expense',
          amount: amt,
          category: 'Dairy / Cattle Feed',
          date: today,
          notes: note,
        },
        ownerId,
        workspaceId
      );
      setExpenseAmtText('');
      setExpenseNoteText('');
      setShowExpenseForm(false);
      showTempToast(ui.expenseSavedToast);
      onDataChanged?.();
      await loadAll();
    } finally {
      setSavingExpense(false);
    }
  };

  const handleSaveCow = async () => {
    if (!db || !cowNameText.trim()) return;
    setSavingCow(true);
    try {
      const wDays = Math.max(0, Math.floor(Number(cowWithdrawalDaysText) || 0));
      const withdrawalUntil = wDays > 0 ? addDaysToYmd(today, wDays) : null;
      await upsertDairyCow(
        db,
        {
          name: cowNameText.trim(),
          species: cowSpecies,
          breed: cowBreedText.trim(),
          lastAiDate: cowAiDateText.trim() || null,
          lastHeatDate: cowAiDateText.trim() || null,
          ...(wDays > 0
            ? {
                withdrawalUntilDate: withdrawalUntil,
                withdrawalMedicine: cowMedText.trim() || 'Antibiotic injection',
              }
            : {}),
        },
        ownerId,
        workspaceId
      );
      setCowNameText('');
      setCowBreedText('');
      setCowAiDateText('');
      setCowWithdrawalDaysText('');
      setCowMedText('');
      showTempToast(ui.cowSavedToast);
      onDataChanged?.();
      await loadAll();
    } finally {
      setSavingCow(false);
    }
  };

  const handleClearCowWithdrawal = async (cow: DairyCowRecord) => {
    if (!db) return;
    await upsertDairyCow(
      db,
      {
        id: cow.id,
        name: cow.name,
        withdrawalUntilDate: null,
        withdrawalMedicine: '',
      },
      ownerId,
      workspaceId
    );
    await loadAll();
  };

  const handleScheduleCowAlarm = async (cowName: string, label: string, dateYmd: string) => {
    const res = await scheduleDairyCowReminder({
      identifier: `dairy-${cowName.toLowerCase().replace(/\s+/g, '-')}-${dateYmd}`,
      title: `${ui.modalTitle}: ${cowName}`,
      body: `${label} (${dateYmd})`,
      targetDateYmd: dateYmd,
    });
    showTempToast(res.isWebFallback ? ui.alarmWebToast : ui.alarmSetToast);
  };

  const handleShareVetBrief = async () => {
    const slip = buildDairyVetBriefSlip({
      farmerName: farmProfile?.farmerName || farmProfile?.ownerName || '',
      locationLabel: userLocation?.displayLabel || '',
      pours,
      cows,
      weather,
      lang: vaaniLang,
    });
    await handleShareWhatsAppText(ui.shareVetBriefBtn, slip);
  };

  const handleListenDoctorAloud = () => {
    unlockWebAudio();
    if (speakingDoctor) {
      stopSpeaking();
      setSpeakingDoctor(false);
      return;
    }
    const parts = [
      withdrawalWarningText,
      `${ui.thiMeterTitle}: THI ${heatStress.thi}. ${heatStress.headline}. ${heatStress.advice}`,
      liveSlipDiagnosis.spokenSummary,
    ].filter(Boolean);
    const formatted = formatTextForSpeech(parts.join(' '), vaaniLang);
    setSpeakingDoctor(true);
    speakText(formatted, vaaniLang, () => setSpeakingDoctor(false));
  };

  const handleListenWithdrawalWarning = () => {
    if (!withdrawalWarningText) return;
    unlockWebAudio();
    speakText(formatTextForSpeech(withdrawalWarningText, vaaniLang), vaaniLang);
  };

  const handleClose = () => {
    stopVoiceListening();
    stopSpeaking();
    setListeningPour(false);
    setSpeakingDoctor(false);
    onClose();
  };

  const thiColor =
    heatStress.severity === 'severe' || heatStress.severity === 'alert'
      ? '#C62828'
      : heatStress.severity === 'caution'
        ? '#B45309'
        : GREEN;

  const thiPercent = Math.max(8, Math.min(100, Math.round(((heatStress.thi - 60) / 32) * 100)));
  const pendingAmcsCount = pours.filter((p) => !p.amcsSynced).length;
  const latestPourWithClr = pours.find((p) => p.clr > 0 && p.fat > 0) ?? null;
  const richmondExpected = latestPourWithClr
    ? computeRichmondSnf(latestPourWithClr.clr, latestPourWithClr.fat)
    : computeRichmondSnf(parsedClr, parsedFat);
  const richmondMeasured = latestPourWithClr ? latestPourWithClr.snf : parsedSnf;
  const richmondMismatch =
    richmondExpected !== null &&
    richmondMeasured > 0 &&
    Math.abs(richmondMeasured - richmondExpected) >= 0.45;

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.backdrop, !isMobile && styles.backdropDesktop]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.sheet,
            !isMobile && styles.sheetDesktop,
            isMobile && {
              flex: 1,
              width: '100%',
              marginTop: Math.max(topInset, 8),
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerBadge}>
              <Ionicons name="shield-checkmark" size={18} color={GREEN} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {ui.modalTitle}
              </Text>
              <Text style={styles.headerSub} numberOfLines={2}>
                {ui.modalSubtitle}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={ui.closeBtn}
            >
              <Ionicons name="close" size={22} color={MUTED} />
            </TouchableOpacity>
          </View>

          {/* 4 Sub-Tab Switcher */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsContent}
          >
            {(
              [
                { id: 'today', label: ui.tabToday, icon: 'water-outline' },
                { id: 'monthly', label: ui.tabMonthly, icon: 'cash-outline' },
                { id: 'cows', label: ui.tabCows, icon: 'heart-outline' },
                { id: 'doctor', label: ui.tabDoctor, icon: 'medkit-outline' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => {
                    setActiveTab(tab.id);
                    setErrorMsg('');
                  }}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons
                    name={tab.icon}
                    size={14}
                    color={active ? '#FFFFFF' : GREEN}
                  />
                  <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView
            style={styles.body}
            contentContainerStyle={[
              styles.bodyContent,
              { paddingBottom: Math.max(24, insets.bottom + 14) },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {/* High-Visibility Red Antibiotic Milk Withdrawal Lock Warning */}
            {activeWithdrawalLocks.length > 0 && (
              <View style={styles.withdrawalAlertBanner}>
                <View style={styles.withdrawalAlertTop}>
                  <Ionicons name="warning" size={18} color="#FFFFFF" />
                  <Text style={styles.withdrawalAlertTitle}>{ui.withdrawalLockTitle}</Text>
                </View>
                <Text style={styles.withdrawalAlertBody}>{withdrawalWarningText}</Text>
                <TouchableOpacity
                  onPress={handleListenWithdrawalWarning}
                  style={styles.withdrawalHearBtn}
                >
                  <Ionicons name="volume-high-outline" size={14} color="#991B1B" />
                  <Text style={styles.withdrawalHearBtnText}>{ui.listenWarningBtn}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!!toast && (
              <View style={styles.toastBox}>
                <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} />
                <Text style={styles.toastText}>{toast}</Text>
              </View>
            )}
            {!!errorMsg && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={15} color={DANGER} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            {loading && pours.length === 0 && cows.length === 0 ? (
              <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={GREEN} />
              </View>
            ) : null}

            {/* TAB 1: TODAY & PASSBOOK */}
            {activeTab === 'today' && (
              <>
                <View style={styles.card}>
                  {/* Shift + Species + Speak Pour Mic */}
                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => setShift('morning')}
                      style={[styles.chip, shift === 'morning' && styles.chipActive]}
                    >
                      <Ionicons
                        name="sunny-outline"
                        size={13}
                        color={shift === 'morning' ? '#FFFFFF' : GREEN}
                      />
                      <Text style={[styles.chipText, shift === 'morning' && styles.chipTextActive]}>
                        {ui.shiftMorning}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setShift('evening')}
                      style={[styles.chip, shift === 'evening' && styles.chipActive]}
                    >
                      <Ionicons
                        name="moon-outline"
                        size={13}
                        color={shift === 'evening' ? '#FFFFFF' : GREEN}
                      />
                      <Text style={[styles.chipText, shift === 'evening' && styles.chipTextActive]}>
                        {ui.shiftEvening}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setAnimalType('cow')}
                      style={[styles.chip, animalType === 'cow' && styles.chipBlueActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          animalType === 'cow' && styles.chipTextActive,
                        ]}
                      >
                        {ui.speciesCow}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setAnimalType('buffalo')}
                      style={[styles.chip, animalType === 'buffalo' && styles.chipBlueActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          animalType === 'buffalo' && styles.chipTextActive,
                        ]}
                      >
                        {ui.speciesBuffalo}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void handleToggleSpeakPour()}
                      style={[styles.micBtn, listeningPour && styles.micBtnActive]}
                    >
                      <Ionicons
                        name={listeningPour ? 'stop-circle' : 'mic-outline'}
                        size={14}
                        color="#FFFFFF"
                      />
                      <Text style={styles.micBtnText}>
                        {listeningPour ? ui.stopListeningBtn : ui.speakPourBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {listeningPour && (
                    <View style={styles.listeningBox}>
                      <Ionicons name="radio-outline" size={14} color={GREEN} />
                      <Text style={styles.listeningText}>
                        {pourInterim || ui.listeningHint}
                      </Text>
                    </View>
                  )}

                  {/* Quick Numeric Grid */}
                  <View style={styles.grid3}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.litresLabel}</Text>
                      <TextInput
                        value={litresText}
                        onChangeText={(v) => setLitresText(sanitizeTypedPrice(v))}
                        placeholder="12.5"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.fatLabel}</Text>
                      <TextInput
                        value={fatText}
                        onChangeText={(v) => setFatText(sanitizeTypedPrice(v))}
                        placeholder="3.6"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.snfLabel}</Text>
                      <TextInput
                        value={snfText}
                        onChangeText={(v) => setSnfText(sanitizeTypedPrice(v))}
                        placeholder="8.5"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.clrLabel}</Text>
                      <TextInput
                        value={clrText}
                        onChangeText={(v) => setClrText(sanitizeTypedPrice(v))}
                        placeholder="29"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.rateLabel}</Text>
                      <TextInput
                        value={rateText}
                        onChangeText={(v) => setRateText(sanitizeTypedPrice(v))}
                        placeholder="34"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.fieldLabel}>{ui.amountLabel}</Text>
                      <View style={styles.amountReadonly}>
                        <Text style={styles.amountReadonlyText}>{formatINR(computedAmount)}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Live Slip-Doctor Banner */}
                  <View
                    style={[
                      styles.diagnosisBanner,
                      liveSlipDiagnosis.severity === 'alert'
                        ? styles.diagAlert
                        : liveSlipDiagnosis.severity === 'caution'
                          ? styles.diagCaution
                          : styles.diagGood,
                    ]}
                  >
                    <Ionicons
                      name={
                        liveSlipDiagnosis.severity === 'alert'
                          ? 'alert-circle-outline'
                          : liveSlipDiagnosis.severity === 'caution'
                            ? 'warning-outline'
                            : 'checkmark-circle-outline'
                      }
                      size={16}
                      color={
                        liveSlipDiagnosis.severity === 'alert'
                          ? '#B91C1C'
                          : liveSlipDiagnosis.severity === 'caution'
                            ? '#B45309'
                            : GREEN
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.diagTitle}>{liveSlipDiagnosis.headline}</Text>
                      <Text style={styles.diagDetail}>{liveSlipDiagnosis.tips[0]}</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => void handleSavePour()}
                    disabled={savingPour}
                    style={[styles.primaryBtn, savingPour && { opacity: 0.7 }]}
                  >
                    {savingPour ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {savingPour ? ui.savingBtn : ui.savePourBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Passbook + AMCS Sync Check */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sectionTitle}>{ui.passbookHeading}</Text>
                      <Text style={styles.sectionSub}>{ui.amcsTapToVerifyHint}</Text>
                    </View>
                    {pendingAmcsCount > 0 && (
                      <TouchableOpacity
                        onPress={() => void handleShareAmcsProof()}
                        style={styles.waMiniBtn}
                      >
                        <Ionicons name="logo-whatsapp" size={14} color={GREEN} />
                        <Text style={styles.waMiniBtnText}>{ui.shareAmcsDisputeBtn}</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {pours.length === 0 ? (
                    <Text style={styles.emptyText}>{ui.noPoursYet}</Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {pours.slice(0, 20).map((pour) => {
                        const fatLow = pour.fat > 0 && pour.fat < (pour.animalType === 'buffalo' ? 5.5 : 3.5);
                        return (
                          <View key={pour.id} style={styles.pourRow}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.pourTitle}>
                                {pour.pourDate} ·{' '}
                                {pour.shift === 'evening' ? ui.shiftEvening : ui.shiftMorning} ·{' '}
                                {pour.litres} L
                              </Text>
                              <Text style={styles.pourMeta}>
                                <Text style={fatLow ? { color: '#B91C1C', fontWeight: '800' } : undefined}>
                                  FAT {pour.fat}%
                                </Text>
                                {pour.snf > 0 ? ` · SNF ${pour.snf}%` : ''}
                                {pour.clr > 0 ? ` · CLR ${pour.clr}` : ''} · {formatINR(pour.totalAmount)}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => void handleToggleAmcsSync(pour)}
                              style={[
                                styles.amcsBadge,
                                pour.amcsSynced ? styles.amcsSynced : styles.amcsPending,
                              ]}
                            >
                              <Ionicons
                                name={pour.amcsSynced ? 'checkmark-circle' : 'time-outline'}
                                size={12}
                                color={pour.amcsSynced ? '#15803D' : '#B45309'}
                              />
                              <Text
                                style={[
                                  styles.amcsBadgeText,
                                  { color: pour.amcsSynced ? '#15803D' : '#B45309' },
                                ]}
                              >
                                {pour.amcsSynced ? ui.amcsSyncedBadge : ui.amcsPendingBadge}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => void handleDeletePour(pour.id)}
                              hitSlop={6}
                              style={{ padding: 4 }}
                            >
                              <Ionicons name="trash-outline" size={15} color={MUTED} />
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </>
            )}

            {/* TAB 2: MONTHLY & PROFIT */}
            {activeTab === 'monthly' && (
              <>
                <View style={styles.card}>
                  <View style={styles.monthHeaderRow}>
                    <TouchableOpacity
                      onPress={() => setSelectedMonth((m) => shiftYearMonth(m, -1))}
                      style={styles.monthNavBtn}
                    >
                      <Ionicons name="chevron-back" size={16} color={GREEN} />
                      <Text style={styles.monthNavText}>{ui.prevMonthBtn}</Text>
                    </TouchableOpacity>
                    <Text style={styles.monthTitle}>{selectedMonth}</Text>
                    <TouchableOpacity
                      onPress={() => setSelectedMonth((m) => shiftYearMonth(m, 1))}
                      style={styles.monthNavBtn}
                    >
                      <Text style={styles.monthNavText}>{ui.nextMonthBtn}</Text>
                      <Ionicons name="chevron-forward" size={16} color={GREEN} />
                    </TouchableOpacity>
                  </View>

                  {/* AMCS Monthly Quality Metrics */}
                  <View style={styles.kpiGrid}>
                    <View style={styles.kpiTile}>
                      <Text style={styles.kpiLabel}>{ui.totalQtyLabel}</Text>
                      <Text style={styles.kpiVal}>{monthlySummary.totalLitres} L</Text>
                    </View>
                    <View
                      style={[
                        styles.kpiTile,
                        monthlySummary.avgFat > 0 && monthlySummary.avgFat < 3.5 && styles.kpiTileWarn,
                      ]}
                    >
                      <Text style={styles.kpiLabel}>{ui.avgFatLabel}</Text>
                      <Text
                        style={[
                          styles.kpiVal,
                          monthlySummary.avgFat > 0 &&
                            monthlySummary.avgFat < 3.5 && { color: '#B91C1C' },
                        ]}
                      >
                        {monthlySummary.avgFat}%
                      </Text>
                    </View>
                    <View style={styles.kpiTile}>
                      <Text style={styles.kpiLabel}>{ui.avgSnfLabel}</Text>
                      <Text style={styles.kpiVal}>{monthlySummary.avgSnf}%</Text>
                    </View>
                    <View style={styles.kpiTile}>
                      <Text style={styles.kpiLabel}>{ui.avgClrLabel}</Text>
                      <Text style={styles.kpiVal}>{monthlySummary.avgClr}</Text>
                    </View>
                  </View>

                  {/* Payout, Govt Incentive (Ksheera Dhare), Expenses & Net Profit */}
                  <View style={styles.profitBreakdownBox}>
                    <View style={styles.profitRow}>
                      <Text style={styles.profitLabel}>{ui.milkPayoutLabel}</Text>
                      <Text style={styles.profitVal}>
                        {formatINR(monthlySummary.totalMilkPayout)}
                      </Text>
                    </View>

                    <View style={styles.profitRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.profitLabel}>{ui.govtIncentiveLabel}</Text>
                        <View style={styles.subsidyControlsRow}>
                          <Text style={styles.miniMuted}>{ui.subsidyRateLabel}:</Text>
                          <TextInput
                            value={subsidyRateText}
                            onChangeText={(v) => void handleUpdateSubsidyRate(v)}
                            keyboardType="decimal-pad"
                            style={styles.subsidyInput}
                          />
                          <Switch
                            value={isSelectedMonthSubsidyPaid}
                            onValueChange={(v) => void handleToggleSubsidyPaid(v)}
                            trackColor={{ false: '#CBD5E1', true: '#81C784' }}
                            thumbColor={isSelectedMonthSubsidyPaid ? GREEN : '#F8FAFC'}
                          />
                          <Text style={styles.miniBadgeText}>
                            {isSelectedMonthSubsidyPaid
                              ? ui.incentivePaidLabel
                              : ui.incentivePendingLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.profitVal, { color: GREEN }]}>
                        +{formatINR(monthlySummary.expectedGovtIncentive)}
                      </Text>
                    </View>

                    <View style={styles.profitRow}>
                      <Text style={styles.profitLabel}>{ui.feedVetExpensesLabel}</Text>
                      <Text style={[styles.profitVal, { color: DANGER }]}>
                        -{formatINR(monthlySummary.dairyExpenses)}
                      </Text>
                    </View>

                    <View style={styles.netProfitHero}>
                      <Text style={styles.netProfitLabel}>{ui.trueNetProfitLabel}</Text>
                      <Text
                        style={[
                          styles.netProfitAmount,
                          monthlySummary.takeHomeDairyProfit < 0 && { color: DANGER },
                        ]}
                      >
                        {formatINR(monthlySummary.takeHomeDairyProfit)}
                      </Text>
                    </View>
                  </View>

                  {/* Quick Add Feed / Vet Expense */}
                  <TouchableOpacity
                    onPress={() => setShowExpenseForm((v) => !v)}
                    style={styles.secondaryBtn}
                  >
                    <Ionicons name="add-circle-outline" size={16} color={GREEN} />
                    <Text style={styles.secondaryBtnText}>{ui.addDairyExpenseBtn}</Text>
                  </TouchableOpacity>

                  {showExpenseForm && (
                    <View style={styles.inlineSubCard}>
                      <TextInput
                        value={expenseAmtText}
                        onChangeText={(v) => setExpenseAmtText(sanitizeTypedPrice(v))}
                        placeholder={ui.expenseAmountPlaceholder}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                      <TextInput
                        value={expenseNoteText}
                        onChangeText={setExpenseNoteText}
                        placeholder={ui.expenseNotePlaceholder}
                        placeholderTextColor="#94A3B8"
                        style={styles.textField}
                      />
                      <TouchableOpacity
                        onPress={() => void handleSaveDairyExpense()}
                        disabled={savingExpense}
                        style={styles.primaryBtn}
                      >
                        <Text style={styles.primaryBtnText}>{ui.saveExpenseBtn}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </>
            )}

            {/* TAB 3: COWS & HEALTH */}
            {activeTab === 'cows' && (
              <>
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.sectionTitle}>{ui.addCowBtn}</Text>
                    <TouchableOpacity
                      onPress={() => void handleShareVetBrief()}
                      style={styles.waMiniBtn}
                    >
                      <Ionicons name="logo-whatsapp" size={14} color={GREEN} />
                      <Text style={styles.waMiniBtnText}>{ui.shareVetBriefBtn}</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => setCowSpecies('cow')}
                      style={[styles.chip, cowSpecies === 'cow' && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, cowSpecies === 'cow' && styles.chipTextActive]}>
                        {ui.speciesCow}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setCowSpecies('buffalo')}
                      style={[styles.chip, cowSpecies === 'buffalo' && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, cowSpecies === 'buffalo' && styles.chipTextActive]}
                      >
                        {ui.speciesBuffalo}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fieldLabel}>{ui.cowNameLabel}</Text>
                  <TextInput
                    value={cowNameText}
                    onChangeText={setCowNameText}
                    placeholder={ui.cowNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textField}
                  />

                  <Text style={styles.fieldLabel}>{ui.cowBreedLabel}</Text>
                  <TextInput
                    value={cowBreedText}
                    onChangeText={setCowBreedText}
                    placeholder={ui.cowBreedPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textField}
                  />

                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.fieldLabel}>{ui.aiOrHeatDateLabel}</Text>
                    <TouchableOpacity onPress={() => setCowAiDateText(today)}>
                      <Text style={styles.linkText}>{today}</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    value={cowAiDateText}
                    onChangeText={setCowAiDateText}
                    placeholder={ui.aiDatePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textField}
                  />

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{ui.withdrawalDaysLabel}</Text>
                      <TextInput
                        value={cowWithdrawalDaysText}
                        onChangeText={(v) => setCowWithdrawalDaysText(v.replace(/[^0-9]/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="number-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={{ flex: 1.4 }}>
                      <Text style={styles.fieldLabel}>{ui.withdrawalMedLabel}</Text>
                      <TextInput
                        value={cowMedText}
                        onChangeText={setCowMedText}
                        placeholder={ui.withdrawalMedPlaceholder}
                        placeholderTextColor="#94A3B8"
                        style={styles.textField}
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => void handleSaveCow()}
                    disabled={savingCow || !cowNameText.trim()}
                    style={[styles.primaryBtn, (savingCow || !cowNameText.trim()) && { opacity: 0.6 }]}
                  >
                    <Ionicons name="save-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{ui.saveCowBtn}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>{ui.cowsHeading}</Text>
                  {cows.length === 0 ? (
                    <Text style={styles.emptyText}>{ui.noCowsYet}</Text>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {cows.map((cow) => {
                        const radar = computeCowBreedingRadar(cow, today);
                        const hasLock = Boolean(
                          cow.withdrawalUntilDate && cow.withdrawalUntilDate >= today
                        );
                        return (
                          <View key={cow.id} style={styles.cowCard}>
                            <View style={styles.cardHeaderRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.cowTitle}>
                                  {cow.name} ({cow.species === 'buffalo' ? ui.speciesBuffalo : ui.speciesCow})
                                </Text>
                                {!!cow.breed && <Text style={styles.pourMeta}>{cow.breed}</Text>}
                              </View>
                              <TouchableOpacity
                                onPress={() => db && void deleteDairyCow(db, cow.id, workspaceId).then(loadAll)}
                                hitSlop={6}
                              >
                                <Ionicons name="trash-outline" size={16} color={MUTED} />
                              </TouchableOpacity>
                            </View>

                            {hasLock && (
                              <View style={styles.cowLockStrip}>
                                <Ionicons name="alert-circle" size={15} color="#B91C1C" />
                                <Text style={styles.cowLockText}>
                                  {ui.withdrawalLockUntil} {cow.withdrawalUntilDate}
                                  {cow.withdrawalMedicine ? ` (${cow.withdrawalMedicine})` : ''}
                                </Text>
                                <TouchableOpacity
                                  onPress={() => void handleClearCowWithdrawal(cow)}
                                  style={styles.clearLockBtn}
                                >
                                  <Text style={styles.clearLockText}>{ui.clearLockBtn}</Text>
                                </TouchableOpacity>
                              </View>
                            )}

                            {radar && (
                              <View style={styles.milestonesBox}>
                                {(
                                  [
                                    {
                                      label: ui.repeatHeatLabel,
                                      date: radar.repeatHeatPeakDate,
                                      daysLeft: radar.repeatHeatDaysLeft,
                                    },
                                    {
                                      label: ui.pregCheckLabel,
                                      date: radar.pregnancyCheckDate,
                                      daysLeft: radar.pregnancyCheckDaysLeft,
                                    },
                                    {
                                      label: ui.dryOffLabel,
                                      date: radar.dryOffDate,
                                      daysLeft: radar.dryOffDaysLeft,
                                    },
                                    {
                                      label: ui.calvingPrepLabel,
                                      date: radar.calvingPrepDate,
                                      daysLeft: radar.calvingPrepDaysLeft,
                                    },
                                  ]
                                ).map((m) => (
                                  <View key={m.label} style={styles.milestoneRow}>
                                    <View style={{ flex: 1 }}>
                                      <Text style={styles.milestoneLabel}>{m.label}</Text>
                                      <Text style={styles.milestoneDate}>
                                        {m.date} ·{' '}
                                        {m.daysLeft <= 0
                                          ? ui.dueTodayLabel
                                          : `${m.daysLeft} ${ui.daysLeftSuffix}`}
                                      </Text>
                                    </View>
                                    <TouchableOpacity
                                      onPress={() =>
                                        void handleScheduleCowAlarm(cow.name, m.label, m.date)
                                      }
                                      style={styles.alarmPill}
                                    >
                                      <Ionicons name="alarm-outline" size={13} color={GREEN} />
                                      <Text style={styles.alarmPillText}>{ui.setAlarmBtn}</Text>
                                    </TouchableOpacity>
                                  </View>
                                ))}
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </>
            )}

            {/* TAB 4: SLIP-DOCTOR INSIGHTS */}
            {activeTab === 'doctor' && (
              <>
                {/* Live THI Heat-Stress Meter */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="thermometer-outline" size={18} color={thiColor} />
                      <Text style={styles.sectionTitle}>{ui.thiMeterTitle}</Text>
                    </View>
                    <View style={[styles.thiBadge, { backgroundColor: `${thiColor}18`, borderColor: thiColor }]}>
                      <Text style={[styles.thiBadgeText, { color: thiColor }]}>
                        THI {heatStress.thi}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.thiTrack}>
                    <View
                      style={[
                        styles.thiFill,
                        { width: `${thiPercent}%`, backgroundColor: thiColor },
                      ]}
                    />
                  </View>

                  <Text style={[styles.diagTitle, { color: thiColor }]}>
                    {heatStress.headline} ({heatStress.tempC}°C · {heatStress.humidityPct}%)
                  </Text>
                  <Text style={styles.diagDetail}>{heatStress.advice}</Text>
                </View>

                {/* Richmond SNF Calibration Check */}
                <View style={styles.card}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="flask-outline" size={17} color={GREEN} />
                    <Text style={styles.sectionTitle}>{ui.richmondTitle}</Text>
                  </View>
                  {richmondExpected !== null ? (
                    <>
                      <View style={styles.kpiGrid}>
                        <View style={styles.kpiTile}>
                          <Text style={styles.kpiLabel}>{ui.richmondExpectedLabel}</Text>
                          <Text style={styles.kpiVal}>{richmondExpected}%</Text>
                        </View>
                        <View style={[styles.kpiTile, richmondMismatch && styles.kpiTileWarn]}>
                          <Text style={styles.kpiLabel}>{ui.richmondMeasuredLabel}</Text>
                          <Text style={styles.kpiVal}>{richmondMeasured}%</Text>
                        </View>
                      </View>
                      <Text style={styles.diagDetail}>
                        {richmondMismatch ? ui.richmondMismatchText : ui.richmondOkText}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.diagDetail}>{ui.richmondNeedDataText}</Text>
                  )}
                </View>

                {/* Village Ration & FAT Recovery Advice + Listen Aloud */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="leaf-outline" size={17} color={GREEN} />
                      <Text style={styles.sectionTitle}>{ui.rationDoctorTitle}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleListenDoctorAloud}
                      style={[styles.listenBtn, speakingDoctor && styles.micBtnActive]}
                    >
                      <Ionicons
                        name={speakingDoctor ? 'stop-circle-outline' : 'volume-high-outline'}
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text style={styles.micBtnText}>
                        {speakingDoctor ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.diagTitle}>{liveSlipDiagnosis.headline}</Text>
                  {liveSlipDiagnosis.tips.map((tip, idx) => (
                    <View key={idx} style={styles.tipRow}>
                      <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} />
                      <Text style={styles.diagDetail}>{tip}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 14, 0.72)',
  },
  backdropDesktop: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#F4F9F5',
    overflow: 'hidden',
  },
  sheetDesktop: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '92%',
    height: '92%',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#DCE8DE',
  },
  headerBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: INK,
  },
  headerSub: {
    fontSize: 11,
    color: MUTED,
    marginTop: 1,
  },
  closeBtn: {
    padding: 5,
  },
  tabsScroll: {
    flexGrow: 0,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2ECE4',
  },
  tabsContent: {
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F1F7F2',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  tabPillActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  tabPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 12,
    gap: 12,
  },
  withdrawalAlertBanner: {
    backgroundColor: '#B91C1C',
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  withdrawalAlertTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  withdrawalAlertTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  withdrawalAlertBody: {
    color: '#FEE2E2',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  withdrawalHearBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  withdrawalHearBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991B1B',
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: DANGER,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  sectionSub: {
    fontSize: 11,
    color: MUTED,
    marginTop: 1,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F1F7F2',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  chipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  chipBlueActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  micBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  micBtnActive: {
    backgroundColor: '#C62828',
  },
  micBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  listeningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    padding: 9,
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: INK,
  },
  grid3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldCol: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
    gap: 3,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  numInput: {
    height: 38,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 9,
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    backgroundColor: '#FAFDFB',
  },
  textField: {
    height: 38,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 10,
    fontSize: 13,
    color: INK,
    backgroundColor: '#FAFDFB',
  },
  amountReadonly: {
    height: 38,
    borderRadius: 9,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  amountReadonlyText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
  diagnosisBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 11,
    padding: 10,
    borderWidth: 1,
  },
  diagGood: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  diagCaution: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  diagAlert: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  diagTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  diagDetail: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    color: GREEN,
    fontSize: 13,
    fontWeight: '800',
  },
  waMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  waMiniBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  emptyText: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 10,
  },
  pourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#E2ECE4',
    borderRadius: 11,
    padding: 10,
  },
  pourTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  pourMeta: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
  },
  amcsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  amcsSynced: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  amcsPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  amcsBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  monthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: LIGHT_GREEN,
  },
  monthNavText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: INK,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiTile: {
    flex: 1,
    minWidth: 110,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#DCECE0',
    borderRadius: 12,
    padding: 10,
  },
  kpiTileWarn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  kpiVal: {
    fontSize: 16,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  profitBreakdownBox: {
    backgroundColor: '#FAFDFB',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  profitLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: INK,
  },
  profitVal: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  subsidyControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  miniMuted: {
    fontSize: 11,
    color: MUTED,
  },
  subsidyInput: {
    width: 54,
    height: 30,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 7,
    paddingHorizontal: 6,
    fontSize: 12,
    fontWeight: '800',
    color: INK,
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
  },
  miniBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  netProfitHero: {
    borderTopWidth: 1.5,
    borderTopColor: '#A5D6A7',
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  netProfitLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  netProfitAmount: {
    fontSize: 20,
    fontWeight: '900',
    color: GREEN,
  },
  inlineSubCard: {
    backgroundColor: '#F4FAF5',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    gap: 8,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
    textDecorationLine: 'underline',
  },
  cowCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 8,
  },
  cowTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  cowLockStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 9,
    padding: 8,
  },
  cowLockText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    color: '#991B1B',
  },
  clearLockBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  clearLockText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
  },
  milestonesBox: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#E5EFE7',
    paddingTop: 7,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  milestoneLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  milestoneDate: {
    fontSize: 11,
    color: MUTED,
  },
  alarmPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  alarmPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  thiBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  thiBadgeText: {
    fontSize: 12,
    fontWeight: '900',
  },
  thiTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  thiFill: {
    height: '100%',
    borderRadius: 999,
  },
  listenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
});
