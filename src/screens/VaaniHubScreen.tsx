import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as SQLite from 'expo-sqlite';
import QRCode from 'react-native-qrcode-svg';
import { PortableHorizontalBar } from '../components/PortableHorizontalBar';
import {
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from '../components/VoiceLanguageBar';
import type { QuickBillOrderPrefill } from '../components/WholesaleProcurementModal';
import { addEntry } from '../db/activitiesRepo';
import { subscribeDataChanged } from '../db/dataChangeBus';
import type { FarmProfile } from '../db/schema';
import { cleanIndianPhone } from '../db/wholesaleOrdersRepo';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  buildUpiPayUri,
  getCachedUpiSettings,
  getUpiSettings,
  resolveEffectiveUpiSettings,
  subscribeUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import {
  buildBillScaleSpeechText,
  buildEveningProfitSpeechText,
  buildKhataReminderSpeechText,
  buildKhataReminderWhatsAppText,
  buildMandiPoolSpeechText,
  computeEveningProfitBrief,
  createHarvestMatchPost,
  createMandiGroupPool,
  deleteHarvestMatchPost,
  deleteMandiGroupPool,
  filterKhataByBucket,
  joinMandiGroupPool,
  loadHarvestMatchPosts,
  loadKhataRecoveryList,
  loadMandiGroupPools,
  parseBillAndScaleText,
  parseSpokenLotPrompt,
  reserveHarvestCrates,
  type EveningProfitBrief,
  type HarvestMatchPost,
  type KhataRecoveryRecord,
  type MandiGroupPool,
} from '../services/vaaniHubService';
import {
  WHOLESALE_RATE_UNITS,
  type WholesaleRateUnit,
} from '../services/wholesaleBridgeService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { resolveShopIdentity } from '../utils/billing';
import { formatINR } from '../utils/format';
import { shareTextMessage } from '../utils/share';
import type { VaaniLang } from '../vaani/types';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import {
  getVaaniHubStrings,
  type KhataAgingBucketKey,
  type VaaniHubFeatureKey,
} from '../vaani/vaaniHubI18n';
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
import { getWholesaleBridgeStrings } from '../vaani/wholesaleBridgeI18n';

const VOICE_OWNER_ID = 'vaani_hub';
const HUB_BLUE = '#1D4ED8';
const HUB_BLUE_BG = '#EFF6FF';
const HUB_BLUE_BORDER = '#BFDBFE';
const AMBER_TEXT = '#92400E';
const AMBER_BG = '#FFFBEB';
const AMBER_BORDER = '#FDE68A';

type HubSttTarget = 'harvest' | 'pool' | 'bill_scale';

const FEATURE_ORDER: readonly {
  key: VaaniHubFeatureKey;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  { key: 'khata_recovery', icon: 'qr-code-2' },
  { key: 'profit_brief', icon: 'record-voice-over' },
  { key: 'harvest_match', icon: 'agriculture' },
  { key: 'mandi_pool', icon: 'groups' },
  { key: 'bill_scale', icon: 'document-scanner' },
];

const KHATA_BUCKETS: readonly KhataAgingBucketKey[] = ['all', '7d', '15d', '30d'];

export interface VaaniHubScreenProps {
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  isMobile: boolean;
  horizontalPadding: number;
  contentMaxWidth: number;
  onOpenQuickBillWithPrefill?: (prefill: QuickBillOrderPrefill) => void;
  onDataSaved?: () => void;
  onShowAlert?: (title: string, message: string) => void;
}

function useMicPulse(active: boolean): Animated.Value {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.38,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    anim.start();
    return () => {
      anim.stop();
      pulse.setValue(1);
    };
  }, [active, pulse]);
  return pulse;
}

