import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { PortableHorizontalBar } from '../components/PortableHorizontalBar';
import {
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from '../components/VoiceLanguageBar';
import {
  addCustomerKitchenItem,
  addCustomerKitchenItemsBulk,
  computeMonthlyMilkmanSummary,
  DEFAULT_CUSTOMER_MILK_RATE,
  deleteCustomerKitchenItem,
  deleteCustomerMilkEntry,
  listCustomerKitchenItems,
  listCustomerMilkEntries,
  loadCustomerMilkPrefs,
  saveCustomerMilkPrefs,
  updateCustomerKitchenItem,
  upsertCustomerMilkEntry,
  type CustomerKitchenItem,
  type CustomerMilkEntry,
  type KitchenStorageMode,
} from '../db/customerHubRepo';
import { subscribeDataChanged } from '../db/dataChangeBus';
import type { FarmProfile } from '../db/schema';
import {
  cleanIndianPhone,
  listRelayOrders,
  saveRelayOrder,
  type TradeRelayOrder,
} from '../db/wholesaleOrdersRepo';
import { encodeCustomerOrderCode } from '../vaani/tradeRelayEngine';
import { getTradeRelayUiStrings } from '../vaani/tradeRelayI18n';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { extractIndianPincode } from '../services/pincodeService';
import {
  getCachedUpiSettings,
  getUpiSettings,
  resolveEffectiveUpiSettings,
  subscribeUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import { formatINR, todayDateString } from '../utils/format';
import {
  buildReadySlipSpeechText,
  buildReadySlipWhatsAppText,
  localizeReadySlipUnit,
  parseReadySlipText,
  type ParsedReadySlipItem,
} from '../utils/readySlipParser';
import { shareTextMessage } from '../utils/share';
import {
  buildCookFirstSpeech,
  buildMilkmanReconciliationSlip,
  buildVerifiedPassportSpeech,
  computeNeighbourBulkSplit,
  evaluateFairPrice,
  evaluateKitchenItemFreshness,
  FSSAI_CONNECT_URL,
  FSSAI_HELPLINE_TEL,
  FSSAI_WHATSAPP_URL,
  getCropFreshnessEntry,
  getTopSeasonalValueCrops,
  parseNeighbourBulkSplitQuery,
  parseStallBillAndChange,
  SAMPLE_SAFE_HARVEST_QR,
  verifySafeHarvestQrPayload,
  type BulkSplitMemberInput,
  type FairPriceEvaluation,
  type SeasonalValueCrop,
  type StallBillVerification,
  type VerifiedSafeHarvestPassport,
} from '../vaani/customerHubEngine';
import {
  CROP_FRESHNESS_GUIDE,
  getCustomerHubUiStrings,
  getFssaiDartTests,
  type CustomerHubTab,
} from '../vaani/customerHubI18n';
import {
  analyzeProduceFreshnessWithGemini,
  type ProduceFreshnessVisionResult,
} from '../vaani/geminiBrain';
import {
  DEFAULT_VAANI_LOCATION,
  getUserLocation,
  loadCachedVaaniLocation,
  localizePlaceLabel,
  resolveIndianPincodeLocation,
} from '../vaani/locationService';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLang, VaaniLocation } from '../vaani/types';
import { getLocalizedUnits, localizeCropByNameOrId, matchAnyCropInText } from '../vaani/vaaniI18n';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  resolveTtsLocale,
  speakText,
  startVoiceListening,
  stopAllVoiceActivity,
  stopSpeaking,
  stopVoiceListening,
  unlockWebAudio,
  VAANI_RATE_NORMAL,
} from '../vaani/voiceService';
import { fetchLiveWeather, type WeatherSummary } from '../vaani/weatherService';

export interface CustomerHubScreenProps {
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  initialSubTab?: CustomerHubTab;
}

const PREFERRED_SHOP_PHONE_KEY = 'bs_customer_preferred_shop_phone_v1';

const FAIR_PRICE_CHIPS = [
  'tomato',
  'onion',
  'potato',
  'green-chilli',
  'beans',
  'carrot',
  'cabbage',
  'banana',
  'mango',
  'brinjal',
  'okra',
  'coriander',
];

function openExternalSafe(url: string): void {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (url.startsWith('tel:')) {
        window.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    void Linking.openURL(url).catch(() => {});
  } catch {
    // Non-fatal
  }
}

