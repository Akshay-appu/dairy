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
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';
import {
  addDairyDungCheck,
  addDairyWeightLog,
  addMilkPour,
  DEFAULT_GOVT_SUBSIDY_PER_LITRE,
  deleteDairyCow,
  deleteDairyDungCheck,
  deleteDairyWeightLog,
  deleteMilkPour,
  getActiveChillSession,
  listDairyCows,
  listDairyDungChecks,
  listDairyWeightLogs,
  listMilkPours,
  loadDairyPrefs,
  saveDairyPrefs,
  startDairyChillSession,
  toggleMilkPourAmcsSynced,
  updateDairyChillSession,
  upsertDairyCow,
  type DairyChillSessionRecord,
  type DairyCowRecord,
  type DairyDungCheckRecord,
  type DairyPrefs,
  type DairySpecies,
  type DairyWeightLogRecord,
  type DungScore,
  type MilkPourRecord,
  type MilkShift,
} from '../db/dairyShieldRepo';
import { addFinanceEntry, listFinanceEntries } from '../db/financeRepo';
import type { FarmProfile, FinanceEntry } from '../db/schema';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { scheduleDairyCowReminder } from '../services/notifications';
import {
  findNearbyVets,
  getVetFinderUiStrings,
  type VetFinderResult,
} from '../services/vetFinderService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import { formatINR, todayDateString } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import {
  clearColostrumTimer,
  computeChillCountdownState,
  computeColostrumRemaining,
  computeLactationStaggerForecast,
  computeSafeChillMinutes,
  computeSchaefferWeight,
  evaluateDungScore,
  evaluateGreenGuardFodder,
  evaluateTransition42Cows,
  fetchRecentRainfallContext,
  loadColostrumTimer,
  scheduleChillClockWarning,
  startColostrumTimer,
  type ColostrumTimerState,
  type GreenGuardFodderType,
  type RecentRainfallContext,
} from '../vaani/dairyCareSuite';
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
import { getDairyCareStrings, getDairyUiStrings } from '../vaani/dairyShieldI18n';
import { analyzeCowDungPhotoWithGemini, type CowDungVisionResult } from '../vaani/geminiBrain';
import { DEFAULT_VAANI_LOCATION } from '../vaani/locationService';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { DairyShieldTab, VaaniLang, VaaniLocation } from '../vaani/types';
import { getLocalizedUnits } from '../vaani/vaaniI18n';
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
import {
  fetchAgriSoilAndIrrigation,
  fetchLiveWeather,
  getIrrigationUiStrings,
  getShortDayLabelForOffset,
  type AgriSoilAndIrrigationData,
  type WeatherSummary,
} from '../vaani/weatherService';

type DairyTab = DairyShieldTab;

export interface DairyShieldModalProps {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  farmProfile?: FarmProfile | null;
  userLocation?: VaaniLocation | null;
  initialTab?: DairyShieldTab;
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
  initialTab,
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
  const cs = getDairyCareStrings(vaaniLang);
  const vetUi = getVetFinderUiStrings(vaaniLang);
  const irrUi = getIrrigationUiStrings(vaaniLang);
  const units = getLocalizedUnits(vaaniLang);
  const today = todayDateString();

  const [activeTab, setActiveTab] = useState<DairyTab>(initialTab || 'today');
  const [loading, setLoading] = useState(false);
  const [pours, setPours] = useState<MilkPourRecord[]>([]);
  const [cows, setCows] = useState<DairyCowRecord[]>([]);
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>([]);
  const [weightLogs, setWeightLogs] = useState<DairyWeightLogRecord[]>([]);
  const [dungChecks, setDungChecks] = useState<DairyDungCheckRecord[]>([]);
  const [activeChill, setActiveChill] = useState<DairyChillSessionRecord | null>(null);
  const [colostrumTimer, setColostrumTimer] = useState<ColostrumTimerState | null>(null);
  const [rainfallCtx, setRainfallCtx] = useState<RecentRainfallContext | null>(null);
  const [clockTickMs, setClockTickMs] = useState(() => Date.now());
  const [prefs, setPrefs] = useState<DairyPrefs>({
    subsidyPerLitre: DEFAULT_GOVT_SUBSIDY_PER_LITRE,
    societyName: '',
    paidIncentiveMonths: {},
  });
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [soilThiData, setSoilThiData] = useState<AgriSoilAndIrrigationData | null>(null);
  const [vetResult, setVetResult] = useState<VetFinderResult | null>(null);
  const [loadingVets, setLoadingVets] = useState(false);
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
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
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
  const [cowAvgLitresText, setCowAvgLitresText] = useState('');
  const [cowCalvingDateText, setCowCalvingDateText] = useState('');
  const [cowWithdrawalDaysText, setCowWithdrawalDaysText] = useState('');
  const [cowMedText, setCowMedText] = useState('');
  const [savingCow, setSavingCow] = useState(false);

  // Tab 4: Slip-Doctor TTS
  const [speakingDoctor, setSpeakingDoctor] = useState(false);

  // Tab 5: Care & Safety (Green-Guard + Gobar-Score AI)
  const [selectedFodder, setSelectedFodder] = useState<GreenGuardFodderType>('young_jowar');
  const [selectedDungScore, setSelectedDungScore] = useState<DungScore>(3);
  const [dungGrainVisible, setDungGrainVisible] = useState(false);
  const [dungCowNameText, setDungCowNameText] = useState('');
  const [analyzingDung, setAnalyzingDung] = useState(false);
  const [savingDung, setSavingDung] = useState(false);
  const [latestVisionResult, setLatestVisionResult] = useState<CowDungVisionResult | null>(null);

  // Tab 6: Forecast & Weight (Lactation-Stagger + Transition-42 + Schaeffer Weight)
  const [weightCowNameText, setWeightCowNameText] = useState('');
  const [weightSpecies, setWeightSpecies] = useState<DairySpecies>('cow');
  const [weightUnit, setWeightUnit] = useState<'in' | 'cm'>('in');
  const [girthText, setGirthText] = useState('68');
  const [lengthText, setLengthText] = useState('56');
  const [savingWeight, setSavingWeight] = useState(false);
  const [speakingCardId, setSpeakingCardId] = useState<string | null>(null);