export function VaaniHubScreen({
  db,
  ownerId,
  workspaceId,
  workspaceName,
  farmProfile,
  horizontalPadding,
  contentMaxWidth,
  onOpenQuickBillWithPrefill,
  onDataSaved,
}: VaaniHubScreenProps) {
  const { vaaniLang } = useActiveLanguage();
  const s = getVaaniHubStrings(vaaniLang);
  const unitStrings = getWholesaleBridgeStrings(vaaniLang).unitLabels;
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  const [activeFeature, setActiveFeature] = useState<VaaniHubFeatureKey>('khata_recovery');
  const [upiSettings, setUpiSettings] = useState<UpiSettings>(() => getCachedUpiSettings());
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // --- Unified Voice Coordinator State ---
  const [activeSttTarget, setActiveSttTarget] = useState<HubSttTarget | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const micPulse = useMicPulse(Boolean(activeSttTarget));

  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  const sttBaseRef = useRef('');
  const sttTranscriptRef = useRef('');
  const sttProcessedRef = useRef(false);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  // --- Feature 1: Khata Recovery + Pre-Filled UPI QR ---
  const [khataRecords, setKhataRecords] = useState<KhataRecoveryRecord[]>([]);
  const [khataBucket, setKhataBucket] = useState<KhataAgingBucketKey>('all');
  const [khataPayInputs, setKhataPayInputs] = useState<Record<string, string>>({});
  const [openKhataQrKey, setOpenKhataQrKey] = useState<string | null>(null);
  const [loadingKhata, setLoadingKhata] = useState(true);

  // --- Feature 2: Evening 30-Sec Spoken Profit Brief ---
  const [profitBrief, setProfitBrief] = useState<EveningProfitBrief | null>(null);
  const [loadingProfit, setLoadingProfit] = useState(true);

  // --- Feature 3: Harvest-to-Shop Direct Match ---
  const [harvestPosts, setHarvestPosts] = useState<HarvestMatchPost[]>([]);
  const [harvestSyncSource, setHarvestSyncSource] = useState<'cloud' | 'local'>('local');
  const [harvestVoiceDraft, setHarvestVoiceDraft] = useState('');
  const [harvestCrop, setHarvestCrop] = useState('');
  const [harvestQty, setHarvestQty] = useState('');
  const [harvestUnit, setHarvestUnit] = useState<WholesaleRateUnit>('crate');
  const [harvestPrice, setHarvestPrice] = useState('');
  const [harvestNote, setHarvestNote] = useState('');
  const [harvestPhone, setHarvestPhone] = useState(farmProfile?.shopPhone || '');
  const [reserveInputs, setReserveInputs] = useState<Record<string, string>>({});
  const [savingHarvest, setSavingHarvest] = useState(false);

  // --- Feature 4: Group-Buy / Mandi Pool ---
  const [mandiPools, setMandiPools] = useState<MandiGroupPool[]>([]);
  const [poolSyncSource, setPoolSyncSource] = useState<'cloud' | 'local'>('local');
  const [poolVoiceDraft, setPoolVoiceDraft] = useState('');
  const [poolItem, setPoolItem] = useState('');
  const [poolTargetQty, setPoolTargetQty] = useState('');
  const [poolUnit, setPoolUnit] = useState<WholesaleRateUnit>('bag');
  const [poolUnitRate, setPoolUnitRate] = useState('');
  const [poolMandiNote, setPoolMandiNote] = useState('');
  const [poolOrganizerUpi, setPoolOrganizerUpi] = useState('');
  const [poolJoinNames, setPoolJoinNames] = useState<Record<string, string>>({});
  const [poolJoinQtys, setPoolJoinQtys] = useState<Record<string, string>>({});
  const [activePoolQr, setActivePoolQr] = useState<{
    poolId: string;
    memberName: string;
    amount: number;
    uri: string;
  } | null>(null);
  const [savingPool, setSavingPool] = useState(false);

  // --- Feature 5: Camera Bill & Scale Reader ---
  const [scannedPhotoUri, setScannedPhotoUri] = useState<string | null>(null);
  const [billScaleText, setBillScaleText] = useState('');
  const [savingDiary, setSavingDiary] = useState(false);

  const effectiveUpi = useMemo(
    () => resolveEffectiveUpiSettings(upiSettings, farmProfile, workspaceName),
    [upiSettings, farmProfile, workspaceName]
  );

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToastMsg(msg);
  }, []);

  const showError = useCallback((msg: string) => {
    setToastMsg('');
    setErrorMsg(msg);
  }, []);

  // Register global voice owner yield & guarantee clean stop on unmount
  useEffect(() => {
    const unreg = registerVoiceOwnerYield(VOICE_OWNER_ID, () => {
      setActiveSttTarget(null);
      setInterimTranscript('');
      setSpeakingId(null);
    });
    return () => {
      unreg();
      stopAllVoiceActivity(VOICE_OWNER_ID);
    };
  }, []);

  const refreshHubData = useCallback(async () => {
    setLoadingKhata(true);
    setLoadingProfit(true);
    try {
      const [khata, brief, harvestsRes, poolsRes, upi] = await Promise.all([
        loadKhataRecoveryList(db, workspaceId),
        computeEveningProfitBrief(db, ownerId, workspaceId),
        loadHarvestMatchPosts(),
        loadMandiGroupPools(),
        getUpiSettings().catch(() => getCachedUpiSettings()),
      ]);
      setKhataRecords(khata);
      setProfitBrief(brief);
      setHarvestPosts(harvestsRes.posts);
      setHarvestSyncSource(harvestsRes.syncSource);
      setMandiPools(poolsRes.pools);
      setPoolSyncSource(poolsRes.syncSource);
      setUpiSettings(upi);
    } finally {
      setLoadingKhata(false);
      setLoadingProfit(false);
    }
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadKhataRecoveryList(db, workspaceId),
      computeEveningProfitBrief(db, ownerId, workspaceId),
      loadHarvestMatchPosts(),
      loadMandiGroupPools(),
      getUpiSettings().catch(() => getCachedUpiSettings()),
    ])
      .then(([khata, brief, harvestsRes, poolsRes, upi]) => {
        if (!alive) return;
        setKhataRecords(khata);
        setProfitBrief(brief);
        setHarvestPosts(harvestsRes.posts);
        setHarvestSyncSource(harvestsRes.syncSource);
        setMandiPools(poolsRes.pools);
        setPoolSyncSource(poolsRes.syncSource);
        setUpiSettings(upi);
      })
      .finally(() => {
        if (alive) {
          setLoadingKhata(false);
          setLoadingProfit(false);
        }
      });

    const unsubUpi = subscribeUpiSettings((next) => setUpiSettings(next));
    const unsubData = subscribeDataChanged((scope) => {
      if (scope === 'bills' || scope === 'finance' || scope === 'orders' || scope === 'all') {
        void refreshHubData();
      }
    });
    return () => {
      alive = false;
      unsubUpi();
      unsubData();
    };
  }, [db, ownerId, workspaceId, refreshHubData]);

  const handleSelectFeature = (next: VaaniHubFeatureKey) => {
    stopAllVoiceActivity(VOICE_OWNER_ID);
    setActiveSttTarget(null);
    setInterimTranscript('');
    setSpeakingId(null);
    setToastMsg('');
    setErrorMsg('');
    setActiveFeature(next);
  };

  const handleSelectVoiceLang = (next: VaaniLang) => {
    unlockWebAudio();
    if (activeSttTarget) {
      stopVoiceListening(VOICE_OWNER_ID);
      setActiveSttTarget(null);
      setInterimTranscript('');
    }
    if (speakingId) {
      stopSpeaking(VOICE_OWNER_ID);
      setSpeakingId(null);
    }
    setVoiceLang(next);
  };

  const handleStopAllHubVoice = () => {
    stopAllVoiceActivity(VOICE_OWNER_ID);
    setActiveSttTarget(null);
    setInterimTranscript('');
    setSpeakingId(null);
  };

  const handleToggleSpeak = useCallback(
    (id: string, rawText: string) => {
      unlockWebAudio();
      if (speakingId === id) {
        stopSpeaking(VOICE_OWNER_ID);
        setSpeakingId(null);
        return;
      }
      if (activeSttTarget) {
        stopVoiceListening(VOICE_OWNER_ID);
        setActiveSttTarget(null);
        setInterimTranscript('');
      }
      const targetLang = voiceLangRef.current;
      const formatted = formatTextForSpeech(rawText, targetLang);
      if (!formatted.trim()) return;
      setSpeakingId(id);
      speakText(
        formatted,
        targetLang,
        () => {
          setSpeakingId((cur) => (cur === id ? null : cur));
        },
        VAANI_RATE_NORMAL,
        VOICE_OWNER_ID
      );
    },
    [activeSttTarget, speakingId]
  );

  const applyDictatedToTarget = (target: HubSttTarget, mergedText: string) => {
    if (target === 'harvest') {
      setHarvestVoiceDraft(mergedText);
      const parsed = parseSpokenLotPrompt(mergedText);
      if (parsed.name) setHarvestCrop(parsed.name);
      if (parsed.qty) setHarvestQty(String(parsed.qty));
      if (parsed.unit) setHarvestUnit(parsed.unit);
      if (parsed.price) setHarvestPrice(String(parsed.price));
      if (parsed.note) setHarvestNote(parsed.note);
    } else if (target === 'pool') {
      setPoolVoiceDraft(mergedText);
      const parsed = parseSpokenLotPrompt(mergedText);
      if (parsed.name) setPoolItem(parsed.name);
      if (parsed.qty) setPoolTargetQty(String(parsed.qty));
      if (parsed.unit) setPoolUnit(parsed.unit);
      if (parsed.price) setPoolUnitRate(String(parsed.price));
      if (parsed.note) setPoolMandiNote(parsed.note);
    } else {
      setBillScaleText(mergedText);
    }
  };

  const handleToggleDictation = async (target: HubSttTarget) => {
    unlockWebAudio();
    if (activeSttTarget === target) {
      stopVoiceListening(VOICE_OWNER_ID);
      setActiveSttTarget(null);
      setInterimTranscript('');
      if (!sttProcessedRef.current && sttTranscriptRef.current.trim()) {
        sttProcessedRef.current = true;
        const merged = mergeDictatedText(
          sttBaseRef.current,
          sttTranscriptRef.current,
          target === 'bill_scale' ? 'comma' : 'space'
        );
        applyDictatedToTarget(target, merged);
      }
      return;
    }

    if (speakingId) {
      stopSpeaking(VOICE_OWNER_ID);
      setSpeakingId(null);
    }

    sttBaseRef.current =
      target === 'harvest'
        ? harvestVoiceDraft
        : target === 'pool'
          ? poolVoiceDraft
          : billScaleText;
    sttTranscriptRef.current = '';
    sttProcessedRef.current = false;
    setErrorMsg('');
    setInterimTranscript('');
    setActiveSttTarget(target);

    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        sttTranscriptRef.current = transcript;
        setInterimTranscript(transcript);
        const merged = mergeDictatedText(
          sttBaseRef.current,
          transcript,
          target === 'bill_scale' ? 'comma' : 'space'
        );
        // Live interim auto-typing directly into the target field
        applyDictatedToTarget(target, merged);
        if (isFinal) {
          sttProcessedRef.current = true;
          setInterimTranscript('');
          setActiveSttTarget(null);
        }
      },
      () => {
        setActiveSttTarget(null);
        setInterimTranscript('');
        if (!sttProcessedRef.current && sttTranscriptRef.current.trim()) {
          sttProcessedRef.current = true;
          const merged = mergeDictatedText(
            sttBaseRef.current,
            sttTranscriptRef.current,
            target === 'bill_scale' ? 'comma' : 'space'
          );
          applyDictatedToTarget(target, merged);
        }
      },
      (errMessage) => {
        setActiveSttTarget(null);
        setInterimTranscript('');
        if (errMessage) showError(errMessage);
      },
      { ownerId: VOICE_OWNER_ID }
    );
  };

  const openWhatsAppSafe = useCallback(
    async (phone: string | null | undefined, title: string, message: string, successToast: string) => {
      const cleaned = cleanIndianPhone(phone);
      const waPhone = cleaned.length === 10 ? `91${cleaned}` : cleaned;
      const waUrl = waPhone
        ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      try {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
          showToast(successToast);
          return;
        }
        const canOpen = await Linking.canOpenURL(waUrl).catch(() => false);
        if (canOpen) {
          await Linking.openURL(waUrl);
          showToast(successToast);
          return;
        }
        await shareTextMessage(title, message);
        showToast(successToast);
      } catch {
        await shareTextMessage(title, message).catch(() => {});
        showToast(successToast);
      }
    },
    [showToast]
  );

  // ============================================================================
  // FEATURE 1: KHATA RECOVERY COMPUTATIONS
  // ============================================================================
  const filteredKhata = useMemo(
    () => filterKhataByBucket(khataRecords, khataBucket),
    [khataRecords, khataBucket]
  );

  const filteredKhataTotal = useMemo(
    () => Math.round(filteredKhata.reduce((sum, r) => sum + r.totalBalanceDue, 0) * 100) / 100,
    [filteredKhata]
  );

  const getKhataPayAmount = (rec: KhataRecoveryRecord): number => {
    const raw = khataPayInputs[rec.customerKey];
    if (raw !== undefined && raw.trim() !== '') {
      const num = Number(raw.replace(/[^0-9.]/g, ''));
      if (Number.isFinite(num) && num > 0) {
        return Math.min(rec.totalBalanceDue, Math.round(num * 100) / 100);
      }
    }
    return rec.totalBalanceDue;
  };

  // ============================================================================
  // FEATURE 3: HARVEST MATCH HANDLERS
  // ============================================================================
  const handlePostHarvest = async () => {
    const qtyNum = Number(harvestQty.replace(/[^0-9.]/g, ''));
    const priceNum = Number(harvestPrice.replace(/[^0-9.]/g, ''));
    if (!harvestCrop.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      showError(s.harvestValidationErr);
      return;
    }
    setSavingHarvest(true);
    try {
      const res = await createHarvestMatchPost(harvestPosts, {
        crop: harvestCrop,
        qty: qtyNum,
        unit: harvestUnit,
        expectedPrice: priceNum,
        villageMandiNote: harvestNote,
        farmerName: farmProfile?.farmerName || shopIdentity.ownerName || shopIdentity.shopName,
        farmerPhone: harvestPhone,
        workspaceId,
      });
      setHarvestPosts(res.posts);
      setHarvestSyncSource(res.syncSource);
      setHarvestVoiceDraft('');
      setHarvestCrop('');
      setHarvestQty('');
      setHarvestPrice('');
      setHarvestNote('');
      showToast(s.harvestPostedToast);
    } catch {
      showError(s.harvestValidationErr);
    } finally {
      setSavingHarvest(false);
    }
  };

  const handleReserveHarvest = async (post: HarvestMatchPost) => {
    const qtyNum = Number((reserveInputs[post.id] || '').replace(/[^0-9.]/g, ''));
    const remaining = Math.max(0, Math.round((post.qty - post.reservedQty) * 100) / 100);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > remaining) {
      showError(s.harvestReserveErr);
      return;
    }
    const res = await reserveHarvestCrates(harvestPosts, post.id, qtyNum);
    if (!res.updated) {
      showError(s.harvestReserveErr);
      return;
    }
    setHarvestPosts(res.posts);
    setHarvestSyncSource(res.syncSource);
    setReserveInputs((prev) => ({ ...prev, [post.id]: '' }));
    const toast = s.harvestReservedToast
      .replace('{qty}', String(qtyNum))
      .replace('{unit}', unitStrings[post.unit])
      .replace('{crop}', post.crop);
    if (post.farmerPhone) {
      const msg = s.harvestWaReserveMsg
        .replace('{farmer}', post.farmerName)
        .replace('{shop}', shopIdentity.shopName)
        .replace('{qty}', String(qtyNum))
        .replace('{unit}', unitStrings[post.unit])
        .replace('{crop}', post.crop)
        .replace('{price}', String(post.expectedPrice));
      await openWhatsAppSafe(post.farmerPhone, s.harvestTitle, msg, toast);
    } else {
      showToast(toast);
    }
  };

  // ============================================================================
  // FEATURE 4: MANDI POOL HANDLERS
  // ============================================================================
  const handleCreatePool = async () => {
    const targetNum = Number(poolTargetQty.replace(/[^0-9.]/g, ''));
    const rateNum = Number(poolUnitRate.replace(/[^0-9.]/g, ''));
    if (!poolItem.trim() || !Number.isFinite(targetNum) || targetNum <= 0 || !Number.isFinite(rateNum) || rateNum <= 0) {
      showError(s.poolValidationErr);
      return;
    }
    setSavingPool(true);
    try {
      const res = await createMandiGroupPool(mandiPools, {
        itemName: poolItem,
        targetQty: targetNum,
        unit: poolUnit,
        unitRate: rateNum,
        mandiNote: poolMandiNote,
        organizerName: shopIdentity.shopName,
        organizerUpiId: poolOrganizerUpi.trim() || effectiveUpi.upiId || '',
        organizerPhone: shopIdentity.shopPhone || '',
        workspaceId,
      });
      setMandiPools(res.pools);
      setPoolSyncSource(res.syncSource);
      setPoolVoiceDraft('');
      setPoolItem('');
      setPoolTargetQty('');
      setPoolUnitRate('');
      setPoolMandiNote('');
      showToast(s.poolCreatedToast);
    } catch {
      showError(s.poolValidationErr);
    } finally {
      setSavingPool(false);
    }
  };

  const handleJoinPool = async (pool: MandiGroupPool) => {
    const name = (poolJoinNames[pool.id] || '').trim();
    const qtyNum = Number((poolJoinQtys[pool.id] || '').replace(/[^0-9.]/g, ''));
    const remaining = Math.max(0, Math.round((pool.targetQty - pool.claimedQty) * 100) / 100);
    if (!name || !Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > remaining) {
      showError(s.poolJoinErr);
      return;
    }
    const res = await joinMandiGroupPool(mandiPools, pool.id, name, qtyNum);
    if (!res.member || !res.pool) {
      showError(s.poolJoinErr);
      return;
    }
    setMandiPools(res.pools);
    setPoolSyncSource(res.syncSource);
    setPoolJoinNames((prev) => ({ ...prev, [pool.id]: '' }));
    setPoolJoinQtys((prev) => ({ ...prev, [pool.id]: '' }));
    showToast(s.poolJoinedToast.replace('{cost}', String(res.member.shareCost)));

    const payUpi = res.pool.organizerUpiId || effectiveUpi.upiId;
    if (payUpi) {
      const uri = buildUpiPayUri({
        upiId: payUpi,
        payeeName: res.pool.organizerName,
        amount: res.member.shareCost,
        note: `${res.pool.itemName} Pool (${res.member.qty} ${res.pool.unit})`,
      });
      setActivePoolQr({
        poolId: res.pool.id,
        memberName: res.member.name,
        amount: res.member.shareCost,
        uri,
      });
    }
  };

  // ============================================================================
  // FEATURE 5: CAMERA BILL & SCALE READER HANDLERS
  // ============================================================================
  const parsedReading = useMemo(() => parseBillAndScaleText(billScaleText), [billScaleText]);

  const handlePickBillPhoto = async (source: 'camera' | 'gallery') => {
    setErrorMsg('');
    try {
      if (source === 'camera') {
        if (Platform.OS !== 'web') {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            showError(s.readerCameraDeniedErr);
            return;
          }
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.7,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setScannedPhotoUri(res.assets[0].uri);
        }
      } else {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setScannedPhotoUri(res.assets[0].uri);
        }
      }
    } catch {
      showError(s.readerCameraDeniedErr);
    }
  };

  const handleTransferToQuickBill = () => {
    if (parsedReading.items.length === 0) {
      showError(s.readerTransferErr);
      return;
    }
    stopAllVoiceActivity(VOICE_OWNER_ID);
    onOpenQuickBillWithPrefill?.({
      customerName: '',
      customerPhone: '',
      pricingTier: 'retail',
      items: parsedReading.items.map((it) => ({
        name: it.name,
        qty: it.qty,
        unit: it.unit,
        rate: it.rate,
      })),
    });
  };

  const handleSaveReadingToDiary = async () => {
    if (!db || (!billScaleText.trim() && parsedReading.items.length === 0)) {
      showError(s.readerTransferErr);
      return;
    }
    setSavingDiary(true);
    try {
      const titleText =
        parsedReading.items.length > 0
          ? `${parsedReading.items[0].name} (${formatINR(parsedReading.totalAmount)})`
          : parsedReading.detectedWeightKg != null
            ? `Scale ${parsedReading.detectedWeightKg} kg`
            : 'Bill / Scale Reading';
      const noteParts = [
        billScaleText.trim(),
        parsedReading.detectedWeightKg != null ? `Weight: ${parsedReading.detectedWeightKg} kg` : '',
        parsedReading.totalAmount > 0 ? `Total: ₹${parsedReading.totalAmount}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      await addEntry(
        db,
        {
          title: titleText,
          category: 'Market',
          note: noteParts,
          plotId: null,
          cropId: null,
        },
        ownerId,
        workspaceId
      );
      onDataSaved?.();
      showToast(s.readerDiarySavedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : s.readerTransferErr);
    } finally {
      setSavingDiary(false);
    }
  };

  return (
    <ScrollView
      style={styles.screenRoot}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingHorizontal: horizontalPadding,
          maxWidth: contentMaxWidth,
          width: '100%',
          alignSelf: 'center',
        },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Top Hub Header + Unified 7-Language Voice Status Bar */}
      <View style={styles.hubHeroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroIconWrap}>
            <MaterialIcons name="hub" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTitle} numberOfLines={1}>
              {s.hubTitle}
            </Text>
            <Text style={styles.heroSub} numberOfLines={2}>
              {s.hubSubtitle}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => void refreshHubData()}
            style={styles.heroRefreshBtn}
            accessibilityRole="button"
            accessibilityLabel={s.refreshBtn}
          >
            <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Compact 7-Language Selector (updates STT + TTS in real time) */}
        <VoiceLanguageBar
          selectedLang={voiceLang}
          onSelectLang={handleSelectVoiceLang}
          variant="dark"
          compact
          wrapOnDesktop
          style={{ marginTop: 10 }}
        />

        {/* Unmistakable Active Mic / Listening / Speaking Status Bar */}
        <View style={styles.voiceStatusStrip}>
          {activeSttTarget ? (
            <View style={styles.voiceActiveRow}>
              <Animated.View style={{ opacity: micPulse }}>
                <MaterialIcons name="graphic-eq" size={18} color="#FCA5A5" />
              </Animated.View>
              <Text style={styles.voiceStatusText} numberOfLines={1}>
                {s.voiceListeningBadge} ({activeSttLocale})
                {interimTranscript ? `: ${interimTranscript}` : '...'}
              </Text>
              <TouchableOpacity
                onPress={handleStopAllHubVoice}
                style={styles.voiceStopPill}
                accessibilityRole="button"
              >
                <MaterialIcons name="stop-circle" size={14} color="#FFFFFF" />
                <Text style={styles.voiceStopPillText}>{s.voiceStopBtn}</Text>
              </TouchableOpacity>
            </View>
          ) : speakingId ? (
            <View style={styles.voiceActiveRow}>
              <MaterialIcons name="volume-up" size={18} color="#86EFAC" />
              <Text style={styles.voiceStatusText} numberOfLines={1}>
                {s.voiceSpeakingBadge} ({activeTtsLocale})
              </Text>
              <TouchableOpacity
                onPress={handleStopAllHubVoice}
                style={styles.voiceStopPill}
                accessibilityRole="button"
              >
                <MaterialIcons name="stop-circle" size={14} color="#FFFFFF" />
                <Text style={styles.voiceStopPillText}>{s.voiceStopBtn}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.voiceActiveRow}>
              <MaterialIcons name="mic" size={16} color="#DCFCE7" />
              <Text style={styles.voiceStatusText} numberOfLines={1}>
                {s.voiceReadyBadge} · STT {activeSttLocale} · TTS {activeTtsLocale}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* 5-Feature Horizontal Selector (360px-safe via PortableHorizontalBar) */}
      <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.featureBarRow}>
        {FEATURE_ORDER.map((feat) => {
          const active = activeFeature === feat.key;
          return (
            <TouchableOpacity
              key={feat.key}
              onPress={() => handleSelectFeature(feat.key)}
              style={[styles.featureChip, active && styles.featureChipActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <MaterialIcons
                name={feat.icon}
                size={15}
                color={active ? '#FFFFFF' : GREEN}
              />
              <Text
                style={[styles.featureChipText, active && styles.featureChipTextActive]}
                numberOfLines={1}
              >
                {s.featureTabs[feat.key]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </PortableHorizontalBar>

      {!!toastMsg && (
        <View style={styles.toastBox}>
          <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
          <Text style={styles.toastText}>{toastMsg}</Text>
        </View>
      )}
      {!!errorMsg && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={DANGER} />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* ====================================================================
          FEATURE 1: KHATA RECOVERY + PRE-FILLED UPI QR
          ==================================================================== */}
      {activeFeature === 'khata_recovery' && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <MaterialIcons name="qr-code-2" size={18} color={GREEN} />
            <Text style={styles.cardTitle}>{s.khataTitle}</Text>
          </View>
          <Text style={styles.cardSub}>{s.khataSubtitle}</Text>

          {!effectiveUpi.upiId && (
            <View style={styles.amberNotice}>
              <Ionicons name="information-circle-outline" size={15} color={AMBER_TEXT} />
              <Text style={styles.amberNoticeText}>{s.khataUpiMissingWarn}</Text>
            </View>
          )}

          <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
            {KHATA_BUCKETS.map((b) => {
              const active = khataBucket === b;
              return (
                <TouchableOpacity
                  key={b}
                  onPress={() => setKhataBucket(b)}
                  style={[styles.pillBtn, active && styles.pillBtnActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>
                    {s.khataBuckets[b]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </PortableHorizontalBar>

          <View style={styles.summaryStrip}>
            <Text style={styles.summaryStripText}>
              {s.khataPendingSummary
                .replace('{count}', String(filteredKhata.length))
                .replace('{total}', formatINR(filteredKhataTotal))}
            </Text>
          </View>

          {loadingKhata ? (
            <ActivityIndicator size="small" color={GREEN} style={{ marginVertical: 14 }} />
          ) : filteredKhata.length === 0 ? (
            <Text style={styles.emptySub}>{s.khataNoPending}</Text>
          ) : (
            filteredKhata.map((rec) => {
              const payAmt = getKhataPayAmount(rec);
              const qrOpen = openKhataQrKey === rec.customerKey;
              const upiUri = effectiveUpi.upiId
                ? buildUpiPayUri({
                    upiId: effectiveUpi.upiId,
                    payeeName: effectiveUpi.payeeName || shopIdentity.shopName,
                    amount: payAmt,
                    note: `Khata ${rec.customerName}`,
                  })
                : '';
              const speakKey = `khata_${rec.customerKey}`;
              const isThisSpeaking = speakingId === speakKey;

              return (
                <View key={rec.customerKey} style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {rec.customerName}
                      </Text>
                      {!!rec.customerPhone && (
                        <Text style={styles.itemSub}>{rec.customerPhone}</Text>
                      )}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      <Text style={styles.dueAmt}>{formatINR(rec.totalBalanceDue)}</Text>
                      <View
                        style={[
                          styles.overduePill,
                          rec.daysOverdue >= 30 && styles.overduePillHigh,
                        ]}
                      >
                        <Text
                          style={[
                            styles.overduePillText,
                            rec.daysOverdue >= 30 && styles.overduePillTextHigh,
                          ]}
                        >
                          {s.khataDaysOverdue.replace('{days}', String(rec.daysOverdue))}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Full / Partial Split Payment Input */}
                  <Text style={styles.fieldLabel}>{s.khataPayAmountLabel}</Text>
                  <View style={styles.inlineRow}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0 }]}
                      value={khataPayInputs[rec.customerKey] ?? String(rec.totalBalanceDue)}
                      onChangeText={(txt) =>
                        setKhataPayInputs((prev) => ({
                          ...prev,
                          [rec.customerKey]: txt.replace(/[^0-9.]/g, ''),
                        }))
                      }
                      keyboardType="decimal-pad"
                    />
                    <TouchableOpacity
                      onPress={() =>
                        setKhataPayInputs((prev) => ({
                          ...prev,
                          [rec.customerKey]: String(rec.totalBalanceDue),
                        }))
                      }
                      style={styles.miniPresetBtn}
                    >
                      <Text style={styles.miniPresetText}>{s.khataFullBtn}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() =>
                        setKhataPayInputs((prev) => ({
                          ...prev,
                          [rec.customerKey]: String(Math.round((rec.totalBalanceDue * 0.5) * 100) / 100),
                        }))
                      }
                      style={styles.miniPresetBtn}
                    >
                      <Text style={styles.miniPresetText}>{s.khataHalfBtn}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() =>
                        setKhataPayInputs((prev) => ({
                          ...prev,
                          [rec.customerKey]: String(Math.round((rec.totalBalanceDue * 0.25) * 100) / 100),
                        }))
                      }
                      style={styles.miniPresetBtn}
                    >
                      <Text style={styles.miniPresetText}>{s.khataQuarterBtn}</Text>
                    </TouchableOpacity>
                  </View>

                  <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
                    {!!upiUri && (
                      <TouchableOpacity
                        onPress={() => setOpenKhataQrKey(qrOpen ? null : rec.customerKey)}
                        style={styles.blueChipBtn}
                        accessibilityRole="button"
                      >
                        <MaterialIcons name="qr-code-2" size={14} color="#FFFFFF" />
                        <Text style={styles.whiteChipText}>
                          {qrOpen ? s.khataHideQrBtn : s.khataShowQrBtn}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      onPress={() => {
                        const waText = buildKhataReminderWhatsAppText({
                          customerName: rec.customerName,
                          shopName: shopIdentity.shopName,
                          totalBalance: rec.totalBalanceDue,
                          payAmount: payAmt,
                          daysOverdue: rec.daysOverdue,
                          upiUri: upiUri || null,
                          lang: voiceLangRef.current,
                        });
                        void openWhatsAppSafe(
                          rec.customerPhone,
                          s.khataWaHeading,
                          waText,
                          s.khataWaSentToast
                        );
                      }}
                      style={styles.waChipBtn}
                      accessibilityRole="button"
                    >
                      <Ionicons name="logo-whatsapp" size={14} color="#FFFFFF" />
                      <Text style={styles.whiteChipText}>{s.khataSendWaBtn}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        const speech = buildKhataReminderSpeechText({
                          customerName: rec.customerName,
                          shopName: shopIdentity.shopName,
                          totalBalance: rec.totalBalanceDue,
                          payAmount: payAmt,
                          lang: voiceLangRef.current,
                        });
                        handleToggleSpeak(speakKey, speech);
                      }}
                      style={[styles.outlineChipBtn, isThisSpeaking && styles.dangerChipBtn]}
                      accessibilityRole="button"
                    >
                      <MaterialIcons
                        name={isThisSpeaking ? 'stop-circle' : 'volume-up'}
                        size={14}
                        color={isThisSpeaking ? DANGER : GREEN}
                      />
                      <Text
                        style={[
                          styles.outlineChipText,
                          isThisSpeaking && { color: DANGER },
                        ]}
                      >
                        {isThisSpeaking ? s.voiceStopBtn : s.khataSpeakReminderBtn}
                      </Text>
                    </TouchableOpacity>
                  </PortableHorizontalBar>

                  {qrOpen && !!upiUri && (
                    <View style={styles.qrBox}>
                      <QRCode value={upiUri} size={150} />
                      <Text style={styles.qrCaption}>
                        {s.khataQrCaption.replace('{amount}', String(payAmt))}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>
      )}

      {/* ====================================================================
          FEATURE 2: EVENING 30-SEC SPOKEN PROFIT BRIEF
          ==================================================================== */}
      {activeFeature === 'profit_brief' && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <MaterialIcons name="record-voice-over" size={18} color={GREEN} />
            <Text style={styles.cardTitle}>{s.profitTitle}</Text>
          </View>
          <Text style={styles.cardSub}>{s.profitSubtitle}</Text>

          {loadingProfit && !profitBrief ? (
            <ActivityIndicator size="small" color={GREEN} style={{ marginVertical: 14 }} />
          ) : (
            <>
              <View style={styles.profitHeroBox}>
                <Text style={styles.profitHeroLabel}>{s.profitEstNet}</Text>
                <Text style={styles.profitHeroVal}>
                  {formatINR(profitBrief?.estimatedNetProfit ?? 0)}
                </Text>
                <Text style={styles.profitHeroSub}>
                  {s.profitBillsCount.replace('{count}', String(profitBrief?.billsCount ?? 0))}
                </Text>
              </View>

              <View style={styles.kpiGrid}>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>{s.profitTotalSales}</Text>
                  <Text style={styles.kpiVal}>{formatINR(profitBrief?.totalSales ?? 0)}</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>{s.profitCashSales}</Text>
                  <Text style={[styles.kpiVal, { color: GREEN }]}>
                    {formatINR(profitBrief?.cashCollected ?? 0)}
                  </Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>{s.profitUpiSales}</Text>
                  <Text style={[styles.kpiVal, { color: HUB_BLUE }]}>
                    {formatINR(profitBrief?.upiCollected ?? 0)}
                  </Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>{s.profitPurchaseCost}</Text>
                  <Text style={[styles.kpiVal, { color: DANGER }]}>
                    {formatINR(profitBrief?.purchaseCost ?? 0)}
                  </Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>{s.profitNewUdhaar}</Text>
                  <Text style={[styles.kpiVal, { color: AMBER_TEXT }]}>
                    {formatINR(profitBrief?.newCreditGiven ?? 0)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  if (!profitBrief) return;
                  const script = buildEveningProfitSpeechText(
                    profitBrief,
                    shopIdentity.shopName,
                    voiceLangRef.current
                  );
                  handleToggleSpeak('profit_brief', script);
                }}
                style={[
                  styles.primaryBtn,
                  speakingId === 'profit_brief' && styles.dangerPrimaryBtn,
                ]}
                accessibilityRole="button"
              >
                <MaterialIcons
                  name={speakingId === 'profit_brief' ? 'stop-circle' : 'volume-up'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.primaryBtnText}>
                  {speakingId === 'profit_brief' ? s.profitStopBtn : s.profitSpeakBtn}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {/* ====================================================================
          FEATURE 3: HARVEST-TO-SHOP DIRECT MATCH
          ==================================================================== */}
      {activeFeature === 'harvest_match' && (
        <>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={[styles.cardTitleRow, { flex: 1 }]}>
                <MaterialIcons name="agriculture" size={18} color={GREEN} />
                <Text style={styles.cardTitle}>{s.harvestPostHeading}</Text>
              </View>
              <View style={styles.syncPill}>
                <Text style={styles.syncPillText}>
                  {harvestSyncSource === 'cloud' ? s.syncCloudBadge : s.syncLocalBadge}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>{s.harvestVoiceHint}</Text>

            <TouchableOpacity
              onPress={() => void handleToggleDictation('harvest')}
              style={[
                styles.micActionBtn,
                activeSttTarget === 'harvest' && styles.micActionBtnActive,
              ]}
              accessibilityRole="button"
            >
              <MaterialIcons
                name={activeSttTarget === 'harvest' ? 'graphic-eq' : 'mic'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.primaryBtnText}>
                {activeSttTarget === 'harvest' ? s.voiceStopMicBtn : s.voiceMicBtn}
              </Text>
            </TouchableOpacity>

            {!!harvestVoiceDraft && (
              <Text style={styles.voiceDraftPreview} numberOfLines={2}>
                {harvestVoiceDraft}
              </Text>
            )}

            <View style={styles.twoCol}>
              <View style={{ flex: 1.3, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.harvestCropLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={harvestCrop}
                  onChangeText={setHarvestCrop}
                  placeholder={s.harvestCropPlaceholder}
                  placeholderTextColor={MUTED}
                />
              </View>
              <View style={{ flex: 0.9, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.harvestQtyLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={harvestQty}
                  onChangeText={(t) => setHarvestQty(t.replace(/[^0-9.]/g, ''))}
                  placeholder={s.harvestQtyPlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
              {WHOLESALE_RATE_UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  onPress={() => setHarvestUnit(u)}
                  style={[styles.pillBtn, harvestUnit === u && styles.pillBtnActive]}
                >
                  <Text style={[styles.pillBtnText, harvestUnit === u && styles.pillBtnTextActive]}>
                    {unitStrings[u]}
                  </Text>
                </TouchableOpacity>
              ))}
            </PortableHorizontalBar>

            <View style={styles.twoCol}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.harvestPriceLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={harvestPrice}
                  onChangeText={(t) => setHarvestPrice(t.replace(/[^0-9.]/g, ''))}
                  placeholder={s.harvestPricePlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1.2, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.harvestPhoneLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={harvestPhone}
                  onChangeText={setHarvestPhone}
                  placeholder={s.harvestPhonePlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="phone-pad"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>{s.harvestNoteLabel}</Text>
            <TextInput
              style={styles.input}
              value={harvestNote}
              onChangeText={setHarvestNote}
              placeholder={s.harvestNotePlaceholder}
              placeholderTextColor={MUTED}
            />

            <TouchableOpacity
              onPress={() => void handlePostHarvest()}
              disabled={savingHarvest}
              style={styles.primaryBtn}
              accessibilityRole="button"
            >
              {savingHarvest ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="add-circle-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{s.harvestPostBtn}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {s.harvestListHeading} ({harvestPosts.length})
            </Text>
            {harvestPosts.length === 0 ? (
              <Text style={styles.emptySub}>{s.harvestEmpty}</Text>
            ) : (
              harvestPosts.map((post) => {
                const rem = Math.max(0, Math.round((post.qty - post.reservedQty) * 100) / 100);
                return (
                  <View key={post.id} style={styles.itemCard}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {post.crop}
                        </Text>
                        <Text style={styles.itemSub}>
                          {s.harvestRemainingLine
                            .replace('{rem}', String(rem))
                            .replace('{total}', String(post.qty))
                            .replace(/\{unit\}/g, unitStrings[post.unit])
                            .replace('{price}', String(post.expectedPrice))}
                        </Text>
                        {!!post.villageMandiNote && (
                          <Text style={styles.itemNote}>{post.villageMandiNote}</Text>
                        )}
                      </View>
                      <TouchableOpacity
                        onPress={async () => {
                          const res = await deleteHarvestMatchPost(harvestPosts, post.id);
                          setHarvestPosts(res.posts);
                          setHarvestSyncSource(res.syncSource);
                        }}
                        style={styles.dangerIconBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="trash-outline" size={14} color={DANGER} />
                      </TouchableOpacity>
                    </View>

                    {rem > 0 && (
                      <View style={styles.inlineRow}>
                        <TextInput
                          style={[styles.input, { flex: 1, marginBottom: 0 }]}
                          value={reserveInputs[post.id] || ''}
                          onChangeText={(txt) =>
                            setReserveInputs((prev) => ({
                              ...prev,
                              [post.id]: txt.replace(/[^0-9.]/g, ''),
                            }))
                          }
                          placeholder={s.harvestReserveQtyPlaceholder}
                          placeholderTextColor={MUTED}
                          keyboardType="decimal-pad"
                        />
                        <TouchableOpacity
                          onPress={() => void handleReserveHarvest(post)}
                          style={styles.waChipBtn}
                          accessibilityRole="button"
                        >
                          <MaterialIcons name="check-circle-outline" size={15} color="#FFFFFF" />
                          <Text style={styles.whiteChipText}>{s.harvestReserveBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </>
      )}

      {/* ====================================================================
          FEATURE 4: GROUP-BUY / MANDI POOL
          ==================================================================== */}
      {activeFeature === 'mandi_pool' && (
        <>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={[styles.cardTitleRow, { flex: 1 }]}>
                <MaterialIcons name="groups" size={18} color={HUB_BLUE} />
                <Text style={styles.cardTitle}>{s.poolCreateHeading}</Text>
              </View>
              <View style={styles.syncPill}>
                <Text style={styles.syncPillText}>
                  {poolSyncSource === 'cloud' ? s.syncCloudBadge : s.syncLocalBadge}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>{s.poolVoiceHint}</Text>

            <TouchableOpacity
              onPress={() => void handleToggleDictation('pool')}
              style={[
                styles.micActionBtn,
                activeSttTarget === 'pool' && styles.micActionBtnActive,
              ]}
              accessibilityRole="button"
            >
              <MaterialIcons
                name={activeSttTarget === 'pool' ? 'graphic-eq' : 'mic'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.primaryBtnText}>
                {activeSttTarget === 'pool' ? s.voiceStopMicBtn : s.voiceMicBtn}
              </Text>
            </TouchableOpacity>

            {!!poolVoiceDraft && (
              <Text style={styles.voiceDraftPreview} numberOfLines={2}>
                {poolVoiceDraft}
              </Text>
            )}

            <View style={styles.twoCol}>
              <View style={{ flex: 1.3, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.poolItemLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={poolItem}
                  onChangeText={setPoolItem}
                  placeholder={s.poolItemPlaceholder}
                  placeholderTextColor={MUTED}
                />
              </View>
              <View style={{ flex: 0.9, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.poolTargetQtyLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={poolTargetQty}
                  onChangeText={(t) => setPoolTargetQty(t.replace(/[^0-9.]/g, ''))}
                  placeholder={s.poolTargetQtyPlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
              {WHOLESALE_RATE_UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  onPress={() => setPoolUnit(u)}
                  style={[styles.pillBtn, poolUnit === u && styles.pillBtnActive]}
                >
                  <Text style={[styles.pillBtnText, poolUnit === u && styles.pillBtnTextActive]}>
                    {unitStrings[u]}
                  </Text>
                </TouchableOpacity>
              ))}
            </PortableHorizontalBar>

            <View style={styles.twoCol}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.poolUnitRateLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={poolUnitRate}
                  onChangeText={(t) => setPoolUnitRate(t.replace(/[^0-9.]/g, ''))}
                  placeholder={s.poolUnitRatePlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1.3, minWidth: 0 }}>
                <Text style={styles.fieldLabel}>{s.poolUpiLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={poolOrganizerUpi || effectiveUpi.upiId}
                  onChangeText={setPoolOrganizerUpi}
                  placeholder={s.poolUpiPlaceholder}
                  placeholderTextColor={MUTED}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>{s.poolMandiNoteLabel}</Text>
            <TextInput
              style={styles.input}
              value={poolMandiNote}
              onChangeText={setPoolMandiNote}
              placeholder={s.poolMandiNotePlaceholder}
              placeholderTextColor={MUTED}
            />

            <TouchableOpacity
              onPress={() => void handleCreatePool()}
              disabled={savingPool}
              style={[styles.primaryBtn, { backgroundColor: HUB_BLUE }]}
              accessibilityRole="button"
            >
              {savingPool ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="group-add" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{s.poolCreateBtn}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {s.poolListHeading} ({mandiPools.length})
            </Text>
            {mandiPools.length === 0 ? (
              <Text style={styles.emptySub}>{s.poolEmpty}</Text>
            ) : (
              mandiPools.map((pool) => {
                const rem = Math.max(0, Math.round((pool.targetQty - pool.claimedQty) * 100) / 100);
                const pct = Math.min(100, Math.round((pool.claimedQty / Math.max(1, pool.targetQty)) * 100));
                const draftQty = Number((poolJoinQtys[pool.id] || '').replace(/[^0-9.]/g, ''));
                const shareCost =
                  Number.isFinite(draftQty) && draftQty > 0
                    ? Math.round(draftQty * pool.unitRate * 100) / 100
                    : 0;
                const speakKey = `pool_${pool.id}`;
                const isThisSpeaking = speakingId === speakKey;
                const poolQrOpen = activePoolQr && activePoolQr.poolId === pool.id;

                return (
                  <View key={pool.id} style={styles.itemCard}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {pool.itemName}
                        </Text>
                        <Text style={styles.itemSub}>
                          {s.poolProgressLine
                            .replace('{claimed}', String(pool.claimedQty))
                            .replace('{target}', String(pool.targetQty))
                            .replace('{rem}', String(rem))
                            .replace(/\{unit\}/g, unitStrings[pool.unit])
                            .replace('{rate}', String(pool.unitRate))}
                        </Text>
                        {!!pool.mandiNote && <Text style={styles.itemNote}>{pool.mandiNote}</Text>}
                      </View>
                      <TouchableOpacity
                        onPress={async () => {
                          const res = await deleteMandiGroupPool(mandiPools, pool.id);
                          setMandiPools(res.pools);
                          setPoolSyncSource(res.syncSource);
                        }}
                        style={styles.dangerIconBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="trash-outline" size={14} color={DANGER} />
                      </TouchableOpacity>
                    </View>

                    {/* Progress bar */}
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>

                    {rem === 0 ? (
                      <View style={styles.fullPoolPill}>
                        <Text style={styles.fullPoolText}>{s.poolFullBadge}</Text>
                      </View>
                    ) : (
                      <>
                        <View style={styles.twoCol}>
                          <TextInput
                            style={[styles.input, { flex: 1.3, marginBottom: 0 }]}
                            value={poolJoinNames[pool.id] || ''}
                            onChangeText={(txt) =>
                              setPoolJoinNames((prev) => ({ ...prev, [pool.id]: txt }))
                            }
                            placeholder={s.poolJoinNamePlaceholder}
                            placeholderTextColor={MUTED}
                          />
                          <TextInput
                            style={[styles.input, { flex: 0.8, marginBottom: 0 }]}
                            value={poolJoinQtys[pool.id] || ''}
                            onChangeText={(txt) =>
                              setPoolJoinQtys((prev) => ({
                                ...prev,
                                [pool.id]: txt.replace(/[^0-9.]/g, ''),
                              }))
                            }
                            placeholder={s.poolJoinQtyPlaceholder}
                            placeholderTextColor={MUTED}
                            keyboardType="decimal-pad"
                          />
                        </View>
                        {shareCost > 0 && (
                          <Text style={styles.shareCostPreview}>
                            {s.poolShareCostPreview.replace('{cost}', String(shareCost))}
                          </Text>
                        )}
                      </>
                    )}

                    <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
                      {rem > 0 && (
                        <TouchableOpacity
                          onPress={() => void handleJoinPool(pool)}
                          style={styles.waChipBtn}
                          accessibilityRole="button"
                        >
                          <MaterialIcons name="group-add" size={14} color="#FFFFFF" />
                          <Text style={styles.whiteChipText}>{s.poolJoinBtn}</Text>
                        </TouchableOpacity>
                      )}

                      {(pool.organizerUpiId || effectiveUpi.upiId) && shareCost > 0 && (
                        <TouchableOpacity
                          onPress={() => {
                            const payUpi = pool.organizerUpiId || effectiveUpi.upiId;
                            const uri = buildUpiPayUri({
                              upiId: payUpi,
                              payeeName: pool.organizerName,
                              amount: shareCost,
                              note: `${pool.itemName} Pool Share`,
                            });
                            setActivePoolQr(
                              poolQrOpen
                                ? null
                                : {
                                    poolId: pool.id,
                                    memberName: poolJoinNames[pool.id] || shopIdentity.shopName,
                                    amount: shareCost,
                                    uri,
                                  }
                            );
                          }}
                          style={styles.blueChipBtn}
                          accessibilityRole="button"
                        >
                          <MaterialIcons name="qr-code-2" size={14} color="#FFFFFF" />
                          <Text style={styles.whiteChipText}>{s.poolShowShareQrBtn}</Text>
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        onPress={() => {
                          const speech = buildMandiPoolSpeechText(pool, voiceLangRef.current);
                          handleToggleSpeak(speakKey, speech);
                        }}
                        style={[styles.outlineChipBtn, isThisSpeaking && styles.dangerChipBtn]}
                        accessibilityRole="button"
                      >
                        <MaterialIcons
                          name={isThisSpeaking ? 'stop-circle' : 'volume-up'}
                          size={14}
                          color={isThisSpeaking ? DANGER : GREEN}
                        />
                        <Text
                          style={[
                            styles.outlineChipText,
                            isThisSpeaking && { color: DANGER },
                          ]}
                        >
                          {isThisSpeaking ? s.voiceStopBtn : s.poolSpeakSummaryBtn}
                        </Text>
                      </TouchableOpacity>
                    </PortableHorizontalBar>

                    {poolQrOpen && activePoolQr && (
                      <View style={styles.qrBox}>
                        <QRCode value={activePoolQr.uri} size={150} />
                        <Text style={styles.qrCaption}>
                          {activePoolQr.memberName} · {formatINR(activePoolQr.amount)}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </>
      )}

      {/* ====================================================================
          FEATURE 5: CAMERA BILL & SCALE READER
          ==================================================================== */}
      {activeFeature === 'bill_scale' && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <MaterialIcons name="document-scanner" size={18} color={GREEN} />
            <Text style={styles.cardTitle}>{s.readerTitle}</Text>
          </View>
          <Text style={styles.cardSub}>{s.readerSubtitle}</Text>

          <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
            <TouchableOpacity
              onPress={() => void handlePickBillPhoto('camera')}
              style={styles.blueChipBtn}
              accessibilityRole="button"
            >
              <MaterialIcons name="photo-camera" size={15} color="#FFFFFF" />
              <Text style={styles.whiteChipText}>{s.readerCapturePhotoBtn}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handlePickBillPhoto('gallery')}
              style={styles.outlineChipBtn}
              accessibilityRole="button"
            >
              <MaterialIcons name="photo-library" size={15} color={GREEN} />
              <Text style={styles.outlineChipText}>{s.readerPickImageBtn}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleToggleDictation('bill_scale')}
              style={[
                styles.waChipBtn,
                activeSttTarget === 'bill_scale' && { backgroundColor: DANGER },
              ]}
              accessibilityRole="button"
            >
              <MaterialIcons
                name={activeSttTarget === 'bill_scale' ? 'graphic-eq' : 'mic'}
                size={15}
                color="#FFFFFF"
              />
              <Text style={styles.whiteChipText}>
                {activeSttTarget === 'bill_scale' ? s.voiceStopMicBtn : s.voiceMicBtn}
              </Text>
            </TouchableOpacity>
          </PortableHorizontalBar>

          {!!scannedPhotoUri && (
            <View style={styles.photoPreviewCard}>
              <Image
                source={{ uri: scannedPhotoUri }}
                style={styles.photoPreviewImg}
                resizeMode="cover"
              />
              <View style={styles.rowBetween}>
                <Text style={styles.photoReadyText}>{s.readerImageReadyBadge}</Text>
                <TouchableOpacity
                  onPress={() => setScannedPhotoUri(null)}
                  style={styles.miniPresetBtn}
                >
                  <Text style={[styles.miniPresetText, { color: DANGER }]}>
                    {s.readerClearImageBtn}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={styles.fieldLabel}>{s.readerInputLabel}</Text>
          <TextInput
            style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
            value={billScaleText}
            onChangeText={setBillScaleText}
            placeholder={s.readerInputPlaceholder}
            placeholderTextColor={MUTED}
            multiline
          />
          <Text style={styles.cardSub}>{s.readerVoiceHint}</Text>

          <View style={styles.kpiGrid}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>{s.readerDetectedWeight}</Text>
              <Text style={styles.kpiVal}>
                {parsedReading.detectedWeightKg != null
                  ? `${parsedReading.detectedWeightKg} kg`
                  : '—'}
              </Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>{s.readerDetectedTotal}</Text>
              <Text style={[styles.kpiVal, { color: GREEN }]}>
                {formatINR(parsedReading.totalAmount)}
              </Text>
            </View>
          </View>

          <Text style={styles.fieldLabel}>
            {s.readerParsedItemsHeading} ({parsedReading.items.length})
          </Text>
          {parsedReading.items.length === 0 ? (
            <Text style={styles.emptySub}>{s.readerNoParsedItems}</Text>
          ) : (
            parsedReading.items.map((it, idx) => (
              <View key={`${it.name}-${idx}`} style={styles.parsedRow}>
                <Text style={styles.parsedName} numberOfLines={1}>
                  {it.name} ({it.qty} {unitStrings[it.unit]} × ₹{it.rate})
                </Text>
                <Text style={styles.parsedSubtotal}>{formatINR(it.subtotal)}</Text>
              </View>
            ))
          )}

          <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.chipRow}>
            <TouchableOpacity
              onPress={() => {
                const script = buildBillScaleSpeechText(parsedReading, voiceLangRef.current);
                handleToggleSpeak('bill_scale_read', script);
              }}
              style={[
                styles.blueChipBtn,
                speakingId === 'bill_scale_read' && { backgroundColor: DANGER },
              ]}
              accessibilityRole="button"
            >
              <MaterialIcons
                name={speakingId === 'bill_scale_read' ? 'stop-circle' : 'volume-up'}
                size={15}
                color="#FFFFFF"
              />
              <Text style={styles.whiteChipText}>
                {speakingId === 'bill_scale_read' ? s.voiceStopBtn : s.readerSpeakBtn}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleTransferToQuickBill}
              style={styles.waChipBtn}
              accessibilityRole="button"
            >
              <MaterialIcons name="receipt-long" size={15} color="#FFFFFF" />
              <Text style={styles.whiteChipText}>{s.readerSendQuickBillBtn}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleSaveReadingToDiary()}
              disabled={savingDiary}
              style={styles.outlineChipBtn}
              accessibilityRole="button"
            >
              {savingDiary ? (
                <ActivityIndicator size="small" color={GREEN} />
              ) : (
                <>
                  <MaterialIcons name="book" size={15} color={GREEN} />
                  <Text style={styles.outlineChipText}>{s.readerSaveDiaryBtn}</Text>
                </>
              )}
            </TouchableOpacity>
          </PortableHorizontalBar>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F5F9F5',
  },
  scrollContent: {
    paddingVertical: 14,
    paddingBottom: 28,
    gap: 11,
  },
  hubHeroCard: {
    backgroundColor: GREEN,
    borderRadius: 18,
    padding: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  heroSub: {
    fontSize: 11.5,
    color: '#DCFCE7',
    marginTop: 2,
    lineHeight: 16,
  },
  heroRefreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceStatusStrip: {
    marginTop: 10,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  voiceActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  voiceStatusText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  voiceStopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: DANGER,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  voiceStopPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  featureBarRow: {
    gap: 7,
    paddingVertical: 2,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexShrink: 0,
  },
  featureChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  featureChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  featureChipTextActive: {
    color: '#FFFFFF',
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 11,
    paddingHorizontal: 11,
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
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 11,
    paddingHorizontal: 11,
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
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 13,
    gap: 9,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  cardSub: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
  },
  amberNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: AMBER_BORDER,
    borderRadius: 10,
    padding: 9,
  },
  amberNoticeText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: AMBER_TEXT,
    lineHeight: 16,
  },
  chipRow: {
    gap: 7,
    paddingVertical: 2,
  },
  pillBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#F8FBF9',
    flexShrink: 0,
  },
  pillBtnActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  pillBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  pillBtnTextActive: {
    color: '#FFFFFF',
  },
  summaryStrip: {
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  summaryStripText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: GREEN,
  },
  itemCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  itemSub: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  itemNote: {
    fontSize: 11.5,
    color: HUB_BLUE,
    fontWeight: '600',
    marginTop: 2,
  },
  dueAmt: {
    fontSize: 16,
    fontWeight: '900',
    color: DANGER,
  },
  overduePill: {
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: AMBER_BORDER,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  overduePillHigh: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  overduePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: AMBER_TEXT,
  },
  overduePillTextHigh: {
    color: DANGER,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MUTED,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: INK,
    marginBottom: 4,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  miniPresetBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  miniPresetText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: GREEN,
  },
  blueChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: HUB_BLUE,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  waChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#15803D',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  whiteChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  outlineChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  dangerChipBtn: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  outlineChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: GREEN,
  },
  dangerIconBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 7,
  },
  qrBox: {
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: HUB_BLUE_BORDER,
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  qrCaption: {
    fontSize: 12,
    fontWeight: '700',
    color: HUB_BLUE,
    textAlign: 'center',
  },
  profitHeroBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 3,
  },
  profitHeroLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: GREEN,
    textTransform: 'uppercase',
  },
  profitHeroVal: {
    fontSize: 26,
    fontWeight: '900',
    color: GREEN,
  },
  profitHeroSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: MUTED,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    minWidth: 120,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 11,
    padding: 10,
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
    marginTop: 3,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  dangerPrimaryBtn: {
    backgroundColor: DANGER,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  micActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#15803D',
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  micActionBtnActive: {
    backgroundColor: DANGER,
  },
  voiceDraftPreview: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
    backgroundColor: LIGHT_GREEN,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  syncPill: {
    backgroundColor: HUB_BLUE_BG,
    borderWidth: 1,
    borderColor: HUB_BLUE_BORDER,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  syncPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: HUB_BLUE,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: HUB_BLUE,
    borderRadius: 999,
  },
  fullPoolPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  fullPoolText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  shareCostPreview: {
    fontSize: 12.5,
    fontWeight: '800',
    color: HUB_BLUE,
  },
  photoPreviewCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 8,
    gap: 7,
  },
  photoPreviewImg: {
    width: '100%',
    height: 150,
    borderRadius: 9,
    backgroundColor: '#E2E8F0',
  },
  photoReadyText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  parsedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  parsedName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: INK,
  },
  parsedSubtotal: {
    fontSize: 13,
    fontWeight: '900',
    color: GREEN,
  },
  emptySub: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
