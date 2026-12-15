import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import {
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from './VoiceLanguageBar';
import type { FarmProfile } from '../db/schema';
import { cleanIndianPhone } from '../db/wholesaleOrdersRepo';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  activateFlashClearanceDrop,
  aggregateMorningOrders,
  applyVoiceWholesaleRateUpdates,
  buildFlashClearanceBroadcastText,
  buildMorningOrderWhatsAppText,
  buildPackingTallySpeechText,
  buildRetailerPassInviteText,
  buildWholesaleRatesSpeechText,
  computeDiscountedPrice,
  computeEffectiveItemRates,
  computeRateDelta,
  cycleWholesaleStockStatus,
  deleteVerifiedRetailer,
  deleteWholesalerRateItem,
  endFlashClearanceDrop,
  generateFourDigitPin,
  getActiveRetailerSession,
  isValidFourDigitPin,
  listIncomingWholesaleOrders,
  listMorningOrderDrafts,
  loadPackedTallyKeys,
  loadWholesalerBridgeBundle,
  lockRetailerSession,
  normalizeWholesalerCode,
  parseQuickIncomingOrderLine,
  recordIncomingWholesaleOrder,
  refreshUnlockedRetailerFeed,
  saveMorningOrderDraft,
  savePackedTallyKeys,
  setVerifiedRetailerActive,
  syncWholesalerBundleNow,
  updateWholesalerItemStock,
  updateWholesalerMeta,
  upsertVerifiedRetailer,
  upsertWholesalerRateItem,
  verifyRetailerAndUnlockBridge,
  WHOLESALE_RATE_UNITS,
  WHOLESALE_STOCK_STATUSES,
  type FlashClearanceMarkdownSpec,
  type RetailerBridgeSession,
  type VerifiedRetailerEntry,
  type WholesaleMorningOrderDraft,
  type WholesaleMorningOrderItem,
  type WholesaleRateItem,
  type WholesaleRateUnit,
  type WholesaleSettlementTier,
  type WholesaleStockStatus,
  type WholesalerBridgeBundle,
  type WholesalerBridgeSheet,
} from '../services/wholesaleBridgeService';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { resolveShopIdentity } from '../utils/billing';
import { formatINR } from '../utils/format';
import { copyToClipboard, shareTextMessage } from '../utils/share';
import { uuidv4 } from '../utils/uuid';
import type { VaaniLang } from '../vaani/types';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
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

const VOICE_OWNER_ID = 'wholesale_rate_bridge';
const B2B_BLUE = '#1D4ED8';
const B2B_BLUE_BG = '#EFF6FF';
const B2B_BLUE_BORDER = '#BFDBFE';
const AMBER_TEXT = '#92400E';
const AMBER_BG = '#FFFBEB';
const AMBER_BORDER = '#FDE68A';
const FLASH_ORANGE = '#C2410C';
const FLASH_ORANGE_BG = '#FFF7ED';
const FLASH_ORANGE_BORDER = '#FDBA74';

const CLEARANCE_PRESETS: readonly { key: string; label: string; spec: FlashClearanceMarkdownSpec }[] = [
  { key: 'f2', label: '-₹2', spec: { kind: 'fixed', amount: 2 } },
  { key: 'f5', label: '-₹5', spec: { kind: 'fixed', amount: 5 } },
  { key: 'p10', label: '-10%', spec: { kind: 'percent', percent: 10 } },
  { key: 'p20', label: '-20%', spec: { kind: 'percent', percent: 20 } },
];

export type WholesaleBridgeMode = 'wholesaler' | 'retailer';

export interface WholesaleRateBridgePanelProps {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  initialMode?: WholesaleBridgeMode;
  authenticatedAccountEmail?: string | null;
  authenticatedAccountUid?: string | null;
  onError?: (message: string) => void;
}

function formatUpdatedClock(iso: string | null | undefined, locale: string, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  try {
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toTimeString().slice(0, 5);
  }
}