  const fetchSnapshot = useCallback(async () => {
    const effLat = userLocation?.latitude ?? DEFAULT_VAANI_LOCATION.latitude;
    const effLon = userLocation?.longitude ?? DEFAULT_VAANI_LOCATION.longitude;
    const [
      loadedPours,
      loadedCows,
      loadedFin,
      loadedPrefs,
      loadedWeather,
      loadedWeights,
      loadedDungs,
      loadedChill,
      loadedColostrum,
      loadedRain,
      loadedSoilThi,
    ] = await Promise.all([
      db ? listMilkPours(db, ownerId, workspaceId, 250).catch(() => []) : Promise.resolve([]),
      db ? listDairyCows(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
      db ? listFinanceEntries(db, ownerId, workspaceId).catch(() => []) : Promise.resolve([]),
      loadDairyPrefs(),
      fetchLiveWeather({ userLocation }).catch(() => null),
      db ? listDairyWeightLogs(db, ownerId, workspaceId, 30).catch(() => []) : Promise.resolve([]),
      db ? listDairyDungChecks(db, ownerId, workspaceId, 20).catch(() => []) : Promise.resolve([]),
      db ? getActiveChillSession(db, ownerId, workspaceId).catch(() => null) : Promise.resolve(null),
      loadColostrumTimer(),
      fetchRecentRainfallContext(userLocation).catch(() => null),
      fetchAgriSoilAndIrrigation(effLat, effLon).catch(() => null),
    ]);
    return {
      loadedPours,
      loadedCows,
      loadedFin,
      loadedPrefs,
      loadedWeather,
      loadedWeights,
      loadedDungs,
      loadedChill,
      loadedColostrum,
      loadedRain,
      loadedSoilThi,
      loadedAtMs: Date.now(),
    };
  }, [db, ownerId, userLocation, workspaceId]);

  const loadNearbyVets = useCallback(
    async (forceRefresh = false) => {
      const effLat = userLocation?.latitude ?? DEFAULT_VAANI_LOCATION.latitude;
      const effLon = userLocation?.longitude ?? DEFAULT_VAANI_LOCATION.longitude;
      setLoadingVets(true);
      try {
        const res = await findNearbyVets(effLat, effLon, { forceRefresh });
        setVetResult(res);
      } catch {
        // Non-fatal
      } finally {
        setLoadingVets(false);
      }
    },
    [userLocation]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchSnapshot();
      setPours(snap.loadedPours);
      setCows(snap.loadedCows);
      setFinanceEntries(snap.loadedFin);
      setPrefs(snap.loadedPrefs);
      setSubsidyRateText(String(snap.loadedPrefs.subsidyPerLitre));
      setWeightLogs(snap.loadedWeights);
      setDungChecks(snap.loadedDungs);
      setActiveChill(snap.loadedChill);
      setColostrumTimer(snap.loadedColostrum);
      if (snap.loadedRain) setRainfallCtx(snap.loadedRain);
      if (snap.loadedWeather) setWeather(snap.loadedWeather);
      if (snap.loadedSoilThi) setSoilThiData(snap.loadedSoilThi);
    } finally {
      setLoading(false);
    }
  }, [fetchSnapshot]);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('dairy_shield');
      return;
    }
    let alive = true;
    const effLat = userLocation?.latitude ?? DEFAULT_VAANI_LOCATION.latitude;
    const effLon = userLocation?.longitude ?? DEFAULT_VAANI_LOCATION.longitude;
    void findNearbyVets(effLat, effLon, { forceRefresh: false })
      .then((res) => {
        if (alive) setVetResult(res);
      })
      .catch(() => {});
    void fetchSnapshot().then((snap) => {
      if (!alive) return;
      if (initialTab) setActiveTab(initialTab);
      setSpeakingCardId(null);
      setClockTickMs(snap.loadedAtMs);
      setPours(snap.loadedPours);
      setCows(snap.loadedCows);
      setFinanceEntries(snap.loadedFin);
      setPrefs(snap.loadedPrefs);
      setSubsidyRateText(String(snap.loadedPrefs.subsidyPerLitre));
      setWeightLogs(snap.loadedWeights);
      setDungChecks(snap.loadedDungs);
      setActiveChill(snap.loadedChill);
      setColostrumTimer(snap.loadedColostrum);
      if (snap.loadedRain) setRainfallCtx(snap.loadedRain);
      if (snap.loadedWeather) setWeather(snap.loadedWeather);
      if (snap.loadedSoilThi) setSoilThiData(snap.loadedSoilThi);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [visible, initialTab, fetchSnapshot, userLocation]);

  // Tick Chill-Clock & 2-Hour Colostrum Timer live every 30s while modal is visible
  useEffect(() => {
    if (!visible || (!activeChill && !colostrumTimer)) return;
    const id = setInterval(() => {
      setClockTickMs(Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, [visible, activeChill, colostrumTimer]);

  useEffect(() => {
    const unreg = registerVoiceOwnerYield('dairy_shield', () => {
      setListeningPour(false);
      setPourInterim('');
      setSpeakingDoctor(false);
      setSpeakingCardId(null);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('dairy_shield');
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

  // Cow-Care Suite computed memos
  const chillCountdown = useMemo(
    () => (activeChill ? computeChillCountdownState(activeChill, vaaniLang, clockTickMs) : null),
    [activeChill, vaaniLang, clockTickMs]
  );

  const greenGuardEval = useMemo(
    () =>
      evaluateGreenGuardFodder({
        fodderType: selectedFodder,
        weather,
        rainfall: rainfallCtx,
        lang: vaaniLang,
      }),
    [rainfallCtx, selectedFodder, vaaniLang, weather]
  );

  const dungEval = useMemo(
    () =>
      evaluateDungScore({
        score: selectedDungScore,
        undigestedGrain: dungGrainVisible,
        lang: vaaniLang,
        visionResult: latestVisionResult,
      }),
    [dungGrainVisible, latestVisionResult, selectedDungScore, vaaniLang]
  );

  const lactationForecast = useMemo(
    () =>
      computeLactationStaggerForecast({
        cows,
        pours,
        lang: vaaniLang,
        todayYmd: today,
      }),
    [cows, pours, today, vaaniLang]
  );

  const transitionAlerts = useMemo(
    () => evaluateTransition42Cows(cows, vaaniLang, today),
    [cows, today, vaaniLang]
  );

  const colostrumRemaining = useMemo(
    () => (colostrumTimer ? computeColostrumRemaining(colostrumTimer, clockTickMs) : null),
    [clockTickMs, colostrumTimer]
  );

  const schaefferPreview = useMemo(
    () =>
      computeSchaefferWeight({
        girthValue: Number(girthText) || 0,
        lengthValue: Number(lengthText) || 0,
        unit: weightUnit,
        animalType: weightSpecies,
        cowName: weightCowNameText,
        lang: vaaniLang,
      }),
    [girthText, lengthText, vaaniLang, weightCowNameText, weightSpecies, weightUnit]
  );

  const speakSuitably = (cardId: string, text: string) => {
    unlockWebAudio();
    if (speakingCardId === cardId) {
      stopSpeaking('dairy_shield');
      setSpeakingCardId(null);
      return;
    }
    const targetLang = voiceLangRef.current;
    setSpeakingDoctor(false);
    setSpeakingCardId(cardId);
    speakText(
      formatTextForSpeech(text, targetLang),
      targetLang,
      () => {
        setSpeakingCardId((cur) => (cur === cardId ? null : cur));
      },
      VAANI_RATE_NORMAL,
      'dairy_shield'
    );
  };

  // --- Chill-Clock Handlers ---
  const handleStartChillClock = async () => {
    if (!db) return;
    unlockWebAudio();
    const tempC = weather?.tempC ?? 30;
    const humidityPct = weather?.humidity ?? 65;
    const safeMinutes = computeSafeChillMinutes({
      tempC,
      humidityPct,
      waterBathApplied: false,
    });
    const session = await startDairyChillSession(
      db,
      {
        shift,
        ambientTempC: tempC,
        humidityPct,
        safeMinutes,
        waterBathApplied: false,
      },
      ownerId,
      workspaceId
    );
    setActiveChill(session);
    setClockTickMs(new Date(session.milkingDoneAt).getTime());
    void scheduleChillClockWarning(session, vaaniLang).catch(() => {});
    const state = computeChillCountdownState(session, vaaniLang);
    showTempToast(cs.chillStartedToast);
    speakText(
      formatTextForSpeech(state.spokenSummary, vaaniLang),
      vaaniLang,
      undefined,
      VAANI_RATE_NORMAL,
      'dairy_shield'
    );
    onDataChanged?.();
  };

  const handleToggleChillWaterBath = async (applied: boolean) => {
    if (!db || !activeChill) return;
    const newSafeMinutes = computeSafeChillMinutes({
      tempC: activeChill.ambientTempC,
      humidityPct: activeChill.humidityPct,
      waterBathApplied: applied,
    });
    const updated = await updateDairyChillSession(
      db,
      activeChill.id,
      { waterBathApplied: applied, safeMinutes: newSafeMinutes },
      workspaceId
    );
    if (updated) {
      setActiveChill(updated);
      void scheduleChillClockWarning(updated, vaaniLang).catch(() => {});
    }
    onDataChanged?.();
  };

  const handleMarkChillPoured = async () => {
    if (!db || !activeChill) return;
    await updateDairyChillSession(db, activeChill.id, { status: 'poured' }, workspaceId);
    setActiveChill(null);
    showTempToast(cs.chillPouredToast);
    onDataChanged?.();
  };

  // --- Gobar-Score Photo & Manual Handlers ---
  const handlePickDungPhoto = async (source: 'camera' | 'gallery') => {
    unlockWebAudio();
    setErrorMsg('');
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera' && Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showTempToast(cs.gobarOfflineFallbackToast);
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
        });
      } else {
        if (Platform.OS !== 'web') {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            showTempToast(cs.gobarOfflineFallbackToast);
            return;
          }
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
        });
      }

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const base64Data = asset.base64 || '';
      if (!base64Data) {
        showTempToast(cs.gobarOfflineFallbackToast);
        return;
      }

      setAnalyzingDung(true);
      const vision = await analyzeCowDungPhotoWithGemini(
        base64Data,
        asset.mimeType || 'image/jpeg',
        vaaniLang
      );
      setAnalyzingDung(false);

      if (!vision) {
        setLatestVisionResult(null);
        showTempToast(cs.gobarOfflineFallbackToast);
        return;
      }

      setSelectedDungScore(vision.score);
      setDungGrainVisible(vision.undigestedGrain);
      setLatestVisionResult(vision);

      const evaluated = evaluateDungScore({
        score: vision.score,
        undigestedGrain: vision.undigestedGrain,
        lang: vaaniLang,
        visionResult: vision,
      });

      if (db) {
        await addDairyDungCheck(
          db,
          {
            cowName: dungCowNameText.trim(),
            score: vision.score,
            undigestedGrain: vision.undigestedGrain,
            source: 'gemini_vision',
            advisoryText: `${evaluated.headline}. ${evaluated.advice}`,
          },
          ownerId,
          workspaceId
        );
        onDataChanged?.();
        await loadAll();
      }
      showTempToast(cs.gobarVisionSuccessToast);
      speakText(
        formatTextForSpeech(evaluated.spokenSummary, vaaniLang),
        vaaniLang,
        undefined,
        VAANI_RATE_NORMAL,
        'dairy_shield'
      );
    } catch {
      setAnalyzingDung(false);
      showTempToast(cs.gobarOfflineFallbackToast);
    }
  };

  const handleSaveManualDungCheck = async () => {
    if (!db) return;
    unlockWebAudio();
    setSavingDung(true);
    try {
      const evaluated = evaluateDungScore({
        score: selectedDungScore,
        undigestedGrain: dungGrainVisible,
        lang: vaaniLang,
        visionResult: null,
      });
      await addDairyDungCheck(
        db,
        {
          cowName: dungCowNameText.trim(),
          score: selectedDungScore,
          undigestedGrain: dungGrainVisible,
          source: 'manual_visual',
          advisoryText: `${evaluated.headline}. ${evaluated.advice}`,
        },
        ownerId,
        workspaceId
      );
      setLatestVisionResult(null);
      showTempToast(cs.gobarManualSavedToast);
      speakText(
        formatTextForSpeech(evaluated.spokenSummary, vaaniLang),
        vaaniLang,
        undefined,
        VAANI_RATE_NORMAL,
        'dairy_shield'
      );
      onDataChanged?.();
      await loadAll();
    } finally {
      setSavingDung(false);
    }
  };

  // --- Colostrum 2-Hour Timer & Schaeffer Weight Handlers ---
  const handleStartColostrum = async (cowName: string) => {
    unlockWebAudio();
    const started = await startColostrumTimer(cowName, vaaniLang);
    setColostrumTimer(started);
    setClockTickMs(new Date(started.startedAtIso).getTime());
    showTempToast(cs.colostrumStartedToast);
    speakText(
      formatTextForSpeech(`${cs.colostrumActiveTitle}. ${cs.colostrumRuleHint}`, vaaniLang),
      vaaniLang,
      undefined,
      VAANI_RATE_NORMAL,
      'dairy_shield'
    );
  };

  const handleClearColostrum = async () => {
    await clearColostrumTimer();
    setColostrumTimer(null);
  };

  const handleSaveWeightLog = async () => {
    if (!db || !schaefferPreview) return;
    unlockWebAudio();
    setSavingWeight(true);
    try {
      await addDairyWeightLog(
        db,
        {
          cowName: weightCowNameText.trim() || (weightSpecies === 'buffalo' ? ui.speciesBuffalo : ui.speciesCow),
          animalType: weightSpecies,
          girthIn: schaefferPreview.girthIn,
          lengthIn: schaefferPreview.lengthIn,
          estimatedKg: schaefferPreview.estimatedKg,
          dailyDmKg: schaefferPreview.dailyDmKg,
          heiferAiReady: schaefferPreview.heiferAiReady,
          measuredDate: today,
        },
        ownerId,
        workspaceId
      );
      showTempToast(cs.weightSavedToast);
      speakText(
        formatTextForSpeech(schaefferPreview.spokenSummary, vaaniLang),
        vaaniLang,
        undefined,
        VAANI_RATE_NORMAL,
        'dairy_shield'
      );
      onDataChanged?.();
      await loadAll();
    } finally {
      setSavingWeight(false);
    }
  };

  const showTempToast = (msg: string) => {
    setErrorMsg('');
    setToast(msg);
  };

  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const handleSelectVoiceLang = useCallback(
    (next: VaaniLang) => {
      unlockWebAudio();
      if (listeningPour) {
        stopVoiceListening('dairy_shield');
        setListeningPour(false);
        setPourInterim('');
      }
      if (speakingDoctor || speakingCardId) {
        stopSpeaking('dairy_shield');
        setSpeakingDoctor(false);
        setSpeakingCardId(null);
      }
      setVoiceLang(next);
    },
    [listeningPour, setVoiceLang, speakingCardId, speakingDoctor]
  );

  const applySpokenPour = useCallback((transcript: string) => {
    const cmd = parseDairyVoiceCommand(transcript, voiceLangRef.current);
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
  }, []);

  const handleToggleSpeakPour = async () => {
    unlockWebAudio();
    if (listeningPour) {
      stopVoiceListening('dairy_shield');
      setListeningPour(false);
      if (!pourProcessedRef.current && pourTranscriptRef.current.trim()) {
        pourProcessedRef.current = true;
        applySpokenPour(pourTranscriptRef.current);
      }
      setPourInterim('');
      return;
    }

    if (speakingDoctor || speakingCardId) {
      stopSpeaking('dairy_shield');
      setSpeakingDoctor(false);
      setSpeakingCardId(null);
    }
    pourTranscriptRef.current = '';
    pourProcessedRef.current = false;
    setPourInterim('');
    setListeningPour(true);

    await startVoiceListening(
      voiceLangRef.current,
      (transcript, isFinal) => {
        pourTranscriptRef.current = transcript;
        setPourInterim(transcript);
        applySpokenPour(transcript);
        if (isFinal && !pourProcessedRef.current) {
          pourProcessedRef.current = true;
          setListeningPour(false);
          setPourInterim('');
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
      },
      { ownerId: 'dairy_shield' }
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
      speakText(
        formatTextForSpeech(withdrawalWarningText, vaaniLang),
        vaaniLang,
        undefined,
        VAANI_RATE_NORMAL,
        'dairy_shield'
      );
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
      const avgL = Number(cowAvgLitresText);
      await upsertDairyCow(
        db,
        {
          name: cowNameText.trim(),
          species: cowSpecies,
          breed: cowBreedText.trim(),
          lastAiDate: cowAiDateText.trim() || null,
          lastHeatDate: cowAiDateText.trim() || null,
          avgDailyLitres: Number.isFinite(avgL) && avgL > 0 ? avgL : null,
          calvingDate: cowCalvingDateText.trim() || null,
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
      setCowAvgLitresText('');
      setCowCalvingDateText('');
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

  const handleOpenExternalLink = async (url: string) => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        if (url.startsWith('tel:')) {
          window.location.href = url;
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      await Linking.openURL(url);
    } catch {
      // Ignore unsupported scheme errors
    }
  };

  const renderEmergencyVetCard = () => {
    const effLat = userLocation?.latitude ?? DEFAULT_VAANI_LOCATION.latitude;
    const effLon = userLocation?.longitude ?? DEFAULT_VAANI_LOCATION.longitude;
    const fallbackMapsUrl =
      vetResult?.mapsSearchUrl ??
      `https://www.google.com/maps/search/veterinary+hospital/@${effLat},${effLon},13z`;
    const places = vetResult?.places ?? [];

    return (
      <View style={[styles.card, styles.vetEmergencyCard]}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
            <View style={styles.vetIconBadge}>
              <Ionicons name="medkit" size={17} color="#B91C1C" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>{vetUi.cardTitle}</Text>
              <Text style={styles.sectionSub}>{vetUi.cardSubtitle}</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => void loadNearbyVets(true)}
            disabled={loadingVets}
            style={styles.alarmPill}
            accessibilityRole="button"
            accessibilityLabel={vetUi.refreshBtn}
          >
            {loadingVets ? (
              <ActivityIndicator size="small" color={GREEN} />
            ) : (
              <Ionicons name="refresh-outline" size={14} color={GREEN} />
            )}
            <Text style={styles.alarmPillText}>{vetUi.refreshBtn}</Text>
          </TouchableOpacity>
        </View>

        {/* 1-Tap Call 1962 India Mobile Veterinary Ambulance */}
        <TouchableOpacity
          onPress={() => void handleOpenExternalLink('tel:1962')}
          style={styles.call1962Btn}
          accessibilityRole="button"
          accessibilityLabel={vetUi.call1962Btn}
        >
          <Ionicons name="call" size={17} color="#FFFFFF" />
          <Text style={styles.call1962BtnText}>{vetUi.call1962Btn}</Text>
        </TouchableOpacity>

        {loadingVets && !vetResult ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
            <ActivityIndicator size="small" color={GREEN} />
            <Text style={styles.sectionSub}>{vetUi.loadingLabel}</Text>
          </View>
        ) : places.length > 0 ? (
          <View style={{ gap: 8 }}>
            {places.slice(0, 3).map((place) => (
              <View key={place.id} style={styles.vetPlaceRow}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.pourTitle} numberOfLines={1}>
                      {place.name}
                    </Text>
                    <View style={styles.vetTypePill}>
                      <Text style={styles.vetTypePillText}>
                        {place.type === 'vet_pharmacy' ? vetUi.vetPharmacyTag : vetUi.vetHospitalTag}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.pourMeta} numberOfLines={2}>
                    {place.distanceKm} {units.km}
                    {place.address ? ` · ${place.address}` : ''}
                    {place.phone ? ` · ${place.phone}` : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  {place.telUrl && (
                    <TouchableOpacity
                      onPress={() => void handleOpenExternalLink(place.telUrl!)}
                      style={styles.vetCallSmallBtn}
                    >
                      <Ionicons name="call-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.vetCallSmallText}>{vetUi.callClinicBtn}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => void handleOpenExternalLink(place.directionsUrl)}
                    style={styles.alarmPill}
                  >
                    <Ionicons name="navigate-outline" size={14} color={GREEN} />
                    <Text style={styles.alarmPillText}>{vetUi.directionsBtn}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.diagnosisBanner, styles.diagCaution]}>
            <Ionicons name="information-circle-outline" size={17} color="#B45309" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.diagTitle, { color: '#B45309' }]}>
                {vetUi.offlineFallbackTitle}
              </Text>
              <Text style={styles.diagDetail}>{vetUi.offlineFallbackHint}</Text>
            </View>
          </View>
        )}

        <View style={styles.rowWrap}>
          <TouchableOpacity
            onPress={() => void handleOpenExternalLink(fallbackMapsUrl)}
            style={[styles.secondaryBtn, { flex: 1 }]}
          >
            <Ionicons name="map-outline" size={15} color={GREEN} />
            <Text style={styles.secondaryBtnText} numberOfLines={1}>
              {vetUi.searchMapsBtn}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void handleShareVetBrief()}
            style={styles.waMiniBtn}
          >
            <Ionicons name="logo-whatsapp" size={15} color={GREEN} />
            <Text style={styles.waMiniBtnText}>{vetUi.shareWhatsAppBtn}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const handleListenDoctorAloud = () => {
    unlockWebAudio();
    if (speakingDoctor) {
      stopSpeaking('dairy_shield');
      setSpeakingDoctor(false);
      return;
    }
    const parts = [
      withdrawalWarningText,
      `${ui.thiMeterTitle}: THI ${heatStress.thi}. ${heatStress.headline}. ${heatStress.advice}`,
      liveSlipDiagnosis.spokenSummary,
    ].filter(Boolean);
    const targetLang = voiceLangRef.current;
    const formatted = formatTextForSpeech(parts.join(' '), targetLang);
    setSpeakingDoctor(true);
    speakText(formatted, targetLang, () => setSpeakingDoctor(false), VAANI_RATE_NORMAL, 'dairy_shield');
  };

  const handleListenWithdrawalWarning = () => {
    if (!withdrawalWarningText) return;
    unlockWebAudio();
    const targetLang = voiceLangRef.current;
    speakText(
      formatTextForSpeech(withdrawalWarningText, targetLang),
      targetLang,
      undefined,
      VAANI_RATE_NORMAL,
      'dairy_shield'
    );
  };

  const handleClose = () => {
    stopAllVoiceActivity('dairy_shield');
    setListeningPour(false);
    setSpeakingDoctor(false);
    setSpeakingCardId(null);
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

          {/* Sub-Tab Switcher */}
          <PortableHorizontalBar
            wrapOnDesktop
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsContent}
          >
            {(
              [
                { id: 'today', label: ui.tabToday, icon: 'water-outline' },
                { id: 'care', label: cs.tabCare, icon: 'leaf-outline' },
                { id: 'forecast', label: cs.tabForecast, icon: 'bar-chart-outline' },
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
          </PortableHorizontalBar>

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
                {/* Live Chill-Clock Banner (1-Tap Milking Done / COB Rejection Shield) */}
                <View
                  style={[
                    styles.card,
                    chillCountdown?.urgency === 'expired'
                      ? styles.chillCardDanger
                      : chillCountdown?.urgency === 'urgent'
                        ? styles.chillCardWarn
                        : styles.chillCardNormal,
                  ]}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons
                        name="timer-outline"
                        size={18}
                        color={
                          chillCountdown?.urgency === 'expired'
                            ? '#B91C1C'
                            : chillCountdown?.urgency === 'urgent'
                              ? '#B45309'
                              : '#0E7490'
                        }
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.chillTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.chillSubtitle}</Text>
                      </View>
                    </View>
                    {chillCountdown && (
                      <View
                        style={[
                          styles.thiBadge,
                          {
                            borderColor:
                              chillCountdown.urgency === 'expired'
                                ? '#B91C1C'
                                : chillCountdown.urgency === 'urgent'
                                  ? '#B45309'
                                  : '#0E7490',
                            backgroundColor:
                              chillCountdown.urgency === 'expired'
                                ? '#FEE2E2'
                                : chillCountdown.urgency === 'urgent'
                                  ? '#FEF3C7'
                                  : '#ECFEFF',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.thiBadgeText,
                            {
                              color:
                                chillCountdown.urgency === 'expired'
                                  ? '#B91C1C'
                                  : chillCountdown.urgency === 'urgent'
                                    ? '#B45309'
                                    : '#0E7490',
                            },
                          ]}
                        >
                          {chillCountdown.badgeLabel}
                        </Text>
                      </View>
                    )}
                  </View>

                  {activeChill && chillCountdown ? (
                    <>
                      <View style={styles.chillHeroRow}>
                        <Text
                          style={[
                            styles.chillBigCountdown,
                            chillCountdown.urgency === 'expired' && { color: '#B91C1C' },
                            chillCountdown.urgency === 'urgent' && { color: '#B45309' },
                          ]}
                        >
                          {chillCountdown.remainingMinutes} {cs.chillMinsLeftLabel}
                        </Text>
                        <Text style={styles.pourMeta}>
                          {activeChill.ambientTempC}°C · {activeChill.humidityPct}% · {cs.chillSafeWindowLabel}: {activeChill.safeMinutes}m
                        </Text>
                      </View>

                      <View style={styles.thiTrack}>
                        <View
                          style={[
                            styles.thiFill,
                            {
                              width: `${chillCountdown.progressPct}%`,
                              backgroundColor:
                                chillCountdown.urgency === 'expired'
                                  ? '#B91C1C'
                                  : chillCountdown.urgency === 'urgent'
                                    ? '#D97706'
                                    : '#0E7490',
                            },
                          ]}
                        />
                      </View>

                      <View style={styles.chillToggleRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.milestoneLabel}>{cs.chillWaterBathToggle}</Text>
                          <Text style={styles.sectionSub}>{cs.chillWaterBathBonusHint}</Text>
                        </View>
                        <Switch
                          value={activeChill.waterBathApplied}
                          onValueChange={(v) => void handleToggleChillWaterBath(v)}
                          trackColor={{ false: '#CBD5E1', true: '#67E8F9' }}
                          thumbColor={activeChill.waterBathApplied ? '#0E7490' : '#F8FAFC'}
                        />
                      </View>

                      <Text style={styles.diagDetail}>{chillCountdown.tip}</Text>

                      <View style={styles.rowWrap}>
                        <TouchableOpacity
                          onPress={() => void handleMarkChillPoured()}
                          style={[styles.primaryBtn, { flex: 1 }]}
                        >
                          <Ionicons name="checkmark-done-outline" size={16} color="#FFFFFF" />
                          <Text style={styles.primaryBtnText}>{cs.chillMarkPouredBtn}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleStartChillClock()}
                          style={styles.secondaryBtn}
                        >
                          <Ionicons name="refresh-outline" size={15} color={GREEN} />
                          <Text style={styles.secondaryBtnText}>{cs.chillRestartBtn}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => speakSuitably('chill', chillCountdown.spokenSummary)}
                          style={[
                            styles.listenBtn,
                            speakingCardId === 'chill' && styles.micBtnActive,
                          ]}
                        >
                          <Ionicons
                            name={speakingCardId === 'chill' ? 'stop-circle-outline' : 'volume-high-outline'}
                            size={15}
                            color="#FFFFFF"
                          />
                          <Text style={styles.micBtnText}>
                            {speakingCardId === 'chill' ? ui.stopAudioBtn : ui.listenAloudBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <TouchableOpacity
                      onPress={() => void handleStartChillClock()}
                      style={[styles.primaryBtn, { backgroundColor: '#0E7490' }]}
                    >
                      <Ionicons name="play-circle-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{cs.chillStartBtn}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.card}>
                  <VoiceLanguageBar
                    selectedLang={voiceLang}
                    onSelectLang={handleSelectVoiceLang}
                    accessibilityLabel="Select voice language for dairy pour"
                  />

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
                      <Ionicons name="radio-outline" size={14} color="#B91C1C" />
                      <Text style={styles.listeningText}>
                        {pourInterim || ui.listeningHint}
                      </Text>
                      <View style={styles.listeningLocaleBadge}>
                        <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                      </View>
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
                {renderEmergencyVetCard()}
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
                      <Text style={styles.fieldLabel}>{cs.cowAvgLitresLabel}</Text>
                      <TextInput
                        value={cowAvgLitresText}
                        onChangeText={(v) => setCowAvgLitresText(sanitizeTypedPrice(v))}
                        placeholder={cs.cowAvgLitresPlaceholder}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={{ flex: 1.4 }}>
                      <Text style={styles.fieldLabel}>{cs.cowCalvingDateLabel}</Text>
                      <TextInput
                        value={cowCalvingDateText}
                        onChangeText={setCowCalvingDateText}
                        placeholder={ui.aiDatePlaceholder}
                        placeholderTextColor="#94A3B8"
                        style={styles.textField}
                      />
                    </View>
                  </View>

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

                  {/* 7-Day Dairy THI Heat-Stress Forecast Strip */}
                  {soilThiData && soilThiData.thiForecast7d.length > 0 && (
                    <View style={styles.thi7dBox}>
                      <View style={styles.cardHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                          <Ionicons name="calendar-outline" size={15} color={GREEN} />
                          <Text style={styles.milestoneLabel}>{irrUi.thi7dStripTitle}</Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            const warnMsg = soilThiData.nextHighThiDay
                              ? irrUi.thi7dAdvanceWarn
                                  .replace(
                                    '{days}',
                                    String(Math.max(1, soilThiData.nextHighThiDay.dayOffset))
                                  )
                                  .replace('{date}', soilThiData.nextHighThiDay.dateYmd)
                              : irrUi.thi7dAllSafe;
                            speakSuitably('thi7d', `${irrUi.thiCardTitle}. ${warnMsg}`);
                          }}
                          style={[
                            styles.alarmPill,
                            speakingCardId === 'thi7d' && { borderColor: '#C62828', backgroundColor: '#FEF2F2' },
                          ]}
                        >
                          <Ionicons
                            name={speakingCardId === 'thi7d' ? 'stop-circle-outline' : 'volume-high-outline'}
                            size={13}
                            color={speakingCardId === 'thi7d' ? '#C62828' : GREEN}
                          />
                          <Text
                            style={[
                              styles.alarmPillText,
                              speakingCardId === 'thi7d' && { color: '#C62828' },
                            ]}
                          >
                            {speakingCardId === 'thi7d' ? ui.stopAudioBtn : ui.listenAloudBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={styles.thi7dRow}>
                          {soilThiData.thiForecast7d.map((day) => {
                            const pillColor =
                              day.severity === 'severe'
                                ? '#991B1B'
                                : day.severity === 'alert'
                                  ? '#C62828'
                                  : day.severity === 'caution'
                                    ? '#B45309'
                                    : GREEN;
                            const pillBg =
                              day.severity === 'severe' || day.severity === 'alert'
                                ? '#FEF2F2'
                                : day.severity === 'caution'
                                  ? '#FFFBEB'
                                  : '#F0FDF4';
                            return (
                              <View
                                key={day.dateYmd}
                                style={[
                                  styles.thiDayPill,
                                  { borderColor: pillColor, backgroundColor: pillBg },
                                ]}
                              >
                                <Text style={styles.thiDayLabel}>
                                  {getShortDayLabelForOffset(day, vaaniLang)}
                                </Text>
                                <Text style={[styles.thiDayVal, { color: pillColor }]}>
                                  {day.peakThi}
                                </Text>
                                <Text style={styles.thiDayTemp}>{Math.round(day.tempMaxC)}°C</Text>
                              </View>
                            );
                          })}
                        </View>
                      </ScrollView>

                      <View
                        style={[
                          styles.diagnosisBanner,
                          soilThiData.nextHighThiDay ? styles.diagAlert : styles.diagGood,
                        ]}
                      >
                        <Ionicons
                          name={soilThiData.nextHighThiDay ? 'warning-outline' : 'checkmark-circle-outline'}
                          size={15}
                          color={soilThiData.nextHighThiDay ? '#B91C1C' : GREEN}
                        />
                        <Text style={styles.diagDetail}>
                          {soilThiData.nextHighThiDay
                            ? irrUi.thi7dAdvanceWarn
                                .replace(
                                  '{days}',
                                  String(Math.max(1, soilThiData.nextHighThiDay.dayOffset))
                                )
                                .replace('{date}', soilThiData.nextHighThiDay.dateYmd)
                            : irrUi.thi7dAllSafe}
                        </Text>
                      </View>
                    </View>
                  )}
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

            {/* TAB 5: CARE & SAFETY (GREEN-GUARD FODDER + GOBAR-SCORE AI) */}
            {activeTab === 'care' && (
              <>
                {renderEmergencyVetCard()}
                {/* Tool 2: Green-Guard Fodder Poisoning & Bloat Radar */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="leaf-outline" size={18} color={GREEN} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.greenGuardTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.greenGuardSubtitle}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => speakSuitably('greenguard', greenGuardEval.spokenSummary)}
                      style={[
                        styles.listenBtn,
                        speakingCardId === 'greenguard' && styles.micBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={speakingCardId === 'greenguard' ? 'stop-circle-outline' : 'volume-high-outline'}
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text style={styles.micBtnText}>
                        {speakingCardId === 'greenguard' ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.weatherContextStrip}>
                    <Ionicons name="partly-sunny-outline" size={15} color="#0E7490" />
                    <Text style={styles.weatherContextText}>
                      {greenGuardEval.tempC}°C · {greenGuardEval.humidityPct}% — {greenGuardEval.weatherBanner}
                    </Text>
                  </View>

                  <View style={styles.rowWrap}>
                    {(
                      [
                        { id: 'young_jowar', label: cs.fodderYoungJowar, icon: 'warning-outline' },
                        { id: 'dawn_legumes', label: cs.fodderDawnLegumes, icon: 'water-outline' },
                        { id: 'damp_cake', label: cs.fodderDampCake, icon: 'cloudy-outline' },
                        { id: 'safe_balanced', label: cs.fodderSafeBalanced, icon: 'checkmark-circle-outline' },
                      ] as const
                    ).map((item) => {
                      const active = selectedFodder === item.id;
                      return (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => setSelectedFodder(item.id)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Ionicons
                            name={item.icon}
                            size={13}
                            color={active ? '#FFFFFF' : GREEN}
                          />
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View
                    style={[
                      styles.diagnosisBanner,
                      greenGuardEval.severity === 'danger'
                        ? styles.diagAlert
                        : greenGuardEval.severity === 'caution'
                          ? styles.diagCaution
                          : styles.diagGood,
                    ]}
                  >
                    <Ionicons
                      name={
                        greenGuardEval.severity === 'danger'
                          ? 'alert-circle'
                          : greenGuardEval.severity === 'caution'
                            ? 'warning-outline'
                            : 'shield-checkmark-outline'
                      }
                      size={18}
                      color={
                        greenGuardEval.severity === 'danger'
                          ? '#B91C1C'
                          : greenGuardEval.severity === 'caution'
                            ? '#B45309'
                            : GREEN
                      }
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={[
                          styles.diagTitle,
                          {
                            color:
                              greenGuardEval.severity === 'danger'
                                ? '#B91C1C'
                                : greenGuardEval.severity === 'caution'
                                  ? '#B45309'
                                  : GREEN,
                          },
                        ]}
                      >
                        {greenGuardEval.badgeLabel} · {greenGuardEval.headline}
                      </Text>
                      <Text style={styles.diagDetail}>{greenGuardEval.advice}</Text>
                    </View>
                  </View>
                </View>

                {/* Tool 3: Gobar-Score AI + 100% Offline 1-5 Visual Selector */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="camera-outline" size={18} color={GREEN} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.gobarTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.gobarSubtitle}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => speakSuitably('gobar', dungEval.spokenSummary)}
                      style={[
                        styles.listenBtn,
                        speakingCardId === 'gobar' && styles.micBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={speakingCardId === 'gobar' ? 'stop-circle-outline' : 'volume-high-outline'}
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text style={styles.micBtnText}>
                        {speakingCardId === 'gobar' ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    value={dungCowNameText}
                    onChangeText={setDungCowNameText}
                    placeholder={ui.cowNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textField}
                  />

                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => void handlePickDungPhoto('camera')}
                      disabled={analyzingDung}
                      style={[styles.primaryBtn, { flex: 1 }, analyzingDung && { opacity: 0.7 }]}
                    >
                      {analyzingDung ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
                      )}
                      <Text style={styles.primaryBtnText}>
                        {analyzingDung ? cs.gobarAnalyzingLabel : cs.gobarSnapPhotoBtn}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void handlePickDungPhoto('gallery')}
                      disabled={analyzingDung}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="images-outline" size={16} color={GREEN} />
                      <Text style={styles.secondaryBtnText}>{cs.gobarPickGalleryBtn}</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fieldLabel}>{cs.gobarOfflineHeading}</Text>
                  <View style={{ gap: 6 }}>
                    {(
                      [
                        { s: 1 as DungScore, label: cs.gobarScore1Label, tone: '#B91C1C' },
                        { s: 2 as DungScore, label: cs.gobarScore2Label, tone: '#B45309' },
                        { s: 3 as DungScore, label: cs.gobarScore3Label, tone: GREEN },
                        { s: 4 as DungScore, label: cs.gobarScore4Label, tone: '#B45309' },
                        { s: 5 as DungScore, label: cs.gobarScore5Label, tone: '#B91C1C' },
                      ] as const
                    ).map((opt) => {
                      const active = selectedDungScore === opt.s;
                      return (
                        <TouchableOpacity
                          key={opt.s}
                          onPress={() => {
                            setSelectedDungScore(opt.s);
                            setLatestVisionResult(null);
                          }}
                          style={[
                            styles.dungScoreOption,
                            active && { borderColor: opt.tone, backgroundColor: `${opt.tone}12` },
                          ]}
                        >
                          <View
                            style={[
                              styles.dungScoreDot,
                              { backgroundColor: active ? opt.tone : '#CBD5E1' },
                            ]}
                          >
                            <Text style={styles.dungScoreDotText}>{opt.s}</Text>
                          </View>
                          <Text
                            style={[
                              styles.milestoneLabel,
                              { flex: 1 },
                              active && { color: opt.tone, fontWeight: '800' },
                            ]}
                          >
                            {opt.label}
                          </Text>
                          {active && (
                            <Ionicons name="checkmark-circle" size={17} color={opt.tone} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.chillToggleRow}>
                    <Text style={[styles.milestoneLabel, { flex: 1 }]}>
                      {cs.gobarGrainToggleLabel}
                    </Text>
                    <Switch
                      value={dungGrainVisible}
                      onValueChange={(v) => {
                        setDungGrainVisible(v);
                        setLatestVisionResult(null);
                      }}
                      trackColor={{ false: '#CBD5E1', true: '#FCD34D' }}
                      thumbColor={dungGrainVisible ? '#B45309' : '#F8FAFC'}
                    />
                  </View>

                  <View
                    style={[
                      styles.diagnosisBanner,
                      dungEval.severity === 'alert'
                        ? styles.diagAlert
                        : dungEval.severity === 'caution'
                          ? styles.diagCaution
                          : styles.diagGood,
                    ]}
                  >
                    <Ionicons
                      name={
                        dungEval.severity === 'alert'
                          ? 'alert-circle'
                          : dungEval.severity === 'caution'
                            ? 'warning-outline'
                            : 'checkmark-circle'
                      }
                      size={17}
                      color={
                        dungEval.severity === 'alert'
                          ? '#B91C1C'
                          : dungEval.severity === 'caution'
                            ? '#B45309'
                            : GREEN
                      }
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.diagTitle}>{dungEval.headline}</Text>
                      <Text style={styles.diagDetail}>{dungEval.advice}</Text>
                      {dungEval.estimatedDailyWasteInrMax > 0 && (
                        <Text style={styles.wasteCostText}>
                          {cs.gobarWastedCostLabel}: ₹{dungEval.estimatedDailyWasteInrMin}–₹
                          {dungEval.estimatedDailyWasteInrMax}
                        </Text>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => void handleSaveManualDungCheck()}
                    disabled={savingDung}
                    style={[styles.primaryBtn, savingDung && { opacity: 0.7 }]}
                  >
                    <Ionicons name="save-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{cs.gobarSaveManualBtn}</Text>
                  </TouchableOpacity>

                  {dungChecks.length > 0 && (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      <Text style={styles.fieldLabel}>{cs.gobarRecentChecksHeading}</Text>
                      {dungChecks.slice(0, 6).map((chk) => (
                        <View key={chk.id} style={styles.pourRow}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.pourTitle}>
                              {chk.cowName ? `${chk.cowName} · ` : ''}
                              {chk.score}/5 ·{' '}
                              {chk.source === 'gemini_vision'
                                ? cs.gobarSourceVision
                                : cs.gobarSourceManual}
                            </Text>
                            <Text style={styles.pourMeta} numberOfLines={2}>
                              {chk.checkedAt.slice(0, 10)} · {chk.advisoryText}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() =>
                              db && void deleteDairyDungCheck(db, chk.id, workspaceId).then(loadAll)
                            }
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={15} color={MUTED} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </>
            )}

            {/* TAB 6: FORECAST & WEIGHT (LACTATION-STAGGER + TRANSITION-42 + SCHAEFFER WEIGHT) */}
            {activeTab === 'forecast' && (
              <>
                {/* Tool 1: 12-Month Lactation-Stagger Cashflow Bar Chart */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="bar-chart-outline" size={18} color={GREEN} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.staggerTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.staggerSubtitle}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => speakSuitably('stagger', lactationForecast.spokenSummary)}
                      style={[
                        styles.listenBtn,
                        speakingCardId === 'stagger' && styles.micBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={speakingCardId === 'stagger' ? 'stop-circle-outline' : 'volume-high-outline'}
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text style={styles.micBtnText}>
                        {speakingCardId === 'stagger' ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {lactationForecast.totalCows === 0 ? (
                    <Text style={styles.emptyText}>{cs.staggerNoCowsHint}</Text>
                  ) : (
                    <>
                      <View style={styles.kpiGrid}>
                        <View style={styles.kpiTile}>
                          <Text style={styles.kpiLabel}>{cs.staggerBaselineLabel}</Text>
                          <Text style={styles.kpiVal}>
                            {formatINR(lactationForecast.baselineMonthlyIncome)}
                          </Text>
                        </View>
                        <View style={styles.kpiTile}>
                          <Text style={styles.kpiLabel}>{cs.staggerAvgRateLabel}</Text>
                          <Text style={styles.kpiVal}>
                            ₹{lactationForecast.avgRatePerLitre}/L
                          </Text>
                        </View>
                      </View>

                      {/* Pure RN Views 12-Month Cashflow Bar Chart */}
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={styles.chartRow}>
                          {(() => {
                            const maxInc = Math.max(
                              1,
                              ...lactationForecast.months.map((m) => m.projectedIncome)
                            );
                            return lactationForecast.months.map((m) => {
                              const barH = Math.max(
                                10,
                                Math.round((m.projectedIncome / maxInc) * 92)
                              );
                              return (
                                <View key={m.yearMonth} style={styles.chartCol}>
                                  <Text style={styles.chartAmtLabel} numberOfLines={1}>
                                    {m.projectedIncome >= 1000
                                      ? `${Math.round(m.projectedIncome / 1000)}k`
                                      : String(m.projectedIncome)}
                                  </Text>
                                  <View style={styles.chartBarWrap}>
                                    <View
                                      style={[
                                        styles.chartBar,
                                        {
                                          height: barH,
                                          backgroundColor: m.isDryShedTrap ? '#DC2626' : GREEN,
                                        },
                                      ]}
                                    />
                                  </View>
                                  <Text
                                    style={[
                                      styles.chartMonthLabel,
                                      m.isDryShedTrap && { color: '#B91C1C', fontWeight: '900' },
                                    ]}
                                  >
                                    {m.shortLabel}
                                  </Text>
                                  <Text style={styles.chartSubMeta}>
                                    {m.milkingCows}/{lactationForecast.totalCows}
                                  </Text>
                                </View>
                              );
                            });
                          })()}
                        </View>
                      </ScrollView>

                      <View
                        style={[
                          styles.diagnosisBanner,
                          lactationForecast.hasTrap ? styles.diagAlert : styles.diagGood,
                        ]}
                      >
                        <Ionicons
                          name={lactationForecast.hasTrap ? 'warning' : 'checkmark-circle'}
                          size={17}
                          color={lactationForecast.hasTrap ? '#B91C1C' : GREEN}
                        />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text
                            style={[
                              styles.diagTitle,
                              { color: lactationForecast.hasTrap ? '#B91C1C' : GREEN },
                            ]}
                          >
                            {lactationForecast.hasTrap ? cs.staggerTrapBadge : cs.staggerSteadyBadge} ·{' '}
                            {lactationForecast.headline}
                          </Text>
                          <Text style={styles.diagDetail}>{lactationForecast.advice}</Text>
                        </View>
                      </View>
                    </>
                  )}
                </View>

                {/* Tool 5A: Transition-42 Calving Autopilot & 2-Hour Colostrum Timer */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="medical-outline" size={18} color="#0E7490" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.transitionTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.transitionSubtitle}</Text>
                      </View>
                    </View>
                  </View>

                  {/* 1-Tap 2-Hour Colostrum Timer */}
                  {colostrumTimer && colostrumRemaining ? (
                    <View
                      style={[
                        styles.diagnosisBanner,
                        colostrumRemaining.isExpired ? styles.diagAlert : styles.diagCaution,
                      ]}
                    >
                      <Ionicons
                        name="alarm-outline"
                        size={18}
                        color={colostrumRemaining.isExpired ? '#B91C1C' : '#B45309'}
                      />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text
                          style={[
                            styles.diagTitle,
                            { color: colostrumRemaining.isExpired ? '#B91C1C' : '#B45309' },
                          ]}
                        >
                          {colostrumRemaining.isExpired
                            ? cs.colostrumExpiredTitle
                            : `${cs.colostrumActiveTitle} · ${colostrumRemaining.remainingMinutes}m ${String(colostrumRemaining.remainingSeconds).padStart(2, '0')}s`}
                        </Text>
                        <Text style={styles.diagDetail}>{cs.colostrumRuleHint}</Text>
                        <View style={styles.thiTrack}>
                          <View
                            style={[
                              styles.thiFill,
                              {
                                width: `${colostrumRemaining.progressPct}%`,
                                backgroundColor: colostrumRemaining.isExpired ? '#B91C1C' : '#D97706',
                              },
                            ]}
                          />
                        </View>
                        <TouchableOpacity
                          onPress={() => void handleClearColostrum()}
                          style={[styles.secondaryBtn, { alignSelf: 'flex-start' }]}
                        >
                          <Ionicons name="checkmark-circle-outline" size={15} color={GREEN} />
                          <Text style={styles.secondaryBtnText}>{cs.colostrumStopBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => void handleStartColostrum(transitionAlerts[0]?.cow.name || '')}
                      style={[styles.primaryBtn, { backgroundColor: '#B45309' }]}
                    >
                      <Ionicons name="stopwatch-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{cs.colostrumStartBtn}</Text>
                    </TouchableOpacity>
                  )}

                  {transitionAlerts.length === 0 ? (
                    <Text style={styles.emptyText}>{cs.transitionNoActiveHint}</Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {transitionAlerts.map((al) => (
                        <View key={al.cow.id} style={styles.cowCard}>
                          <View style={styles.cardHeaderRow}>
                            <Text style={styles.cowTitle}>
                              {al.cow.name} · {al.phaseLabel}
                            </Text>
                            <TouchableOpacity
                              onPress={() =>
                                speakSuitably(
                                  `t42-${al.cow.id}`,
                                  `${al.cow.name}, ${al.phaseLabel}. ${al.checklist}`
                                )
                              }
                              style={styles.alarmPill}
                            >
                              <Ionicons name="volume-high-outline" size={13} color={GREEN} />
                              <Text style={styles.alarmPillText}>{ui.listenAloudBtn}</Text>
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.pourMeta}>
                            {al.targetCalvingDate} ({al.daysRelativeToCalving >= 0 ? `+${al.daysRelativeToCalving}` : al.daysRelativeToCalving}d)
                          </Text>
                          <Text style={styles.diagDetail}>{al.checklist}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Tool 5B: Zero-Scale Body Weight (Schaeffer's Formula) */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Ionicons name="scale-outline" size={18} color={GREEN} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>{cs.weightTitle}</Text>
                        <Text style={styles.sectionSub}>{cs.weightSubtitle}</Text>
                      </View>
                    </View>
                    {schaefferPreview && (
                      <TouchableOpacity
                        onPress={() => speakSuitably('weight', schaefferPreview.spokenSummary)}
                        style={[
                          styles.listenBtn,
                          speakingCardId === 'weight' && styles.micBtnActive,
                        ]}
                      >
                        <Ionicons
                          name={speakingCardId === 'weight' ? 'stop-circle-outline' : 'volume-high-outline'}
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.micBtnText}>
                          {speakingCardId === 'weight' ? ui.stopAudioBtn : ui.listenAloudBtn}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => setWeightSpecies('cow')}
                      style={[styles.chip, weightSpecies === 'cow' && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, weightSpecies === 'cow' && styles.chipTextActive]}>
                        {ui.speciesCow}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setWeightSpecies('buffalo')}
                      style={[styles.chip, weightSpecies === 'buffalo' && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, weightSpecies === 'buffalo' && styles.chipTextActive]}
                      >
                        {ui.speciesBuffalo}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setWeightUnit('in')}
                      style={[styles.chip, weightUnit === 'in' && styles.chipBlueActive]}
                    >
                      <Text style={[styles.chipText, weightUnit === 'in' && styles.chipTextActive]}>
                        {cs.weightUnitIn}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setWeightUnit('cm')}
                      style={[styles.chip, weightUnit === 'cm' && styles.chipBlueActive]}
                    >
                      <Text style={[styles.chipText, weightUnit === 'cm' && styles.chipTextActive]}>
                        {cs.weightUnitCm}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fieldLabel}>{cs.weightCowNameLabel}</Text>
                  <TextInput
                    value={weightCowNameText}
                    onChangeText={setWeightCowNameText}
                    placeholder={ui.cowNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textField}
                  />

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>
                        {cs.weightGirthLabel} ({weightUnit === 'cm' ? cs.weightUnitCm : cs.weightUnitIn})
                      </Text>
                      <TextInput
                        value={girthText}
                        onChangeText={(v) => setGirthText(sanitizeTypedPrice(v))}
                        placeholder={weightUnit === 'cm' ? '173' : '68'}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>
                        {cs.weightLengthLabel} ({weightUnit === 'cm' ? cs.weightUnitCm : cs.weightUnitIn})
                      </Text>
                      <TextInput
                        value={lengthText}
                        onChangeText={(v) => setLengthText(sanitizeTypedPrice(v))}
                        placeholder={weightUnit === 'cm' ? '142' : '56'}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.numInput}
                      />
                    </View>
                  </View>

                  {schaefferPreview && (
                    <>
                      <View style={styles.kpiGrid}>
                        <View style={styles.kpiTile}>
                          <Text style={styles.kpiLabel}>{cs.weightEstKgLabel}</Text>
                          <Text style={styles.kpiVal}>{schaefferPreview.estimatedKg} kg</Text>
                        </View>
                        <View style={styles.kpiTile}>
                          <Text style={styles.kpiLabel}>{cs.weightDailyDmLabel}</Text>
                          <Text style={styles.kpiVal}>
                            {schaefferPreview.dailyDmMinKg}–{schaefferPreview.dailyDmMaxKg} kg
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.diagnosisBanner,
                          schaefferPreview.heiferAiReady ? styles.diagGood : styles.diagCaution,
                        ]}
                      >
                        <Ionicons
                          name={
                            schaefferPreview.heiferAiReady
                              ? 'checkmark-circle-outline'
                              : 'information-circle-outline'
                          }
                          size={16}
                          color={schaefferPreview.heiferAiReady ? GREEN : '#B45309'}
                        />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={styles.diagTitle}>
                            {cs.weightHeiferReadyLabel}:{' '}
                            {schaefferPreview.heiferAiReady
                              ? cs.weightHeiferReadyYes
                              : cs.weightHeiferReadyNo}
                          </Text>
                          <Text style={styles.diagDetail}>{cs.weightVetDisclaimer}</Text>
                        </View>
                      </View>
                    </>
                  )}

                  <TouchableOpacity
                    onPress={() => void handleSaveWeightLog()}
                    disabled={savingWeight || !schaefferPreview}
                    style={[
                      styles.primaryBtn,
                      (savingWeight || !schaefferPreview) && { opacity: 0.6 },
                    ]}
                  >
                    <Ionicons name="save-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{cs.weightSaveBtn}</Text>
                  </TouchableOpacity>

                  {weightLogs.length > 0 && (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      <Text style={styles.fieldLabel}>{cs.weightRecentHeading}</Text>
                      {weightLogs.slice(0, 6).map((wl) => (
                        <View key={wl.id} style={styles.pourRow}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.pourTitle}>
                              {wl.cowName} · {wl.estimatedKg} kg
                            </Text>
                            <Text style={styles.pourMeta}>
                              {wl.measuredDate} · G {wl.girthIn} in × L {wl.lengthIn} in · DM{' '}
                              {wl.dailyDmKg} kg
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() =>
                              db && void deleteDairyWeightLog(db, wl.id, workspaceId).then(loadAll)
                            }
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={15} color={MUTED} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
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
  chillCardNormal: {
    borderColor: '#A5F3FC',
    backgroundColor: '#F0FDFA',
  },
  chillCardWarn: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  chillCardDanger: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  chillHeroRow: {
    gap: 2,
  },
  chillBigCountdown: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0E7490',
  },
  chillToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  weatherContextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFEFF',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#A5F3FC',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  weatherContextText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#155E75',
    lineHeight: 16,
  },
  dungScoreOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FBF9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  dungScoreDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dungScoreDotText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  wasteCostText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B91C1C',
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  chartCol: {
    width: 42,
    alignItems: 'center',
    gap: 4,
  },
  chartAmtLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  chartBarWrap: {
    height: 96,
    width: 22,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: '#EEF5F0',
    borderRadius: 6,
    overflow: 'hidden',
  },
  chartBar: {
    width: '100%',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  chartMonthLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
  },
  chartSubMeta: {
    fontSize: 9,
    color: MUTED,
  },
  vetEmergencyCard: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFDFD',
  },
  vetIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  call1962Btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#B91C1C',
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  call1962BtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  vetPlaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 11,
    padding: 10,
  },
  vetTypePill: {
    backgroundColor: '#E8F5E9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  vetTypePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
  },
  vetCallSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  vetCallSmallText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  thi7dBox: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2ECE4',
    gap: 8,
  },
  thi7dRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  thiDayPill: {
    width: 58,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  thiDayLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  thiDayVal: {
    fontSize: 14,
    fontWeight: '900',
  },
  thiDayTemp: {
    fontSize: 10,
    fontWeight: '600',
    color: INK,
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
});