export function CustomerHubScreen({
  db,
  ownerId,
  workspaceId,
  workspaceName,
  farmProfile,
  initialSubTab,
}: CustomerHubScreenProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 768;
  const { vaaniLang } = useActiveLanguage();
  const ui = getCustomerHubUiStrings(vaaniLang);
  const relayUi = getTradeRelayUiStrings(vaaniLang);
  const units = useMemo(() => getLocalizedUnits(vaaniLang), [vaaniLang]);
  const dartTests = useMemo(() => getFssaiDartTests(vaaniLang), [vaaniLang]);
  const today = todayDateString();
  const currentMonth = today.slice(0, 7);

  const [activeTab, setActiveTab] = useState<CustomerHubTab>(initialSubTab || 'fair_price');
  const [userLocation, setUserLocation] = useState<VaaniLocation>(DEFAULT_VAANI_LOCATION);
  const [pinInput, setPinInput] = useState('');
  const [resolvingPin, setResolvingPin] = useState(false);
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [upiSettings, setUpiSettings] = useState<UpiSettings>(() => getCachedUpiSettings());
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Voice Language (7-language selector initialized from global app language) & Mic State
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);

  const [listeningHeader, setListeningHeader] = useState(false);
  const [listeningStall, setListeningStall] = useState(false);
  const [listeningSlip, setListeningSlip] = useState(false);
  const [headerInterim, setHeaderInterim] = useState('');
  const headerTranscriptRef = useRef('');
  const headerProcessedRef = useRef(false);
  const stallBaseTextRef = useRef('');
  const stallTranscriptRef = useRef('');
  const stallProcessedRef = useRef(false);
  const slipBaseTextRef = useRef('');
  const slipTranscriptRef = useRef('');
  const slipProcessedRef = useRef(false);

  // Tool 1: Fair-Price Radar
  const [selectedCropId, setSelectedCropId] = useState('tomato');
  const [quotedPriceText, setQuotedPriceText] = useState('');
  const [fairPriceEval, setFairPriceEval] = useState<FairPriceEvaluation | null>(null);
  const [checkingFairPrice, setCheckingFairPrice] = useState(false);
  const [topValueCrops, setTopValueCrops] = useState<SeasonalValueCrop[]>([]);

  // Tool 2: Pure-Plate QR Verifier
  const [qrInputText, setQrInputText] = useState('');
  const [verifiedPassport, setVerifiedPassport] = useState<VerifiedSafeHarvestPassport | null>(null);
  const [qrError, setQrError] = useState('');

  // Tool 3: Smart-Basket (Stall Bill, BS-ORDER Ready-Slip, Daily Milkman Passbook)
  const [stallInputText, setStallInputText] = useState('');
  const [stallResult, setStallResult] = useState<StallBillVerification | null>(null);
  const [slipInputText, setSlipInputText] = useState('');
  const [slipItems, setSlipItems] = useState<ParsedReadySlipItem[]>([]);
  const [checkedSlipIdx, setCheckedSlipIdx] = useState<Record<number, boolean>>({});
  const [preferredShopPhone, setPreferredShopPhone] = useState('');
  const [sentShopOrders, setSentShopOrders] = useState<TradeRelayOrder[]>([]);
  const [milkEntries, setMilkEntries] = useState<CustomerMilkEntry[]>([]);
  const [milkVendorText, setMilkVendorText] = useState('');
  const [milkRateText, setMilkRateText] = useState(String(DEFAULT_CUSTOMER_MILK_RATE));
  const [milkMorningText, setMilkMorningText] = useState('1');
  const [milkEveningText, setMilkEveningText] = useState('0.5');
  const [milkSkipped, setMilkSkipped] = useState(false);
  const [savingMilk, setSavingMilk] = useState(false);

  // Tool 4: Fresh-Pick & Kitchen Guard
  const [selectedGuideCropId, setSelectedGuideCropId] = useState('tomato');
  const [analyzingFreshness, setAnalyzingFreshness] = useState(false);
  const [visionFreshness, setVisionFreshness] = useState<ProduceFreshnessVisionResult | null>(null);
  const [kitchenItems, setKitchenItems] = useState<CustomerKitchenItem[]>([]);
  const [newKitchenCrop, setNewKitchenCrop] = useState('');
  const [newKitchenQty, setNewKitchenQty] = useState('');
  const [newKitchenStorage, setNewKitchenStorage] = useState<KitchenStorageMode>('fridge');

  // Tool 5: Neighbour Bulk-Split
  const [bulkVoiceText, setBulkVoiceText] = useState('');
  const [bulkCropId, setBulkCropId] = useState('tomato');
  const [bulkTotalKgText, setBulkTotalKgText] = useState('25');
  const [bulkTotalCostText, setBulkTotalCostText] = useState('500');
  const [bulkMembers, setBulkMembers] = useState<BulkSplitMemberInput[]>([
    { name: 'Suma', kg: 5 },
    { name: 'Ravi', kg: 8 },
    { name: 'Priya', kg: 12 },
  ]);
  const [bulkRetailRefKg, setBulkRetailRefKg] = useState<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToast(msg);
  }, []);

  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const handleSelectVoiceLang = useCallback((next: VaaniLang) => {
    unlockWebAudio();
    if (listeningHeader || listeningStall || listeningSlip) {
      stopVoiceListening('customer_hub');
      setListeningHeader(false);
      setListeningStall(false);
      setListeningSlip(false);
      setHeaderInterim('');
    }
    if (speakingId) {
      stopSpeaking('customer_hub');
      setSpeakingId(null);
    }
    setVoiceLang(next);
  }, [listeningHeader, listeningSlip, listeningStall, setVoiceLang, speakingId]);

  const speakCard = useCallback(
    (cardId: string, rawText: string, langOverride?: VaaniLang) => {
      unlockWebAudio();
      const targetLang = langOverride ?? voiceLangRef.current;
      if (speakingId === cardId) {
        stopSpeaking('customer_hub');
        setSpeakingId(null);
        return;
      }
      if (listeningHeader || listeningStall || listeningSlip) {
        stopVoiceListening('customer_hub');
        setListeningHeader(false);
        setListeningStall(false);
        setListeningSlip(false);
        setHeaderInterim('');
      }
      setSpeakingId(cardId);
      const formatted = formatTextForSpeech(rawText, targetLang);
      speakText(
        formatted,
        targetLang,
        () => {
          setSpeakingId((cur) => (cur === cardId ? null : cur));
        },
        VAANI_RATE_NORMAL,
        'customer_hub'
      );
    },
    [listeningHeader, listeningSlip, listeningStall, speakingId]
  );

  const shareViaWhatsApp = useCallback(
    async (title: string, text: string) => {
      try {
        const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
          showToast(ui.sharedToast);
          return;
        }
        const canOpen = await Linking.canOpenURL(waUrl).catch(() => false);
        if (canOpen) {
          await Linking.openURL(waUrl);
          showToast(ui.sharedToast);
          return;
        }
        const outcome = await shareTextMessage(title, text);
        showToast(outcome === 'copied' ? ui.copiedToast : ui.sharedToast);
      } catch {
        const outcome = await shareTextMessage(title, text).catch(() => 'dismissed');
        if (outcome === 'copied') showToast(ui.copiedToast);
      }
    },
    [showToast, ui.copiedToast, ui.sharedToast]
  );

  // Sync external initialSubTab jump (e.g., from BS Vaani "Open in Customer Hub")
  const [prevInitialTab, setPrevInitialTab] = useState<CustomerHubTab | undefined>(initialSubTab);
  if (initialSubTab && initialSubTab !== prevInitialTab) {
    setPrevInitialTab(initialSubTab);
    setActiveTab(initialSubTab);
  }

  // Load GPS location, weather, UPI, milk prefs, and SQLite tables
  const loadDbData = useCallback(async () => {
    if (!db) return;
    const [mEntries, kItems, rOrders] = await Promise.all([
      listCustomerMilkEntries(db, ownerId, workspaceId, 120).catch(() => []),
      listCustomerKitchenItems(db, ownerId, workspaceId, 120).catch(() => []),
      listRelayOrders(db, workspaceId, 40).catch(() => []),
    ]);
    setMilkEntries(mEntries);
    setKitchenItems(kItems);
    setSentShopOrders(
      rOrders.filter((o) => o.direction === 'outgoing' && o.channelType === 'customer_order')
    );
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [cachedLoc, prefs, storedUpi, savedShopPh] = await Promise.all([
        loadCachedVaaniLocation().catch(() => null),
        loadCustomerMilkPrefs().catch(() => null),
        getUpiSettings().catch(() => null),
        AsyncStorage.getItem(PREFERRED_SHOP_PHONE_KEY).catch(() => null),
      ]);
      if (!alive) return;
      if (cachedLoc) setUserLocation(cachedLoc);
      if (savedShopPh) setPreferredShopPhone(savedShopPh);
      if (prefs) {
        setMilkRateText(String(prefs.defaultRatePerLitre));
        setMilkMorningText(String(prefs.defaultMorningLitres));
        setMilkEveningText(String(prefs.defaultEveningLitres));
        if (prefs.vendorName) setMilkVendorText(prefs.vendorName);
      }
      if (storedUpi) setUpiSettings(storedUpi);

      const liveLoc = await getUserLocation().catch(() => cachedLoc ?? DEFAULT_VAANI_LOCATION);
      if (!alive) return;
      setUserLocation(liveLoc);
      const w = await fetchLiveWeather({ userLocation: liveLoc }).catch(() => null);
      if (alive && w) setWeather(w);
    })();

    const unsubUpi = subscribeUpiSettings((next) => setUpiSettings(next));
    const unregYield = registerVoiceOwnerYield('customer_hub', () => {
      setListeningHeader(false);
      setListeningStall(false);
      setListeningSlip(false);
      setHeaderInterim('');
      setSpeakingId(null);
    });
    return () => {
      alive = false;
      unsubUpi();
      unregYield();
      stopAllVoiceActivity('customer_hub');
    };
  }, []);

  useEffect(() => {
    if (!db) return;
    let alive = true;
    void Promise.all([
      listCustomerMilkEntries(db, ownerId, workspaceId, 120).catch(() => []),
      listCustomerKitchenItems(db, ownerId, workspaceId, 120).catch(() => []),
      listRelayOrders(db, workspaceId, 40).catch(() => []),
    ]).then(([mEntries, kItems, rOrders]) => {
      if (!alive) return;
      setMilkEntries(mEntries);
      setKitchenItems(kItems);
      setSentShopOrders(
        rOrders.filter((o) => o.direction === 'outgoing' && o.channelType === 'customer_order')
      );
    });
    const unsub = subscribeDataChanged((scope) => {
      if (scope === 'customer' || scope === 'orders' || scope === 'backup' || scope === 'all') {
        void loadDbData();
      }
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [db, ownerId, workspaceId, loadDbData]);

  // Refresh Fair-Price Radar & Top 3 Value Crops when crop, location, or language changes
  useEffect(() => {
    let alive = true;
    const quoted = Number(quotedPriceText) > 0 ? Number(quotedPriceText) : null;
    void Promise.all([
      evaluateFairPrice({
        cropQuery: selectedCropId,
        quotedRetailPerKg: quoted,
        userLocation,
        lang: vaaniLang,
      }).catch(() => null),
      getTopSeasonalValueCrops(userLocation, vaaniLang, 3).catch(() => []),
    ]).then(([ev, top3]) => {
      if (!alive) return;
      if (ev) setFairPriceEval(ev);
      setTopValueCrops(top3);
    });
    return () => {
      alive = false;
    };
  }, [selectedCropId, userLocation, vaaniLang, quotedPriceText]);

  // Refresh fair retail estimate for Bulk-Split savings comparison
  useEffect(() => {
    let alive = true;
    void evaluateFairPrice({
      cropQuery: bulkCropId,
      userLocation,
      lang: vaaniLang,
    })
      .then((ev) => {
        if (alive) setBulkRetailRefKg(ev.fairMaxPerKg);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [bulkCropId, userLocation, vaaniLang]);

  const effectiveUpi = useMemo(
    () => resolveEffectiveUpiSettings(upiSettings, farmProfile, workspaceName),
    [upiSettings, farmProfile, workspaceName]
  );

  const areaLabel = useMemo(
    () => localizePlaceLabel(userLocation.placeName, userLocation.district, userLocation.state, vaaniLang),
    [userLocation, vaaniLang]
  );

  const monthlyMilkSummary = useMemo(
    () => computeMonthlyMilkmanSummary(milkEntries, currentMonth, milkVendorText),
    [milkEntries, currentMonth, milkVendorText]
  );

  const evaluatedKitchenItems = useMemo(
    () => kitchenItems.map((item) => evaluateKitchenItemFreshness(item, weather, today, vaaniLang)),
    [kitchenItems, weather, today, vaaniLang]
  );

  const selectedGuideEntry = useMemo(
    () => getCropFreshnessEntry(selectedGuideCropId),
    [selectedGuideCropId]
  );

  const bulkSplitResult = useMemo(
    () =>
      computeNeighbourBulkSplit({
        cropName: localizeCropByNameOrId(bulkCropId, vaaniLang),
        totalKg: Number(bulkTotalKgText) || 25,
        totalCost: Number(bulkTotalCostText) || 0,
        members: bulkMembers,
        estimatedRetailPerKg: bulkRetailRefKg,
        upiSettings: effectiveUpi,
        lang: vaaniLang,
      }),
    [bulkCropId, bulkTotalKgText, bulkTotalCostText, bulkMembers, bulkRetailRefKg, effectiveUpi, vaaniLang]
  );

  // --- Handlers ---

  const handleApplyPin = async () => {
    const pin = extractIndianPincode(pinInput);
    if (!pin) return;
    setResolvingPin(true);
    try {
      const resolved = await resolveIndianPincodeLocation(pin);
      if (resolved) {
        setUserLocation(resolved);
        const w = await fetchLiveWeather({ userLocation: resolved }).catch(() => null);
        if (w) setWeather(w);
        showToast(ui.pinResolvedToast);
      }
    } finally {
      setResolvingPin(false);
    }
  };

  const handleRunFairPriceCheck = async () => {
    unlockWebAudio();
    setCheckingFairPrice(true);
    try {
      const quoted = Number(quotedPriceText) > 0 ? Number(quotedPriceText) : null;
      const ev = await evaluateFairPrice({
        cropQuery: selectedCropId,
        quotedRetailPerKg: quoted,
        userLocation,
        lang: vaaniLang,
      });
      setFairPriceEval(ev);
      speakCard('fair-price', ev.spokenSummary);
    } finally {
      setCheckingFairPrice(false);
    }
  };

  const handleVerifyQr = (overrideText?: string) => {
    unlockWebAudio();
    setQrError('');
    const text = overrideText ?? qrInputText;
    const parsed = verifySafeHarvestQrPayload(text);
    if (!parsed) {
      setVerifiedPassport(null);
      setQrError(ui.qrInvalidError);
      return;
    }
    setVerifiedPassport(parsed);
    const speech = buildVerifiedPassportSpeech(parsed, vaaniLang);
    speakCard('qr-verify', speech);
  };

  const handleCalculateStall = (overrideText?: string, langOverride?: VaaniLang) => {
    unlockWebAudio();
    const activeLang = langOverride ?? voiceLangRef.current;
    const text = overrideText ?? stallInputText;
    const res = parseStallBillAndChange(text, activeLang);
    if (!res) {
      setStallResult(null);
      return;
    }
    setStallResult(res);
    speakCard('stall-bill', res.spokenSummary, activeLang);
  };

  const handleSaveBasketToKitchen = async () => {
    if (!db) return;
    const sourceItems =
      stallResult && stallResult.items.length > 0
        ? stallResult.items.map((it) => ({
            cropName: it.name,
            qtyText: `${it.qty} ${it.unit}`,
          }))
        : slipItems.map((it) => ({
            cropName: it.name,
            qtyText: `${it.qty} ${localizeReadySlipUnit(it.unit, vaaniLang)}`,
          }));
    if (sourceItems.length === 0) return;

    const prepared = sourceItems.map((src) => {
      const guide = getCropFreshnessEntry(src.cropName);
      return {
        cropName: src.cropName,
        qtyText: src.qtyText,
        boughtDate: today,
        storageMode: guide.preferredStorage,
        shelfDays:
          guide.preferredStorage === 'fridge' ? guide.fridgeShelfDays : guide.roomShelfDays,
      };
    });
    await addCustomerKitchenItemsBulk(db, prepared, ownerId, workspaceId);
    showToast(ui.savedToKitchenToast);
    await loadDbData();
  };

  const handleAddSlipItems = (
    rawText?: string,
    options?: { speakFeedback?: boolean; langOverride?: VaaniLang }
  ) => {
    const activeLang = options?.langOverride ?? voiceLangRef.current;
    const clean = (rawText ?? slipInputText).trim();
    if (!clean) return;
    const parsed = parseReadySlipText(clean, activeLang, [], 'retail');
    if (parsed.items.length > 0) {
      setSlipItems((prev) => [...prev, ...parsed.items]);
      setSlipInputText('');
      if (options?.speakFeedback) {
        speakCard(
          'ready-slip',
          buildReadySlipSpeechText('', parsed.items, false, activeLang),
          activeLang
        );
      }
    }
  };

  const handleSaveTodayMilk = async () => {
    if (!db) return;
    setSavingMilk(true);
    try {
      const rate = Number(milkRateText) || DEFAULT_CUSTOMER_MILK_RATE;
      const mL = milkSkipped ? 0 : Number(milkMorningText) || 0;
      const eL = milkSkipped ? 0 : Number(milkEveningText) || 0;
      await upsertCustomerMilkEntry(
        db,
        {
          entryDate: today,
          morningLitres: mL,
          eveningLitres: eL,
          ratePerLitre: rate,
          skipped: milkSkipped,
          vendorName: milkVendorText.trim(),
        },
        ownerId,
        workspaceId
      );
      await saveCustomerMilkPrefs({
        defaultRatePerLitre: rate,
        defaultMorningLitres: milkSkipped ? 1 : mL,
        defaultEveningLitres: milkSkipped ? 0.5 : eL,
        vendorName: milkVendorText.trim(),
      });
      showToast(ui.milkSavedToast);
      await loadDbData();
    } finally {
      setSavingMilk(false);
    }
  };

  const handlePickFreshnessPhoto = async (source: 'camera' | 'gallery') => {
    unlockWebAudio();
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera' && Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showToast(ui.visionFallbackToast);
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
            showToast(ui.visionFallbackToast);
            return;
          }
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
        });
      }
      if (result.canceled || !result.assets?.[0]?.base64) return;
      const asset = result.assets[0];
      setAnalyzingFreshness(true);
      const vision = await analyzeProduceFreshnessWithGemini(
        asset.base64 || '',
        asset.mimeType || 'image/jpeg',
        vaaniLang
      );
      setAnalyzingFreshness(false);
      if (!vision) {
        setVisionFreshness(null);
        showToast(ui.visionFallbackToast);
        return;
      }
      setVisionFreshness(vision);
      const matched = matchAnyCropInText(vision.item);
      if (matched) setSelectedGuideCropId(matched.cropId);
      speakCard(
        'vision-fresh',
        `${vision.item}. ${vision.buyingTip} ${vision.storageTip}`
      );
    } catch {
      setAnalyzingFreshness(false);
      showToast(ui.visionFallbackToast);
    }
  };

  const handleAddKitchenItem = async () => {
    if (!db || !newKitchenCrop.trim()) return;
    const guide = getCropFreshnessEntry(newKitchenCrop);
    const shelfDays =
      newKitchenStorage === 'fridge' ? guide.fridgeShelfDays : guide.roomShelfDays;
    await addCustomerKitchenItem(
      db,
      {
        cropName: newKitchenCrop.trim(),
        qtyText: newKitchenQty.trim(),
        boughtDate: today,
        storageMode: newKitchenStorage,
        shelfDays,
      },
      ownerId,
      workspaceId
    );
    setNewKitchenCrop('');
    setNewKitchenQty('');
    showToast(ui.savedToKitchenToast);
    await loadDbData();
  };

  const handleParseBulkVoice = (rawOverride?: string) => {
    unlockWebAudio();
    const text = (rawOverride ?? bulkVoiceText).trim();
    if (!text) return;
    const parsed = parseNeighbourBulkSplitQuery(text);
    if (!parsed) return;
    setBulkCropId(parsed.cropQuery);
    setBulkTotalKgText(String(parsed.totalKg));
    setBulkTotalCostText(String(parsed.totalCost));
    setBulkMembers(parsed.members);
    const computed = computeNeighbourBulkSplit({
      cropName: localizeCropByNameOrId(parsed.cropQuery, vaaniLang),
      totalKg: parsed.totalKg,
      totalCost: parsed.totalCost,
      members: parsed.members,
      estimatedRetailPerKg: bulkRetailRefKg,
      upiSettings: effectiveUpi,
      lang: vaaniLang,
    });
    speakCard('bulk-split', computed.spokenSummary);
  };

  // Global Header Mic routing across all 5 Customer Hub tabs
  const applyVoiceCommand = useCallback(
    (transcript: string, langOverride?: VaaniLang) => {
      const activeLang = langOverride ?? voiceLangRef.current;
      const clean = transcript.trim();
      if (!clean) return;
      const bulk = parseNeighbourBulkSplitQuery(clean);
      if (bulk) {
        setActiveTab('bulk_split');
        setBulkVoiceText(clean);
        setBulkCropId(bulk.cropQuery);
        setBulkTotalKgText(String(bulk.totalKg));
        setBulkTotalCostText(String(bulk.totalCost));
        setBulkMembers(bulk.members);
        return;
      }
      const stall = parseStallBillAndChange(clean, activeLang);
      if (stall) {
        setActiveTab('smart_basket');
        setStallInputText(clean);
        setStallResult(stall);
        speakCard('stall-voice', stall.spokenSummary, activeLang);
        return;
      }
      const crop = matchAnyCropInText(clean);
      const priceNum = /(\d{2,4})/.exec(clean);
      if (crop) {
        setActiveTab('fair_price');
        setSelectedCropId(crop.cropId);
        if (priceNum) setQuotedPriceText(priceNum[1]);
        void evaluateFairPrice({
          cropQuery: crop.cropId,
          quotedRetailPerKg: priceNum ? Number(priceNum[1]) : null,
          userLocation,
          lang: activeLang,
        }).then((ev) => {
          setFairPriceEval(ev);
          speakCard('fair-voice', ev.spokenSummary, activeLang);
        });
      }
    },
    [speakCard, userLocation]
  );

  const applyVoiceCommandRef = useRef(applyVoiceCommand);
  const handleAddSlipItemsRef = useRef(handleAddSlipItems);
  const handleCalculateStallRef = useRef(handleCalculateStall);
  useEffect(() => {
    applyVoiceCommandRef.current = applyVoiceCommand;
    handleAddSlipItemsRef.current = handleAddSlipItems;
    handleCalculateStallRef.current = handleCalculateStall;
  });

  const handleToggleStallMic = async () => {
    unlockWebAudio();
    if (listeningStall) {
      stopVoiceListening('customer_hub');
      setListeningStall(false);
      if (!stallProcessedRef.current && stallTranscriptRef.current.trim()) {
        stallProcessedRef.current = true;
        const merged = mergeDictatedText(
          stallBaseTextRef.current,
          stallTranscriptRef.current,
          'comma'
        );
        setStallInputText(merged);
        handleCalculateStallRef.current(merged, voiceLangRef.current);
      }
      return;
    }
    if (speakingId) {
      stopSpeaking('customer_hub');
      setSpeakingId(null);
    }
    setListeningHeader(false);
    setListeningSlip(false);
    setHeaderInterim('');
    setErrorMsg('');
    stallBaseTextRef.current = stallInputText;
    stallTranscriptRef.current = '';
    stallProcessedRef.current = false;
    setListeningStall(true);
    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        stallTranscriptRef.current = transcript;
        const merged = mergeDictatedText(stallBaseTextRef.current, transcript, 'comma');
        setStallInputText(merged);
        if (isFinal && !stallProcessedRef.current) {
          stallProcessedRef.current = true;
          setListeningStall(false);
          handleCalculateStallRef.current(merged, chosenLang);
        }
      },
      () => {
        setListeningStall(false);
        if (!stallProcessedRef.current && stallTranscriptRef.current.trim()) {
          stallProcessedRef.current = true;
          const merged = mergeDictatedText(
            stallBaseTextRef.current,
            stallTranscriptRef.current,
            'comma'
          );
          setStallInputText(merged);
          handleCalculateStallRef.current(merged, chosenLang);
        }
      },
      (err) => {
        setListeningStall(false);
        if (err) setErrorMsg(err);
      },
      { ownerId: 'customer_hub' }
    );
  };

  const handleToggleSlipMic = async () => {
    unlockWebAudio();
    if (listeningSlip) {
      stopVoiceListening('customer_hub');
      setListeningSlip(false);
      if (!slipProcessedRef.current && slipTranscriptRef.current.trim()) {
        slipProcessedRef.current = true;
        const merged = mergeDictatedText(
          slipBaseTextRef.current,
          slipTranscriptRef.current,
          'comma'
        );
        setSlipInputText(merged);
        handleAddSlipItemsRef.current(merged, {
          speakFeedback: true,
          langOverride: voiceLangRef.current,
        });
      }
      return;
    }
    if (speakingId) {
      stopSpeaking('customer_hub');
      setSpeakingId(null);
    }
    setListeningHeader(false);
    setListeningStall(false);
    setHeaderInterim('');
    setErrorMsg('');
    slipBaseTextRef.current = slipInputText;
    slipTranscriptRef.current = '';
    slipProcessedRef.current = false;
    setListeningSlip(true);
    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        slipTranscriptRef.current = transcript;
        const merged = mergeDictatedText(slipBaseTextRef.current, transcript, 'comma');
        setSlipInputText(merged);
        if (isFinal && !slipProcessedRef.current) {
          slipProcessedRef.current = true;
          setListeningSlip(false);
          handleAddSlipItemsRef.current(merged, {
            speakFeedback: true,
            langOverride: chosenLang,
          });
        }
      },
      () => {
        setListeningSlip(false);
        if (!slipProcessedRef.current && slipTranscriptRef.current.trim()) {
          slipProcessedRef.current = true;
          const merged = mergeDictatedText(
            slipBaseTextRef.current,
            slipTranscriptRef.current,
            'comma'
          );
          setSlipInputText(merged);
          handleAddSlipItemsRef.current(merged, {
            speakFeedback: true,
            langOverride: chosenLang,
          });
        }
      },
      (err) => {
        setListeningSlip(false);
        if (err) setErrorMsg(err);
      },
      { ownerId: 'customer_hub' }
    );
  };

  const handleToggleHeaderMic = async () => {
    unlockWebAudio();
    if (listeningHeader) {
      stopVoiceListening('customer_hub');
      setListeningHeader(false);
      if (!headerProcessedRef.current && headerTranscriptRef.current.trim()) {
        headerProcessedRef.current = true;
        applyVoiceCommandRef.current(headerTranscriptRef.current, voiceLangRef.current);
      }
      setHeaderInterim('');
      return;
    }
    if (speakingId) {
      stopSpeaking('customer_hub');
      setSpeakingId(null);
    }
    setListeningStall(false);
    setListeningSlip(false);
    setErrorMsg('');
    headerTranscriptRef.current = '';
    headerProcessedRef.current = false;
    setHeaderInterim('');
    setListeningHeader(true);
    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        headerTranscriptRef.current = transcript;
        setHeaderInterim(transcript);
        if (isFinal && !headerProcessedRef.current) {
          headerProcessedRef.current = true;
          setListeningHeader(false);
          setHeaderInterim('');
          applyVoiceCommandRef.current(transcript, chosenLang);
        }
      },
      () => {
        setListeningHeader(false);
        if (!headerProcessedRef.current && headerTranscriptRef.current.trim()) {
          headerProcessedRef.current = true;
          applyVoiceCommandRef.current(headerTranscriptRef.current, chosenLang);
        }
        setHeaderInterim('');
      },
      (err) => {
        setListeningHeader(false);
        setHeaderInterim('');
        if (err) setErrorMsg(err);
      },
      { ownerId: 'customer_hub' }
    );
  };

  const verdictTone =
    fairPriceEval?.verdict === 'overpriced'
      ? '#C62828'
      : fairPriceEval?.verdict === 'slightly_high'
        ? '#B45309'
        : GREEN;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#F4F9F5' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(28, insets.bottom + 18) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.container, isWide && styles.containerWide]}>
          {/* Top Hero Header + Location/PIN + Speak Mic */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroIconBox}>
                <Ionicons name="basket" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.heroTitle}>{ui.hubTitle}</Text>
                <Text style={styles.heroSubtitle}>{ui.hubSubtitle}</Text>
              </View>
              <TouchableOpacity
                onPress={() => void handleToggleHeaderMic()}
                style={[styles.micBtn, listeningHeader && styles.micBtnActive]}
                accessibilityRole="button"
                accessibilityLabel={ui.speakQueryBtn}
              >
                <Ionicons
                  name={listeningHeader ? 'stop-circle' : 'mic-outline'}
                  size={16}
                  color="#FFFFFF"
                />
                <Text style={styles.micBtnText}>
                  {listeningHeader ? ui.stopListeningBtn : ui.speakQueryBtn}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.locPinRow}>
              <View style={styles.locPill}>
                <Ionicons name="location-outline" size={14} color={GREEN} />
                <Text style={styles.locPillText} numberOfLines={1}>
                  {areaLabel}
                </Text>
              </View>
              <View style={styles.pinBox}>
                <TextInput
                  value={pinInput}
                  onChangeText={(v) => setPinInput(v.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder={ui.pinPlaceholder}
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.pinInput}
                />
                <TouchableOpacity
                  onPress={() => void handleApplyPin()}
                  disabled={resolvingPin || pinInput.length !== 6}
                  style={[
                    styles.pinBtn,
                    (resolvingPin || pinInput.length !== 6) && { opacity: 0.5 },
                  ]}
                >
                  {resolvingPin ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.pinBtnText}>{ui.pinApplyBtn}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <VoiceLanguageBar
              selectedLang={voiceLang}
              onSelectLang={handleSelectVoiceLang}
              accessibilityLabel="Select voice dictation language"
            />

            {listeningHeader && (
              <View style={styles.listeningBox}>
                <Ionicons name="radio-outline" size={15} color="#B91C1C" />
                <Text style={styles.listeningText}>{headerInterim || ui.listeningHint}</Text>
                <View style={styles.listeningLocaleBadge}>
                  <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                </View>
              </View>
            )}
          </View>

          {/* 5 Scrollable Sub-Tabs */}
          <PortableHorizontalBar
            wrapOnDesktop
            contentContainerStyle={styles.subTabsRow}
          >
            {(
              [
                { id: 'fair_price', label: ui.tabFairPrice, icon: 'pricetag-outline' },
                { id: 'pure_plate', label: ui.tabPurePlate, icon: 'shield-checkmark-outline' },
                { id: 'smart_basket', label: ui.tabSmartBasket, icon: 'basket-outline' },
                { id: 'kitchen_guard', label: ui.tabKitchenGuard, icon: 'leaf-outline' },
                { id: 'bulk_split', label: ui.tabBulkSplit, icon: 'people-outline' },
              ] as const
            ).map((tItem) => {
              const active = activeTab === tItem.id;
              return (
                <TouchableOpacity
                  key={tItem.id}
                  onPress={() => {
                    setActiveTab(tItem.id);
                    setErrorMsg('');
                  }}
                  style={[styles.subTabPill, active && styles.subTabPillActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons
                    name={tItem.icon}
                    size={15}
                    color={active ? '#FFFFFF' : GREEN}
                  />
                  <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                    {tItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </PortableHorizontalBar>

          {!!toast && (
            <View style={styles.toastBox}>
              <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          )}
          {!!errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={DANGER} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 1: FAIR-PRICE RADAR                                        */}
          {/* ============================================================== */}
          {activeTab === 'fair_price' && (
            <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.fairPriceTitle}</Text>
                    <Text style={styles.cardSub}>{ui.fairPriceSubtitle}</Text>
                  </View>
                  {fairPriceEval && (
                    <View
                      style={[
                        styles.trustPill,
                        fairPriceEval.trustBadge === 'agmarknet_live'
                          ? styles.trustLive
                          : styles.trustRef,
                      ]}
                    >
                      <Ionicons
                        name={
                          fairPriceEval.trustBadge === 'agmarknet_live'
                            ? 'radio-outline'
                            : 'pricetag-outline'
                        }
                        size={12}
                        color={
                          fairPriceEval.trustBadge === 'agmarknet_live' ? '#15803D' : '#8D6E00'
                        }
                      />
                      <Text
                        style={[
                          styles.trustPillText,
                          {
                            color:
                              fairPriceEval.trustBadge === 'agmarknet_live'
                                ? '#15803D'
                                : '#8D6E00',
                          },
                        ]}
                      >
                        {fairPriceEval.trustBadge === 'agmarknet_live'
                          ? ui.liveAgmarknetBadge
                          : ui.offlineRefBadge}
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.fieldLabel}>{ui.selectCropLabel}</Text>
                <View style={styles.chipsWrap}>
                  {FAIR_PRICE_CHIPS.map((cid) => {
                    const active = selectedCropId === cid;
                    return (
                      <TouchableOpacity
                        key={cid}
                        onPress={() => setSelectedCropId(cid)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {localizeCropByNameOrId(cid, vaaniLang)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>{ui.quotedPriceLabel}</Text>
                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={quotedPriceText}
                    onChangeText={(v) => setQuotedPriceText(sanitizeTypedPrice(v))}
                    placeholder={ui.quotedPricePlaceholder}
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    style={[styles.textInput, { flex: 1 }]}
                  />
                  <TouchableOpacity
                    onPress={() => void handleRunFairPriceCheck()}
                    disabled={checkingFairPrice}
                    style={styles.primaryBtn}
                  >
                    {checkingFairPrice ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>{ui.checkFairPriceBtn}</Text>
                  </TouchableOpacity>
                </View>

                {fairPriceEval && (
                  <View style={styles.resultBox}>
                    <View style={styles.cardHeaderRow}>
                      <View
                        style={[
                          styles.verdictBadge,
                          { borderColor: verdictTone, backgroundColor: `${verdictTone}15` },
                        ]}
                      >
                        <Text style={[styles.verdictBadgeText, { color: verdictTone }]}>
                          {fairPriceEval.verdictLabel}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => speakCard('fair-price', fairPriceEval.spokenSummary)}
                        style={[
                          styles.listenBtn,
                          speakingId === 'fair-price' && styles.micBtnActive,
                        ]}
                      >
                        <Ionicons
                          name={
                            speakingId === 'fair-price'
                              ? 'stop-circle-outline'
                              : 'volume-high-outline'
                          }
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.micBtnText}>
                          {speakingId === 'fair-price' ? ui.stopAudioBtn : ui.listenAloudBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.kpiRow}>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiLabel}>{ui.expectedFairRangeLabel}</Text>
                        <Text style={[styles.kpiVal, { color: GREEN }]}>
                          ₹{fairPriceEval.fairMinPerKg}–₹{fairPriceEval.fairMaxPerKg}{units.perKg}
                        </Text>
                      </View>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiLabel}>{ui.apmcModalLabel}</Text>
                        <Text style={styles.kpiVal}>
                          ₹{fairPriceEval.mandiModalPerKg}{units.perKg}
                        </Text>
                        <Text style={styles.kpiSub} numberOfLines={1}>
                          {fairPriceEval.marketName}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.bodyText}>{fairPriceEval.savingsTip}</Text>
                  </View>
                )}
              </View>

              {/* Top 3 Best-Value Seasonal Vegetables */}
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.topValueHeading}</Text>
                    <Text style={styles.cardSub}>{ui.topValueSubtitle}</Text>
                  </View>
                  <Ionicons name="trending-down-outline" size={20} color={GREEN} />
                </View>

                <View style={{ gap: 8 }}>
                  {topValueCrops.map((item, idx) => (
                    <TouchableOpacity
                      key={item.cropId}
                      onPress={() => setSelectedCropId(item.cropId)}
                      style={styles.valueRow}
                    >
                      <View style={styles.rankBadge}>
                        <Text style={styles.rankBadgeText}>{idx + 1}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowTitle}>{item.cropName}</Text>
                        <Text style={styles.rowMeta} numberOfLines={1}>
                          {item.marketName} · {ui.apmcModalLabel}: ₹{item.mandiModalPerKg}{units.perKg}
                        </Text>
                      </View>
                      <View style={styles.pricePill}>
                        <Text style={styles.pricePillText}>
                          ₹{item.fairMinPerKg}–₹{item.fairMaxPerKg}{units.perKg}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 2: PURE-PLATE (FSSAI DART + SAFE-HARVEST QR VERIFIER)      */}
          {/* ============================================================== */}
          {activeTab === 'pure_plate' && (
            <View style={styles.sectionWrap}>
              {/* 6 Official FSSAI DART Home Tests */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.purePlateTitle}</Text>
                    <Text style={styles.cardSub}>{ui.purePlateSubtitle}</Text>
                  </View>
                  <Ionicons name="shield-checkmark-outline" size={22} color={GREEN} />
                </View>

                <View style={styles.honestNoticeBox}>
                  <Ionicons name="information-circle-outline" size={17} color="#0369A1" />
                  <Text style={styles.honestNoticeText}>{ui.dartHonestNotice}</Text>
                </View>

                <View style={[styles.dartGrid, isWide && styles.twoColGrid]}>
                  {dartTests.map((test) => {
                    const cardSpeech = `${test.title}. ${test.stepText} ${ui.pureSignLabel} ${test.pureSign} ${ui.adulteratedSignLabel} ${test.adulteratedSign}`;
                    const isSpeakingThis = speakingId === test.id;
                    return (
                      <View
                        key={test.id}
                        style={[styles.dartCard, isWide && styles.gridCardHalf]}
                      >
                        <View style={styles.cardHeaderRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Ionicons name={test.icon} size={17} color={GREEN} />
                            <Text style={[styles.rowTitle, { flex: 1 }]}>{test.title}</Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => speakCard(test.id, cardSpeech)}
                            style={[styles.miniListenBtn, isSpeakingThis && styles.micBtnActive]}
                          >
                            <Ionicons
                              name={isSpeakingThis ? 'stop-circle-outline' : 'volume-high-outline'}
                              size={14}
                              color="#FFFFFF"
                            />
                            <Text style={styles.miniListenText}>
                              {isSpeakingThis ? ui.stopAudioBtn : ui.listenAloudBtn}
                            </Text>
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.bodyText}>{test.stepText}</Text>
                        <View style={styles.dartSignRow}>
                          <Ionicons name="checkmark-circle" size={14} color={GREEN} />
                          <Text style={styles.dartSignText}>
                            <Text style={{ fontWeight: '800', color: GREEN }}>{ui.pureSignLabel} </Text>
                            {test.pureSign}
                          </Text>
                        </View>
                        <View style={styles.dartSignRow}>
                          <Ionicons name="alert-circle" size={14} color="#C62828" />
                          <Text style={styles.dartSignText}>
                            <Text style={{ fontWeight: '800', color: '#C62828' }}>
                              {ui.adulteratedSignLabel}{' '}
                            </Text>
                            {test.adulteratedSign}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* 1-Tap Official FSSAI Actions */}
                <View style={styles.actionButtonsWrap}>
                  <TouchableOpacity
                    onPress={() => openExternalSafe(FSSAI_HELPLINE_TEL)}
                    style={[styles.primaryBtn, { backgroundColor: '#B91C1C', flex: 1, minWidth: 165 }]}
                  >
                    <Ionicons name="call-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{ui.callFssaiBtn}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => openExternalSafe(FSSAI_WHATSAPP_URL)}
                    style={[styles.secondaryBtn, { flex: 1, minWidth: 140 }]}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
                    <Text style={styles.secondaryBtnText}>{ui.whatsappFssaiBtn}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => openExternalSafe(FSSAI_CONNECT_URL)}
                    style={[styles.secondaryBtn, { flex: 1, minWidth: 150 }]}
                  >
                    <Ionicons name="globe-outline" size={16} color={GREEN} />
                    <Text style={styles.secondaryBtnText}>{ui.foscosBtn}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Farmer Safe-Harvest QR Passport Verifier */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.qrVerifierTitle}</Text>
                    <Text style={styles.cardSub}>{ui.qrVerifierSubtitle}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setQrInputText(SAMPLE_SAFE_HARVEST_QR);
                      handleVerifyQr(SAMPLE_SAFE_HARVEST_QR);
                    }}
                    style={styles.outlinePill}
                  >
                    <Ionicons name="qr-code-outline" size={14} color={GREEN} />
                    <Text style={styles.outlinePillText}>{ui.qrLoadSampleBtn}</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  value={qrInputText}
                  onChangeText={(v) => {
                    setQrInputText(v);
                    setQrError('');
                  }}
                  placeholder={ui.qrPastePlaceholder}
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={4}
                  style={[styles.textInput, styles.multilineInput]}
                />

                <TouchableOpacity
                  onPress={() => handleVerifyQr()}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="checkmark-done-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{ui.verifyQrBtn}</Text>
                </TouchableOpacity>

                {!!qrError && <Text style={styles.errorInlineText}>{qrError}</Text>}

                {verifiedPassport && (
                  <View
                    style={[
                      styles.resultBox,
                      verifiedPassport.phiStatus === 'active_wait'
                        ? { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }
                        : { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
                    ]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <View
                        style={[
                          styles.verdictBadge,
                          verifiedPassport.phiStatus === 'active_wait'
                            ? { borderColor: '#C62828', backgroundColor: '#FEE2E2' }
                            : { borderColor: GREEN, backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.verdictBadgeText,
                            {
                              color:
                                verifiedPassport.phiStatus === 'active_wait' ? '#C62828' : GREEN,
                            },
                          ]}
                        >
                          {verifiedPassport.phiStatus === 'passed'
                            ? ui.qrSafePassedBadge
                            : verifiedPassport.phiStatus === 'active_wait'
                              ? ui.qrWaitWarningBadge
                              : ui.qrSafeNoSprayBadge}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          speakCard(
                            'qr-verify',
                            buildVerifiedPassportSpeech(verifiedPassport, vaaniLang)
                          )
                        }
                        style={[
                          styles.listenBtn,
                          speakingId === 'qr-verify' && styles.micBtnActive,
                        ]}
                      >
                        <Ionicons
                          name={
                            speakingId === 'qr-verify'
                              ? 'stop-circle-outline'
                              : 'volume-high-outline'
                          }
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.micBtnText}>
                          {speakingId === 'qr-verify' ? ui.stopAudioBtn : ui.listenInMyLangBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.rowTitle}>
                      {localizeCropByNameOrId(verifiedPassport.cropName, vaaniLang)} (
                      {verifiedPassport.grade}) · {verifiedPassport.passportCode}
                    </Text>
                    <Text style={styles.bodyText}>
                      {[
                        verifiedPassport.farmerName,
                        verifiedPassport.villageLocation,
                        verifiedPassport.harvestDate,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {verifiedPassport.lastSprayChemical && (
                      <Text style={styles.rowMeta}>
                        {verifiedPassport.lastSprayChemical}
                        {verifiedPassport.lastSprayDate ? ` (${verifiedPassport.lastSprayDate})` : ''}
                        {verifiedPassport.clearanceDate
                          ? ` -> ${verifiedPassport.clearanceDate}`
                          : ''}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 3: SMART-BASKET (STALL CALC + BS-ORDER + MILKMAN PASSBOOK) */}
          {/* ============================================================== */}
          {activeTab === 'smart_basket' && (
            <View style={styles.sectionWrap}>
              <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
                {/* 3A. 2-Second Stall Bill & Change Witness */}
                <View style={[styles.card, isWide && styles.gridCardHalf]}>
                  <Text style={styles.cardTitle}>{ui.stallCalcTitle}</Text>
                  <Text style={styles.cardSub}>{ui.stallCalcSubtitle}</Text>

                  <VoiceLanguageBar
                    selectedLang={voiceLang}
                    onSelectLang={handleSelectVoiceLang}
                    accessibilityLabel="Select voice language for stall bill"
                  />

                  <TextInput
                    value={stallInputText}
                    onChangeText={setStallInputText}
                    placeholder={ui.stallInputPlaceholder}
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={2}
                    style={[
                      styles.textInput,
                      { minHeight: 58, textAlignVertical: 'top' },
                      listeningStall && styles.textInputListening,
                    ]}
                  />

                  {listeningStall && (
                    <View style={styles.listeningBox}>
                      <Ionicons name="radio-outline" size={15} color="#B91C1C" />
                      <Text style={styles.listeningText}>
                        {stallInputText.trim() || ui.listeningHint}
                      </Text>
                      <View style={styles.listeningLocaleBadge}>
                        <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.actionButtonsWrap}>
                    <TouchableOpacity
                      onPress={() => handleCalculateStall(undefined, voiceLang)}
                      style={[styles.primaryBtn, { flex: 1, minWidth: 120 }]}
                    >
                      <Ionicons name="calculator-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{ui.calculateStallBtn}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void handleToggleStallMic()}
                      style={[
                        styles.secondaryBtn,
                        listeningStall && styles.micBtnActive,
                        { flexShrink: 0 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${
                        listeningStall ? ui.stopListeningBtn : ui.speakStallBtn
                      } (${activeSttLocale})`}
                    >
                      <Ionicons
                        name={listeningStall ? 'stop-circle-outline' : 'mic-outline'}
                        size={16}
                        color={listeningStall ? '#FFFFFF' : GREEN}
                      />
                      <Text
                        style={[
                          styles.secondaryBtnText,
                          listeningStall && { color: '#FFFFFF' },
                        ]}
                      >
                        {listeningStall ? ui.stopListeningBtn : ui.speakStallBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {stallResult && (
                    <View style={styles.resultBox}>
                      {stallResult.items.map((it, i) => (
                        <View key={`${it.name}-${i}`} style={styles.lineItemRow}>
                          <Text style={styles.rowTitle}>
                            {it.name} ({it.qty} {it.unit} × ₹{it.ratePerUnit})
                          </Text>
                          <Text style={[styles.rowTitle, { color: GREEN }]}>
                            {formatINR(it.lineTotal)}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.kpiRow}>
                        <View style={styles.kpiBox}>
                          <Text style={styles.kpiLabel}>{ui.stallTotalLabel}</Text>
                          <Text style={styles.kpiVal}>{formatINR(stallResult.exactTotal)}</Text>
                        </View>
                        {stallResult.cashGiven !== null && (
                          <View style={styles.kpiBox}>
                            <Text style={styles.kpiLabel}>
                              {stallResult.changeToReceive !== null
                                ? ui.stallChangeLabel
                                : ui.stallShortfallLabel}
                            </Text>
                            <Text
                              style={[
                                styles.kpiVal,
                                {
                                  color:
                                    stallResult.changeToReceive !== null ? GREEN : DANGER,
                                },
                              ]}
                            >
                              {formatINR(
                                stallResult.changeToReceive ?? stallResult.shortfall ?? 0
                              )}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.actionButtonsWrap}>
                        <TouchableOpacity
                          onPress={() => {
                            const refreshed =
                              parseStallBillAndChange(stallInputText, voiceLang) ?? stallResult;
                            speakCard('stall-bill', refreshed.spokenSummary, voiceLang);
                          }}
                          style={[
                            styles.listenBtn,
                            speakingId === 'stall-bill' && styles.micBtnActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${
                            speakingId === 'stall-bill' ? ui.stopAudioBtn : ui.listenAloudBtn
                          } (${activeTtsLocale})`}
                        >
                          <Ionicons
                            name={
                              speakingId === 'stall-bill'
                                ? 'stop-circle-outline'
                                : 'volume-high-outline'
                            }
                            size={15}
                            color="#FFFFFF"
                          />
                          <Text style={styles.micBtnText}>
                            {speakingId === 'stall-bill' ? ui.stopAudioBtn : ui.listenAloudBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleSaveBasketToKitchen()}
                          style={[styles.secondaryBtn, { flex: 1 }]}
                        >
                          <Ionicons name="leaf-outline" size={15} color={GREEN} />
                          <Text style={styles.secondaryBtnText}>{ui.saveToKitchenBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>

                {/* 3B. BS-ORDER Customer Ready-Slip */}
                <View style={[styles.card, isWide && styles.gridCardHalf]}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{ui.readySlipTitle}</Text>
                      <Text style={styles.cardSub}>{ui.readySlipSubtitle}</Text>
                    </View>
                    {slipItems.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setSlipItems([]);
                          setCheckedSlipIdx({});
                        }}
                        style={styles.outlinePill}
                      >
                        <Text style={styles.outlinePillText}>{ui.clearListBtn}</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <VoiceLanguageBar
                    selectedLang={voiceLang}
                    onSelectLang={handleSelectVoiceLang}
                    accessibilityLabel="Select voice language for ready-slip"
                  />

                  <View style={styles.readySlipInputWrap}>
                    <TextInput
                      value={slipInputText}
                      onChangeText={setSlipInputText}
                      placeholder={ui.readySlipInputPlaceholder}
                      placeholderTextColor="#94A3B8"
                      style={[
                        styles.textInput,
                        styles.readySlipTextInput,
                        listeningSlip && styles.textInputListening,
                      ]}
                    />
                    <View style={styles.readySlipActionRow}>
                      <TouchableOpacity
                        onPress={() => void handleToggleSlipMic()}
                        style={[
                          styles.secondaryBtn,
                          styles.readySlipSpeakBtn,
                          listeningSlip && styles.micBtnActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${
                          listeningSlip ? ui.stopListeningBtn : ui.speakListBtn
                        } (${activeSttLocale})`}
                      >
                        <Ionicons
                          name={listeningSlip ? 'stop-circle-outline' : 'mic-outline'}
                          size={16}
                          color={listeningSlip ? '#FFFFFF' : GREEN}
                        />
                        <Text
                          style={[
                            styles.secondaryBtnText,
                            listeningSlip && { color: '#FFFFFF' },
                          ]}
                          numberOfLines={1}
                        >
                          {listeningSlip ? ui.stopListeningBtn : ui.speakListBtn}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          handleAddSlipItems(undefined, { langOverride: voiceLang })
                        }
                        style={[styles.primaryBtn, styles.readySlipAddBtn]}
                        accessibilityRole="button"
                        accessibilityLabel={ui.addToSlipBtn}
                      >
                        <Ionicons name="add-outline" size={17} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText} numberOfLines={1}>
                          {ui.addToSlipBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {listeningSlip && (
                    <View style={styles.listeningBox}>
                      <Ionicons name="radio-outline" size={15} color="#B91C1C" />
                      <Text style={styles.listeningText}>
                        {slipInputText.trim() || ui.listeningHint}
                      </Text>
                      <View style={styles.listeningLocaleBadge}>
                        <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                      </View>
                    </View>
                  )}

                  {slipItems.length > 0 && (
                    <View style={{ gap: 6 }}>
                      {slipItems.map((it, idx) => {
                        const checked = Boolean(checkedSlipIdx[idx]);
                        return (
                          <TouchableOpacity
                            key={`${it.name}-${idx}`}
                            onPress={() =>
                              setCheckedSlipIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            style={[styles.checkRow, checked && styles.checkRowDone]}
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={18}
                              color={checked ? GREEN : MUTED}
                            />
                            <Text
                              style={[
                                styles.rowTitle,
                                { flex: 1 },
                                checked && { textDecorationLine: 'line-through', color: MUTED },
                              ]}
                            >
                              {it.name} — {it.qty} {localizeReadySlipUnit(it.unit, vaaniLang)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                      <View style={styles.actionButtonsWrap}>
                        <TouchableOpacity
                          onPress={() =>
                            speakCard(
                              'ready-slip',
                              buildReadySlipSpeechText('', slipItems, false, voiceLang),
                              voiceLang
                            )
                          }
                          style={[
                            styles.listenBtn,
                            speakingId === 'ready-slip' && styles.micBtnActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${
                            speakingId === 'ready-slip'
                              ? ui.stopAudioBtn
                              : ui.readCounterAloudBtn
                          } (${activeTtsLocale})`}
                        >
                          <Ionicons
                            name={
                              speakingId === 'ready-slip'
                                ? 'stop-circle-outline'
                                : 'volume-high-outline'
                            }
                            size={15}
                            color="#FFFFFF"
                          />
                          <Text style={styles.micBtnText}>
                            {speakingId === 'ready-slip'
                              ? ui.stopAudioBtn
                              : ui.readCounterAloudBtn}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            unlockWebAudio();
                            const cleanedShopPh = cleanIndianPhone(preferredShopPhone);
                            if (cleanedShopPh.length >= 10) {
                              void AsyncStorage.setItem(PREFERRED_SHOP_PHONE_KEY, cleanedShopPh).catch(
                                () => {}
                              );
                            }
                            const customerLabel =
                              farmProfile?.ownerName?.trim() ||
                              farmProfile?.farmerName?.trim() ||
                              workspaceName ||
                              'Customer';
                            const relayItems = slipItems.map((it) => ({
                              name: it.name,
                              qty: it.qty,
                              unit: it.unit,
                              ...(it.unitPrice > 0 ? { rate: it.unitPrice } : {}),
                            }));
                            const orderCode = encodeCustomerOrderCode({
                              customerName: customerLabel,
                              phone: farmProfile?.shopPhone || null,
                              items: relayItems,
                            });
                            const baseWaText = buildReadySlipWhatsAppText(
                              customerLabel,
                              slipItems,
                              'retail',
                              false,
                              vaaniLang
                            );
                            const waText = baseWaText.replace(/BS-ORDER\|[^\r\n]+/i, orderCode);
                            if (db) {
                              void saveRelayOrder(
                                db,
                                {
                                  relayCode: orderCode,
                                  direction: 'outgoing',
                                  channelType: 'customer_order',
                                  counterpartyRole: 'retailer',
                                  counterpartyName:
                                    cleanedShopPh.length >= 10 ? cleanedShopPh : customerLabel,
                                  counterpartyPhone:
                                    cleanedShopPh.length >= 10 ? cleanedShopPh : null,
                                  items: relayItems,
                                  status: 'dispatched',
                                },
                                ownerId,
                                workspaceId
                              ).then(loadDbData);
                            }
                            if (cleanedShopPh.length >= 10) {
                              const waPhone =
                                cleanedShopPh.length === 10 ? `91${cleanedShopPh}` : cleanedShopPh;
                              openExternalSafe(
                                `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`
                              );
                              showToast(ui.sharedToast);
                            } else {
                              void shareViaWhatsApp(ui.readySlipTitle, waText);
                            }
                          }}
                          style={[styles.secondaryBtn, { flex: 1 }]}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
                          <Text style={styles.secondaryBtnText}>
                            {cleanIndianPhone(preferredShopPhone).length >= 10
                              ? relayUi.sendToSavedShopBtn
                              : ui.shareOrderCodeBtn}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {/* Preferred Local Shop / Wholesaler WhatsApp Phone + Sent Orders */}
                  <View style={{ marginTop: 6, gap: 6 }}>
                    <Text style={styles.fieldLabel}>{relayUi.preferredShopTitle}</Text>
                    <TextInput
                      value={preferredShopPhone}
                      onChangeText={(v) => {
                        const cleaned = v.replace(/[^\d+\s-]/g, '');
                        setPreferredShopPhone(cleaned);
                        const digits = cleanIndianPhone(cleaned);
                        if (digits.length === 10) {
                          void AsyncStorage.setItem(PREFERRED_SHOP_PHONE_KEY, digits).catch(() => {});
                        }
                      }}
                      placeholder={relayUi.preferredShopPhonePlaceholder}
                      placeholderTextColor="#94A3B8"
                      keyboardType="phone-pad"
                      style={styles.textInput}
                    />
                    {sentShopOrders.length > 0 && (
                      <View style={{ gap: 5, marginTop: 2 }}>
                        <Text style={styles.fieldLabel}>{relayUi.sentOrdersHeading}</Text>
                        {sentShopOrders.slice(0, 4).map((ord) => (
                          <View key={ord.id} style={styles.itemRowCard}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.rowTitle} numberOfLines={1}>
                                {ord.items
                                  .map(
                                    (it) =>
                                      `${it.name} (${it.qty} ${localizeReadySlipUnit(
                                        it.unit as ParsedReadySlipItem['unit'],
                                        vaaniLang
                                      )})`
                                  )
                                  .join(', ')}
                              </Text>
                              <Text style={styles.rowMeta}>
                                {ord.createdAt.slice(0, 10)}
                                {ord.counterpartyPhone ? ` · ${ord.counterpartyPhone}` : ''} ·{' '}
                                {relayUi.orderStatusLabels[ord.status]}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </View>

              {/* 3C. Household Daily Milkman Passbook (SQLite V24) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.milkmanTitle}</Text>
                    <Text style={styles.cardSub}>{ui.milkmanSubtitle}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      void shareViaWhatsApp(
                        ui.milkShareBillBtn,
                        buildMilkmanReconciliationSlip(monthlyMilkSummary, vaaniLang)
                      )
                    }
                    style={styles.outlinePill}
                  >
                    <Ionicons name="logo-whatsapp" size={14} color={GREEN} />
                    <Text style={styles.outlinePillText}>{ui.milkShareBillBtn}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.kpiRow}>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.milkMonthlyTotalLabel}</Text>
                    <Text style={styles.kpiVal}>
                      {monthlyMilkSummary.totalLitres} {units.litre}
                    </Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.milkDeliveredDaysLabel}</Text>
                    <Text style={styles.kpiVal}>{monthlyMilkSummary.deliveredDays}</Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.milkSkippedDaysLabel}</Text>
                    <Text style={styles.kpiVal}>{monthlyMilkSummary.skippedDays}</Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.milkPayableLabel}</Text>
                    <Text style={[styles.kpiVal, { color: GREEN }]}>
                      {formatINR(monthlyMilkSummary.totalPayableInr)}
                    </Text>
                  </View>
                </View>

                <TextInput
                  value={milkVendorText}
                  onChangeText={setMilkVendorText}
                  placeholder={ui.milkVendorPlaceholder}
                  placeholderTextColor="#94A3B8"
                  style={styles.textInput}
                />

                <View style={styles.grid3}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.fieldLabel}>{ui.milkMorningLabel}</Text>
                    <TextInput
                      value={milkMorningText}
                      onChangeText={(v) => setMilkMorningText(sanitizeTypedPrice(v))}
                      keyboardType="decimal-pad"
                      editable={!milkSkipped}
                      style={[styles.textInput, milkSkipped && { opacity: 0.45 }]}
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.fieldLabel}>{ui.milkEveningLabel}</Text>
                    <TextInput
                      value={milkEveningText}
                      onChangeText={(v) => setMilkEveningText(sanitizeTypedPrice(v))}
                      keyboardType="decimal-pad"
                      editable={!milkSkipped}
                      style={[styles.textInput, milkSkipped && { opacity: 0.45 }]}
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.fieldLabel}>{ui.milkRateLabel}</Text>
                    <TextInput
                      value={milkRateText}
                      onChangeText={(v) => setMilkRateText(sanitizeTypedPrice(v))}
                      keyboardType="decimal-pad"
                      style={styles.textInput}
                    />
                  </View>
                </View>

                <View style={styles.toggleRow}>
                  <Text style={styles.rowTitle}>{ui.milkSkippedToggle}</Text>
                  <Switch
                    value={milkSkipped}
                    onValueChange={setMilkSkipped}
                    trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
                    thumbColor={milkSkipped ? '#C62828' : '#F8FAFC'}
                  />
                </View>

                <TouchableOpacity
                  onPress={() => void handleSaveTodayMilk()}
                  disabled={savingMilk}
                  style={styles.primaryBtn}
                >
                  {savingMilk ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="save-outline" size={16} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>{ui.milkSaveTodayBtn}</Text>
                </TouchableOpacity>

                {monthlyMilkSummary.entries.length === 0 ? (
                  <Text style={styles.emptyText}>{ui.noMilkEntriesYet}</Text>
                ) : (
                  <View style={{ gap: 6 }}>
                    {monthlyMilkSummary.entries.slice(0, 10).map((entry) => {
                      const dayL = entry.morningLitres + entry.eveningLitres;
                      const dayCost = Math.round(dayL * entry.ratePerLitre * 100) / 100;
                      return (
                        <View key={entry.id} style={styles.itemRowCard}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle}>
                              {entry.entryDate} ·{' '}
                              {entry.skipped
                                ? ui.milkSkippedDaysLabel
                                : `${dayL} ${units.litre} (${formatINR(dayCost)})`}
                            </Text>
                            {!entry.skipped && (
                              <Text style={styles.rowMeta}>
                                {ui.milkMorningLabel}: {entry.morningLitres} {units.litre} ·{' '}
                                {ui.milkEveningLabel}: {entry.eveningLitres} {units.litre} · ₹
                                {entry.ratePerLitre}/{units.litre}
                              </Text>
                            )}
                          </View>
                          <TouchableOpacity
                            onPress={() =>
                              db && void deleteCustomerMilkEntry(db, entry.id, workspaceId).then(loadDbData)
                            }
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={16} color={MUTED} />
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 4: FRESH-PICK & WEATHER-AWARE KITCHEN GUARD                */}
          {/* ============================================================== */}
          {activeTab === 'kitchen_guard' && (
            <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
              {/* 4A. Fresh-Pick Camera + 25-Crop Offline Guide */}
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <Text style={styles.cardTitle}>{ui.freshPickTitle}</Text>
                <Text style={styles.cardSub}>{ui.freshPickSubtitle}</Text>

                <View style={styles.actionButtonsWrap}>
                  <TouchableOpacity
                    onPress={() => void handlePickFreshnessPhoto('camera')}
                    disabled={analyzingFreshness}
                    style={[styles.primaryBtn, { flex: 1 }]}
                  >
                    {analyzingFreshness ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {analyzingFreshness ? ui.analyzingPhotoLabel : ui.snapPhotoBtn}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handlePickFreshnessPhoto('gallery')}
                    disabled={analyzingFreshness}
                    style={styles.secondaryBtn}
                  >
                    <Ionicons name="images-outline" size={16} color={GREEN} />
                    <Text style={styles.secondaryBtnText}>{ui.pickGalleryBtn}</Text>
                  </TouchableOpacity>
                </View>

                {visionFreshness && (
                  <View style={styles.resultBox}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.rowTitle}>{visionFreshness.item}</Text>
                      <View
                        style={[
                          styles.verdictBadge,
                          {
                            borderColor:
                              visionFreshness.freshnessGrade === 'avoid'
                                ? '#C62828'
                                : visionFreshness.freshnessGrade === 'use_soon'
                                  ? '#B45309'
                                  : GREEN,
                          },
                        ]}
                      >
                        <Text style={styles.verdictBadgeText}>
                          {visionFreshness.freshnessGrade === 'avoid'
                            ? ui.gradeAvoidLabel
                            : visionFreshness.freshnessGrade === 'use_soon'
                              ? ui.gradeUseSoonLabel
                              : ui.gradeFreshLabel}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.bodyText}>{visionFreshness.buyingTip}</Text>
                    <Text style={styles.rowMeta}>{visionFreshness.storageTip}</Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>{ui.offlineGuideHeading}</Text>
                <PortableHorizontalBar contentContainerStyle={{ paddingVertical: 2 }}>
                  {CROP_FRESHNESS_GUIDE.map((entry) => {
                    const active = selectedGuideCropId === entry.cropId;
                    return (
                      <TouchableOpacity
                        key={entry.cropId}
                        onPress={() => setSelectedGuideCropId(entry.cropId)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {localizeCropByNameOrId(entry.cropId, vaaniLang)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </PortableHorizontalBar>

                <View style={styles.resultBox}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.rowTitle}>
                      {localizeCropByNameOrId(selectedGuideEntry.cropId, vaaniLang)} ·{' '}
                      {selectedGuideEntry.preferredStorage === 'fridge'
                        ? `${ui.storageFridgeLabel} (${selectedGuideEntry.fridgeShelfDays} ${units.days})`
                        : `${ui.storageRoomLabel} (${selectedGuideEntry.roomShelfDays} ${units.days})`}
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        speakCard(
                          'offline-guide',
                          `${localizeCropByNameOrId(selectedGuideEntry.cropId, vaaniLang)}. ${
                            selectedGuideEntry.pickTip[vaaniLang]
                          } ${selectedGuideEntry.storeTip[vaaniLang]}`
                        )
                      }
                      style={[
                        styles.miniListenBtn,
                        speakingId === 'offline-guide' && styles.micBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={
                          speakingId === 'offline-guide'
                            ? 'stop-circle-outline'
                            : 'volume-high-outline'
                        }
                        size={14}
                        color="#FFFFFF"
                      />
                      <Text style={styles.miniListenText}>
                        {speakingId === 'offline-guide' ? ui.stopAudioBtn : ui.listenAloudBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.bodyText}>
                    <Text style={{ fontWeight: '800' }}>{ui.buyingTipLabel} </Text>
                    {selectedGuideEntry.pickTip[vaaniLang]}
                  </Text>
                  <Text style={styles.bodyText}>
                    <Text style={{ fontWeight: '800' }}>{ui.storageTipLabel} </Text>
                    {selectedGuideEntry.storeTip[vaaniLang]}
                  </Text>
                </View>
              </View>

              {/* 4B. Weather-Aware Kitchen Storage & Cook-First Tracker */}
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{ui.kitchenGuardTitle}</Text>
                    <Text style={styles.cardSub}>{ui.kitchenGuardSubtitle}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      speakCard(
                        'cook-first',
                        buildCookFirstSpeech(evaluatedKitchenItems, vaaniLang)
                      )
                    }
                    style={[
                      styles.listenBtn,
                      speakingId === 'cook-first' && styles.micBtnActive,
                    ]}
                  >
                    <Ionicons
                      name={
                        speakingId === 'cook-first'
                          ? 'stop-circle-outline'
                          : 'volume-high-outline'
                      }
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.micBtnText}>
                      {speakingId === 'cook-first' ? ui.stopAudioBtn : ui.cookFirstSpeakBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                {weather && (weather.tempC >= 32 || weather.humidity >= 78) && (
                  <View style={styles.hotBanner}>
                    <Ionicons name="sunny-outline" size={16} color="#B45309" />
                    <Text style={styles.hotBannerText}>
                      {ui.hotWeatherNotice
                        .replace('{temp}', String(weather.tempC))
                        .replace('{hum}', String(weather.humidity))}
                    </Text>
                  </View>
                )}

                <View style={styles.inlineInputRow}>
                  <TextInput
                    value={newKitchenCrop}
                    onChangeText={setNewKitchenCrop}
                    placeholder={ui.kitchenCropPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={[styles.textInput, { flex: 1.4 }]}
                  />
                  <TextInput
                    value={newKitchenQty}
                    onChangeText={setNewKitchenQty}
                    placeholder={ui.kitchenQtyPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={[styles.textInput, { flex: 1 }]}
                  />
                </View>

                <View style={styles.actionButtonsWrap}>
                  <TouchableOpacity
                    onPress={() => setNewKitchenStorage('room')}
                    style={[styles.chip, newKitchenStorage === 'room' && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        newKitchenStorage === 'room' && styles.chipTextActive,
                      ]}
                    >
                      {ui.storageRoomLabel}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setNewKitchenStorage('fridge')}
                    style={[styles.chip, newKitchenStorage === 'fridge' && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        newKitchenStorage === 'fridge' && styles.chipTextActive,
                      ]}
                    >
                      {ui.storageFridgeLabel}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleAddKitchenItem()}
                    disabled={!newKitchenCrop.trim()}
                    style={[
                      styles.primaryBtn,
                      { flex: 1 },
                      !newKitchenCrop.trim() && { opacity: 0.55 },
                    ]}
                  >
                    <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{ui.addKitchenItemBtn}</Text>
                  </TouchableOpacity>
                </View>

                {evaluatedKitchenItems.length === 0 ? (
                  <Text style={styles.emptyText}>{ui.noKitchenItemsYet}</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {evaluatedKitchenItems.map((ev) => {
                      const badgeTone =
                        ev.urgency === 'cook_today'
                          ? '#C62828'
                          : ev.urgency === 'use_soon'
                            ? '#B45309'
                            : ev.urgency === 'used'
                              ? MUTED
                              : GREEN;
                      const badgeLabel =
                        ev.urgency === 'cook_today'
                          ? ui.cookTodayBadge
                          : ev.urgency === 'use_soon'
                            ? ui.useSoonBadge
                            : ev.urgency === 'used'
                              ? ui.usedBadge
                              : ui.freshBadge;
                      return (
                        <View key={ev.item.id} style={styles.itemRowCard}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={styles.rowTitle}>
                                {ev.item.cropName}
                                {ev.item.qtyText ? ` (${ev.item.qtyText})` : ''}
                              </Text>
                              <View
                                style={[
                                  styles.miniStatusPill,
                                  { borderColor: badgeTone, backgroundColor: `${badgeTone}15` },
                                ]}
                              >
                                <Text style={[styles.miniStatusText, { color: badgeTone }]}>
                                  {badgeLabel}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.rowMeta}>
                              {ev.item.storageMode === 'fridge'
                                ? ui.storageFridgeLabel
                                : ui.storageRoomLabel}{' '}
                              · {ev.item.boughtDate} · {Math.max(0, ev.daysLeft)} {units.days}
                            </Text>
                          </View>
                          {ev.item.status !== 'used' && (
                            <TouchableOpacity
                              onPress={() =>
                                db &&
                                void updateCustomerKitchenItem(
                                  db,
                                  ev.item.id,
                                  { status: 'used' },
                                  workspaceId
                                ).then(loadDbData)
                              }
                              style={styles.outlinePill}
                            >
                              <Text style={styles.outlinePillText}>{ui.markUsedBtn}</Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            onPress={() =>
                              db &&
                              void deleteCustomerKitchenItem(db, ev.item.id, workspaceId).then(
                                loadDbData
                              )
                            }
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={16} color={MUTED} />
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* ============================================================== */}
          {/* TAB 5: NEIGHBOUR BULK-SPLIT (CRATE POOL + 0%-FEE UPI)          */}
          {/* ============================================================== */}
          {activeTab === 'bulk_split' && (
            <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <Text style={styles.cardTitle}>{ui.bulkSplitTitle}</Text>
                <Text style={styles.cardSub}>{ui.bulkSplitSubtitle}</Text>

                <TextInput
                  value={bulkVoiceText}
                  onChangeText={setBulkVoiceText}
                  placeholder={ui.bulkVoicePlaceholder}
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={2}
                  style={[styles.textInput, { minHeight: 54, textAlignVertical: 'top' }]}
                />

                <TouchableOpacity
                  onPress={() => handleParseBulkVoice()}
                  style={styles.secondaryBtn}
                >
                  <Ionicons name="git-branch-outline" size={16} color={GREEN} />
                  <Text style={styles.secondaryBtnText}>{ui.bulkParseBtn}</Text>
                </TouchableOpacity>

                <Text style={styles.fieldLabel}>{ui.bulkCropLabel}</Text>
                <View style={styles.chipsWrap}>
                  {FAIR_PRICE_CHIPS.slice(0, 8).map((cid) => {
                    const active = bulkCropId === cid;
                    return (
                      <TouchableOpacity
                        key={cid}
                        onPress={() => setBulkCropId(cid)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {localizeCropByNameOrId(cid, vaaniLang)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.grid3}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.fieldLabel}>{ui.bulkTotalKgLabel}</Text>
                    <TextInput
                      value={bulkTotalKgText}
                      onChangeText={(v) => setBulkTotalKgText(sanitizeTypedPrice(v))}
                      keyboardType="decimal-pad"
                      style={styles.textInput}
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.fieldLabel}>{ui.bulkTotalCostLabel}</Text>
                    <TextInput
                      value={bulkTotalCostText}
                      onChangeText={(v) => setBulkTotalCostText(sanitizeTypedPrice(v))}
                      keyboardType="decimal-pad"
                      style={styles.textInput}
                    />
                  </View>
                </View>

                <View style={styles.cardHeaderRow}>
                  <Text style={styles.fieldLabel}>{ui.bulkMembersHeading}</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setBulkMembers((prev) => [...prev, { name: '', kg: 2 }])
                    }
                    style={styles.outlinePill}
                  >
                    <Ionicons name="add-outline" size={14} color={GREEN} />
                    <Text style={styles.outlinePillText}>{ui.bulkAddMemberBtn}</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ gap: 7 }}>
                  {bulkMembers.map((m, idx) => (
                    <View key={idx} style={styles.inlineInputRow}>
                      <TextInput
                        value={m.name}
                        onChangeText={(val) =>
                          setBulkMembers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: val } : row))
                          )
                        }
                        placeholder={ui.bulkFamilyNamePlaceholder}
                        placeholderTextColor="#94A3B8"
                        style={[styles.textInput, { flex: 1.5 }]}
                      />
                      <TextInput
                        value={m.kg > 0 ? String(m.kg) : ''}
                        onChangeText={(val) =>
                          setBulkMembers((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, kg: Number(sanitizeTypedPrice(val)) || 0 } : row
                            )
                          )
                        }
                        placeholder={ui.bulkKgPlaceholder}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={[styles.textInput, { width: 72 }]}
                      />
                      <TouchableOpacity
                        onPress={() =>
                          setBulkMembers((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                          )
                        }
                        hitSlop={6}
                      >
                        <Ionicons name="close-circle-outline" size={19} color={MUTED} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>

              {/* Live Pool Split Summary + 0%-Fee UPI */}
              <View style={[styles.card, isWide && styles.gridCardHalf]}>
                <View style={styles.kpiRow}>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.bulkRatePerKgLabel}</Text>
                    <Text style={[styles.kpiVal, { color: GREEN }]}>
                      {formatINR(bulkSplitResult.ratePerKg)}{units.perKg}
                    </Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={styles.kpiLabel}>{ui.bulkRetailSavingLabel}</Text>
                    <Text style={[styles.kpiVal, { color: GREEN }]}>
                      {formatINR(bulkSplitResult.totalRetailSavings)}
                    </Text>
                  </View>
                </View>

                <View style={styles.honestNoticeBox}>
                  <Ionicons
                    name={effectiveUpi.upiId ? 'checkmark-circle' : 'wallet-outline'}
                    size={16}
                    color={effectiveUpi.upiId ? GREEN : '#0369A1'}
                  />
                  <Text style={styles.honestNoticeText}>
                    {effectiveUpi.upiId
                      ? `${ui.bulkUpiReadyLabel} ${effectiveUpi.upiId}`
                      : ui.bulkUpiMissingHint}
                  </Text>
                </View>

                <View style={{ gap: 7 }}>
                  {bulkSplitResult.members.map((m, idx) => (
                    <View key={`${m.name}-${idx}`} style={styles.itemRowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {m.name} · {m.kg} {units.kg}
                        </Text>
                      </View>
                      <Text style={[styles.rowTitle, { color: GREEN }]}>
                        {formatINR(m.shareAmount)}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.actionButtonsWrap}>
                  <TouchableOpacity
                    onPress={() => speakCard('bulk-split', bulkSplitResult.spokenSummary)}
                    style={[
                      styles.listenBtn,
                      speakingId === 'bulk-split' && styles.micBtnActive,
                    ]}
                  >
                    <Ionicons
                      name={
                        speakingId === 'bulk-split'
                          ? 'stop-circle-outline'
                          : 'volume-high-outline'
                      }
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.micBtnText}>
                      {speakingId === 'bulk-split' ? ui.stopAudioBtn : ui.listenAloudBtn}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() =>
                      void shareViaWhatsApp(
                        ui.bulkSplitTitle,
                        bulkSplitResult.whatsappSlipText
                      )
                    }
                    style={[styles.primaryBtn, { flex: 1 }]}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{ui.bulkShareGroupBtn}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 14,
  },
  container: {
    width: '100%',
    gap: 12,
  },
  containerWide: {
    maxWidth: 960,
    alignSelf: 'center',
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: INK,
  },
  heroSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 1,
    lineHeight: 16,
  },
  micBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexShrink: 0,
  },
  micBtnActive: {
    backgroundColor: '#C62828',
  },
  micBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  locPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexShrink: 1,
    maxWidth: '100%',
  },
  locPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  pinBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pinInput: {
    width: 92,
    height: 32,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    backgroundColor: '#FAFDFB',
  },
  pinBtn: {
    backgroundColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  listeningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 9,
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
    backgroundColor: '#FFFDFD',
  },
  readySlipInputWrap: {
    width: '100%',
    gap: 8,
  },
  readySlipTextInput: {
    width: '100%',
    minWidth: 0,
  },
  readySlipActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  readySlipSpeakBtn: {
    flex: 1,
    minWidth: 132,
  },
  readySlipAddBtn: {
    flexShrink: 0,
    minWidth: 88,
  },
  subTabsRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  subTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  subTabPillActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  subTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
  subTabTextActive: {
    color: '#FFFFFF',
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
  errorInlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: DANGER,
  },
  sectionWrap: {
    gap: 12,
  },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  gridCardHalf: {
    width: '48.8%',
    minWidth: 320,
    flexGrow: 1,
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
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  cardSub: {
    fontSize: 12,
    color: MUTED,
    marginTop: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F7F2',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  chipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: INK,
    backgroundColor: '#FAFDFB',
  },
  multilineInput: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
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
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '800',
  },
  listenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  miniListenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  miniListenText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  outlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  outlinePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  trustLive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  trustRef: {
    backgroundColor: '#FFF8E1',
    borderColor: '#FFE082',
  },
  trustPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  resultBox: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 8,
  },
  verdictBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  verdictBadgeText: {
    fontSize: 12,
    fontWeight: '900',
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    minWidth: 92,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2ECE4',
    borderRadius: 10,
    padding: 9,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  kpiVal: {
    fontSize: 15,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  kpiSub: {
    fontSize: 10,
    color: MUTED,
    marginTop: 1,
  },
  bodyText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#E2ECE4',
    borderRadius: 12,
    padding: 10,
  },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  rowTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  rowMeta: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
  },
  pricePill: {
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pricePillText: {
    fontSize: 12,
    fontWeight: '900',
    color: GREEN,
  },
  honestNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    padding: 10,
  },
  honestNoticeText: {
    flex: 1,
    fontSize: 11,
    color: '#0C4A6E',
    lineHeight: 16,
    fontWeight: '600',
  },
  dartGrid: {
    gap: 10,
  },
  dartCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 6,
  },
  dartSignRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  dartSignText: {
    flex: 1,
    fontSize: 11,
    color: '#334155',
    lineHeight: 16,
  },
  actionButtonsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  lineItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    padding: 9,
  },
  checkRowDone: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  grid3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldCol: {
    flex: 1,
    minWidth: 90,
    gap: 3,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  emptyText: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 8,
  },
  itemRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#E2ECE4',
    borderRadius: 10,
    padding: 10,
  },
  hotBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    padding: 9,
  },
  hotBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  miniStatusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  miniStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
});