export function WholesaleRateBridgePanel({
  visible,
  isMobile,
  db,
  ownerId = null,
  workspaceId,
  workspaceName,
  farmProfile,
  initialMode = 'wholesaler',
  authenticatedAccountEmail = null,
  authenticatedAccountUid = null,
  onError,
}: WholesaleRateBridgePanelProps) {
  const { width } = useWindowDimensions();
  const isWideDesktop = width >= 768;
  const insets = useSafeAreaInsets();
  const { vaaniLang, locale } = useActiveLanguage();
  const s = getWholesaleBridgeStrings(vaaniLang);
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  const [mode, setMode] = useState<WholesaleBridgeMode>(initialMode);
  const [bundle, setBundle] = useState<WholesalerBridgeBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // --- Collapsible Accordion States (default collapsed on < 768px mobile for clean 360px UX) ---
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(isWideDesktop);
  const [editorDrawerOpen, setEditorDrawerOpen] = useState(isWideDesktop);
  const [consolidationOpen, setConsolidationOpen] = useState(isWideDesktop);
  const [clearanceOpen, setClearanceOpen] = useState(isWideDesktop);

  // --- Wholesaler Mode: Price, Spot Cash & Stock Editor State ---
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemSpotPrice, setItemSpotPrice] = useState('');
  const [itemUnit, setItemUnit] = useState<WholesaleRateUnit>('kg');
  const [itemStockStatus, setItemStockStatus] = useState<WholesaleStockStatus>('in_stock');
  const [itemAvailQty, setItemAvailQty] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  const [shopPhoneInput, setShopPhoneInput] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const [voiceInputText, setVoiceInputText] = useState('');
  const [voiceInterimText, setVoiceInterimText] = useState('');
  const [listeningRates, setListeningRates] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<'rates' | 'packing' | null>(null);

  // --- Feature 3: Morning Order Consolidation & Loader Packing Tally ---
  const [incomingOrders, setIncomingOrders] = useState<WholesaleMorningOrderDraft[]>([]);
  const [packedKeys, setPackedKeys] = useState<string[]>([]);
  const [showLogOrderForm, setShowLogOrderForm] = useState(false);
  const [logRetailerName, setLogRetailerName] = useState('');
  const [logItemsText, setLogItemsText] = useState('');
  const [savingLoggedOrder, setSavingLoggedOrder] = useState(false);

  // --- Feature 4: Afternoon Perishable Flash Clearance Drop ---
  const [clearanceSelectedIds, setClearanceSelectedIds] = useState<string[]>([]);
  const [clearancePresetKey, setClearancePresetKey] = useState<string>('f5');
  const [clearanceCustomRupees, setClearanceCustomRupees] = useState('');
  const [applyingClearance, setApplyingClearance] = useState(false);

  // --- Wholesaler Mode: Verified Retailers Pass Manager Modal ---
  const [passManagerVisible, setPassManagerVisible] = useState(false);
  const [retName, setRetName] = useState('');
  const [retShop, setRetShop] = useState('');
  const [retPhone, setRetPhone] = useState('');
  const [retPin, setRetPin] = useState(() => generateFourDigitPin());
  const [retEmail, setRetEmail] = useState('');
  const [savingRetailer, setSavingRetailer] = useState(false);

  // --- Retailer Mode: PIN Auth Gate & Unlocked Feed ---
  const [unlockCode, setUnlockCode] = useState('');
  const [unlockPhone, setUnlockPhone] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [retailerSession, setRetailerSession] = useState<RetailerBridgeSession | null>(null);
  const [retailerFeed, setRetailerFeed] = useState<WholesalerBridgeSheet | null>(null);
  const [retailerSyncSource, setRetailerSyncSource] = useState<'cloud' | 'local'>('local');
  const [refreshingFeed, setRefreshingFeed] = useState(false);

  // --- Retailer Mode: Morning Order Builder & Settlement Tier ---
  const [orderQuantities, setOrderQuantities] = useState<Record<string, string>>({});
  const [settlementTier, setSettlementTier] = useState<WholesaleSettlementTier>('spot_cash');
  const [savingDraft, setSavingDraft] = useState(false);
  const [recentDrafts, setRecentDrafts] = useState<WholesaleMorningOrderDraft[]>([]);

  // Voice refs to avoid stale closures
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  const voiceBaseRef = useRef('');
  const voiceTranscriptRef = useRef('');
  const voiceProcessedRef = useRef(false);
  const bundleRef = useRef<WholesalerBridgeBundle | null>(bundle);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  useEffect(() => {
    bundleRef.current = bundle;
  }, [bundle]);

  // Sync external initialMode & reset ephemeral UI state whenever panel opens/closes
  const [prevOpenSig, setPrevOpenSig] = useState<string | null>(null);
  const openSig = visible ? `open::${initialMode}` : null;
  if (openSig !== prevOpenSig) {
    setPrevOpenSig(openSig);
    if (visible) {
      setMode(initialMode);
      setToastMsg('');
      setErrorMsg('');
      if (!bundle) {
        setLoadingBundle(true);
      }
    } else {
      setListeningRates(false);
      setVoiceInterimText('');
      setSpeakingTarget(null);
      setPassManagerVisible(false);
    }
  }

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToastMsg(msg);
  }, []);

  const showError = useCallback(
    (msg: string) => {
      setToastMsg('');
      setErrorMsg(msg);
      onError?.(msg);
    },
    [onError]
  );

  // Register global voice coordinator yield + strict cleanup on close/unmount
  useEffect(() => {
    const unreg = registerVoiceOwnerYield(VOICE_OWNER_ID, () => {
      setListeningRates(false);
      setVoiceInterimText('');
      setSpeakingTarget(null);
    });
    return () => {
      unreg();
      stopAllVoiceActivity(VOICE_OWNER_ID);
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity(VOICE_OWNER_ID);
    }
  }, [visible]);

  // Load wholesaler publisher bundle, incoming orders, packed tally, active retailer session, and drafts
  useEffect(() => {
    if (!visible) return;
    let alive = true;

    void (async () => {
      try {
        const [loadedBundle, existingSession, drafts] = await Promise.all([
          loadWholesalerBridgeBundle({
            workspaceId,
            shopName: shopIdentity.shopName,
            shopPhone: shopIdentity.shopPhone || farmProfile?.shopPhone || '',
            ownerUid: ownerId || authenticatedAccountUid || null,
          }),
          getActiveRetailerSession(),
          listMorningOrderDrafts(workspaceId),
        ]);
        if (!alive) return;
        setBundle(loadedBundle);
        setShopPhoneInput(loadedBundle.sheet.wholesalerPhone || shopIdentity.shopPhone || '');
        setRecentDrafts(drafts);

        const [orders, packed] = await Promise.all([
          listIncomingWholesaleOrders(loadedBundle.sheet.wholesalerCode, workspaceId),
          loadPackedTallyKeys(loadedBundle.sheet.wholesalerCode),
        ]);
        if (!alive) return;
        setIncomingOrders(orders);
        setPackedKeys(packed);

        if (existingSession) {
          const refreshed = await refreshUnlockedRetailerFeed(existingSession);
          if (!alive) return;
          if (refreshed.ok) {
            setRetailerSession(existingSession);
            setRetailerFeed(refreshed.sheet);
            setRetailerSyncSource(refreshed.syncSource);
          } else {
            setRetailerSession(null);
            setRetailerFeed(null);
          }
        } else {
          setRetailerSession(null);
          setRetailerFeed(null);
        }
      } catch (err) {
        if (alive) {
          showError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (alive) setLoadingBundle(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [
    visible,
    workspaceId,
    shopIdentity.shopName,
    shopIdentity.shopPhone,
    farmProfile?.shopPhone,
    ownerId,
    authenticatedAccountUid,
    showError,
  ]);

  const handleSwitchMode = useCallback((nextMode: WholesaleBridgeMode) => {
    stopAllVoiceActivity(VOICE_OWNER_ID);
    setListeningRates(false);
    setVoiceInterimText('');
    setSpeakingTarget(null);
    setToastMsg('');
    setErrorMsg('');
    setMode(nextMode);
  }, []);

  const handleSelectVoiceLang = useCallback(
    (nextLang: VaaniLang) => {
      unlockWebAudio();
      if (listeningRates) {
        stopVoiceListening(VOICE_OWNER_ID);
        setListeningRates(false);
        setVoiceInterimText('');
      }
      if (speakingTarget) {
        stopSpeaking(VOICE_OWNER_ID);
        setSpeakingTarget(null);
      }
      setVoiceLang(nextLang);
    },
    [listeningRates, speakingTarget, setVoiceLang]
  );

  // ============================================================================
  // WHOLESALER PUBLISHER HANDLERS
  // ============================================================================

  const handleCopyText = useCallback(
    async (text: string) => {
      try {
        const copied = await copyToClipboard(text);
        if (copied) {
          showToast(s.copiedToast);
          return;
        }
        await shareTextMessage(s.wholesalerCodeLabel, text);
        showToast(s.copiedToast);
      } catch {
        showToast(s.copiedToast);
      }
    },
    [s.copiedToast, s.wholesalerCodeLabel, showToast]
  );

  const openWhatsAppMessage = useCallback(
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

  const handleSyncNow = async () => {
    if (!bundle) return;
    setSyncing(true);
    try {
      const updated = await syncWholesalerBundleNow(bundle);
      setBundle(updated);
      const orders = await listIncomingWholesaleOrders(updated.sheet.wholesalerCode, workspaceId);
      setIncomingOrders(orders);
      showToast(updated.syncSource === 'cloud' ? s.syncStatusCloud : s.syncStatusLocal);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveShopPhone = async () => {
    if (!bundle) return;
    setSavingMeta(true);
    try {
      const updated = await updateWholesalerMeta(bundle, {
        wholesalerShopName: shopIdentity.shopName,
        wholesalerPhone: shopPhoneInput,
      });
      setBundle(updated);
      showToast(s.shopMetaSavedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingMeta(false);
    }
  };

  const resetRateEditor = () => {
    setEditingItemId(null);
    setItemName('');
    setItemPrice('');
    setItemSpotPrice('');
    setItemUnit('kg');
    setItemStockStatus('in_stock');
    setItemAvailQty('');
  };

  const applyQuickSpotDiscount = (spec: FlashClearanceMarkdownSpec) => {
    const base = Number(itemPrice.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(base) || base <= 0) return;
    const discounted = computeDiscountedPrice(base, spec);
    if (discounted > 0 && discounted < base) {
      setItemSpotPrice(String(discounted));
    }
  };

  const handleSaveRateItem = async () => {
    if (!bundle) return;
    const cleanName = itemName.trim();
    const numericPrice = Number(itemPrice.replace(/[^0-9.]/g, ''));
    if (!cleanName || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setErrorMsg(s.rateValidationErr);
      return;
    }
    const rawSpotNum = itemSpotPrice.trim()
      ? Number(itemSpotPrice.replace(/[^0-9.]/g, ''))
      : null;
    const cleanSpot =
      rawSpotNum !== null && Number.isFinite(rawSpotNum) && rawSpotNum > 0 && rawSpotNum < numericPrice
        ? rawSpotNum
        : null;
    const rawQtyNum = itemAvailQty.trim() ? Number(itemAvailQty.replace(/[^0-9.]/g, '')) : null;
    const cleanQty = rawQtyNum !== null && Number.isFinite(rawQtyNum) && rawQtyNum >= 0 ? rawQtyNum : null;

    setSavingRate(true);
    setErrorMsg('');
    try {
      const updated = await upsertWholesalerRateItem(bundle, {
        id: editingItemId || undefined,
        name: cleanName,
        unit: itemUnit,
        todayWholesalePrice: numericPrice,
        spotCashPrice: cleanSpot,
        stockStatus: itemStockStatus,
        availableQty: itemStockStatus === 'sold_out' ? 0 : cleanQty,
      });
      setBundle(updated);
      resetRateEditor();
      showToast(s.rateSavedToast);
    } catch {
      setErrorMsg(s.rateValidationErr);
    } finally {
      setSavingRate(false);
    }
  };

  const handleQuickNudgePrice = async (item: WholesaleRateItem, delta: number) => {
    if (!bundle) return;
    const nextPrice = Math.max(1, Math.round((item.todayWholesalePrice + delta) * 100) / 100);
    try {
      const updated = await upsertWholesalerRateItem(bundle, {
        id: item.id,
        name: item.name,
        unit: item.unit,
        todayWholesalePrice: nextPrice,
      });
      setBundle(updated);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCycleStockStatus = async (item: WholesaleRateItem) => {
    if (!bundle) return;
    const nextStatus = cycleWholesaleStockStatus(item.stockStatus);
    const nextQty =
      nextStatus === 'sold_out'
        ? 0
        : nextStatus === 'in_stock' && (item.availableQty == null || item.availableQty === 0)
          ? null
          : item.availableQty ?? null;
    try {
      const updated = await updateWholesalerItemStock(bundle, item.id, nextStatus, nextQty);
      setBundle(updated);
      showToast(s.stockUpdatedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleNudgeAvailableQty = async (item: WholesaleRateItem, delta: number) => {
    if (!bundle) return;
    const cur = item.availableQty ?? 0;
    const nextQty = Math.max(0, Math.round((cur + delta) * 100) / 100);
    const nextStatus: WholesaleStockStatus =
      nextQty === 0 ? 'sold_out' : nextQty <= 5 ? 'low_stock' : 'in_stock';
    try {
      const updated = await updateWholesalerItemStock(bundle, item.id, nextStatus, nextQty);
      setBundle(updated);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteRateItem = async (itemId: string) => {
    if (!bundle) return;
    try {
      const updated = await deleteWholesalerRateItem(bundle, itemId);
      setBundle(updated);
      setClearanceSelectedIds((prev) => prev.filter((id) => id !== itemId));
      if (editingItemId === itemId) resetRateEditor();
      showToast(s.rateDeletedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const applySpokenRateTranscript = useCallback(
    async (rawText: string) => {
      const currentBundle = bundleRef.current;
      if (!currentBundle) return;
      const clean = rawText.trim();
      if (!clean) {
        setErrorMsg(s.voiceNoItemsToast);
        return;
      }
      try {
        const res = await applyVoiceWholesaleRateUpdates(currentBundle, clean);
        if (res.updatedCount === 0) {
          setErrorMsg(s.voiceNoItemsToast);
          return;
        }
        setBundle(res.bundle);
        setVoiceInputText('');
        setVoiceInterimText('');
        showToast(s.voiceUpdatedToast.replace('{count}', String(res.updatedCount)));
      } catch (err) {
        showError(err instanceof Error ? err.message : String(err));
      }
    },
    [s.voiceNoItemsToast, s.voiceUpdatedToast, showError, showToast]
  );

  const handleToggleVoiceRateUpdate = async () => {
    unlockWebAudio();
    if (listeningRates) {
      stopVoiceListening(VOICE_OWNER_ID);
      setListeningRates(false);
      setVoiceInterimText('');
      if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
        voiceProcessedRef.current = true;
        const merged = mergeDictatedText(voiceBaseRef.current, voiceTranscriptRef.current, 'comma');
        setVoiceInputText(merged);
        await applySpokenRateTranscript(merged);
      }
      return;
    }

    if (speakingTarget) {
      stopSpeaking(VOICE_OWNER_ID);
      setSpeakingTarget(null);
    }

    voiceBaseRef.current = voiceInputText;
    voiceTranscriptRef.current = '';
    voiceProcessedRef.current = false;
    setErrorMsg('');
    setToastMsg('');
    setVoiceInterimText('');
    setListeningRates(true);

    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        voiceTranscriptRef.current = transcript;
        const merged = mergeDictatedText(voiceBaseRef.current, transcript, 'comma');
        setVoiceInterimText(transcript);
        // Live interim auto-typing directly into the rate input field
        setVoiceInputText(merged);
        if (isFinal) {
          voiceProcessedRef.current = true;
          setVoiceInterimText('');
          setListeningRates(false);
          void applySpokenRateTranscript(merged);
        }
      },
      () => {
        setListeningRates(false);
        if (!voiceProcessedRef.current && voiceTranscriptRef.current.trim()) {
          voiceProcessedRef.current = true;
          const merged = mergeDictatedText(voiceBaseRef.current, voiceTranscriptRef.current, 'comma');
          setVoiceInputText(merged);
          setVoiceInterimText('');
          void applySpokenRateTranscript(merged);
        }
      },
      (errMessage) => {
        setListeningRates(false);
        setVoiceInterimText('');
        if (errMessage) setErrorMsg(errMessage);
      },
      { ownerId: VOICE_OWNER_ID }
    );
  };

  // --- Feature 3: Morning Order Consolidation & Loader Packing Tally Handlers ---
  const consolidationSummary = useMemo(
    () => aggregateMorningOrders(incomingOrders, bundle?.sheet.items ?? []),
    [incomingOrders, bundle?.sheet.items]
  );

  const handleTogglePackedRow = async (rowKey: string) => {
    if (!bundle) return;
    const next = packedKeys.includes(rowKey)
      ? packedKeys.filter((k) => k !== rowKey)
      : [...packedKeys, rowKey];
    setPackedKeys(next);
    await savePackedTallyKeys(bundle.sheet.wholesalerCode, next).catch(() => {});
  };

  const handleResetPackedRows = async () => {
    if (!bundle) return;
    setPackedKeys([]);
    await savePackedTallyKeys(bundle.sheet.wholesalerCode, []).catch(() => {});
  };

  const handleSaveManualIncomingOrder = async () => {
    if (!bundle) return;
    const retailerLabel = logRetailerName.trim();
    const parsedItems = parseQuickIncomingOrderLine(logItemsText, bundle.sheet.items);
    if (!retailerLabel || parsedItems.length === 0) {
      setErrorMsg(s.logOrderErr);
      return;
    }
    setSavingLoggedOrder(true);
    setErrorMsg('');
    try {
      const creditTotal = Math.round(
        parsedItems.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0) * 100
      ) / 100;
      const spotCashTotal = Math.round(
        parsedItems.reduce((sum, it) => {
          const r =
            it.spotCashPrice && it.spotCashPrice > 0 && it.spotCashPrice < it.wholesalePrice
              ? it.spotCashPrice
              : it.wholesalePrice;
          return sum + it.qty * r;
        }, 0) * 100
      ) / 100;

      const order: WholesaleMorningOrderDraft = {
        id: uuidv4(),
        wholesalerCode: bundle.sheet.wholesalerCode,
        wholesalerShopName: bundle.sheet.wholesalerShopName,
        wholesalerPhone: bundle.sheet.wholesalerPhone,
        retailerName: retailerLabel,
        retailerShopName: retailerLabel,
        retailerPhone: '',
        items: parsedItems,
        settlementTier: 'credit',
        creditTotal,
        spotCashTotal,
        instantPaySavings: Math.max(0, Math.round((creditTotal - spotCashTotal) * 100) / 100),
        estimatedTotal: creditTotal,
        createdAtIso: new Date().toISOString(),
      };
      const updatedList = await recordIncomingWholesaleOrder({
        wholesalerCode: bundle.sheet.wholesalerCode,
        order,
      });
      setIncomingOrders(updatedList);
      setLogRetailerName('');
      setLogItemsText('');
      setShowLogOrderForm(false);
      showToast(s.logOrderSavedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingLoggedOrder(false);
    }
  };

  const handleToggleSpeakPackingList = () => {
    unlockWebAudio();
    if (speakingTarget === 'packing') {
      stopSpeaking(VOICE_OWNER_ID);
      setSpeakingTarget(null);
      return;
    }
    if (listeningRates) {
      stopVoiceListening(VOICE_OWNER_ID);
      setListeningRates(false);
      setVoiceInterimText('');
    }
    const targetLang = voiceLangRef.current;
    const rawSpeech = buildPackingTallySpeechText(consolidationSummary, packedKeys, targetLang);
    const formatted = formatTextForSpeech(rawSpeech, targetLang);
    setSpeakingTarget('packing');
    speakText(
      formatted,
      targetLang,
      () => {
        setSpeakingTarget((cur) => (cur === 'packing' ? null : cur));
      },
      VAANI_RATE_NORMAL,
      VOICE_OWNER_ID
    );
  };

  // --- Feature 4: Afternoon Perishable Flash Clearance Drop Handlers ---
  const activeClearanceItems = useMemo(
    () => (bundle?.sheet.items || []).filter((it) => Boolean(it.flashClearanceActive)),
    [bundle?.sheet.items]
  );

  const toggleClearanceItemSelection = (itemId: string) => {
    setClearanceSelectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleSelectAllAvailableForClearance = () => {
    if (!bundle) return;
    const availableIds = bundle.sheet.items
      .filter((it) => it.stockStatus !== 'sold_out')
      .map((it) => it.id);
    setClearanceSelectedIds(availableIds);
  };

  const handleActivateFlashClearance = async () => {
    if (!bundle) return;
    const customAmt = Number(clearanceCustomRupees.replace(/[^0-9.]/g, ''));
    let spec: FlashClearanceMarkdownSpec | null = null;
    if (clearanceCustomRupees.trim()) {
      if (Number.isFinite(customAmt) && customAmt > 0) {
        spec = { kind: 'fixed', amount: customAmt };
      }
    } else {
      spec = CLEARANCE_PRESETS.find((p) => p.key === clearancePresetKey)?.spec ?? null;
    }

    if (clearanceSelectedIds.length === 0 || !spec) {
      setErrorMsg(s.clearanceSelectErr);
      return;
    }

    setApplyingClearance(true);
    setErrorMsg('');
    try {
      const res = await activateFlashClearanceDrop(bundle, clearanceSelectedIds, spec);
      if (res.affectedCount === 0) {
        setErrorMsg(s.clearanceSelectErr);
        return;
      }
      setBundle(res.bundle);
      showToast(s.clearanceActivatedToast.replace('{count}', String(res.affectedCount)));
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setApplyingClearance(false);
    }
  };

  const handleEndFlashClearance = async () => {
    if (!bundle) return;
    setApplyingClearance(true);
    try {
      const res = await endFlashClearanceDrop(bundle);
      setBundle(res.bundle);
      setClearanceSelectedIds([]);
      showToast(s.clearanceEndedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setApplyingClearance(false);
    }
  };

  const handleBroadcastFlashClearance = async () => {
    if (!bundle || activeClearanceItems.length === 0) return;
    // Privacy-safe broadcast: STRICTLY ZERO raw clearance prices in WhatsApp text
    const broadcastText = buildFlashClearanceBroadcastText({
      wholesalerShopName: bundle.sheet.wholesalerShopName,
      wholesalerCode: bundle.sheet.wholesalerCode,
      items: activeClearanceItems,
      lang: voiceLangRef.current,
    });
    await openWhatsAppMessage(
      null,
      s.waClearanceHeading,
      broadcastText,
      s.clearanceBroadcastToast
    );
  };

  // --- Verified Retailer Pass Manager Handlers ---
  const handleSaveRetailerPass = async () => {
    if (!bundle) return;
    const phone = cleanIndianPhone(retPhone);
    const pin = retPin.trim();
    if (!retName.trim() || !retShop.trim() || phone.length < 10 || !isValidFourDigitPin(pin)) {
      setErrorMsg(s.retailerValidationErr);
      return;
    }
    setSavingRetailer(true);
    setErrorMsg('');
    try {
      const res = await upsertVerifiedRetailer(bundle, {
        retailerName: retName,
        shopName: retShop,
        phone,
        accessPin: pin,
        accountEmail: retEmail.trim() || null,
      });
      setBundle(res.bundle);
      setRetName('');
      setRetShop('');
      setRetPhone('');
      setRetPin(generateFourDigitPin());
      setRetEmail('');
      showToast(s.retailerSavedToast);
    } catch {
      setErrorMsg(s.retailerValidationErr);
    } finally {
      setSavingRetailer(false);
    }
  };

  const handleToggleRetailerActive = async (entry: VerifiedRetailerEntry) => {
    if (!bundle) return;
    const nextActive = !entry.active;
    try {
      const updated = await setVerifiedRetailerActive(bundle, entry.id, nextActive);
      setBundle(updated);
      if (!nextActive && retailerSession?.retailerId === entry.id) {
        setRetailerSession(null);
        setRetailerFeed(null);
      }
      showToast(nextActive ? s.accessRestoredToast : s.accessRevokedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteRetailer = async (retailerId: string) => {
    if (!bundle) return;
    try {
      const updated = await deleteVerifiedRetailer(bundle, retailerId);
      setBundle(updated);
      if (retailerSession?.retailerId === retailerId) {
        setRetailerSession(null);
        setRetailerFeed(null);
      }
      showToast(s.accessRevokedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleShareRetailerInvite = async (entry: VerifiedRetailerEntry) => {
    if (!bundle) return;
    const inviteText = buildRetailerPassInviteText({
      wholesalerShopName: bundle.sheet.wholesalerShopName,
      wholesalerCode: bundle.sheet.wholesalerCode,
      retailerName: entry.retailerName,
      retailerPhone: entry.phone,
      lang: voiceLangRef.current,
    });
    await openWhatsAppMessage(entry.phone, s.waInviteHeading, inviteText, s.inviteSharedToast);
  };

  // ============================================================================
  // RETAILER AUTH GATE & LIVE BRIDGE HANDLERS
  // ============================================================================

  const mapUnlockError = useCallback(
    (code: string): string => {
      switch (code) {
        case 'not_found':
          return s.authErrNotFound;
        case 'invalid_pin':
          return s.authErrInvalidPin;
        case 'revoked':
          return s.authErrRevoked;
        case 'account_mismatch':
          return s.authErrAccountMismatch;
        default:
          return s.authErrInvalidFields;
      }
    },
    [
      s.authErrAccountMismatch,
      s.authErrInvalidFields,
      s.authErrInvalidPin,
      s.authErrNotFound,
      s.authErrRevoked,
    ]
  );

  const handleUnlockRetailerFeed = async (preferAccountAuth: boolean = false) => {
    setUnlockBusy(true);
    setErrorMsg('');
    setToastMsg('');
    try {
      const result = await verifyRetailerAndUnlockBridge({
        wholesalerCode: unlockCode,
        retailerPhone: unlockPhone,
        accessPin: unlockPin,
        authenticatedAccountEmail,
        authenticatedAccountUid,
        preferAccountAuth,
      });
      if (!result.ok) {
        setErrorMsg(mapUnlockError(result.errorCode));
        return;
      }
      setRetailerSession(result.session);
      setRetailerFeed(result.sheet);
      setRetailerSyncSource(result.syncSource);
      setUnlockPin('');
      showToast(s.feedRefreshedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLockRateBoard = async () => {
    stopAllVoiceActivity(VOICE_OWNER_ID);
    setSpeakingTarget(null);
    await lockRetailerSession();
    setRetailerSession(null);
    setRetailerFeed(null);
    setOrderQuantities({});
    showToast(s.lockedToast);
  };

  const handleRefreshRetailerFeed = async () => {
    if (!retailerSession) return;
    setRefreshingFeed(true);
    setErrorMsg('');
    try {
      const res = await refreshUnlockedRetailerFeed(retailerSession);
      if (!res.ok) {
        setRetailerSession(null);
        setRetailerFeed(null);
        setErrorMsg(mapUnlockError(res.errorCode));
        return;
      }
      setRetailerFeed(res.sheet);
      setRetailerSyncSource(res.syncSource);
      showToast(s.feedRefreshedToast);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshingFeed(false);
    }
  };

  const handleToggleSpeakWholesaleRates = () => {
    unlockWebAudio();
    if (speakingTarget === 'rates') {
      stopSpeaking(VOICE_OWNER_ID);
      setSpeakingTarget(null);
      return;
    }
    if (!retailerFeed) return;
    if (listeningRates) {
      stopVoiceListening(VOICE_OWNER_ID);
      setListeningRates(false);
      setVoiceInterimText('');
    }
    const targetLang = voiceLangRef.current;
    const rawSpeech = buildWholesaleRatesSpeechText(retailerFeed, targetLang);
    const formatted = formatTextForSpeech(rawSpeech, targetLang);
    setSpeakingTarget('rates');
    speakText(
      formatted,
      targetLang,
      () => {
        setSpeakingTarget((cur) => (cur === 'rates' ? null : cur));
      },
      VAANI_RATE_NORMAL,
      VOICE_OWNER_ID
    );
  };

  const selectedOrderItems = useMemo<WholesaleMorningOrderItem[]>(() => {
    if (!retailerFeed) return [];
    const list: WholesaleMorningOrderItem[] = [];
    for (const item of retailerFeed.items) {
      if (item.stockStatus === 'sold_out') continue;
      const rawQty = Number(orderQuantities[item.id] || 0);
      if (!Number.isFinite(rawQty) || rawQty <= 0) continue;
      const maxAvail = item.availableQty != null && item.availableQty > 0 ? item.availableQty : null;
      const cappedQty = maxAvail !== null ? Math.min(rawQty, maxAvail) : rawQty;
      const rates = computeEffectiveItemRates(item);
      list.push({
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        qty: Math.round(cappedQty * 100) / 100,
        wholesalePrice: rates.creditRate,
        spotCashPrice: rates.hasSpotDiscount ? rates.spotRate : null,
      });
    }
    return list;
  }, [retailerFeed, orderQuantities]);

  const morningOrderTotals = useMemo(() => {
    const creditTotal =
      Math.round(selectedOrderItems.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0) * 100) /
      100;
    const spotCashTotal =
      Math.round(
        selectedOrderItems.reduce((sum, it) => {
          const unitRate =
            it.spotCashPrice && it.spotCashPrice > 0 && it.spotCashPrice < it.wholesalePrice
              ? it.spotCashPrice
              : it.wholesalePrice;
          return sum + it.qty * unitRate;
        }, 0) * 100
      ) / 100;
    const instantPaySavings = Math.max(0, Math.round((creditTotal - spotCashTotal) * 100) / 100);
    const activeTotal = settlementTier === 'spot_cash' ? spotCashTotal : creditTotal;
    return { creditTotal, spotCashTotal, instantPaySavings, activeTotal };
  }, [selectedOrderItems, settlementTier]);

  const setBoundedRetailerQty = (item: WholesaleRateItem, nextRaw: number) => {
    if (item.stockStatus === 'sold_out') return;
    const maxAvail = item.availableQty != null && item.availableQty > 0 ? item.availableQty : null;
    let clamped = Math.max(0, Math.round(nextRaw * 100) / 100);
    if (maxAvail !== null && clamped > maxAvail) {
      clamped = maxAvail;
      showToast(
        s.stockQtyCappedWarn
          .replace('{max}', String(maxAvail))
          .replace('{unit}', s.unitLabels[item.unit])
      );
    }
    setOrderQuantities((prev) => ({
      ...prev,
      [item.id]: clamped > 0 ? String(clamped) : '',
    }));
  };

  const handleBuildMorningOrder = async (sendViaWhatsApp: boolean) => {
    if (!retailerSession || !retailerFeed) return;
    if (selectedOrderItems.length === 0) {
      setErrorMsg(s.orderEmptyErr);
      return;
    }
    setSavingDraft(true);
    setErrorMsg('');
    try {
      const savedDraft = await saveMorningOrderDraft({
        draft: {
          wholesalerCode: retailerFeed.wholesalerCode,
          wholesalerShopName: retailerFeed.wholesalerShopName,
          wholesalerPhone: retailerFeed.wholesalerPhone,
          retailerName: retailerSession.retailerName,
          retailerShopName: retailerSession.retailerShopName,
          retailerPhone: retailerSession.retailerPhone,
          items: selectedOrderItems,
          settlementTier,
        },
        workspaceId,
        db,
        ownerId,
      });
      setRecentDrafts((prev) => [savedDraft, ...prev].slice(0, 12));
      if (bundle && bundle.sheet.wholesalerCode === retailerFeed.wholesalerCode) {
        setIncomingOrders((prev) => [savedDraft, ...prev.filter((o) => o.id !== savedDraft.id)]);
      }

      if (sendViaWhatsApp) {
        const waText = buildMorningOrderWhatsAppText({
          wholesalerShopName: retailerFeed.wholesalerShopName,
          wholesalerCode: retailerFeed.wholesalerCode,
          retailerName: retailerSession.retailerName,
          retailerShopName: retailerSession.retailerShopName,
          retailerPhone: retailerSession.retailerPhone,
          items: selectedOrderItems,
          settlementTier,
          lang: voiceLangRef.current,
        });
        await openWhatsAppMessage(
          retailerFeed.wholesalerPhone,
          s.waOrderHeading,
          waText,
          s.orderWaSentToast
        );
      } else {
        showToast(s.orderDraftSavedToast);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingDraft(false);
    }
  };

  const activeRetailersCount = useMemo(
    () => (bundle?.allowlist || []).filter((r) => r.active).length,
    [bundle?.allowlist]
  );

  const renderDeltaBadge = (item: WholesaleRateItem) => {
    const delta = computeRateDelta(item);
    if (delta.direction === 'up') {
      return (
        <View style={[styles.deltaBadge, styles.deltaUp]}>
          <Text style={styles.deltaUpText}>{delta.badgeText}</Text>
        </View>
      );
    }
    if (delta.direction === 'down') {
      return (
        <View style={[styles.deltaBadge, styles.deltaDown]}>
          <Text style={styles.deltaDownText}>{delta.badgeText}</Text>
        </View>
      );
    }
    if (delta.direction === 'same') {
      return (
        <View style={[styles.deltaBadge, styles.deltaSame]}>
          <Text style={styles.deltaSameText}>{s.deltaSameLabel}</Text>
        </View>
      );
    }
    return (
      <View style={[styles.deltaBadge, styles.deltaNew]}>
        <Text style={styles.deltaNewText}>{s.deltaNewLabel}</Text>
      </View>
    );
  };

  const renderStockBadge = (item: WholesaleRateItem, interactive?: boolean) => {
    const status = item.stockStatus;
    const isSoldOut = status === 'sold_out';
    const isLow = status === 'low_stock';
    const baseLabel = s.stockStatusLabels[status];
    const qtySuffix =
      !isSoldOut && item.availableQty != null && item.availableQty > 0
        ? ` — ${s.stockLeftLine
            .replace('{qty}', String(item.availableQty))
            .replace('{unit}', s.unitLabels[item.unit])}`
        : '';

    const content = (
      <View
        style={[
          styles.stockBadge,
          isSoldOut
            ? styles.stockBadgeSoldOut
            : isLow
              ? styles.stockBadgeLow
              : styles.stockBadgeIn,
        ]}
      >
        <Ionicons
          name={
            isSoldOut
              ? 'close-circle-outline'
              : isLow
                ? 'alert-circle-outline'
                : 'checkmark-circle-outline'
          }
          size={12}
          color={isSoldOut ? DANGER : isLow ? AMBER_TEXT : '#15803D'}
        />
        <Text
          style={[
            styles.stockBadgeText,
            isSoldOut
              ? styles.stockBadgeTextSoldOut
              : isLow
                ? styles.stockBadgeTextLow
                : styles.stockBadgeTextIn,
          ]}
          numberOfLines={1}
        >
          {baseLabel}
          {qtySuffix}
        </Text>
      </View>
    );

    if (interactive) {
      return (
        <TouchableOpacity
          onPress={() => void handleCycleStockStatus(item)}
          accessibilityRole="button"
          accessibilityLabel={`${baseLabel} ${s.stockCycleHint}`}
        >
          {content}
        </TouchableOpacity>
      );
    }
    return content;
  };

  return (
    <View style={styles.root}>
      {/* B2B Customer Isolation Banner */}
      <View style={styles.isolationStrip}>
        <Ionicons name="shield-checkmark-outline" size={15} color={B2B_BLUE} />
        <Text style={styles.isolationText}>{s.b2bIsolationNote}</Text>
      </View>

      {/* Role Mode Switcher (360px-safe via PortableHorizontalBar) */}
      <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.modeBarContent}>
        <TouchableOpacity
          onPress={() => handleSwitchMode('wholesaler')}
          style={[styles.modeChip, mode === 'wholesaler' && styles.modeChipActiveGreen]}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'wholesaler' }}
        >
          <Ionicons
            name="megaphone-outline"
            size={14}
            color={mode === 'wholesaler' ? '#FFFFFF' : GREEN}
          />
          <Text
            style={[styles.modeChipText, mode === 'wholesaler' && styles.modeChipTextActive]}
            numberOfLines={1}
          >
            {s.modeWholesalerShort}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => handleSwitchMode('retailer')}
          style={[styles.modeChip, mode === 'retailer' && styles.modeChipActiveBlue]}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'retailer' }}
        >
          <Ionicons
            name="lock-closed-outline"
            size={14}
            color={mode === 'retailer' ? '#FFFFFF' : B2B_BLUE}
          />
          <Text
            style={[
              styles.modeChipText,
              { color: B2B_BLUE },
              mode === 'retailer' && styles.modeChipTextActive,
            ]}
            numberOfLines={1}
          >
            {s.modeRetailerShort}
          </Text>
        </TouchableOpacity>
      </PortableHorizontalBar>

      {/* Toast / Error Feedback */}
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

      {loadingBundle && !bundle ? (
        <View style={styles.loadingCard}>
          <ActivityIndicator size="small" color={GREEN} />
        </View>
      ) : mode === 'wholesaler' ? (
        /* ================================================================
           WHOLESALER MODE: PUBLISHER + 4 B2B SELLER SUITE MODULES
           ================================================================ */
        <>
          {/* Wholesaler Identity, Code & Pass Manager Launcher */}
          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="business-outline" size={16} color={GREEN} />
              <Text style={styles.cardTitle} numberOfLines={2}>
                {s.publisherHeading}
              </Text>
            </View>
            <Text style={styles.cardSub}>{s.publisherSubtitle}</Text>

            {bundle && (
              <>
                <View style={styles.codeRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.codeLabel}>{s.wholesalerCodeLabel}</Text>
                    <Text style={styles.codeValue} selectable>
                      {bundle.sheet.wholesalerCode}
                    </Text>
                    <Text style={styles.updatedMeta}>
                      {s.lastUpdatedPrefix}:{' '}
                      {formatUpdatedClock(bundle.sheet.updatedAtIso, locale, s.neverUpdated)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void handleCopyText(bundle.sheet.wholesalerCode)}
                    style={styles.copyCodeBtn}
                    accessibilityRole="button"
                  >
                    <Ionicons name="copy-outline" size={14} color={GREEN} />
                    <Text style={styles.copyCodeBtnText}>{s.copyCodeBtn}</Text>
                  </TouchableOpacity>
                </View>

                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.actionBarRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setErrorMsg('');
                      setPassManagerVisible(true);
                    }}
                    style={styles.primaryPillBtn}
                    accessibilityRole="button"
                  >
                    <Ionicons name="people-outline" size={14} color="#FFFFFF" />
                    <Text style={styles.primaryPillBtnText}>{s.manageRetailersBtn}</Text>
                    <View style={styles.pillCountBadge}>
                      <Text style={styles.pillCountBadgeText}>
                        {s.activeRetailersBadge.replace('{count}', String(activeRetailersCount))}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <View
                    style={[
                      styles.syncBadge,
                      bundle.syncSource === 'cloud' && styles.syncBadgeCloud,
                    ]}
                  >
                    <Ionicons
                      name={
                        bundle.syncSource === 'cloud'
                          ? 'cloud-done-outline'
                          : 'phone-portrait-outline'
                      }
                      size={13}
                      color={bundle.syncSource === 'cloud' ? B2B_BLUE : GREEN}
                    />
                    <Text
                      style={[
                        styles.syncBadgeText,
                        bundle.syncSource === 'cloud' && { color: B2B_BLUE },
                      ]}
                    >
                      {bundle.syncSource === 'cloud' ? s.syncStatusCloud : s.syncStatusLocal}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => void handleSyncNow()}
                    disabled={syncing}
                    style={styles.outlineChipBtn}
                    accessibilityRole="button"
                  >
                    {syncing ? (
                      <ActivityIndicator size="small" color={GREEN} />
                    ) : (
                      <>
                        <Ionicons name="sync-outline" size={13} color={GREEN} />
                        <Text style={styles.outlineChipBtnText}>{s.syncNowBtn}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </PortableHorizontalBar>

                {/* Wholesaler Order WhatsApp Phone */}
                <View style={styles.inlinePhoneRow}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    value={shopPhoneInput}
                    onChangeText={setShopPhoneInput}
                    placeholder={s.shopPhonePlaceholder}
                    placeholderTextColor={MUTED}
                    keyboardType="phone-pad"
                    accessibilityLabel={s.shopPhoneLabel}
                  />
                  <TouchableOpacity
                    onPress={() => void handleSaveShopPhone()}
                    disabled={savingMeta}
                    style={styles.smallSaveBtn}
                    accessibilityRole="button"
                  >
                    {savingMeta ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.smallSaveBtnText}>{s.saveShopMetaBtn}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          {/* COLLAPSIBLE DRAWER 1: Voice Rate & Stock Update (7-Language STT) */}
          <View style={styles.card}>
            <TouchableOpacity
              onPress={() => setVoiceDrawerOpen((v) => !v)}
              style={styles.accordionHeader}
              accessibilityRole="button"
            >
              <Ionicons name="mic-outline" size={16} color={GREEN} />
              <Text style={styles.accordionTitle} numberOfLines={1}>
                {s.voiceUpdateTitle}
              </Text>
              <View style={styles.localeTag}>
                <Text style={styles.localeTagText}>{activeSttLocale}</Text>
              </View>
              <Ionicons
                name={voiceDrawerOpen ? 'chevron-up' : 'chevron-down'}
                size={17}
                color={MUTED}
              />
            </TouchableOpacity>

            {voiceDrawerOpen && (
              <View style={styles.accordionBody}>
                <Text style={styles.cardSub}>{s.voiceUpdateHint}</Text>

                <VoiceLanguageBar
                  selectedLang={voiceLang}
                  onSelectLang={handleSelectVoiceLang}
                  compact
                  wrapOnDesktop
                />

                <TextInput
                  style={styles.input}
                  value={voiceInputText}
                  onChangeText={setVoiceInputText}
                  placeholder={s.voicePlaceholder}
                  placeholderTextColor={MUTED}
                  multiline
                />

                {listeningRates && (
                  <View style={styles.listeningStrip}>
                    <MaterialIcons name="graphic-eq" size={16} color={DANGER} />
                    <Text style={styles.listeningText} numberOfLines={2}>
                      {voiceInterimText || s.voiceListeningLabel}
                    </Text>
                  </View>
                )}

                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.actionBarRow}>
                  <TouchableOpacity
                    onPress={() => void handleToggleVoiceRateUpdate()}
                    style={[
                      styles.voiceActionBtn,
                      listeningRates && styles.voiceActionBtnListening,
                    ]}
                    accessibilityRole="button"
                  >
                    <MaterialIcons
                      name={listeningRates ? 'stop-circle' : 'mic'}
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text style={styles.voiceActionBtnText}>
                      {listeningRates ? s.voiceStopBtn : s.voiceStartBtn}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => void applySpokenRateTranscript(voiceInputText)}
                    style={styles.outlineChipBtn}
                    accessibilityRole="button"
                  >
                    <Ionicons name="checkmark-done-outline" size={14} color={GREEN} />
                    <Text style={styles.outlineChipBtnText}>{s.voiceApplyBtn}</Text>
                  </TouchableOpacity>
                </PortableHorizontalBar>
              </View>
            )}
          </View>

          {/* COLLAPSIBLE DRAWER 2: Fast Daily Rate, Spot Cash & Stock Editor */}
          <View style={styles.card}>
            <TouchableOpacity
              onPress={() => setEditorDrawerOpen((v) => !v)}
              style={styles.accordionHeader}
              accessibilityRole="button"
            >
              <Ionicons name="create-outline" size={16} color={GREEN} />
              <Text style={styles.accordionTitle} numberOfLines={1}>
                {editingItemId ? s.editRateHeading : s.addRateHeading}
              </Text>
              <Ionicons
                name={editorDrawerOpen ? 'chevron-up' : 'chevron-down'}
                size={17}
                color={MUTED}
              />
            </TouchableOpacity>

            {editorDrawerOpen && (
              <View style={styles.accordionBody}>
                <View style={styles.twoInputRow}>
                  <View style={{ flex: 1.4, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.itemNameLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={itemName}
                      onChangeText={setItemName}
                      placeholder={s.itemNamePlaceholder}
                      placeholderTextColor={MUTED}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.priceLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={itemPrice}
                      onChangeText={setItemPrice}
                      placeholder={s.pricePlaceholder}
                      placeholderTextColor={MUTED}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>

                {/* Feature 2: Optional Spot Cash / UPI Rate + Quick Discount Pills */}
                <Text style={styles.fieldLabel}>{s.spotCashRateLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={itemSpotPrice}
                  onChangeText={setItemSpotPrice}
                  placeholder={s.spotCashPlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />
                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
                  <Text style={styles.miniHintLabel}>{s.spotQuickDiscountLabel}:</Text>
                  <TouchableOpacity
                    onPress={() => applyQuickSpotDiscount({ kind: 'fixed', amount: 1 })}
                    style={styles.unitChip}
                    accessibilityRole="button"
                  >
                    <Text style={styles.unitChipText}>-₹1</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => applyQuickSpotDiscount({ kind: 'fixed', amount: 2 })}
                    style={styles.unitChip}
                    accessibilityRole="button"
                  >
                    <Text style={styles.unitChipText}>-₹2</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => applyQuickSpotDiscount({ kind: 'percent', percent: 5 })}
                    style={styles.unitChip}
                    accessibilityRole="button"
                  >
                    <Text style={styles.unitChipText}>-5%</Text>
                  </TouchableOpacity>
                  {!!itemSpotPrice && (
                    <TouchableOpacity
                      onPress={() => setItemSpotPrice('')}
                      style={styles.unitChip}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.unitChipText, { color: DANGER }]}>{s.spotClearBtn}</Text>
                    </TouchableOpacity>
                  )}
                </PortableHorizontalBar>

                {/* Unit Picker */}
                <Text style={styles.fieldLabel}>{s.unitLabel}</Text>
                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
                  {WHOLESALE_RATE_UNITS.map((unit) => {
                    const active = itemUnit === unit;
                    return (
                      <TouchableOpacity
                        key={unit}
                        onPress={() => setItemUnit(unit)}
                        style={[styles.unitChip, active && styles.unitChipActive]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                          {s.unitLabels[unit]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </PortableHorizontalBar>

                {/* Feature 1: Live Stock Status + Optional Remaining Qty */}
                <View style={styles.twoInputRow}>
                  <View style={{ flex: 1.5, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.stockCycleHint}</Text>
                    <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
                      {WHOLESALE_STOCK_STATUSES.map((st) => {
                        const active = itemStockStatus === st;
                        return (
                          <TouchableOpacity
                            key={st}
                            onPress={() => setItemStockStatus(st)}
                            style={[
                              styles.unitChip,
                              active &&
                                (st === 'sold_out'
                                  ? styles.unitChipSoldOut
                                  : st === 'low_stock'
                                    ? styles.unitChipLow
                                    : styles.unitChipActive),
                            ]}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: active }}
                          >
                            <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                              {s.stockStatusLabels[st]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </PortableHorizontalBar>
                  </View>
                  <View style={{ flex: 0.9, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.stockQtyLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={itemAvailQty}
                      onChangeText={(txt) => setItemAvailQty(txt.replace(/[^0-9.]/g, ''))}
                      placeholder={s.stockQtyPlaceholder}
                      placeholderTextColor={MUTED}
                      keyboardType="decimal-pad"
                      editable={itemStockStatus !== 'sold_out'}
                    />
                  </View>
                </View>

                <View style={styles.editorBtnRow}>
                  <TouchableOpacity
                    onPress={() => void handleSaveRateItem()}
                    disabled={savingRate}
                    style={[styles.primarySubmitBtn, { flex: 1 }]}
                    accessibilityRole="button"
                  >
                    {savingRate ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="cloud-upload-outline" size={15} color="#FFFFFF" />
                        <Text style={styles.primarySubmitBtnText}>
                          {editingItemId ? s.updateRateBtn : s.saveRateBtn}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {editingItemId && (
                    <TouchableOpacity
                      onPress={resetRateEditor}
                      style={styles.cancelSmallBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.cancelSmallBtnText}>{s.cancelEditBtn}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </View>

          {/* COLLAPSIBLE DRAWER 3 (FEATURE 3): Morning Order Consolidation & Loader Packing Tally */}
          <View style={styles.card}>
            <TouchableOpacity
              onPress={() => setConsolidationOpen((v) => !v)}
              style={styles.accordionHeader}
              accessibilityRole="button"
            >
              <Ionicons name="cube-outline" size={16} color={B2B_BLUE} />
              <Text style={styles.accordionTitle} numberOfLines={1}>
                {s.consolidationDrawerTitle}
              </Text>
              <View style={styles.summaryBadgeBlue}>
                <Text style={styles.summaryBadgeBlueText} numberOfLines={1}>
                  {s.consolidationSummaryBadge
                    .replace('{orders}', String(consolidationSummary.totalOrders))
                    .replace('{items}', String(consolidationSummary.rows.length))}
                </Text>
              </View>
              <Ionicons
                name={consolidationOpen ? 'chevron-up' : 'chevron-down'}
                size={17}
                color={MUTED}
              />
            </TouchableOpacity>

            {consolidationOpen && (
              <View style={styles.accordionBody}>
                {/* 4 Compact KPI Metrics */}
                <View style={styles.tallyKpiRow}>
                  <View style={styles.tallyKpiBox}>
                    <Text style={styles.tallyKpiLabel}>{s.tallyOrdersLabel}</Text>
                    <Text style={styles.tallyKpiVal}>{consolidationSummary.totalOrders}</Text>
                  </View>
                  <View style={styles.tallyKpiBox}>
                    <Text style={styles.tallyKpiLabel}>{s.tallyUnitsLabel}</Text>
                    <Text style={styles.tallyKpiVal}>{consolidationSummary.totalUnits}</Text>
                  </View>
                  <View style={styles.tallyKpiBox}>
                    <Text style={styles.tallyKpiLabel}>{s.tallySpotLabel}</Text>
                    <Text style={[styles.tallyKpiVal, { color: GREEN }]}>
                      {formatINR(consolidationSummary.totalSpotValue)}
                    </Text>
                  </View>
                  <View style={styles.tallyKpiBox}>
                    <Text style={styles.tallyKpiLabel}>{s.tallyCreditLabel}</Text>
                    <Text style={[styles.tallyKpiVal, { color: B2B_BLUE }]}>
                      {formatINR(consolidationSummary.totalCreditValue)}
                    </Text>
                  </View>
                </View>

                <VoiceLanguageBar
                  selectedLang={voiceLang}
                  onSelectLang={handleSelectVoiceLang}
                  compact
                  wrapOnDesktop
                />

                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.actionBarRow}>
                  <TouchableOpacity
                    onPress={handleToggleSpeakPackingList}
                    style={[
                      styles.speakRatesBtn,
                      speakingTarget === 'packing' && styles.speakRatesBtnActive,
                    ]}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name={speakingTarget === 'packing' ? 'stop-circle-outline' : 'volume-high-outline'}
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.speakRatesBtnText}>
                      {speakingTarget === 'packing'
                        ? s.stopPackingSpeechBtn
                        : s.speakPackingListBtn}
                    </Text>
                    <Text style={styles.ttsLocaleMini}>{activeTtsLocale}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setShowLogOrderForm((v) => !v)}
                    style={styles.outlineChipBtn}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add-circle-outline" size={14} color={GREEN} />
                    <Text style={styles.outlineChipBtnText}>{s.logIncomingOrderBtn}</Text>
                  </TouchableOpacity>

                  {packedKeys.length > 0 && (
                    <TouchableOpacity
                      onPress={() => void handleResetPackedRows()}
                      style={styles.outlineChipBtn}
                      accessibilityRole="button"
                    >
                      <Ionicons name="refresh-outline" size={13} color={MUTED} />
                      <Text style={[styles.outlineChipBtnText, { color: MUTED }]}>
                        {s.resetPackedBtn}
                      </Text>
                    </TouchableOpacity>
                  )}
                </PortableHorizontalBar>

                {showLogOrderForm && (
                  <View style={styles.inlineLogBox}>
                    <Text style={styles.fieldLabel}>{s.logOrderRetailerLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={logRetailerName}
                      onChangeText={setLogRetailerName}
                      placeholder={s.logOrderRetailerPlaceholder}
                      placeholderTextColor={MUTED}
                    />
                    <Text style={styles.fieldLabel}>{s.logOrderItemsLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={logItemsText}
                      onChangeText={setLogItemsText}
                      placeholder={s.logOrderItemsPlaceholder}
                      placeholderTextColor={MUTED}
                    />
                    <TouchableOpacity
                      onPress={() => void handleSaveManualIncomingOrder()}
                      disabled={savingLoggedOrder}
                      style={styles.primarySubmitBtn}
                      accessibilityRole="button"
                    >
                      {savingLoggedOrder ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="checkmark-outline" size={15} color="#FFFFFF" />
                          <Text style={styles.primarySubmitBtnText}>{s.logOrderSaveBtn}</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}

                {consolidationSummary.rows.length === 0 ? (
                  <Text style={styles.emptySub}>{s.consolidationEmpty}</Text>
                ) : (
                  consolidationSummary.rows.map((row) => {
                    const isPacked = packedKeys.includes(row.key);
                    return (
                      <TouchableOpacity
                        key={row.key}
                        onPress={() => void handleTogglePackedRow(row.key)}
                        style={[styles.packingRow, isPacked && styles.packingRowDone]}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isPacked }}
                      >
                        <Ionicons
                          name={isPacked ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={isPacked ? GREEN : MUTED}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.packingItemTitle, isPacked && styles.strikeText]}
                            numberOfLines={1}
                          >
                            {row.totalQty} {s.unitLabels[row.unit]} {row.name}
                          </Text>
                          <Text style={styles.packingItemSub} numberOfLines={1}>
                            {row.orderCount} {s.tallyOrdersLabel} · {s.spotCashShort}:{' '}
                            {formatINR(row.spotValue)} · {s.creditRateShort}:{' '}
                            {formatINR(row.creditValue)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.packStatusPill,
                            isPacked ? styles.packStatusPillDone : styles.packStatusPillPending,
                          ]}
                        >
                          <Text
                            style={[
                              styles.packStatusText,
                              isPacked ? styles.packStatusTextDone : styles.packStatusTextPending,
                            ]}
                          >
                            {isPacked ? s.packedBadge : s.pendingPackBadge}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}
          </View>

          {/* COLLAPSIBLE DRAWER 4 (FEATURE 4): Afternoon Perishable Flash Clearance Drop */}
          <View
            style={[
              styles.card,
              activeClearanceItems.length > 0 && styles.flashClearanceCardActive,
            ]}
          >
            <TouchableOpacity
              onPress={() => setClearanceOpen((v) => !v)}
              style={styles.accordionHeader}
              accessibilityRole="button"
            >
              <Ionicons name="flash-outline" size={16} color={FLASH_ORANGE} />
              <Text style={styles.accordionTitle} numberOfLines={1}>
                {s.clearanceDrawerTitle}
              </Text>
              <View
                style={[
                  styles.summaryBadgeNeutral,
                  activeClearanceItems.length > 0 && styles.summaryBadgeFlash,
                ]}
              >
                <Text
                  style={[
                    styles.summaryBadgeNeutralText,
                    activeClearanceItems.length > 0 && styles.summaryBadgeFlashText,
                  ]}
                  numberOfLines={1}
                >
                  {activeClearanceItems.length > 0
                    ? s.clearanceActiveBadge.replace('{count}', String(activeClearanceItems.length))
                    : s.clearanceInactiveBadge}
                </Text>
              </View>
              <Ionicons
                name={clearanceOpen ? 'chevron-up' : 'chevron-down'}
                size={17}
                color={MUTED}
              />
            </TouchableOpacity>

            {clearanceOpen && (
              <View style={styles.accordionBody}>
                <View style={styles.privacyBanner}>
                  <Ionicons name="lock-closed-outline" size={14} color={AMBER_TEXT} />
                  <Text style={styles.privacyBannerText}>{s.clearancePrivacyNote}</Text>
                </View>

                <View style={styles.orderHeaderRow}>
                  <Text style={styles.fieldLabel}>{s.clearanceSelectItemsLabel}</Text>
                  <TouchableOpacity
                    onPress={handleSelectAllAvailableForClearance}
                    style={styles.clearSmallBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.clearSmallBtnText}>{s.clearanceSelectAllBtn}</Text>
                  </TouchableOpacity>
                </View>

                {bundle && bundle.sheet.items.length > 0 ? (
                  <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
                    {bundle.sheet.items
                      .filter((it) => it.stockStatus !== 'sold_out')
                      .map((it) => {
                        const selected = clearanceSelectedIds.includes(it.id);
                        return (
                          <TouchableOpacity
                            key={it.id}
                            onPress={() => toggleClearanceItemSelection(it.id)}
                            style={[
                              styles.unitChip,
                              selected && styles.unitChipFlashSelected,
                            ]}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                          >
                            <Text
                              style={[
                                styles.unitChipText,
                                selected && styles.unitChipTextActive,
                              ]}
                            >
                              {it.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </PortableHorizontalBar>
                ) : (
                  <Text style={styles.emptySub}>{s.noRatesYetTitle}</Text>
                )}

                <Text style={styles.fieldLabel}>{s.clearanceMarkdownLabel}</Text>
                <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
                  {CLEARANCE_PRESETS.map((preset) => {
                    const active = !clearanceCustomRupees.trim() && clearancePresetKey === preset.key;
                    return (
                      <TouchableOpacity
                        key={preset.key}
                        onPress={() => {
                          setClearanceCustomRupees('');
                          setClearancePresetKey(preset.key);
                        }}
                        style={[styles.unitChip, active && styles.unitChipFlashSelected]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </PortableHorizontalBar>

                <TextInput
                  style={styles.input}
                  value={clearanceCustomRupees}
                  onChangeText={(txt) => setClearanceCustomRupees(txt.replace(/[^0-9.]/g, ''))}
                  placeholder={s.clearanceCustomPlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="decimal-pad"
                />

                <TouchableOpacity
                  onPress={() => void handleActivateFlashClearance()}
                  disabled={applyingClearance}
                  style={styles.flashActivateBtn}
                  accessibilityRole="button"
                >
                  {applyingClearance ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="flash" size={15} color="#FFFFFF" />
                      <Text style={styles.primarySubmitBtnText}>{s.activateClearanceBtn}</Text>
                    </>
                  )}
                </TouchableOpacity>

                {activeClearanceItems.length > 0 && (
                  <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.actionBarRow}>
                    <TouchableOpacity
                      onPress={() => void handleBroadcastFlashClearance()}
                      style={styles.waChipBtn}
                      accessibilityRole="button"
                    >
                      <Ionicons name="logo-whatsapp" size={14} color="#FFFFFF" />
                      <Text style={styles.waChipBtnText}>{s.broadcastClearanceWaBtn}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void handleEndFlashClearance()}
                      disabled={applyingClearance}
                      style={styles.dangerOutlineBtn}
                      accessibilityRole="button"
                    >
                      <Ionicons name="refresh-circle-outline" size={14} color={DANGER} />
                      <Text style={styles.dangerOutlineBtnText}>{s.endClearanceBtn}</Text>
                    </TouchableOpacity>
                  </PortableHorizontalBar>
                )}
              </View>
            )}
          </View>

          {/* Published Wholesale Rate Sheet List */}
          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="pricetags-outline" size={16} color={GREEN} />
              <Text style={styles.cardTitle}>
                {s.publishedRatesHeading} ({bundle?.sheet.items.length ?? 0})
              </Text>
            </View>

            {!bundle || bundle.sheet.items.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="receipt-outline" size={22} color={MUTED} />
                <Text style={styles.emptyTitle}>{s.noRatesYetTitle}</Text>
                <Text style={styles.emptySub}>{s.noRatesYetSubtitle}</Text>
              </View>
            ) : (
              bundle.sheet.items.map((item) => {
                const rates = computeEffectiveItemRates(item);
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.rateItemCard,
                      rates.isFlashClearance && styles.rateItemCardFlash,
                      item.stockStatus === 'sold_out' && styles.rateItemCardSoldOut,
                    ]}
                  >
                    {rates.isFlashClearance && (
                      <View style={styles.flashTagRow}>
                        <View style={styles.flashBadgePill}>
                          <Ionicons name="flash" size={11} color="#FFFFFF" />
                          <Text style={styles.flashBadgePillText}>{s.flashClearanceBadge}</Text>
                        </View>
                        <Text style={styles.flashTimeText}>
                          {s.flashClearanceLiveSince.replace(
                            '{time}',
                            formatUpdatedClock(item.flashClearanceActivatedAtIso, locale, '')
                          )}
                        </Text>
                      </View>
                    )}

                    <View style={styles.rateTopRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rateItemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.rateItemMeta}>
                          {formatINR(rates.creditRate)} / {s.unitLabels[item.unit]}
                          {item.previousWholesalePrice != null
                            ? ` · ${s.yesterdayLabel}: ${formatINR(item.previousWholesalePrice)}`
                            : ''}
                        </Text>
                        <Text style={styles.rateItemTimestamp}>
                          {s.lastUpdatedPrefix}:{' '}
                          {formatUpdatedClock(item.updatedAtIso, locale, s.neverUpdated)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <View style={styles.priceStackRow}>
                          {rates.isFlashClearance && rates.originalCreditRate > rates.creditRate && (
                            <Text style={styles.struckPriceText}>
                              {formatINR(rates.originalCreditRate)}
                            </Text>
                          )}
                          <Text
                            style={[
                              styles.rateBigPrice,
                              rates.isFlashClearance && { color: FLASH_ORANGE },
                            ]}
                          >
                            {formatINR(rates.creditRate)}
                          </Text>
                        </View>
                        {renderDeltaBadge(item)}
                      </View>
                    </View>

                    {/* Feature 2: Spot Cash vs Credit Tier Strip */}
                    {rates.hasSpotDiscount && (
                      <View style={styles.tierPriceStrip}>
                        <View style={styles.spotTierBox}>
                          <Text style={styles.tierLabelSpot}>{s.spotCashShort}</Text>
                          <Text style={styles.tierValSpot}>{formatINR(rates.spotRate)}</Text>
                        </View>
                        <View style={styles.creditTierBox}>
                          <Text style={styles.tierLabelCredit}>{s.creditRateShort}</Text>
                          <Text style={styles.tierValCredit}>{formatINR(rates.creditRate)}</Text>
                        </View>
                      </View>
                    )}

                    {/* Feature 1: 1-Tap Stock Status Pill + Remaining Qty Counter */}
                    <View style={styles.stockControlRow}>
                      {renderStockBadge(item, true)}
                      <View style={styles.miniQtyStepper}>
                        <TouchableOpacity
                          onPress={() => void handleNudgeAvailableQty(item, -1)}
                          style={styles.miniStepBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons name="remove" size={12} color={INK} />
                        </TouchableOpacity>
                        <Text style={styles.miniQtyVal}>
                          {item.availableQty != null ? `${item.availableQty} ${s.unitLabels[item.unit]}` : '∞'}
                        </Text>
                        <TouchableOpacity
                          onPress={() => void handleNudgeAvailableQty(item, 1)}
                          style={styles.miniStepBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons name="add" size={12} color={INK} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.itemActionsRow}>
                      <TouchableOpacity
                        onPress={() => void handleQuickNudgePrice(item, -1)}
                        style={styles.nudgeBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="remove-outline" size={13} color={INK} />
                        <Text style={styles.nudgeBtnText}>₹1</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => void handleQuickNudgePrice(item, 1)}
                        style={styles.nudgeBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="add-outline" size={13} color={INK} />
                        <Text style={styles.nudgeBtnText}>₹1</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setEditingItemId(item.id);
                          setItemName(item.name);
                          setItemPrice(String(rates.originalCreditRate));
                          setItemSpotPrice(
                            item.spotCashPrice && item.spotCashPrice > 0
                              ? String(item.spotCashPrice)
                              : ''
                          );
                          setItemUnit(item.unit);
                          setItemStockStatus(item.stockStatus);
                          setItemAvailQty(
                            item.availableQty != null ? String(item.availableQty) : ''
                          );
                          setEditorDrawerOpen(true);
                        }}
                        style={styles.outlineChipBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="pencil-outline" size={13} color={GREEN} />
                        <Text style={styles.outlineChipBtnText}>
                          {s.editRateHeading.split(' ')[0]}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => void handleDeleteRateItem(item.id)}
                        style={styles.dangerChipBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="trash-outline" size={13} color={DANGER} />
                      </TouchableOpacity>
                    </PortableHorizontalBar>
                  </View>
                );
              })
            )}
          </View>
        </>
      ) : !retailerSession || !retailerFeed ? (
        /* ================================================================
           RETAILER MODE (LOCKED): AUTHORIZED RETAILERS ONLY PIN GATE
           ================================================================ */
        <View style={styles.lockCard}>
          <View style={styles.lockIconCircle}>
            <Ionicons name="shield-checkmark" size={26} color={B2B_BLUE} />
          </View>
          <View style={styles.lockBadgePill}>
            <Ionicons name="lock-closed" size={11} color={B2B_BLUE} />
            <Text style={styles.lockBadgeText}>{s.lockCardBadge}</Text>
          </View>
          <Text style={styles.lockTitle}>{s.lockCardTitle}</Text>
          <Text style={styles.lockSubtitle}>{s.lockCardSubtitle}</Text>

          <View style={styles.lockForm}>
            <Text style={styles.fieldLabel}>{s.enterCodeLabel}</Text>
            <TextInput
              style={styles.input}
              value={unlockCode}
              onChangeText={(txt) => setUnlockCode(normalizeWholesalerCode(txt))}
              placeholder={s.enterCodePlaceholder}
              placeholderTextColor={MUTED}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>{s.enterPhoneLabel}</Text>
            <TextInput
              style={styles.input}
              value={unlockPhone}
              onChangeText={setUnlockPhone}
              placeholder={s.enterPhonePlaceholder}
              placeholderTextColor={MUTED}
              keyboardType="phone-pad"
            />

            <Text style={styles.fieldLabel}>{s.enterPinLabel}</Text>
            <TextInput
              style={styles.input}
              value={unlockPin}
              onChangeText={(txt) => setUnlockPin(txt.replace(/\D+/g, '').slice(0, 4))}
              placeholder={s.enterPinPlaceholder}
              placeholderTextColor={MUTED}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
            />

            <TouchableOpacity
              onPress={() => void handleUnlockRetailerFeed(false)}
              disabled={unlockBusy}
              style={styles.unlockPrimaryBtn}
              accessibilityRole="button"
            >
              {unlockBusy ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.unlockPrimaryBtnText}>{s.unlockCheckingLabel}</Text>
                </>
              ) : (
                <>
                  <Ionicons name="lock-open-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.unlockPrimaryBtnText}>{s.unlockFeedBtn}</Text>
                </>
              )}
            </TouchableOpacity>

            {(authenticatedAccountEmail || authenticatedAccountUid) && (
              <TouchableOpacity
                onPress={() => void handleUnlockRetailerFeed(true)}
                disabled={unlockBusy}
                style={styles.unlockSecondaryBtn}
                accessibilityRole="button"
              >
                <Ionicons name="person-circle-outline" size={16} color={B2B_BLUE} />
                <Text style={styles.unlockSecondaryBtnText}>{s.unlockWithAccountBtn}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        /* ================================================================
           RETAILER MODE (AUTHENTICATED): LIVE FEED, STOCK, SPOT TIERS & CLEARANCE
           ================================================================ */
        <>
          {/* Authenticated Session Header + Instant Lock Rate Board Button */}
          <View style={styles.sessionBanner}>
            <View style={styles.sessionTopRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.verifiedTagRow}>
                  <Ionicons name="shield-checkmark" size={13} color={GREEN} />
                  <Text style={styles.verifiedTagText}>{s.verifiedSessionBadge}</Text>
                </View>
                <Text style={styles.sessionWholesalerName} numberOfLines={1}>
                  {retailerFeed.wholesalerShopName}
                </Text>
                <Text style={styles.sessionMeta} numberOfLines={2}>
                  {retailerFeed.wholesalerCode} · {retailerSession.retailerShopName} (
                  {retailerSession.retailerName})
                </Text>
                <Text style={styles.updatedMeta}>
                  {s.lastUpdatedPrefix}:{' '}
                  {formatUpdatedClock(retailerFeed.updatedAtIso, locale, s.neverUpdated)} ·{' '}
                  {retailerSyncSource === 'cloud' ? s.syncStatusCloud : s.syncStatusLocal}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => void handleLockRateBoard()}
                style={styles.lockNowBtn}
                accessibilityRole="button"
              >
                <Ionicons name="lock-closed" size={14} color={DANGER} />
                <Text style={styles.lockNowBtnText}>{s.lockRateBoardBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* 7-Language Selector + Speak Today's Wholesale Rates (voiceService.ts TTS) */}
            <VoiceLanguageBar
              selectedLang={voiceLang}
              onSelectLang={handleSelectVoiceLang}
              compact
              wrapOnDesktop
              style={{ marginTop: 8 }}
            />

            <PortableHorizontalBar
              wrapOnDesktop
              contentContainerStyle={[styles.actionBarRow, { marginTop: 8 }]}
            >
              <TouchableOpacity
                onPress={handleToggleSpeakWholesaleRates}
                style={[
                  styles.speakRatesBtn,
                  speakingTarget === 'rates' && styles.speakRatesBtnActive,
                ]}
                accessibilityRole="button"
              >
                <Ionicons
                  name={speakingTarget === 'rates' ? 'stop-circle-outline' : 'volume-high-outline'}
                  size={15}
                  color="#FFFFFF"
                />
                <Text style={styles.speakRatesBtnText}>
                  {speakingTarget === 'rates' ? s.stopSpeakingBtn : s.speakRatesBtn}
                </Text>
                <Text style={styles.ttsLocaleMini}>{activeTtsLocale}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => void handleRefreshRetailerFeed()}
                disabled={refreshingFeed}
                style={styles.outlineChipBtn}
                accessibilityRole="button"
              >
                {refreshingFeed ? (
                  <ActivityIndicator size="small" color={GREEN} />
                ) : (
                  <>
                    <Ionicons name="refresh-outline" size={14} color={GREEN} />
                    <Text style={styles.outlineChipBtnText}>{s.refreshFeedBtn}</Text>
                  </>
                )}
              </TouchableOpacity>
            </PortableHorizontalBar>
          </View>

          {/* Live Wholesale Rate Cards with Stock Ticker, Spot vs Credit Tiers & Flash Clearance */}
          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="flash-outline" size={16} color={B2B_BLUE} />
              <Text style={styles.cardTitle}>
                {s.modeRetailerTitle} ({retailerFeed.items.length})
              </Text>
            </View>

            {retailerFeed.items.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="time-outline" size={22} color={MUTED} />
                <Text style={styles.emptySub}>{s.noLiveRatesYet}</Text>
              </View>
            ) : (
              retailerFeed.items.map((item) => {
                const rates = computeEffectiveItemRates(item);
                const isSoldOut = item.stockStatus === 'sold_out';
                const qtyVal = isSoldOut ? '' : orderQuantities[item.id] || '';
                const numericQty = Number(qtyVal || 0);
                const activeUnitRate =
                  settlementTier === 'spot_cash' && rates.hasSpotDiscount
                    ? rates.spotRate
                    : rates.creditRate;
                const lineSubtotal =
                  numericQty > 0 ? Math.round(numericQty * activeUnitRate * 100) / 100 : 0;

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.rateItemCard,
                      rates.isFlashClearance && styles.rateItemCardFlash,
                      numericQty > 0 && styles.rateItemCardSelected,
                      isSoldOut && styles.rateItemCardSoldOut,
                    ]}
                  >
                    {/* Feature 4: High-Contrast Flash Clearance Highlight */}
                    {rates.isFlashClearance && (
                      <View style={styles.flashTagRow}>
                        <View style={styles.flashBadgePill}>
                          <Ionicons name="flash" size={11} color="#FFFFFF" />
                          <Text style={styles.flashBadgePillText}>{s.flashClearanceBadge}</Text>
                        </View>
                        <Text style={styles.flashTimeText}>
                          {s.flashClearanceLiveSince.replace(
                            '{time}',
                            formatUpdatedClock(item.flashClearanceActivatedAtIso, locale, '')
                          )}
                        </Text>
                      </View>
                    )}

                    <View style={styles.rateTopRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rateItemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.rateItemMeta}>
                          {formatINR(rates.creditRate)} / {s.unitLabels[item.unit]}
                          {item.previousWholesalePrice != null
                            ? ` · ${s.yesterdayLabel}: ${formatINR(item.previousWholesalePrice)}`
                            : ''}
                        </Text>
                        <View style={{ marginTop: 4 }}>{renderStockBadge(item, false)}</View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <View style={styles.priceStackRow}>
                          {rates.isFlashClearance && rates.originalCreditRate > rates.creditRate && (
                            <Text style={styles.struckPriceText}>
                              {formatINR(rates.originalCreditRate)}
                            </Text>
                          )}
                          <Text
                            style={[
                              styles.rateBigPrice,
                              { color: rates.isFlashClearance ? FLASH_ORANGE : B2B_BLUE },
                            ]}
                          >
                            {formatINR(rates.creditRate)}
                          </Text>
                        </View>
                        {renderDeltaBadge(item)}
                      </View>
                    </View>

                    {/* Feature 2: Spot Cash / UPI vs Credit (Khata) Side-by-Side */}
                    {rates.hasSpotDiscount && (
                      <View style={styles.tierPriceStrip}>
                        <View style={styles.spotTierBox}>
                          <Text style={styles.tierLabelSpot}>{s.spotCashShort}</Text>
                          <Text style={styles.tierValSpot}>{formatINR(rates.spotRate)}</Text>
                        </View>
                        <View style={styles.creditTierBox}>
                          <Text style={styles.tierLabelCredit}>{s.creditRateShort}</Text>
                          <Text style={styles.tierValCredit}>{formatINR(rates.creditRate)}</Text>
                        </View>
                      </View>
                    )}

                    {/* Quantity Control (Disabled when Sold Out; Capped to availableQty) */}
                    {isSoldOut ? (
                      <View style={styles.soldOutStrip}>
                        <Ionicons name="ban-outline" size={13} color={DANGER} />
                        <Text style={styles.soldOutStripText}>{s.stockSoldOutOrderBlocked}</Text>
                      </View>
                    ) : (
                      <View style={styles.qtyControlRow}>
                        <Text style={styles.qtyLabel}>
                          {s.orderQtyLabel} ({s.unitLabels[item.unit]})
                        </Text>
                        <View style={styles.qtyStepper}>
                          <TouchableOpacity
                            onPress={() => setBoundedRetailerQty(item, numericQty - 1)}
                            style={styles.qtyStepBtn}
                            accessibilityRole="button"
                          >
                            <Ionicons name="remove" size={14} color={INK} />
                          </TouchableOpacity>
                          <TextInput
                            style={styles.qtyInput}
                            value={qtyVal}
                            onChangeText={(txt) => {
                              const cleaned = txt.replace(/[^0-9.]/g, '');
                              if (!cleaned) {
                                setOrderQuantities((prev) => ({ ...prev, [item.id]: '' }));
                                return;
                              }
                              const num = Number(cleaned);
                              if (Number.isFinite(num)) {
                                setBoundedRetailerQty(item, num);
                              }
                            }}
                            placeholder="0"
                            placeholderTextColor={MUTED}
                            keyboardType="decimal-pad"
                          />
                          <TouchableOpacity
                            onPress={() => setBoundedRetailerQty(item, numericQty + 1)}
                            style={styles.qtyStepBtn}
                            accessibilityRole="button"
                          >
                            <Ionicons name="add" size={14} color={INK} />
                          </TouchableOpacity>
                        </View>
                        {lineSubtotal > 0 && (
                          <Text style={styles.lineSubtotalText}>{formatINR(lineSubtotal)}</Text>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* 1-Tap Build Morning Order Summary Card (with Spot Cash / UPI vs Credit Savings) */}
          <View style={styles.orderBuilderCard}>
            <View style={styles.orderHeaderRow}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="cart-outline" size={16} color={GREEN} />
                <Text style={styles.cardTitle}>{s.morningOrderHeading}</Text>
              </View>
              {selectedOrderItems.length > 0 && (
                <TouchableOpacity
                  onPress={() => setOrderQuantities({})}
                  style={styles.clearSmallBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.clearSmallBtnText}>{s.clearSelectionBtn}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Settlement Tier Toggle */}
            <Text style={styles.fieldLabel}>{s.settlementTierLabel}</Text>
            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.unitRowContent}>
              <TouchableOpacity
                onPress={() => setSettlementTier('spot_cash')}
                style={[
                  styles.unitChip,
                  settlementTier === 'spot_cash' && styles.unitChipActive,
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected: settlementTier === 'spot_cash' }}
              >
                <Text
                  style={[
                    styles.unitChipText,
                    settlementTier === 'spot_cash' && styles.unitChipTextActive,
                  ]}
                >
                  {s.spotCashShort}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSettlementTier('credit')}
                style={[
                  styles.unitChip,
                  settlementTier === 'credit' && styles.unitChipBlueActive,
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected: settlementTier === 'credit' }}
              >
                <Text
                  style={[
                    styles.unitChipText,
                    settlementTier === 'credit' && styles.unitChipTextActive,
                  ]}
                >
                  {s.creditRateShort}
                </Text>
              </TouchableOpacity>
            </PortableHorizontalBar>

            {settlementTier === 'spot_cash' && morningOrderTotals.instantPaySavings > 0 && (
              <View style={styles.savingsBanner}>
                <Ionicons name="sparkles-outline" size={15} color="#15803D" />
                <Text style={styles.savingsBannerText}>
                  {s.instantPaySavingsLine.replace(
                    '{amount}',
                    String(morningOrderTotals.instantPaySavings)
                  )}
                </Text>
              </View>
            )}

            <View style={styles.orderTotalsRow}>
              <Text style={styles.orderSelectedCount}>
                {s.morningOrderSelectedLine.replace('{count}', String(selectedOrderItems.length))}
              </Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.orderTotalLabel}>{s.morningOrderTotalLabel}</Text>
                <Text style={styles.orderTotalVal}>
                  {formatINR(morningOrderTotals.activeTotal)}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => void handleBuildMorningOrder(true)}
              disabled={savingDraft}
              style={styles.primarySubmitBtn}
              accessibilityRole="button"
            >
              {savingDraft ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text style={styles.primarySubmitBtnText}>{s.buildOrderWaBtn}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleBuildMorningOrder(false)}
              disabled={savingDraft}
              style={styles.secondarySubmitBtn}
              accessibilityRole="button"
            >
              <Ionicons name="document-text-outline" size={15} color={GREEN} />
              <Text style={styles.secondarySubmitBtnText}>{s.saveOrderDraftBtn}</Text>
            </TouchableOpacity>
          </View>

          {/* Recent Saved Morning Procurement Drafts */}
          {recentDrafts.length > 0 && (
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="time-outline" size={15} color={MUTED} />
                <Text style={styles.cardTitle}>
                  {s.recentDraftsHeading} ({recentDrafts.length})
                </Text>
              </View>
              {recentDrafts.slice(0, 4).map((draft) => (
                <View key={draft.id} style={styles.draftRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.draftTitle} numberOfLines={1}>
                      {draft.wholesalerShopName} · {draft.items.length} items
                    </Text>
                    <Text style={styles.draftSub} numberOfLines={1}>
                      {draft.items
                        .map((it) => `${it.name} (${it.qty} ${s.unitLabels[it.unit]})`)
                        .join(', ')}
                    </Text>
                  </View>
                  <Text style={styles.draftTotal}>{formatINR(draft.estimatedTotal)}</Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {/* ====================================================================
          VERIFIED RETAILERS PASS MANAGER MODAL (WHOLESALER ONLY)
          ==================================================================== */}
      <Modal
        visible={passManagerVisible}
        animationType={isMobile ? 'slide' : 'fade'}
        transparent
        statusBarTranslucent
        onRequestClose={() => setPassManagerVisible(false)}
      >
        <View style={[shared.modalBackdrop, !isMobile && shared.modalBackdropCentered]}>
          <View
            style={[
              styles.passSheet,
              !isMobile && styles.passSheetDesktop,
              isMobile && {
                flex: 1,
                width: '100%',
                marginTop: Math.max(insets.top, 16),
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
              },
            ]}
          >
            <View style={styles.passHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.passTitle} numberOfLines={1}>
                  {s.passManagerTitle}
                </Text>
                <Text style={styles.passSubtitle} numberOfLines={2}>
                  {s.passManagerSubtitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPassManagerVisible(false)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Ionicons name="close" size={22} color={MUTED} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[
                styles.passScrollContent,
                { paddingBottom: Math.max(20, insets.bottom + 14) },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {bundle && (
                <View style={styles.privacyBanner}>
                  <Ionicons name="lock-closed-outline" size={15} color={AMBER_TEXT} />
                  <Text style={styles.privacyBannerText}>
                    {s.wholesalerCodeLabel}: {bundle.sheet.wholesalerCode} — {s.invitePrivacyNote}
                  </Text>
                </View>
              )}

              {/* Add Approved Retailer Form */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{s.addRetailerHeading}</Text>

                <Text style={styles.fieldLabel}>{s.retailerNameLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={retName}
                  onChangeText={setRetName}
                  placeholder={s.retailerNamePlaceholder}
                  placeholderTextColor={MUTED}
                />

                <Text style={styles.fieldLabel}>{s.retailerShopLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={retShop}
                  onChangeText={setRetShop}
                  placeholder={s.retailerShopPlaceholder}
                  placeholderTextColor={MUTED}
                />

                <View style={styles.twoInputRow}>
                  <View style={{ flex: 1.4, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.retailerPhoneLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={retPhone}
                      onChangeText={setRetPhone}
                      placeholder={s.retailerPhonePlaceholder}
                      placeholderTextColor={MUTED}
                      keyboardType="phone-pad"
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.fieldLabel}>{s.retailerPinLabel}</Text>
                    <View style={styles.pinRow}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginBottom: 0 }]}
                        value={retPin}
                        onChangeText={(txt) => setRetPin(txt.replace(/\D+/g, '').slice(0, 4))}
                        placeholder={s.retailerPinPlaceholder}
                        placeholderTextColor={MUTED}
                        keyboardType="number-pad"
                        maxLength={4}
                      />
                      <TouchableOpacity
                        onPress={() => setRetPin(generateFourDigitPin())}
                        style={styles.autoPinBtn}
                        accessibilityRole="button"
                      >
                        <Ionicons name="refresh-outline" size={14} color={GREEN} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>{s.retailerEmailLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={retEmail}
                  onChangeText={setRetEmail}
                  placeholder={s.retailerEmailPlaceholder}
                  placeholderTextColor={MUTED}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <TouchableOpacity
                  onPress={() => void handleSaveRetailerPass()}
                  disabled={savingRetailer}
                  style={styles.primarySubmitBtn}
                  accessibilityRole="button"
                >
                  {savingRetailer ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="person-add-outline" size={15} color="#FFFFFF" />
                      <Text style={styles.primarySubmitBtnText}>{s.saveRetailerBtn}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* Approved Retailers Allowlist */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {s.verifiedRetailersListTitle} ({bundle?.allowlist.length ?? 0})
                </Text>

                {!bundle || bundle.allowlist.length === 0 ? (
                  <Text style={styles.emptySub}>{s.noRetailersYet}</Text>
                ) : (
                  bundle.allowlist.map((entry) => (
                    <View
                      key={entry.id}
                      style={[
                        styles.retailerCard,
                        !entry.active && styles.retailerCardRevoked,
                      ]}
                    >
                      <View style={styles.rateTopRow}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.rateItemName} numberOfLines={1}>
                            {entry.retailerName}
                          </Text>
                          <Text style={styles.rateItemMeta} numberOfLines={1}>
                            {entry.shopName} · {entry.phone}
                          </Text>
                          <Text style={styles.pinPreviewText}>
                            {s.wholesalerCodeLabel}: {bundle.sheet.wholesalerCode} · PIN:{' '}
                            {entry.accessPin || '••••'}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusPill,
                            entry.active ? styles.statusPillActive : styles.statusPillRevoked,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              entry.active
                                ? styles.statusPillTextActive
                                : styles.statusPillTextRevoked,
                            ]}
                          >
                            {entry.active ? s.statusActive : s.statusRevoked}
                          </Text>
                        </View>
                      </View>

                      <PortableHorizontalBar
                        wrapOnDesktop
                        contentContainerStyle={styles.itemActionsRow}
                      >
                        <TouchableOpacity
                          onPress={() =>
                            void handleCopyText(
                              `${bundle.sheet.wholesalerShopName} | Code: ${bundle.sheet.wholesalerCode} | Phone: ${entry.phone} | PIN: ${entry.accessPin}`
                            )
                          }
                          style={styles.outlineChipBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons name="copy-outline" size={13} color={GREEN} />
                          <Text style={styles.outlineChipBtnText}>{s.copyPassBtn}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => void handleShareRetailerInvite(entry)}
                          style={styles.waChipBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons name="logo-whatsapp" size={13} color="#FFFFFF" />
                          <Text style={styles.waChipBtnText}>{s.shareInviteWaBtn}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => void handleToggleRetailerActive(entry)}
                          style={entry.active ? styles.revokeChipBtn : styles.outlineChipBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons
                            name={entry.active ? 'ban-outline' : 'checkmark-circle-outline'}
                            size={13}
                            color={entry.active ? AMBER_TEXT : GREEN}
                          />
                          <Text
                            style={
                              entry.active
                                ? styles.revokeChipBtnText
                                : styles.outlineChipBtnText
                            }
                          >
                            {entry.active ? s.revokeAccessBtn : s.restoreAccessBtn}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => void handleDeleteRetailer(entry.id)}
                          style={styles.dangerChipBtn}
                          accessibilityRole="button"
                        >
                          <Ionicons name="trash-outline" size={13} color={DANGER} />
                        </TouchableOpacity>
                      </PortableHorizontalBar>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 11,
  },
  isolationStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: B2B_BLUE_BG,
    borderWidth: 1,
    borderColor: B2B_BLUE_BORDER,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  isolationText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: B2B_BLUE,
    lineHeight: 16,
  },
  modeBarContent: {
    gap: 8,
    paddingVertical: 2,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    flexShrink: 0,
  },
  modeChipActiveGreen: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  modeChipActiveBlue: {
    backgroundColor: B2B_BLUE,
    borderColor: B2B_BLUE,
  },
  modeChipText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: GREEN,
  },
  modeChipTextActive: {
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
  loadingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 24,
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 13,
    gap: 9,
  },
  flashClearanceCardActive: {
    borderColor: FLASH_ORANGE_BORDER,
    backgroundColor: '#FFFDF9',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  accordionTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
  },
  accordionBody: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  summaryBadgeBlue: {
    backgroundColor: B2B_BLUE_BG,
    borderWidth: 1,
    borderColor: B2B_BLUE_BORDER,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 135,
  },
  summaryBadgeBlueText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: B2B_BLUE,
  },
  summaryBadgeNeutral: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  summaryBadgeNeutralText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
  },
  summaryBadgeFlash: {
    backgroundColor: FLASH_ORANGE_BG,
    borderColor: FLASH_ORANGE_BORDER,
  },
  summaryBadgeFlashText: {
    color: FLASH_ORANGE,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  cardSub: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  codeLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: MUTED,
    textTransform: 'uppercase',
  },
  codeValue: {
    fontSize: 18,
    fontWeight: '900',
    color: GREEN,
    letterSpacing: 0.8,
  },
  updatedMeta: {
    fontSize: 11,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  copyCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  copyCodeBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
  actionBarRow: {
    gap: 7,
    paddingVertical: 2,
  },
  primaryPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    flexShrink: 0,
  },
  primaryPillBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pillCountBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pillCountBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    flexShrink: 0,
  },
  syncBadgeCloud: {
    backgroundColor: B2B_BLUE_BG,
    borderColor: B2B_BLUE_BORDER,
  },
  syncBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: GREEN,
  },
  outlineChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  outlineChipBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: GREEN,
  },
  dangerOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  dangerOutlineBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: DANGER,
  },
  inlinePhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallSaveBtn: {
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallSaveBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  localeTag: {
    backgroundColor: LIGHT_GREEN,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  localeTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
  },
  listeningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: DANGER,
  },
  voiceActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexShrink: 0,
  },
  voiceActionBtnListening: {
    backgroundColor: DANGER,
  },
  voiceActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  twoInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MUTED,
    marginBottom: 4,
  },
  miniHintLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    marginRight: 2,
  },
  input: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    color: INK,
    marginBottom: 4,
  },
  unitRowContent: {
    gap: 6,
    paddingVertical: 2,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#F8FBF9',
    flexShrink: 0,
  },
  unitChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  unitChipBlueActive: {
    backgroundColor: B2B_BLUE,
    borderColor: B2B_BLUE,
  },
  unitChipLow: {
    backgroundColor: '#D97706',
    borderColor: '#D97706',
  },
  unitChipSoldOut: {
    backgroundColor: DANGER,
    borderColor: DANGER,
  },
  unitChipFlashSelected: {
    backgroundColor: FLASH_ORANGE,
    borderColor: FLASH_ORANGE,
  },
  unitChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  editorBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  primarySubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  flashActivateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: FLASH_ORANGE,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  primarySubmitBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondarySubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  secondarySubmitBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: GREEN,
  },
  cancelSmallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  cancelSmallBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MUTED,
  },
  // --- Feature 3: Consolidation & Packing Tally ---
  tallyKpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  tallyKpiBox: {
    flex: 1,
    minWidth: 74,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  tallyKpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
    textTransform: 'uppercase',
  },
  tallyKpiVal: {
    fontSize: 14,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  inlineLogBox: {
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 11,
    padding: 10,
    gap: 5,
  },
  packingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  packingRowDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  packingItemTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
  },
  strikeText: {
    textDecorationLine: 'line-through',
    color: MUTED,
  },
  packingItemSub: {
    fontSize: 11,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  packStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  packStatusPillDone: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  packStatusPillPending: {
    backgroundColor: AMBER_BG,
    borderColor: AMBER_BORDER,
  },
  packStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  packStatusTextDone: {
    color: '#15803D',
  },
  packStatusTextPending: {
    color: AMBER_TEXT,
  },
  // --- Rate Cards & Stock / Spot / Clearance ---
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 5,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
  },
  emptySub: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 17,
  },
  rateItemCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 8,
  },
  rateItemCardFlash: {
    backgroundColor: FLASH_ORANGE_BG,
    borderColor: FLASH_ORANGE_BORDER,
    borderWidth: 1.5,
  },
  rateItemCardSelected: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  rateItemCardSoldOut: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    opacity: 0.9,
  },
  flashTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  flashBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: FLASH_ORANGE,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  flashBadgePillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  flashTimeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: FLASH_ORANGE,
  },
  rateTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  rateItemName: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  rateItemMeta: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  rateItemTimestamp: {
    fontSize: 10.5,
    color: MUTED,
    marginTop: 2,
  },
  priceStackRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  struckPriceText: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
    textDecorationLine: 'line-through',
  },
  rateBigPrice: {
    fontSize: 17,
    fontWeight: '900',
    color: GREEN,
  },
  tierPriceStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  spotTierBox: {
    flex: 1,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  creditTierBox: {
    flex: 1,
    backgroundColor: B2B_BLUE_BG,
    borderWidth: 1,
    borderColor: B2B_BLUE_BORDER,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tierLabelSpot: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#15803D',
  },
  tierValSpot: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#15803D',
  },
  tierLabelCredit: {
    fontSize: 10.5,
    fontWeight: '700',
    color: B2B_BLUE,
  },
  tierValCredit: {
    fontSize: 12.5,
    fontWeight: '900',
    color: B2B_BLUE,
  },
  stockControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  stockBadgeIn: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  stockBadgeLow: {
    backgroundColor: AMBER_BG,
    borderColor: AMBER_BORDER,
  },
  stockBadgeSoldOut: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  stockBadgeTextIn: {
    color: '#15803D',
  },
  stockBadgeTextLow: {
    color: AMBER_TEXT,
  },
  stockBadgeTextSoldOut: {
    color: DANGER,
  },
  miniQtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniStepBtn: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniQtyVal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: INK,
    minWidth: 34,
    textAlign: 'center',
  },
  soldOutStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#FECACA',
    paddingTop: 7,
  },
  soldOutStripText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: DANGER,
  },
  savingsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  savingsBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#15803D',
  },
  deltaBadge: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  deltaUp: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  deltaUpText: {
    fontSize: 11,
    fontWeight: '800',
    color: DANGER,
  },
  deltaDown: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  deltaDownText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  deltaSame: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  deltaSameText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  deltaNew: {
    backgroundColor: B2B_BLUE_BG,
    borderColor: B2B_BLUE_BORDER,
  },
  deltaNewText: {
    fontSize: 10,
    fontWeight: '800',
    color: B2B_BLUE,
  },
  itemActionsRow: {
    gap: 6,
    paddingTop: 2,
  },
  nudgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexShrink: 0,
  },
  nudgeBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: INK,
  },
  dangerChipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexShrink: 0,
  },
  // --- Retailer Auth Gate (Locked) ---
  lockCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: B2B_BLUE_BORDER,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  lockIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: B2B_BLUE_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: B2B_BLUE_BG,
    borderWidth: 1,
    borderColor: B2B_BLUE_BORDER,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  lockBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: B2B_BLUE,
    letterSpacing: 0.5,
  },
  lockTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: INK,
    textAlign: 'center',
  },
  lockSubtitle: {
    fontSize: 12.5,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 18,
  },
  lockForm: {
    width: '100%',
    marginTop: 6,
    gap: 4,
  },
  unlockPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: B2B_BLUE,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 6,
  },
  unlockPrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  unlockSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: B2B_BLUE_BG,
    borderWidth: 1,
    borderColor: B2B_BLUE_BORDER,
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  unlockSecondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: B2B_BLUE,
  },
  // --- Unlocked Retailer Session Banner ---
  sessionBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#A5D6A7',
    padding: 13,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  verifiedTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedTagText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: GREEN,
    textTransform: 'uppercase',
  },
  sessionWholesalerName: {
    fontSize: 16,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  sessionMeta: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  lockNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  lockNowBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: DANGER,
  },
  speakRatesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: B2B_BLUE,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexShrink: 0,
  },
  speakRatesBtnActive: {
    backgroundColor: DANGER,
  },
  speakRatesBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ttsLocaleMini: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DBEAFE',
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  qtyControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5EFE6',
    paddingTop: 8,
  },
  qtyLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MUTED,
    flex: 1,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qtyStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyInput: {
    width: 54,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '800',
    color: INK,
    paddingVertical: 0,
  },
  lineSubtotalText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: GREEN,
    minWidth: 56,
    textAlign: 'right',
  },
  orderBuilderCard: {
    backgroundColor: '#F4FAF5',
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#A5D6A7',
    padding: 13,
    gap: 9,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  clearSmallBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  clearSmallBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  orderTotalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderSelectedCount: {
    fontSize: 12.5,
    fontWeight: '700',
    color: INK,
  },
  orderTotalLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: MUTED,
    textTransform: 'uppercase',
  },
  orderTotalVal: {
    fontSize: 20,
    fontWeight: '900',
    color: GREEN,
  },
  draftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  draftTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: INK,
  },
  draftSub: {
    fontSize: 11.5,
    color: MUTED,
    marginTop: 1,
  },
  draftTotal: {
    fontSize: 13,
    fontWeight: '900',
    color: GREEN,
  },
  // --- Pass Manager Modal ---
  passSheet: {
    backgroundColor: '#F5F9F5',
    overflow: 'hidden',
  },
  passSheetDesktop: {
    borderRadius: 22,
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
    height: '90%',
  },
  passHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
  },
  passTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: INK,
  },
  passSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  passScrollContent: {
    padding: 14,
    gap: 11,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: AMBER_BORDER,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  privacyBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: AMBER_TEXT,
    lineHeight: 16,
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  autoPinBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retailerCard: {
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 8,
  },
  retailerCardRevoked: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  pinPreviewText: {
    fontSize: 12,
    fontWeight: '800',
    color: B2B_BLUE,
    marginTop: 3,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillActive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  statusPillRevoked: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  statusPillTextActive: {
    color: '#15803D',
  },
  statusPillTextRevoked: {
    color: DANGER,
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
  waChipBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  revokeChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: AMBER_BORDER,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexShrink: 0,
  },
  revokeChipBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: AMBER_TEXT,
  },
});
