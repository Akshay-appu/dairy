import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
import { BillQrModal } from '../components/BillQrModal';
import { CustomerKhataModal } from '../components/CustomerKhataModal';
import {
  WholesaleProcurementModal,
  type QuickBillOrderPrefill,
} from '../components/WholesaleProcurementModal';
import { getTradeRelayUiStrings } from '../vaani/tradeRelayI18n';
import { FormField, VoiceTextInput } from '../components/FormField';
import { FreshStockShareModal } from '../components/FreshStockShareModal';
import { GallaSummaryModal } from '../components/GallaSummaryModal';
import { OwnerLockModal } from '../components/OwnerLockModal';
import { PortableHorizontalBar } from '../components/PortableHorizontalBar';
import {
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from '../components/VoiceLanguageBar';
import { getRateBookUnitLabel, RateBookModal } from '../components/RateBookModal';
import {
  createCustomerBill,
  listCustomerBills,
  recordContainerReturn,
  recordUdhaarPayment,
  updateCustomerBillPaymentBreakdown,
  updateCustomerBillStatus,
  type BillContainerType,
  type BillDiscountType,
  type BillPaymentMethod,
  type BillPaymentMode,
  type BillPricingTier,
  type CustomerBill,
} from '../db/customerBillsRepo';
import {
  applyBillWalletChanges,
  getCustomerWallet,
  normalizeWalletPhone,
  type CustomerWallet,
} from '../db/customerWalletsRepo';
import {
  listRateBookItems,
  rateForTier,
  type RateBookItem,
  type RateBookUnit,
} from '../db/rateBookRepo';
import type { FarmProfile } from '../db/schema';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import { useActiveLanguage, type VoiceSpeechLocale } from '../i18n/LanguageContext';
import { getSpeechLocale } from '../i18n/languageUtils';
import { quickVegetableNames } from '../i18n/vocab';
import { normalizeWhatsAppPhone } from '../services/billPdf';
import { shouldPromptOwnerLock } from '../services/ownerLock';
import {
  extractIndianPincode,
  getPincodeUiStrings,
  lookupIndianPincode,
  type IndianPincodeInfo,
} from '../services/pincodeService';
import {
  buildSplitPaymentSpeech,
  computeSplitUpiAmounts,
  getUpiUiStrings,
  SPLIT_CASH_PRESETS,
} from '../services/upiService';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  extractSpokenPrice,
  formatReturnDeadlineDisplay,
  formatReturnDeadlinePreset,
  isReturnDeadlineOverdue,
  resolveShopIdentity,
  sanitizeTypedPrice,
} from '../utils/billing';
import { formatINR, formatShortDate, parseAmount } from '../utils/format';
import {
  detectSmartMeasureUnit,
  getItemMeasureUiStrings,
  getMeasureLangBadge,
  getNextMeasureLang,
  ITEM_MEASURE_UNITS,
  parseSpokenMeasure,
  type ItemMeasureUnit,
} from '../utils/itemMeasureHelper';
import {
  buildReadySlipSpeechText,
  buildReadySlipWhatsAppText,
  fromRateBookUnit,
  getReadySlipUiStrings,
  localizeReadySlipUnit,
  normalizeReadySlipUnit,
  parseReadySlipText,
  toRateBookUnit,
  type ParsedReadySlipItem,
  type ReadySlipUnit,
} from '../utils/readySlipParser';
import { shareTextMessage } from '../utils/share';
import { uuidv4 } from '../utils/uuid';
import { formatTextForSpeech } from '../vaani/ttsFormatter';
import type { VaaniLang } from '../vaani/types';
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

type BillRowDraft = {
  key: string;
  name: string;
  quantity?: number | null;
  qtyText: string;
  priceText: string;
  rateBookItemId?: string | null;
  unitRate?: number | null;
  unitCostPrice?: number | null;
  unit?: RateBookUnit | null;
  measureUnit: ItemMeasureUnit;
  unitManuallySet?: boolean;
  showMeasureBox: boolean;
  measureLang?: VaaniLang;
  slipUnit?: ReadySlipUnit | null;
  canonicalEn?: string | null;
};

type RecentBillsTab = 'all' | 'dues' | 'bags';

function makeEmptyRow(name: string = '', defaultLang?: VaaniLang): BillRowDraft {
  return {
    key: uuidv4(),
    name,
    quantity: 1,
    qtyText: '1',
    priceText: '',
    rateBookItemId: null,
    unitRate: null,
    unitCostPrice: null,
    unit: null,
    measureUnit: detectSmartMeasureUnit(name),
    unitManuallySet: false,
    showMeasureBox: true,
    measureLang: defaultLang,
  };
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function buildFallbackBill(
  params: Omit<CustomerBill, 'id' | 'billCode' | 'createdAt'>
): CustomerBill {
  const now = new Date();
  return {
    ...params,
    id: now.getTime(),
    billCode: `BILL-${now.toISOString().slice(0, 10).replace(/-/g, '')}-01`,
    createdAt: now.toISOString(),
  };
}

export function QuickBillModal({
  visible,
  isMobile,
  db,
  ownerId = null,
  workspaceId,
  workspaceName,
  farmProfile,
  initialOrderPrefill = null,
  onRefreshProfile,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  initialOrderPrefill?: QuickBillOrderPrefill | null;
  onRefreshProfile?: () => void | Promise<void>;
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
  const { vaaniLang, setVoiceLocale } = useActiveLanguage();
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);
  const slipUi = getReadySlipUiStrings(vaaniLang);
  const upiUi = getUpiUiStrings(vaaniLang);
  const measureUi = getItemMeasureUiStrings(vaaniLang);
  const pinUi = getPincodeUiStrings(vaaniLang);
  const locale = getSpeechLocale(language);
  const shopIdentity = resolveShopIdentity(farmProfile, workspaceName);

  // Core POS form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pinLookupInfo, setPinLookupInfo] = useState<IndianPincodeInfo | null>(null);
  const [dismissedPin, setDismissedPin] = useState<string | null>(null);
  const [activeBillCustomerPhone, setActiveBillCustomerPhone] = useState('');
  const [rows, setRows] = useState<BillRowDraft[]>(() => [makeEmptyRow('', vaaniLang)]);
  const [listeningMeasureRowKey, setListeningMeasureRowKey] = useState<string | null>(null);
  const [measureInterimText, setMeasureInterimText] = useState('');
  const [measureVoiceError, setMeasureVoiceError] = useState('');
  const measureTranscriptRef = useRef('');
  const measureProcessedRef = useRef(false);

  // Evening Clearance / Quick Discount
  const [discountType, setDiscountType] = useState<BillDiscountType>('none');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [flatDiscountText, setFlatDiscountText] = useState('');

  // Gunny Bag / Crate Deposit (collapsible, separate from produce profit)
  const [depositExpanded, setDepositExpanded] = useState(false);
  const [containerType, setContainerType] = useState<BillContainerType>('gunny_bag');
  const [containerQtyText, setContainerQtyText] = useState('');
  const [containerDepositUnitText, setContainerDepositUnitText] = useState('30');
  const [containerReturnBy, setContainerReturnBy] = useState(() =>
    formatReturnDeadlinePreset('tomorrow')
  );

  // Payment Mode (Full Paid / Partial Pay / Full Udhaar) & Method (Cash / UPI / Cash+UPI Split)
  const [paymentMode, setPaymentMode] = useState<BillPaymentMode>('paid');
  const [paymentMethod, setPaymentMethod] = useState<BillPaymentMethod>('cash');
  const [paidNowText, setPaidNowText] = useState('');
  const [splitCashReceivedText, setSplitCashReceivedText] = useState('');
  const [activeBillSplitCash, setActiveBillSplitCash] = useState(0);
  const [listeningSplitCash, setListeningSplitCash] = useState(false);
  const [splitCashInterim, setSplitCashInterim] = useState('');
  const [speakingSplitQuick, setSpeakingSplitQuick] = useState(false);
  const splitCashTranscriptRef = useRef('');
  const splitCashProcessedRef = useRef(false);

  // Customer Wallet & Loose Change ("Chillar") state
  const [customerWallet, setCustomerWallet] = useState<CustomerWallet | null>(null);
  const [applyWallet, setApplyWallet] = useState(false);
  const [chillarPreset, setChillarPreset] = useState<null | 2 | 5 | 10 | 'custom'>(null);
  const [chillarCustomText, setChillarCustomText] = useState('');
  const [activeBillWalletAfter, setActiveBillWalletAfter] = useState<number | undefined>(
    undefined
  );

  // Pricing Tier (Retail / Wholesale) & Saved Rate Book
  const [pricingTier, setPricingTier] = useState<BillPricingTier>('retail');
  const [rateBookItems, setRateBookItems] = useState<RateBookItem[]>([]);
  const [showRateBookModal, setShowRateBookModal] = useState(false);
  const [showGallaModal, setShowGallaModal] = useState(false);
  const [showKhataModal, setShowKhataModal] = useState(false);
  const [showWholesaleOrdersModal, setShowWholesaleOrdersModal] = useState(false);
  const tradeRelayUi = getTradeRelayUiStrings(vaaniLang);
  const [pendingProtectedModal, setPendingProtectedModal] = useState<'galla' | 'khata' | null>(
    null
  );

  // Status, Recent Bills & Inline Collection/Return Flows
  const [validationError, setValidationError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [savingBill, setSavingBill] = useState(false);
  const [updatingBillStatus, setUpdatingBillStatus] = useState(false);
  const [activeBill, setActiveBill] = useState<CustomerBill | null>(null);
  const [recentBills, setRecentBills] = useState<CustomerBill[]>([]);
  const [recentTab, setRecentTab] = useState<RecentBillsTab>('all');
  const [collectDueBillId, setCollectDueBillId] = useState<number | null>(null);
  const [collectDueAmountText, setCollectDueAmountText] = useState('');
  const [returnBagsBillId, setReturnBagsBillId] = useState<number | null>(null);
  const [returnBagsQtyText, setReturnBagsQtyText] = useState('');
  const [busyActionBillId, setBusyActionBillId] = useState<number | null>(null);
  const [showFreshStockModal, setShowFreshStockModal] = useState(false);

  const [rowVoiceStatus, setRowVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  // Voice Ready-Slip state (1-breath voice list, Customer Counter Mode, Wholesaler Load Mode)
  const [slipListening, setSlipListening] = useState(false);
  const [slipInterimText, setSlipInterimText] = useState('');
  const [slipVoiceDraft, setSlipVoiceDraft] = useState('');
  const [slipVoiceError, setSlipVoiceError] = useState('');
  const [showReadySlipOverlay, setShowReadySlipOverlay] = useState(false);
  const [packingSlipNoPrices, setPackingSlipNoPrices] = useState(false);
  const [checkedSlipKeys, setCheckedSlipKeys] = useState<Record<string, boolean>>({});
  const [slipSpeaking, setSlipSpeaking] = useState(false);
  const slipBaseTextRef = useRef('');
  const [showLoadSlipOverlay, setShowLoadSlipOverlay] = useState(false);
  const [loadSlipInput, setLoadSlipInput] = useState('');
  const [loadSlipError, setLoadSlipError] = useState('');
  const slipLatestTranscriptRef = useRef('');
  const slipProcessedRef = useRef(false);

  const loadRecentBills = useCallback(async () => {
    if (!db) return;
    try {
      const list = await listCustomerBills(db, workspaceId, 40);
      setRecentBills(list);
    } catch (err) {
      console.warn('Failed to load recent customer bills:', err);
    }
  }, [db, workspaceId]);

  const appliedPrefillRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) {
      appliedPrefillRef.current = null;
      return;
    }
    if (!initialOrderPrefill) return;
    const sig = `${initialOrderPrefill.customerName}|${initialOrderPrefill.customerPhone}|${initialOrderPrefill.items.length}|${initialOrderPrefill.items[0]?.name || ''}`;
    if (appliedPrefillRef.current === sig) return;
    appliedPrefillRef.current = sig;
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      if (initialOrderPrefill.customerName) setCustomerName(initialOrderPrefill.customerName);
      if (initialOrderPrefill.customerPhone) setCustomerPhone(initialOrderPrefill.customerPhone);
      setPricingTier(initialOrderPrefill.pricingTier);
      if (initialOrderPrefill.items.length > 0) {
        setRows(
          initialOrderPrefill.items.map((it) => {
            const qty = Math.max(0.01, Number(it.qty) || 1);
            const rate = it.rate && it.rate > 0 ? Number(it.rate) : null;
            const total = rate ? round2(qty * rate) : null;
            return {
              key: uuidv4(),
              name: it.name,
              quantity: qty,
              qtyText: String(qty),
              priceText: total ? String(total) : '',
              rateBookItemId: null,
              unitRate: rate,
              unitCostPrice: null,
              unit: null,
              measureUnit: detectSmartMeasureUnit(it.name),
              unitManuallySet: false,
              showMeasureBox: true,
              measureLang: vaaniLang,
              slipUnit: normalizeReadySlipUnit(it.unit),
            };
          })
        );
      }
    });
    return () => {
      alive = false;
    };
  }, [visible, initialOrderPrefill, vaaniLang]);

  useStopVoiceOnHide(visible);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('quick_bill');
    }
  }, [visible]);

  useEffect(() => {
    const unreg = registerVoiceOwnerYield('quick_bill', () => {
      setSlipListening(false);
      setSlipInterimText('');
      setSlipSpeaking(false);
      setListeningMeasureRowKey(null);
      setMeasureInterimText('');
      setListeningSplitCash(false);
      setSplitCashInterim('');
      setSpeakingSplitQuick(false);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('quick_bill');
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    void onRefreshProfile?.();
  }, [visible, onRefreshProfile]);

  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    (async () => {
      try {
        const [billsList, rateList] = await Promise.all([
          listCustomerBills(db, workspaceId, 40),
          listRateBookItems(db, workspaceId),
        ]);
        if (alive) {
          setRecentBills(billsList);
          setRateBookItems(rateList);
        }
      } catch (err) {
        console.warn('Failed to load Quick Bill data:', err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId]);

  const normalizedCustomerPhone = useMemo(
    () => normalizeWalletPhone(customerPhone),
    [customerPhone]
  );

  // Optional 6-digit Indian PIN code auto-lookup (only triggers when typed in customerName)
  const detectedCustomerPin = useMemo(
    () => extractIndianPincode(customerName),
    [customerName]
  );

  useEffect(() => {
    if (!visible || !detectedCustomerPin || detectedCustomerPin === dismissedPin) {
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      void lookupIndianPincode(detectedCustomerPin).then((info) => {
        if (alive) setPinLookupInfo(info);
      });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [visible, detectedCustomerPin, dismissedPin]);

  const activePinLookupInfo =
    detectedCustomerPin &&
    detectedCustomerPin !== dismissedPin &&
    pinLookupInfo?.pincode === detectedCustomerPin
      ? pinLookupInfo
      : null;

  useEffect(() => {
    if (!visible || !db || !normalizedCustomerPhone) return;
    let alive = true;
    void getCustomerWallet(db, normalizedCustomerPhone, workspaceId)
      .then(wallet => {
        if (alive) setCustomerWallet(wallet);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [visible, db, normalizedCustomerPhone, workspaceId]);

  const effectiveCustomerWallet =
    normalizedCustomerPhone && customerWallet?.phone === normalizedCustomerPhone
      ? customerWallet
      : null;
  const availableWalletBalance = effectiveCustomerWallet?.balance ?? 0;

  // --- Live financial calculations ---
  const subtotalAmount = useMemo(() => {
    const sum = rows.reduce((acc, row) => {
      const parsed = parseAmount(row.priceText);
      return acc + (parsed ?? 0);
    }, 0);
    return round2(sum);
  }, [rows]);

  const discountAmount = useMemo(() => {
    if (discountType === 'percent' && discountPercent > 0) {
      return round2(Math.min(subtotalAmount, (subtotalAmount * discountPercent) / 100));
    }
    if (discountType === 'flat') {
      const flat = parseAmount(flatDiscountText) ?? 0;
      return round2(Math.min(subtotalAmount, Math.max(0, flat)));
    }
    return 0;
  }, [discountPercent, discountType, flatDiscountText, subtotalAmount]);

  const produceNetTotal = round2(Math.max(0, subtotalAmount - discountAmount));

  const containerQty = depositExpanded
    ? Math.max(0, Math.floor(parseAmount(containerQtyText) ?? 0))
    : 0;
  const containerDepositPerUnit = depositExpanded
    ? round2(Math.max(0, parseAmount(containerDepositUnitText) ?? 0))
    : 0;
  const containerDepositTotal = round2(containerQty * containerDepositPerUnit);

  const grossPayableBeforeWallet = round2(produceNetTotal + containerDepositTotal);
  const walletUsedNow =
    applyWallet && availableWalletBalance > 0
      ? round2(Math.min(availableWalletBalance, grossPayableBeforeWallet))
      : 0;
  const totalPayableNow = round2(Math.max(0, grossPayableBeforeWallet - walletUsedNow));

  const walletCreditNow = useMemo(() => {
    if (!normalizedCustomerPhone || chillarPreset === null) return 0;
    if (chillarPreset === 'custom') {
      return round2(Math.max(0, parseAmount(chillarCustomText) ?? 0));
    }
    return chillarPreset;
  }, [chillarCustomText, chillarPreset, normalizedCustomerPhone]);

  const projectedWalletBalanceAfter = round2(
    Math.max(0, availableWalletBalance - walletUsedNow + walletCreditNow)
  );

  const paidAmountNow = useMemo(() => {
    if (paymentMode === 'paid') return totalPayableNow;
    if (paymentMode === 'udhaar') return 0;
    const entered = parseAmount(paidNowText) ?? 0;
    return round2(Math.min(totalPayableNow, Math.max(0, entered)));
  }, [paidNowText, paymentMode, totalPayableNow]);

  const balanceDueNow = round2(Math.max(0, totalPayableNow - paidAmountNow));

  const quickSplitBaseAmount = paymentMode === 'partial' ? paidAmountNow : totalPayableNow;
  const quickSplitCashNum =
    paymentMethod === 'split' ? Math.max(0, parseAmount(splitCashReceivedText) ?? 0) : 0;
  const quickSplitCalc = useMemo(
    () => computeSplitUpiAmounts(quickSplitBaseAmount, quickSplitCashNum),
    [quickSplitBaseAmount, quickSplitCashNum]
  );

  // Recent bills filtered tabs
  const pendingDueBills = useMemo(
    () => recentBills.filter(b => b.status !== 'cancelled' && b.balanceDue > 0),
    [recentBills]
  );
  const pendingBagBills = useMemo(
    () =>
      recentBills.filter(
        b => b.status !== 'cancelled' && b.containerQty > b.containerReturnedQty
      ),
    [recentBills]
  );

  const displayedRecentBills = useMemo(() => {
    if (recentTab === 'dues') return pendingDueBills;
    if (recentTab === 'bags') return pendingBagBills;
    return recentBills.slice(0, 12);
  }, [pendingBagBills, pendingDueBills, recentBills, recentTab]);

  const resetFormForNextCustomer = () => {
    setCustomerName('');
    setCustomerPhone('');
    setPinLookupInfo(null);
    setDismissedPin(null);
    setActiveBillCustomerPhone('');
    setRows([makeEmptyRow('', vaaniLang)]);
    setListeningMeasureRowKey(null);
    setMeasureInterimText('');
    setMeasureVoiceError('');
    setDiscountType('none');
    setDiscountPercent(0);
    setFlatDiscountText('');
    setDepositExpanded(false);
    setContainerQtyText('');
    setPaymentMode('paid');
    setPaymentMethod('cash');
    setPaidNowText('');
    setSplitCashReceivedText('');
    setActiveBillSplitCash(0);
    setListeningSplitCash(false);
    setSplitCashInterim('');
    setSpeakingSplitQuick(false);
    setCustomerWallet(null);
    setApplyWallet(false);
    setChillarPreset(null);
    setChillarCustomText('');
    setActiveBillWalletAfter(undefined);
    setValidationError('');
  };

  const updateRow = (key: string, patch: Partial<BillRowDraft>) => {
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)));
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const handleRowQtyChange = (key: string, rawQty: string) => {
    const cleanQty = sanitizeTypedPrice(rawQty);
    const parsedNum = parseAmount(cleanQty);
    setRows(prev =>
      prev.map(r => {
        if (r.key !== key) return r;
        if (r.unitRate != null && r.unitRate > 0) {
          const effectiveQty = cleanQty.trim() === '' ? 1 : (parsedNum ?? 0);
          const lineTotal = round2(effectiveQty * r.unitRate);
          return {
            ...r,
            quantity: parsedNum,
            qtyText: cleanQty,
            priceText: lineTotal > 0 ? String(lineTotal) : '',
          };
        }
        return { ...r, quantity: parsedNum, qtyText: cleanQty };
      })
    );
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const handleRowNameChange = (key: string, nextName: string) => {
    setRows(prev =>
      prev.map(r => {
        if (r.key !== key) return r;
        const nextUnit = r.unitManuallySet
          ? r.measureUnit
          : detectSmartMeasureUnit(nextName, r.unit);
        return { ...r, name: nextName, measureUnit: nextUnit };
      })
    );
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const applySpokenRowMeasure = useCallback(
    (rowKey: string, transcript: string) => {
      const parsed = parseSpokenMeasure(transcript);
      if (parsed.quantity === null && parsed.unit === null) return;
      setRows(prev =>
        prev.map(r => {
          if (r.key !== rowKey) return r;
          const nextQty = parsed.quantity ?? r.quantity ?? (parseAmount(r.qtyText) ?? 1);
          const nextQtyText = parsed.quantity != null ? String(parsed.quantity) : r.qtyText;
          const nextUnit = parsed.unit ?? r.measureUnit;
          const nextPriceText =
            r.unitRate != null && r.unitRate > 0 && parsed.quantity != null
              ? String(round2(nextQty * r.unitRate))
              : r.priceText;
          return {
            ...r,
            quantity: nextQty,
            qtyText: nextQtyText,
            priceText: nextPriceText,
            measureUnit: nextUnit,
            unitManuallySet: parsed.unit ? true : r.unitManuallySet,
            showMeasureBox: true,
          };
        })
      );
      setMeasureVoiceError('');
    },
    [setRows]
  );

  const handleToggleMeasureVoice = async (row: BillRowDraft) => {
    unlockWebAudio();
    if (listeningMeasureRowKey === row.key) {
      stopVoiceListening('quick_bill');
      setListeningMeasureRowKey(null);
      setMeasureInterimText('');
      if (!measureProcessedRef.current && measureTranscriptRef.current.trim()) {
        measureProcessedRef.current = true;
        applySpokenRowMeasure(row.key, measureTranscriptRef.current);
      }
      return;
    }
    setMeasureVoiceError('');
    setSlipListening(false);
    setSlipInterimText('');
    measureTranscriptRef.current = '';
    measureProcessedRef.current = false;
    setListeningMeasureRowKey(row.key);
    setMeasureInterimText('');
    const targetLang = row.measureLang ?? voiceLangRef.current;
    await startVoiceListening(
      targetLang,
      (transcript, isFinal) => {
        measureTranscriptRef.current = transcript;
        setMeasureInterimText(transcript);
        applySpokenRowMeasure(row.key, transcript);
        if (isFinal && !measureProcessedRef.current) {
          measureProcessedRef.current = true;
          setListeningMeasureRowKey(null);
          setMeasureInterimText('');
        }
      },
      () => {
        setListeningMeasureRowKey(cur => (cur === row.key ? null : cur));
        setMeasureInterimText('');
        if (!measureProcessedRef.current && measureTranscriptRef.current.trim()) {
          measureProcessedRef.current = true;
          applySpokenRowMeasure(row.key, measureTranscriptRef.current);
        }
      },
      (err) => {
        setListeningMeasureRowKey(cur => (cur === row.key ? null : cur));
        setMeasureInterimText('');
        if (err) setMeasureVoiceError(err);
      },
      { ownerId: 'quick_bill' }
    );
  };

  const handleSwitchPricingTier = (nextTier: BillPricingTier) => {
    if (nextTier === pricingTier) return;
    setPricingTier(nextTier);
    if (rateBookItems.length === 0) return;
    const itemMap = new Map(rateBookItems.map(item => [item.id, item]));
    setRows(prev =>
      prev.map(row => {
        if (!row.rateBookItemId) return row;
        const item = itemMap.get(row.rateBookItemId);
        if (!item) return row;
        const nextRate = rateForTier(item, nextTier);
        const parsedQty = parseAmount(row.qtyText);
        const effectiveQty = row.qtyText.trim() === '' ? 1 : (parsedQty ?? 1);
        const lineTotal = round2(effectiveQty * nextRate);
        return {
          ...row,
          unitRate: nextRate,
          unitCostPrice: item.costPrice ?? null,
          unit: item.unit,
          priceText: lineTotal > 0 ? String(lineTotal) : '',
        };
      })
    );
  };

  const handleRateBookItemsChanged = useCallback(
    (nextItems: RateBookItem[]) => {
      setRateBookItems(nextItems);
      const itemMap = new Map(nextItems.map(item => [item.id, item]));
      setRows(prev =>
        prev.map(row => {
          if (!row.rateBookItemId) return row;
          const updated = itemMap.get(row.rateBookItemId);
          if (!updated) return row;
          const nextRate = rateForTier(updated, pricingTier);
          const parsedQty = parseAmount(row.qtyText);
          const effectiveQty = row.qtyText.trim() === '' ? 1 : (parsedQty ?? 1);
          const lineTotal = round2(effectiveQty * nextRate);
          return {
            ...row,
            name: updated.name,
            unitRate: nextRate,
            unitCostPrice: updated.costPrice ?? null,
            unit: updated.unit,
            priceText: lineTotal > 0 ? String(lineTotal) : '',
          };
        })
      );
    },
    [pricingTier, setRows]
  );

  const handleRateBookChip = (item: RateBookItem) => {
    const unitRate = rateForTier(item, pricingTier);
    const lineTotal = round2(unitRate);
    const nextDraft: BillRowDraft = {
      key: uuidv4(),
      name: item.name,
      quantity: 1,
      qtyText: '1',
      priceText: lineTotal > 0 ? String(lineTotal) : '',
      rateBookItemId: item.id,
      unitRate,
      unitCostPrice: item.costPrice ?? null,
      unit: item.unit,
      measureUnit: detectSmartMeasureUnit(item.name, item.unit),
      unitManuallySet: false,
      showMeasureBox: true,
      measureLang: vaaniLang,
    };
    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.priceText.trim()) {
        return prev.map((r, idx) =>
          idx === prev.length - 1 ? { ...nextDraft, key: r.key } : r
        );
      }
      return [...prev, nextDraft];
    });
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const handleAddRow = () => {
    setRows(prev => [...prev, makeEmptyRow('', vaaniLang)]);
    if (toastMessage) setToastMessage('');
  };

  const handleQuickChip = (vegName: string) => {
    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.priceText.trim()) {
        return prev.map((r, idx) =>
          idx === prev.length - 1
            ? {
                ...r,
                name: vegName,
                measureUnit: detectSmartMeasureUnit(vegName),
                showMeasureBox: true,
                measureLang: r.measureLang ?? vaaniLang,
              }
            : r
        );
      }
      return [...prev, makeEmptyRow(vegName, vaaniLang)];
    });
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const handleRemoveRow = (key: string) => {
    if (listeningMeasureRowKey === key) {
      stopVoiceListening('quick_bill');
      setListeningMeasureRowKey(null);
    }
    setRows(prev => (prev.length <= 1 ? [makeEmptyRow('', vaaniLang)] : prev.filter(r => r.key !== key)));
  };

  const applyParsedReadySlipItems = useCallback(
    (
      parsedItems: ParsedReadySlipItem[],
      options?: { replaceEmptyOnly?: boolean; parsedCustomerName?: string | null }
    ) => {
      if (parsedItems.length === 0) return;
      if (options?.parsedCustomerName && !customerName.trim()) {
        setCustomerName(options.parsedCustomerName);
      }
      const nextDrafts: BillRowDraft[] = parsedItems.map(item => ({
        key: uuidv4(),
        name: item.name,
        quantity: item.qty,
        qtyText: String(item.qty),
        priceText: item.lineTotal > 0 ? String(item.lineTotal) : '',
        rateBookItemId: item.rateBookItemId,
        unitRate: item.unitPrice > 0 ? item.unitPrice : null,
        unitCostPrice: item.unitCostPrice,
        unit: item.rateBookUnit ?? toRateBookUnit(item.unit),
        measureUnit: detectSmartMeasureUnit(item.name, item.rateBookUnit ?? toRateBookUnit(item.unit)),
        unitManuallySet: false,
        showMeasureBox: true,
        measureLang: vaaniLang,
        slipUnit: item.unit,
        canonicalEn: item.canonicalEn,
      }));
      setRows(prev => {
        const nonEmpty = prev.filter(
          r => r.name.trim().length > 0 || (parseAmount(r.priceText) ?? 0) > 0
        );
        if (options?.replaceEmptyOnly === false || nonEmpty.length === 0) {
          return nextDrafts;
        }
        return [...nonEmpty, ...nextDrafts];
      });
      setValidationError('');
    },
    [customerName, setCustomerName, setRows, vaaniLang]
  );

  const commitSpokenReadySlip = (rawTranscript: string, langOverride?: VaaniLang) => {
    const clean = rawTranscript.trim();
    if (!clean) return;
    const targetLang = langOverride ?? voiceLangRef.current;
    const parsed = parseReadySlipText(clean, targetLang, rateBookItems, pricingTier);
    if (parsed.items.length === 0) {
      setSlipVoiceError(slipUi.voiceNoItemsToast);
      return;
    }
    setSlipVoiceError('');
    setSlipVoiceDraft('');
    applyParsedReadySlipItems(parsed.items, {
      replaceEmptyOnly: true,
      parsedCustomerName: parsed.customerName,
    });
    setToastMessage(
      slipUi.voiceAddedToast.replace('{count}', String(parsed.items.length))
    );
    const feedbackText = formatTextForSpeech(
      buildReadySlipSpeechText(parsed.customerName ?? '', parsed.items, false, targetLang),
      targetLang
    );
    setSlipSpeaking(true);
    speakText(
      feedbackText,
      targetLang,
      () => {
        setSlipSpeaking(false);
      },
      VAANI_RATE_NORMAL,
      'quick_bill'
    );
  };

  const commitSpokenReadySlipRef = useRef(commitSpokenReadySlip);
  useEffect(() => {
    commitSpokenReadySlipRef.current = commitSpokenReadySlip;
  });

  const handleSelectVoiceLang = (next: VaaniLang) => {
    unlockWebAudio();
    if (slipListening || listeningMeasureRowKey || listeningSplitCash) {
      stopVoiceListening('quick_bill');
      setSlipListening(false);
      setSlipInterimText('');
      setListeningMeasureRowKey(null);
      setMeasureInterimText('');
      setListeningSplitCash(false);
      setSplitCashInterim('');
    }
    if (slipSpeaking || speakingSplitQuick) {
      stopSpeaking('quick_bill');
      setSlipSpeaking(false);
      setSpeakingSplitQuick(false);
    }
    setVoiceLang(next);
    setVoiceLocale(resolveSttLocale(next) as VoiceSpeechLocale);
  };

  const handleToggleSplitCashMic = async () => {
    unlockWebAudio();
    if (listeningSplitCash) {
      stopVoiceListening('quick_bill');
      setListeningSplitCash(false);
      setSplitCashInterim('');
      if (!splitCashProcessedRef.current && splitCashTranscriptRef.current.trim()) {
        splitCashProcessedRef.current = true;
        const extracted = extractSpokenPrice(splitCashTranscriptRef.current);
        if (extracted) setSplitCashReceivedText(extracted);
      }
      return;
    }
    if (slipSpeaking || speakingSplitQuick) {
      stopSpeaking('quick_bill');
      setSlipSpeaking(false);
      setSpeakingSplitQuick(false);
    }
    setSlipListening(false);
    setListeningMeasureRowKey(null);
    splitCashTranscriptRef.current = '';
    splitCashProcessedRef.current = false;
    setSplitCashInterim('');
    setListeningSplitCash(true);
    await startVoiceListening(
      voiceLangRef.current,
      (transcript, isFinal) => {
        splitCashTranscriptRef.current = transcript;
        setSplitCashInterim(transcript);
        const extracted = extractSpokenPrice(transcript);
        if (extracted) setSplitCashReceivedText(extracted);
        if (isFinal && !splitCashProcessedRef.current) {
          splitCashProcessedRef.current = true;
          setListeningSplitCash(false);
          setSplitCashInterim('');
        }
      },
      () => {
        setListeningSplitCash(false);
        setSplitCashInterim('');
        if (!splitCashProcessedRef.current && splitCashTranscriptRef.current.trim()) {
          splitCashProcessedRef.current = true;
          const extracted = extractSpokenPrice(splitCashTranscriptRef.current);
          if (extracted) setSplitCashReceivedText(extracted);
        }
      },
      (err) => {
        setListeningSplitCash(false);
        setSplitCashInterim('');
        if (err) setValidationError(err);
      },
      { ownerId: 'quick_bill' }
    );
  };

  const handleSpeakQuickSplit = () => {
    unlockWebAudio();
    if (speakingSplitQuick) {
      stopSpeaking('quick_bill');
      setSpeakingSplitQuick(false);
      return;
    }
    if (listeningSplitCash) {
      stopVoiceListening('quick_bill');
      setListeningSplitCash(false);
      setSplitCashInterim('');
    }
    const targetLang = voiceLangRef.current;
    const rawSpeech = buildSplitPaymentSpeech(quickSplitCalc, targetLang);
    const formatted = formatTextForSpeech(rawSpeech, targetLang);
    setSpeakingSplitQuick(true);
    speakText(
      formatted,
      targetLang,
      () => {
        setSpeakingSplitQuick(false);
      },
      VAANI_RATE_NORMAL,
      'quick_bill'
    );
  };

  const handleToggleSpeakFullList = async () => {
    unlockWebAudio();
    setSlipVoiceError('');
    if (slipListening) {
      stopVoiceListening('quick_bill');
      setSlipListening(false);
      if (!slipProcessedRef.current && slipLatestTranscriptRef.current.trim()) {
        slipProcessedRef.current = true;
        const merged = mergeDictatedText(
          slipBaseTextRef.current,
          slipLatestTranscriptRef.current,
          'comma'
        );
        setSlipVoiceDraft(merged);
        commitSpokenReadySlipRef.current(merged, voiceLangRef.current);
      }
      setSlipInterimText('');
      return;
    }

    if (slipSpeaking) {
      stopSpeaking('quick_bill');
      setSlipSpeaking(false);
    }
    slipBaseTextRef.current = slipVoiceDraft;
    slipLatestTranscriptRef.current = '';
    slipProcessedRef.current = false;
    setSlipInterimText('');
    setSlipListening(true);

    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        slipLatestTranscriptRef.current = transcript;
        const merged = mergeDictatedText(slipBaseTextRef.current, transcript, 'comma');
        setSlipInterimText(merged);
        setSlipVoiceDraft(merged);
        if (isFinal && !slipProcessedRef.current) {
          slipProcessedRef.current = true;
          setSlipListening(false);
          setSlipInterimText('');
          commitSpokenReadySlipRef.current(merged, chosenLang);
        }
      },
      () => {
        setSlipListening(false);
        if (!slipProcessedRef.current && slipLatestTranscriptRef.current.trim()) {
          slipProcessedRef.current = true;
          const merged = mergeDictatedText(
            slipBaseTextRef.current,
            slipLatestTranscriptRef.current,
            'comma'
          );
          setSlipVoiceDraft(merged);
          commitSpokenReadySlipRef.current(merged, chosenLang);
        }
        setSlipInterimText('');
      },
      (errMsg) => {
        setSlipListening(false);
        setSlipInterimText('');
        if (errMsg) setSlipVoiceError(errMsg);
      },
      { ownerId: 'quick_bill' }
    );
  };

  const readySlipPreviewItems = useMemo<
    (ParsedReadySlipItem & { rowKey: string })[]
  >(() => {
    return rows
      .filter(r => r.name.trim().length > 0 || (parseAmount(r.priceText) ?? 0) > 0)
      .map(r => {
        const qty = Math.max(0.01, parseAmount(r.qtyText) ?? 1);
        const lineTotal = round2(Math.max(0, parseAmount(r.priceText) ?? 0));
        const unit: ReadySlipUnit = r.slipUnit ?? fromRateBookUnit(r.unit);
        const unitPrice = r.unitRate ?? (qty > 0 ? round2(lineTotal / qty) : 0);
        return {
          rowKey: r.key,
          cropId: null,
          name: r.name.trim() || t.billItemsHeading,
          canonicalEn: r.canonicalEn?.trim() || r.name.trim() || 'Item',
          qty,
          unit,
          unitPrice,
          lineTotal,
          rateBookItemId: r.rateBookItemId ?? null,
          rateBookUnit: r.unit ?? null,
          unitCostPrice: r.unitCostPrice ?? null,
        };
      });
  }, [rows, t.billItemsHeading]);

  const checkedSlipCount = useMemo(
    () => readySlipPreviewItems.filter(it => checkedSlipKeys[it.rowKey]).length,
    [checkedSlipKeys, readySlipPreviewItems]
  );

  const handleReadSlipAloud = () => {
    unlockWebAudio();
    if (slipSpeaking) {
      stopSpeaking('quick_bill');
      setSlipSpeaking(false);
      return;
    }
    if (readySlipPreviewItems.length === 0) return;
    const targetLang = voiceLangRef.current;
    const rawSpeech = buildReadySlipSpeechText(
      customerName,
      readySlipPreviewItems,
      !packingSlipNoPrices,
      targetLang
    );
    const formattedSpeech = formatTextForSpeech(rawSpeech, targetLang);
    setSlipSpeaking(true);
    speakText(
      formattedSpeech,
      targetLang,
      () => {
        setSlipSpeaking(false);
      },
      VAANI_RATE_NORMAL,
      'quick_bill'
    );
  };

  const handleShareReadySlipWhatsApp = async () => {
    if (readySlipPreviewItems.length === 0) return;
    const slipText = buildReadySlipWhatsAppText(
      customerName,
      readySlipPreviewItems,
      pricingTier,
      !packingSlipNoPrices,
      vaaniLang
    );
    try {
      const normalizedDigits = normalizeWhatsAppPhone(customerPhone);
      const waUrl = normalizedDigits
        ? `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(slipText)}`
        : `https://wa.me/?text=${encodeURIComponent(slipText)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      const canOpen = await Linking.canOpenURL(waUrl).catch(() => false);
      if (canOpen) {
        await Linking.openURL(waUrl);
        return;
      }
      const outcome = await shareTextMessage(slipUi.overlayTitle, slipText);
      if (outcome === 'copied') {
        setToastMessage(slipUi.copiedToast);
      }
    } catch {
      const outcome = await shareTextMessage(slipUi.overlayTitle, slipText).catch(() => 'dismissed');
      if (outcome === 'copied') {
        setToastMessage(slipUi.copiedToast);
      }
    }
  };

  const handleLoadCustomerSlipSubmit = () => {
    setLoadSlipError('');
    const parsed = parseReadySlipText(loadSlipInput, vaaniLang, rateBookItems, pricingTier);
    if (parsed.items.length === 0) {
      setLoadSlipError(slipUi.loadEmptyError);
      return;
    }
    applyParsedReadySlipItems(parsed.items, {
      replaceEmptyOnly: true,
      parsedCustomerName: parsed.customerName,
    });
    setShowLoadSlipOverlay(false);
    setLoadSlipInput('');
    setToastMessage(
      slipUi.loadedItemsToast.replace('{count}', String(parsed.items.length))
    );
  };

  const handleGenerateQr = async () => {
    setValidationError('');
    setToastMessage('');

    const filledRows = rows.filter(
      r => r.name.trim().length > 0 || (parseAmount(r.priceText) ?? 0) > 0
    );
    if (filledRows.length === 0) {
      setValidationError(t.billAtLeastOneItemError);
      return;
    }

    const items = filledRows.map((r, idx) => {
      const parsedQty = parseAmount(r.qtyText);
      return {
        name: r.name.trim() || `${t.billItemsHeading} #${idx + 1}`,
        qty: parsedQty !== null && parsedQty > 0 ? parsedQty : 1,
        price: parseAmount(r.priceText) ?? 0,
        ...(r.showMeasureBox !== false && r.measureUnit ? { unit: r.measureUnit } : {}),
        ...(r.unitCostPrice != null && r.unitCostPrice > 0
          ? { unitCostPrice: r.unitCostPrice }
          : {}),
      };
    });

    if (grossPayableBeforeWallet <= 0) {
      setValidationError(t.billInvalidPriceError);
      return;
    }

    Keyboard.dismiss();

    const discountVal =
      discountType === 'percent'
        ? discountPercent
        : discountType === 'flat'
          ? parseAmount(flatDiscountText) ?? 0
          : 0;

    const resolvedPaymentMethod: BillPaymentMethod =
      paymentMethod === 'split'
        ? quickSplitCalc.isFullyCoveredByCash
          ? 'cash'
          : 'split'
        : paymentMethod;
    const resolvedCashPaidAmount =
      resolvedPaymentMethod === 'split'
        ? quickSplitCalc.appliedCashPaid
        : resolvedPaymentMethod === 'cash'
          ? paidAmountNow
          : 0;
    const resolvedUpiPaidAmount =
      resolvedPaymentMethod === 'split'
        ? quickSplitCalc.remainingUpiAmount
        : resolvedPaymentMethod === 'upi'
          ? paidAmountNow
          : 0;
    const initialModalSplitCash =
      paymentMethod === 'split' ? quickSplitCalc.cashReceived : 0;

    if (!db) {
      const fallbackBill = buildFallbackBill({
        workspaceId,
        customerName: customerName.trim() || null,
        customerPhone: customerPhone.trim() || null,
        itemsJson: JSON.stringify(items),
        items,
        totalAmount: totalPayableNow,
        status: 'pending',
        subtotalAmount,
        discountType,
        discountValue: discountVal,
        discountAmount,
        paymentMode,
        paidAmount: paidAmountNow,
        balanceDue: balanceDueNow,
        containerType,
        containerQty,
        containerDepositPerUnit,
        containerDepositTotal,
        containerReturnBy: containerQty > 0 ? containerReturnBy.trim() || null : null,
        containerReturnedQty: 0,
        containerRefundedAmount: 0,
        paymentMethod: resolvedPaymentMethod,
        cashPaidAmount: resolvedCashPaidAmount,
        upiPaidAmount: resolvedUpiPaidAmount,
        pricingTier,
        walletUsed: walletUsedNow,
        walletCredited: walletCreditNow,
      });
      setActiveBillCustomerPhone(customerPhone.trim());
      setActiveBillSplitCash(initialModalSplitCash);
      setActiveBillWalletAfter(
        walletUsedNow > 0 || walletCreditNow > 0 ? projectedWalletBalanceAfter : undefined
      );
      setActiveBill(fallbackBill);
      return;
    }

    setSavingBill(true);
    try {
      const saved = await createCustomerBill(
        db,
        {
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          items,
          totalAmount: totalPayableNow,
          status: 'pending',
          subtotalAmount,
          discountType,
          discountValue: discountVal,
          discountAmount,
          paymentMode,
          paidAmount: paidAmountNow,
          balanceDue: balanceDueNow,
          containerType,
          containerQty,
          containerDepositPerUnit,
          containerDepositTotal,
          containerReturnBy: containerQty > 0 ? containerReturnBy.trim() || null : null,
          paymentMethod: resolvedPaymentMethod,
          cashPaidAmount: resolvedCashPaidAmount,
          upiPaidAmount: resolvedUpiPaidAmount,
          pricingTier,
          walletUsed: walletUsedNow,
          walletCredited: walletCreditNow,
        },
        workspaceId
      );
      setActiveBillCustomerPhone(customerPhone.trim());
      setActiveBillSplitCash(initialModalSplitCash);
      setActiveBillWalletAfter(
        walletUsedNow > 0 || walletCreditNow > 0 ? projectedWalletBalanceAfter : undefined
      );
      setActiveBill(saved);
      void loadRecentBills();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingBill(false);
    }
  };

  const handlePaymentDone = async (bill: CustomerBill) => {
    setUpdatingBillStatus(true);
    try {
      const hasRemainingDue = bill.balanceDue > 0 && bill.paymentMode !== 'paid';
      if (db) {
        await updateCustomerBillPaymentBreakdown(
          db,
          bill.id,
          {
            paymentMethod: bill.paymentMethod,
            cashPaidAmount: bill.cashPaidAmount,
            upiPaidAmount: bill.upiPaidAmount,
          },
          workspaceId
        );
      }
      if (db && !hasRemainingDue && bill.status !== 'paid') {
        await updateCustomerBillStatus(db, bill.id, 'paid', workspaceId);
      }
      if (db && (bill.walletUsed > 0 || bill.walletCredited > 0)) {
        await applyBillWalletChanges(
          db,
          {
            phone: bill.customerPhone || activeBillCustomerPhone,
            customerName: bill.customerName,
            walletUsed: bill.walletUsed,
            walletCredited: bill.walletCredited,
            billId: bill.id,
            billCode: bill.billCode,
          },
          workspaceId
        );
      }
      setActiveBill(null);
      resetFormForNextCustomer();
      setToastMessage(
        hasRemainingDue
          ? t.billUdhaarSavedToast.replace('{due}', formatINR(bill.balanceDue))
          : t.billPaidSuccessToast
      );
      await loadRecentBills();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setUpdatingBillStatus(false);
    }
  };

  const handleCancelBill = async (bill: CustomerBill) => {
    setUpdatingBillStatus(true);
    try {
      if (db && bill.status === 'pending') {
        await updateCustomerBillStatus(db, bill.id, 'cancelled', workspaceId);
      }
      setActiveBill(null);
      await loadRecentBills();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setUpdatingBillStatus(false);
    }
  };

  const handleConfirmCollectDue = async (bill: CustomerBill) => {
    if (!db) return;
    const amount = parseAmount(collectDueAmountText) ?? 0;
    if (amount <= 0) return;

    setBusyActionBillId(bill.id);
    try {
      const res = await recordUdhaarPayment(db, bill.id, amount);
      setCollectDueBillId(null);
      setCollectDueAmountText('');
      if (res.bill.balanceDue <= 0) {
        setToastMessage(
          t.billDueClearedToast.replace('{amount}', formatINR(res.appliedAmount))
        );
      } else {
        setToastMessage(
          t.billDueCollectedToast
            .replace('{amount}', formatINR(res.appliedAmount))
            .replace('{due}', formatINR(res.bill.balanceDue))
        );
      }
      await loadRecentBills();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyActionBillId(null);
    }
  };

  const handleConfirmReturnBags = async (bill: CustomerBill) => {
    if (!db) return;
    const qty = Math.floor(parseAmount(returnBagsQtyText) ?? 0);
    if (qty <= 0) return;

    setBusyActionBillId(bill.id);
    try {
      const res = await recordContainerReturn(db, bill.id, qty);
      setReturnBagsBillId(null);
      setReturnBagsQtyText('');
      setToastMessage(
        t.billRefundHandBackToast
          .replace('{qty}', String(res.returnedNowQty))
          .replace('{amount}', formatINR(res.refundNow))
      );
      await loadRecentBills();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyActionBillId(null);
    }
  };

  const handleOpenProtectedModal = async (target: 'galla' | 'khata') => {
    const needsUnlock = await shouldPromptOwnerLock();
    if (!needsUnlock) {
      if (target === 'galla') setShowGallaModal(true);
      else setShowKhataModal(true);
      return;
    }
    setPendingProtectedModal(target);
  };

  const handleOwnerLockUnlocked = () => {
    const target = pendingProtectedModal;
    setPendingProtectedModal(null);
    if (target === 'galla') setShowGallaModal(true);
    else if (target === 'khata') setShowKhataModal(true);
  };

  const handleCloseModal = () => {
    if (showReadySlipOverlay) {
      stopSpeaking('quick_bill');
      setSlipSpeaking(false);
      setShowReadySlipOverlay(false);
      return;
    }
    if (showLoadSlipOverlay) {
      setShowLoadSlipOverlay(false);
      return;
    }
    if (
      activeBill ||
      showFreshStockModal ||
      showRateBookModal ||
      showGallaModal ||
      showKhataModal ||
      showWholesaleOrdersModal ||
      pendingProtectedModal !== null
    ) {
      return;
    }
    Keyboard.dismiss();
    stopAllVoiceActivity('quick_bill');
    setSlipListening(false);
    setSlipInterimText('');
    setSlipSpeaking(false);
    onClose();
  };

  const activeContainerUnitLabel =
    containerType === 'crate' ? t.billContainerCrates : t.billContainerGunnyBags;

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent
      statusBarTranslucent
      onRequestClose={handleCloseModal}
    >
      <KeyboardAvoidingView
        style={[shared.modalBackdrop, !isMobile && shared.modalBackdropCentered]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.sheet,
            !isMobile && styles.sheetDesktop,
            isMobile && {
              flex: 1,
              width: '100%',
              marginTop: Math.max(topInset, 10),
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <View style={styles.headerBadge}>
                  <Ionicons name="calculator-outline" size={16} color={GREEN} />
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.quickBillTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={2}>
                {t.quickBillSubtitle}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                onPress={() => void handleOpenProtectedModal('khata')}
                style={styles.headerActionPill}
                accessibilityRole="button"
                accessibilityLabel={t.khataBtn}
              >
                <Ionicons name="book-outline" size={15} color={GREEN} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowRateBookModal(true)}
                style={styles.headerActionPill}
                accessibilityRole="button"
                accessibilityLabel={t.rateBookBtn}
              >
                <Ionicons name="pricetags-outline" size={15} color={GREEN} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void handleOpenProtectedModal('galla')}
                style={styles.headerActionPill}
                accessibilityRole="button"
                accessibilityLabel={t.gallaBtn}
              >
                <Ionicons name="cash-outline" size={15} color={GREEN} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowFreshStockModal(true)}
                style={styles.headerActionPill}
                accessibilityRole="button"
                accessibilityLabel={t.freshStockBtn}
              >
                <Ionicons name="share-social-outline" size={15} color={GREEN} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCloseModal}
                hitSlop={8}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={t.cancel}
              >
                <Ionicons name="close" size={22} color={MUTED} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!!toastMessage && (
              <View style={styles.toastBox}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.toastText}>{toastMessage}</Text>
              </View>
            )}

            {/* Shop Name & Owner Name Header (Above Customer Name) */}
            <View style={styles.shopIdentityBanner}>
              <View style={styles.shopIdentityIcon}>
                <Ionicons name="storefront-outline" size={18} color={GREEN} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.shopIdentityName} numberOfLines={1}>
                  {shopIdentity.shopName}
                </Text>
                {(shopIdentity.ownerName || shopIdentity.shopPhone) && (
                  <View style={styles.shopIdentityMetaRow}>
                    {!!shopIdentity.ownerName && (
                      <View style={styles.shopIdentityMetaItem}>
                        <Ionicons name="person-outline" size={12} color={MUTED} />
                        <Text style={styles.shopIdentityMetaText} numberOfLines={1}>
                          {t.billOwnerLabel}: {shopIdentity.ownerName}
                        </Text>
                      </View>
                    )}
                    {!!shopIdentity.shopPhone && (
                      <View style={styles.shopIdentityMetaItem}>
                        <Ionicons name="call-outline" size={12} color={MUTED} />
                        <Text style={styles.shopIdentityMetaText} numberOfLines={1}>
                          {shopIdentity.shopPhone}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>

            {/* Retail / Wholesale Pricing Tier Toggle */}
            <View style={styles.tierToggleCard}>
              <View style={styles.tierHeaderRow}>
                <View style={styles.tierLabelRow}>
                  <Ionicons name="pricetags-outline" size={14} color={GREEN} />
                  <Text style={styles.tierLabelText} numberOfLines={1}>
                    {t.pricingTierLabel}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    unlockWebAudio();
                    stopAllVoiceActivity('quick_bill');
                    setShowWholesaleOrdersModal(true);
                  }}
                  style={styles.tierSuppliersBtn}
                  accessibilityRole="button"
                  accessibilityLabel={tradeRelayUi.headerPillBtn}
                >
                  <Ionicons name="business-outline" size={14} color="#1B5E20" />
                  <Text style={styles.tierSuppliersBtnText} numberOfLines={1}>
                    {tradeRelayUi.headerPillBtn}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.tierSegmented}>
                <TouchableOpacity
                  onPress={() => handleSwitchPricingTier('retail')}
                  style={[
                    styles.tierSegBtn,
                    pricingTier === 'retail' && styles.tierSegBtnActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: pricingTier === 'retail' }}
                >
                  <Ionicons
                    name="basket-outline"
                    size={14}
                    color={pricingTier === 'retail' ? '#FFFFFF' : GREEN}
                  />
                  <Text
                    style={[
                      styles.tierSegText,
                      pricingTier === 'retail' && styles.tierSegTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {t.pricingTierRetail}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleSwitchPricingTier('wholesale')}
                  style={[
                    styles.tierSegBtn,
                    pricingTier === 'wholesale' && styles.tierSegBtnWholesale,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: pricingTier === 'wholesale' }}
                >
                  <Ionicons
                    name="cube-outline"
                    size={14}
                    color={pricingTier === 'wholesale' ? '#FFFFFF' : '#1D4ED8'}
                  />
                  <Text
                    style={[
                      styles.tierSegText,
                      pricingTier === 'wholesale' && styles.tierSegTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {t.pricingTierWholesale}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Optional Customer Name & WhatsApp Number */}
            <View style={styles.card}>
              <FormField
                label={t.customerNameOptionalLabel}
                value={customerName}
                onChangeText={v => {
                  setCustomerName(v);
                  if (dismissedPin && !v.includes(dismissedPin)) {
                    setDismissedPin(null);
                  }
                }}
                placeholder={t.customerNamePlaceholder}
                language={language}
                maxLength={80}
              />
              {activePinLookupInfo && (
                <View style={styles.pinLookupBadge}>
                  <Ionicons name="location-outline" size={14} color={GREEN} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.pinLookupTitle} numberOfLines={1}>
                      {pinUi.badgeTitle} · {activePinLookupInfo.pincode}
                    </Text>
                    <Text style={styles.pinLookupArea} numberOfLines={1}>
                      {activePinLookupInfo.postOffice}, {activePinLookupInfo.district}, {activePinLookupInfo.state}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      const areaLabel =
                        activePinLookupInfo.taluk && activePinLookupInfo.taluk !== activePinLookupInfo.district
                          ? `${activePinLookupInfo.taluk}, ${activePinLookupInfo.district}`
                          : `${activePinLookupInfo.postOffice}, ${activePinLookupInfo.district}`;
                      const alreadyHasArea = customerName
                        .toLowerCase()
                        .includes(activePinLookupInfo.district.toLowerCase());
                      if (!alreadyHasArea) {
                        const nextVal = `${customerName.trim()} (${areaLabel})`.slice(0, 80);
                        setCustomerName(nextVal);
                      }
                      setDismissedPin(activePinLookupInfo.pincode);
                      setPinLookupInfo(null);
                      setToastMessage(pinUi.appliedToast);
                    }}
                    style={styles.pinApplyBtn}
                    accessibilityRole="button"
                    accessibilityLabel={pinUi.applyBtn}
                  >
                    <Ionicons name="checkmark-outline" size={13} color="#FFFFFF" />
                    <Text style={styles.pinApplyBtnText}>{pinUi.applyBtn}</Text>
                  </TouchableOpacity>
                </View>
              )}
              <FormField
                label={t.billCustomerWhatsappLabel}
                value={customerPhone}
                onChangeText={v => {
                  setCustomerPhone(v.replace(/[^0-9+ ]/g, ''));
                  setApplyWallet(false);
                }}
                placeholder={t.billCustomerWhatsappPlaceholder}
                keyboardType="phone-pad"
                language={language}
                maxLength={15}
              />

              {/* Available Customer Wallet Balance + 1-Tap Apply Toggle */}
              {availableWalletBalance > 0 && (
                <View style={styles.walletFoundBanner}>
                  <View style={styles.walletFoundLeft}>
                    <View style={styles.walletFoundIcon}>
                      <Ionicons name="wallet-outline" size={16} color="#0F766E" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.walletFoundLabel}>{t.walletBalanceLabel}</Text>
                      <Text style={styles.walletFoundAmt}>
                        {formatINR(availableWalletBalance)}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setApplyWallet(prev => !prev)}
                    style={[
                      styles.walletApplyBtn,
                      applyWallet && styles.walletApplyBtnActive,
                    ]}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={applyWallet ? 'checkmark-circle' : 'add-circle-outline'}
                      size={15}
                      color={applyWallet ? '#FFFFFF' : '#0F766E'}
                    />
                    <Text
                      style={[
                        styles.walletApplyBtnText,
                        applyWallet && styles.walletApplyBtnTextActive,
                      ]}
                    >
                      {applyWallet
                        ? `${t.walletAppliedBtn} (-${formatINR(walletUsedNow)})`
                        : t.walletApplyBtn.replace(
                            '{amount}',
                            formatINR(
                              grossPayableBeforeWallet > 0
                                ? Math.min(availableWalletBalance, grossPayableBeforeWallet)
                                : availableWalletBalance
                            )
                          )}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Dynamic Items List + Evening Clearance Discount */}
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="basket-outline" size={16} color={GREEN} />
                  <Text style={styles.sectionHeading}>
                    {t.billItemsHeading} ({rows.length})
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {discountAmount > 0 && (
                    <Text style={styles.strikeSubtotal}>{formatINR(subtotalAmount)}</Text>
                  )}
                  <Text style={styles.sectionTotal}>{formatINR(produceNetTotal)}</Text>
                </View>
              </View>

              {/* Saved Rate Book Chips */}
              <View style={styles.rateBookStripHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="pricetags-outline" size={13} color={GREEN} />
                  <Text style={styles.rateBookStripTitle}>{t.rateBookChipsHeading}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowRateBookModal(true)}
                  style={styles.rateBookManageLink}
                >
                  <Ionicons name="settings-outline" size={12} color={GREEN} />
                  <Text style={styles.rateBookManageText}>{t.rateBookManageBtn}</Text>
                </TouchableOpacity>
              </View>
              {rateBookItems.length > 0 && (
                <PortableHorizontalBar contentContainerStyle={styles.quickChipsRow}>
                  {rateBookItems.map(item => {
                    const activeRate = rateForTier(item, pricingTier);
                    const unitLbl = getRateBookUnitLabel(item.unit, t);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => handleRateBookChip(item)}
                        style={[
                          styles.rateBookChip,
                          pricingTier === 'wholesale' && styles.rateBookChipWholesale,
                        ]}
                      >
                        <Ionicons
                          name="add"
                          size={13}
                          color={pricingTier === 'wholesale' ? '#1D4ED8' : GREEN}
                        />
                        <Text style={styles.rateBookChipName}>{item.name}</Text>
                        {activeRate > 0 && (
                          <Text
                            style={[
                              styles.rateBookChipPrice,
                              pricingTier === 'wholesale' && { color: '#1D4ED8' },
                            ]}
                          >
                            ₹{activeRate}
                            {unitLbl}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </PortableHorizontalBar>
              )}

              {/* Quick Vegetable Chips */}
              <PortableHorizontalBar contentContainerStyle={styles.quickChipsRow}>
                {quickVegetableNames[language].map(veg => (
                  <TouchableOpacity
                    key={veg}
                    onPress={() => handleQuickChip(veg)}
                    style={styles.quickChip}
                  >
                    <Ionicons name="add" size={13} color={GREEN} />
                    <Text style={styles.quickChipText}>{veg}</Text>
                  </TouchableOpacity>
                ))}
              </PortableHorizontalBar>

              {/* Voice Ready-Slip Bar (1-Breath Mic + Counter Ready-Slip View + Wholesaler Load Slip) */}
              <View style={styles.readySlipBar}>
                <View style={styles.readySlipBarHeader}>
                  <Ionicons name="sparkles-outline" size={14} color={GREEN} />
                  <Text style={styles.readySlipBarTitle}>{slipUi.barTitle}</Text>
                </View>
                <VoiceLanguageBar
                  selectedLang={voiceLang}
                  onSelectLang={handleSelectVoiceLang}
                  accessibilityLabel="Select voice language for quick bill"
                />
                <View style={styles.readySlipActionsRow}>
                  <TouchableOpacity
                    onPress={() => void handleToggleSpeakFullList()}
                    style={[
                      styles.readySlipMicBtn,
                      slipListening && styles.readySlipMicBtnActive,
                    ]}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`${
                      slipListening ? slipUi.stopListeningBtn : slipUi.speakListBtn
                    } (${activeSttLocale})`}
                  >
                    <Ionicons
                      name={slipListening ? 'stop-circle' : 'mic-outline'}
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.readySlipMicBtnText} numberOfLines={1}>
                      {slipListening ? slipUi.stopListeningBtn : slipUi.speakListBtn}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      unlockWebAudio();
                      setShowReadySlipOverlay(true);
                    }}
                    style={styles.readySlipSecondaryBtn}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={slipUi.readySlipViewBtn}
                  >
                    <Ionicons name="checkbox-outline" size={15} color={GREEN} />
                    <Text style={styles.readySlipSecondaryBtnText} numberOfLines={1}>
                      {slipUi.readySlipViewBtn}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setLoadSlipError('');
                      setShowLoadSlipOverlay(true);
                    }}
                    style={styles.readySlipLoadBtn}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={slipUi.loadSlipBtn}
                  >
                    <Ionicons name="download-outline" size={15} color="#1D4ED8" />
                    <Text style={styles.readySlipLoadBtnText} numberOfLines={1}>
                      {slipUi.loadSlipBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                {(slipListening || slipVoiceDraft.trim().length > 0) && (
                  <View style={styles.slipDraftRow}>
                    <TextInput
                      value={slipVoiceDraft}
                      onChangeText={setSlipVoiceDraft}
                      placeholder={slipUi.listeningHint}
                      placeholderTextColor="#94A3B8"
                      style={[
                        styles.slipDraftInput,
                        slipListening && styles.slipDraftInputListening,
                      ]}
                    />
                    {!slipListening && slipVoiceDraft.trim().length > 0 && (
                      <TouchableOpacity
                        onPress={() => commitSpokenReadySlip(slipVoiceDraft, voiceLang)}
                        style={styles.slipDraftAddBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t.addBillItemBtn}
                      >
                        <Ionicons name="add-outline" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {slipListening && (
                  <View style={styles.slipListeningStrip}>
                    <View style={styles.listeningDot} />
                    <Text style={styles.slipListeningText} numberOfLines={2}>
                      {slipInterimText || slipUi.listeningHint}
                    </Text>
                    <View style={styles.slipLocaleBadge}>
                      <Text style={styles.slipLocaleText}>{activeSttLocale}</Text>
                    </View>
                  </View>
                )}

                {!slipListening && !!slipVoiceError && (
                  <View style={styles.voiceErrorBanner}>
                    <Ionicons name="information-circle-outline" size={14} color="#B45309" />
                    <Text style={styles.voiceErrorText}>{slipVoiceError}</Text>
                  </View>
                )}
              </View>

              {/* Voice Status Banner for Inline Row Inputs */}
              {rowVoiceStatus.isListening && (
                <View style={styles.listeningBanner}>
                  <View style={styles.listeningDot} />
                  <Text style={styles.listeningText}>{rowVoiceStatus.listeningLabel}</Text>
                </View>
              )}
              {!rowVoiceStatus.isListening && !!rowVoiceStatus.errorMessage && (
                <View style={styles.voiceErrorBanner}>
                  <Ionicons name="information-circle-outline" size={15} color="#B45309" />
                  <Text style={styles.voiceErrorText}>{rowVoiceStatus.errorMessage}</Text>
                </View>
              )}

              {/* Item Rows */}
              <View style={styles.rowsContainer}>
                {rows.map((row, idx) => {
                  const hasRateBookRate = row.unitRate != null && row.unitRate > 0;
                  const unitLbl = row.unit ? getRateBookUnitLabel(row.unit, t) : '';
                  const currentQtyNum = parseAmount(row.qtyText) ?? 1;
                  const billDiscountFactor =
                    subtotalAmount > 0 && discountAmount > 0
                      ? Math.max(0, 1 - discountAmount / subtotalAmount)
                      : 1;
                  const rowPriceNum = parseAmount(row.priceText) ?? 0;
                  const effectiveUnitPrice =
                    rowPriceNum > 0 && currentQtyNum > 0
                      ? (rowPriceNum * billDiscountFactor) / currentQtyNum
                      : 0;
                  const isBelowCost =
                    row.unitCostPrice != null &&
                    row.unitCostPrice > 0 &&
                    rowPriceNum > 0 &&
                    effectiveUnitPrice < row.unitCostPrice - 0.005;
                  return (
                    <View key={row.key} style={styles.itemRowWrap}>
                      <View style={styles.itemRowCard}>
                        <View style={styles.indexPill}>
                          <Text style={styles.indexPillText}>{idx + 1}</Text>
                        </View>

                        {/* Item Name + Voice Mic */}
                        <VoiceTextInput
                          value={row.name}
                          onChangeText={v => handleRowNameChange(row.key, v)}
                          placeholder={t.billItemNamePlaceholder}
                          placeholderTextColor="#94A3B8"
                          language={language}
                          maxLength={80}
                          compact
                          onStatusChange={setRowVoiceStatus}
                          containerStyle={styles.itemNameBox}
                          inputStyle={styles.rowTextInput}
                        />

                        {/* Price ₹ + Voice Number Extractor Mic */}
                        <VoiceTextInput
                          value={row.priceText}
                          onChangeText={v => updateRow(row.key, { priceText: v })}
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          numericMode="decimal"
                          language={language}
                          maxLength={10}
                          compact
                          onStatusChange={setRowVoiceStatus}
                          leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                          containerStyle={styles.itemPriceBox}
                          inputStyle={styles.priceTextInput}
                        />

                        {/* Remove Row Icon */}
                        <TouchableOpacity
                          onPress={() => handleRemoveRow(row.key)}
                          style={styles.removeRowBtn}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={t.delete}
                        >
                          <Ionicons name="trash-outline" size={17} color={DANGER} />
                        </TouchableOpacity>
                      </View>

                      {/* Editable Quantity + Measure Unit Box with Cancel/Restore & 7-Language Voice Mic */}
                      {row.showMeasureBox !== false ? (
                        <View style={styles.measureBox}>
                          <View style={styles.measureTopRow}>
                            <View style={styles.measureQtyStepper}>
                              <TouchableOpacity
                                onPress={() => {
                                  const next = Math.max(0.5, round2(currentQtyNum - 1));
                                  handleRowQtyChange(row.key, String(next));
                                }}
                                style={styles.qtyStepBtn}
                                hitSlop={4}
                              >
                                <Ionicons name="remove" size={13} color={GREEN} />
                              </TouchableOpacity>
                              <TextInput
                                value={row.qtyText}
                                onChangeText={v => handleRowQtyChange(row.key, v)}
                                placeholder="1"
                                placeholderTextColor="#94A3B8"
                                keyboardType="decimal-pad"
                                maxLength={7}
                                style={styles.measureQtyInput}
                              />
                              <TouchableOpacity
                                onPress={() => {
                                  const next = round2(currentQtyNum + 1);
                                  handleRowQtyChange(row.key, String(next));
                                }}
                                style={styles.qtyStepBtn}
                                hitSlop={4}
                              >
                                <Ionicons name="add" size={13} color={GREEN} />
                              </TouchableOpacity>
                            </View>

                            <View style={styles.activeUnitPill}>
                              <Text style={styles.activeUnitPillText}>
                                {measureUi.unitLabels[row.measureUnit]}
                              </Text>
                            </View>

                            {hasRateBookRate && (
                              <Text style={styles.rateCalcHint} numberOfLines={1}>
                                × ₹{row.unitRate}
                                {unitLbl}
                              </Text>
                            )}

                            <View style={{ flex: 1 }} />

                            <TouchableOpacity
                              onPress={() => {
                                const nextLang = getNextMeasureLang(row.measureLang ?? vaaniLang);
                                updateRow(row.key, { measureLang: nextLang });
                              }}
                              style={styles.measureLangBtn}
                              accessibilityRole="button"
                              accessibilityLabel={measureUi.switchLangA11y}
                              hitSlop={4}
                            >
                              <Text style={styles.measureLangBtnText}>
                                {getMeasureLangBadge(row.measureLang ?? vaaniLang)}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={() => void handleToggleMeasureVoice(row)}
                              style={[
                                styles.measureMicBtn,
                                listeningMeasureRowKey === row.key && styles.measureMicBtnActive,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={
                                listeningMeasureRowKey === row.key
                                  ? measureUi.stopMeasureMicA11y
                                  : measureUi.speakMeasureA11y
                              }
                              hitSlop={4}
                            >
                              <Ionicons
                                name={listeningMeasureRowKey === row.key ? 'mic-off' : 'mic'}
                                size={15}
                                color={listeningMeasureRowKey === row.key ? '#FFFFFF' : GREEN}
                              />
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={() => {
                                if (listeningMeasureRowKey === row.key) {
                                  stopVoiceListening('quick_bill');
                                  setListeningMeasureRowKey(null);
                                  setMeasureInterimText('');
                                }
                                updateRow(row.key, { showMeasureBox: false });
                              }}
                              style={styles.measureCloseBtn}
                              accessibilityRole="button"
                              accessibilityLabel={measureUi.removeMeasureBoxA11y}
                              hitSlop={6}
                            >
                              <Ionicons name="close-circle-outline" size={18} color={MUTED} />
                            </TouchableOpacity>
                          </View>

                          {listeningMeasureRowKey === row.key && (
                            <View style={styles.measureListenRow}>
                              <View style={styles.listeningDot} />
                              <Text style={styles.measureListenText} numberOfLines={1}>
                                {measureInterimText || measureUi.listeningHint}
                              </Text>
                            </View>
                          )}

                          {!!measureVoiceError && listeningMeasureRowKey === null && (
                            <Text style={styles.measureErrText} numberOfLines={1}>
                              {measureVoiceError}
                            </Text>
                          )}

                          <PortableHorizontalBar wrapOnDesktop>
                            {ITEM_MEASURE_UNITS.map(u => {
                              const activeUnit = row.measureUnit === u;
                              return (
                                <TouchableOpacity
                                  key={u}
                                  onPress={() =>
                                    updateRow(row.key, {
                                      measureUnit: u,
                                      unitManuallySet: true,
                                    })
                                  }
                                  style={[
                                    styles.unitChip,
                                    activeUnit && styles.unitChipActive,
                                  ]}
                                  accessibilityRole="radio"
                                  accessibilityState={{ selected: activeUnit }}
                                >
                                  <Text
                                    style={[
                                      styles.unitChipText,
                                      activeUnit && styles.unitChipTextActive,
                                    ]}
                                  >
                                    {measureUi.unitLabels[u]}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </PortableHorizontalBar>
                        </View>
                      ) : (
                        <TouchableOpacity
                          onPress={() => updateRow(row.key, { showMeasureBox: true })}
                          style={styles.restoreMeasureChip}
                          accessibilityRole="button"
                          accessibilityLabel={measureUi.addQtyUnitBtn}
                        >
                          <Ionicons name="add-circle-outline" size={14} color={GREEN} />
                          <Text style={styles.restoreMeasureChipText}>
                            {measureUi.addQtyUnitBtn}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {isBelowCost && (
                        <View style={styles.belowCostWarnRow}>
                          <Ionicons name="warning-outline" size={13} color="#B45309" />
                          <Text style={styles.belowCostWarnText}>{t.billBelowCostWarning}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {!!validationError && (
                <Text style={[shared.fieldError, { marginTop: 8 }]}>{validationError}</Text>
              )}

              <TouchableOpacity onPress={handleAddRow} style={styles.addItemBtn}>
                <Ionicons name="add-circle-outline" size={18} color={GREEN} />
                <Text style={styles.addItemBtnText}>{t.addBillItemBtn}</Text>
              </TouchableOpacity>

              {/* Evening Clearance / Quick Discount Chips */}
              <View style={styles.subSectionDivider} />
              <View style={styles.miniHeaderRow}>
                <Ionicons name="pricetag-outline" size={14} color={GREEN} />
                <Text style={styles.miniHeaderText}>{t.billDiscountHeading}</Text>
              </View>
              <View style={styles.chipWrapRow}>
                <TouchableOpacity
                  onPress={() => {
                    setDiscountType('none');
                    setDiscountPercent(0);
                  }}
                  style={[
                    styles.modeChip,
                    discountType === 'none' && styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      discountType === 'none' && styles.modeChipTextActive,
                    ]}
                  >
                    {t.billDiscountNone}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setDiscountType('percent');
                    setDiscountPercent(10);
                  }}
                  style={[
                    styles.modeChip,
                    discountType === 'percent' &&
                      discountPercent === 10 &&
                      styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      discountType === 'percent' &&
                        discountPercent === 10 &&
                        styles.modeChipTextActive,
                    ]}
                  >
                    {t.billDiscount10Off}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setDiscountType('percent');
                    setDiscountPercent(20);
                  }}
                  style={[
                    styles.modeChip,
                    discountType === 'percent' &&
                      discountPercent === 20 &&
                      styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      discountType === 'percent' &&
                        discountPercent === 20 &&
                        styles.modeChipTextActive,
                    ]}
                  >
                    {t.billDiscount20Off}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setDiscountType('flat');
                    setDiscountPercent(0);
                  }}
                  style={[
                    styles.modeChip,
                    discountType === 'flat' && styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      discountType === 'flat' && styles.modeChipTextActive,
                    ]}
                  >
                    {t.billDiscountFlatOff}
                  </Text>
                </TouchableOpacity>
              </View>

              {discountType === 'flat' && (
                <VoiceTextInput
                  value={flatDiscountText}
                  onChangeText={setFlatDiscountText}
                  placeholder={t.billDiscountFlatPlaceholder}
                  placeholderTextColor="#94A3B8"
                  numericMode="decimal"
                  language={language}
                  maxLength={8}
                  compact
                  onStatusChange={setRowVoiceStatus}
                  leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                  containerStyle={styles.flatDiscountInputRow}
                  inputStyle={styles.inlineNumericInput}
                />
              )}

              {discountAmount > 0 && (
                <View style={styles.discountSavedStrip}>
                  <Text style={styles.discountSavedLeft}>
                    {t.billSubtotalLabel}:{' '}
                    <Text style={styles.strikeSubtotal}>{formatINR(subtotalAmount)}</Text>
                  </Text>
                  <Text style={styles.discountSavedRight}>
                    {t.billClearanceSavingsLabel}: -{formatINR(discountAmount)}
                  </Text>
                </View>
              )}
            </View>

            {/* Collapsible Gunny Bag / Crate Deposit Section */}
            <View style={styles.card}>
              <TouchableOpacity
                onPress={() => setDepositExpanded(v => !v)}
                style={styles.collapseHeader}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                  <Ionicons name="cube-outline" size={16} color="#1D4ED8" />
                  <Text style={styles.sectionHeading}>{t.billDepositToggleHeading}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {containerDepositTotal > 0 && (
                    <View style={styles.depositMiniBadge}>
                      <Text style={styles.depositMiniBadgeText}>
                        +{formatINR(containerDepositTotal)}
                      </Text>
                    </View>
                  )}
                  <Ionicons
                    name={depositExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={MUTED}
                  />
                </View>
              </TouchableOpacity>

              {depositExpanded && (
                <View style={{ marginTop: 10, gap: 10 }}>
                  <Text style={styles.depositHintText}>{t.billDepositSeparateHint}</Text>

                  {/* Type Selector: Gunny Bag / Crate */}
                  <View style={styles.chipWrapRow}>
                    <TouchableOpacity
                      onPress={() => setContainerType('gunny_bag')}
                      style={[
                        styles.modeChip,
                        containerType === 'gunny_bag' && styles.blueChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          containerType === 'gunny_bag' && styles.modeChipTextActive,
                        ]}
                      >
                        {t.billContainerGunnyBag}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setContainerType('crate')}
                      style={[
                        styles.modeChip,
                        containerType === 'crate' && styles.blueChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          containerType === 'crate' && styles.modeChipTextActive,
                        ]}
                      >
                        {t.billContainerCrate}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Qty & Deposit per Unit */}
                  <View style={[styles.twoColRow, isMobile && { flexDirection: 'column' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniFieldLabel}>{t.billContainerQtyLabel}</Text>
                      <VoiceTextInput
                        value={containerQtyText}
                        onChangeText={setContainerQtyText}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        numericMode="integer"
                        language={language}
                        maxLength={4}
                        compact
                        onStatusChange={setRowVoiceStatus}
                        containerStyle={styles.flatDiscountInputRow}
                        inputStyle={styles.inlineNumericInput}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniFieldLabel}>
                        {t.billContainerDepositUnitLabel}
                      </Text>
                      <VoiceTextInput
                        value={containerDepositUnitText}
                        onChangeText={setContainerDepositUnitText}
                        placeholder="30"
                        placeholderTextColor="#94A3B8"
                        numericMode="decimal"
                        language={language}
                        maxLength={6}
                        compact
                        onStatusChange={setRowVoiceStatus}
                        containerStyle={styles.flatDiscountInputRow}
                        inputStyle={styles.inlineNumericInput}
                      />
                    </View>
                  </View>

                  {/* Return By Deadline Chips + Custom Input */}
                  <View style={{ gap: 6 }}>
                    <Text style={styles.miniFieldLabel}>{t.billContainerReturnByLabel}</Text>
                    <View style={styles.chipWrapRow}>
                      <TouchableOpacity
                        onPress={() =>
                          setContainerReturnBy(formatReturnDeadlinePreset('today_evening'))
                        }
                        style={styles.deadlineChip}
                      >
                        <Text style={styles.deadlineChipText}>
                          {t.billReturnTodayEvening}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          setContainerReturnBy(formatReturnDeadlinePreset('tomorrow'))
                        }
                        style={styles.deadlineChip}
                      >
                        <Text style={styles.deadlineChipText}>{t.billReturnTomorrow}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          setContainerReturnBy(formatReturnDeadlinePreset('three_days'))
                        }
                        style={styles.deadlineChip}
                      >
                        <Text style={styles.deadlineChipText}>{t.billReturnThreeDays}</Text>
                      </TouchableOpacity>
                    </View>
                    <VoiceTextInput
                      value={containerReturnBy}
                      onChangeText={setContainerReturnBy}
                      placeholder={t.billReturnCustomPlaceholder}
                      placeholderTextColor="#94A3B8"
                      language={language}
                      maxLength={24}
                      compact
                      onStatusChange={setRowVoiceStatus}
                      containerStyle={{ backgroundColor: '#FFFFFF' }}
                    />
                  </View>

                  {containerQty > 0 && containerDepositTotal > 0 && (
                    <View style={styles.depositCalcBanner}>
                      <Ionicons name="shield-checkmark-outline" size={15} color="#1D4ED8" />
                      <Text style={styles.depositCalcText}>
                        {containerQty} {activeContainerUnitLabel} ×{' '}
                        {formatINR(containerDepositPerUnit)} = {formatINR(containerDepositTotal)}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Payment Mode: Full Paid / Partial Pay / Full Udhaar */}
            <View style={styles.card}>
              <View style={styles.miniHeaderRow}>
                <Ionicons name="wallet-outline" size={15} color={GREEN} />
                <Text style={styles.sectionHeading}>{t.billPaymentModeHeading}</Text>
              </View>

              <View style={[styles.chipWrapRow, { marginTop: 8 }]}>
                <TouchableOpacity
                  onPress={() => setPaymentMode('paid')}
                  style={[
                    styles.payModeBtn,
                    paymentMode === 'paid' && styles.payModeBtnPaid,
                  ]}
                >
                  <Text
                    style={[
                      styles.payModeBtnText,
                      paymentMode === 'paid' && styles.modeChipTextActive,
                    ]}
                  >
                    {t.billModeFullPaid}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setPaymentMode('partial')}
                  style={[
                    styles.payModeBtn,
                    paymentMode === 'partial' && styles.payModeBtnPartial,
                  ]}
                >
                  <Text
                    style={[
                      styles.payModeBtnText,
                      paymentMode === 'partial' && styles.modeChipTextActive,
                    ]}
                  >
                    {t.billModePartialPay}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setPaymentMode('udhaar')}
                  style={[
                    styles.payModeBtn,
                    paymentMode === 'udhaar' && styles.payModeBtnUdhaar,
                  ]}
                >
                  <Text
                    style={[
                      styles.payModeBtnText,
                      paymentMode === 'udhaar' && styles.modeChipTextActive,
                    ]}
                  >
                    {t.billModeFullUdhaar}
                  </Text>
                </TouchableOpacity>
              </View>

              {(paymentMode === 'paid' || paymentMode === 'partial') && (
                <View style={styles.paymentMethodRow}>
                  <Text style={styles.paymentMethodLabel}>{t.billPaymentMethodLabel}:</Text>
                  <View style={styles.paymentMethodChips}>
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('cash')}
                      style={[
                        styles.methodChip,
                        paymentMethod === 'cash' && styles.methodChipCashActive,
                      ]}
                    >
                      <Ionicons
                        name="cash-outline"
                        size={14}
                        color={paymentMethod === 'cash' ? '#FFFFFF' : GREEN}
                      />
                      <Text
                        style={[
                          styles.methodChipText,
                          paymentMethod === 'cash' && styles.modeChipTextActive,
                        ]}
                      >
                        {t.billPaymentMethodCash}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('upi')}
                      style={[
                        styles.methodChip,
                        paymentMethod === 'upi' && styles.methodChipUpiActive,
                      ]}
                    >
                      <Ionicons
                        name="qr-code-outline"
                        size={14}
                        color={paymentMethod === 'upi' ? '#FFFFFF' : '#1D4ED8'}
                      />
                      <Text
                        style={[
                          styles.methodChipText,
                          paymentMethod === 'upi' && styles.modeChipTextActive,
                        ]}
                      >
                        {t.billPaymentMethodUpi}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('split')}
                      style={[
                        styles.methodChip,
                        paymentMethod === 'split' && styles.methodChipSplitActive,
                      ]}
                    >
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={14}
                        color={paymentMethod === 'split' ? '#FFFFFF' : '#1D4ED8'}
                      />
                      <Text
                        style={[
                          styles.methodChipText,
                          paymentMethod === 'split' && styles.modeChipTextActive,
                        ]}
                      >
                        {upiUi.splitPaymentOption}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {(paymentMode === 'paid' || paymentMode === 'partial') && paymentMethod === 'split' && (
                <View style={styles.quickSplitCard}>
                  <View style={styles.quickSplitHeader}>
                    <View style={styles.quickSplitTitleWrap}>
                      <Ionicons name="swap-horizontal-outline" size={14} color="#1D4ED8" />
                      <Text style={styles.quickSplitTitle} numberOfLines={1}>
                        {upiUi.splitCardTitle}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleSpeakQuickSplit}
                      style={[
                        styles.quickSplitSpeakBtn,
                        speakingSplitQuick && styles.quickSplitSpeakBtnActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${
                        speakingSplitQuick ? upiUi.splitStopSpeakBtn : upiUi.splitSpeakBtn
                      } (${activeTtsLocale})`}
                    >
                      <Ionicons
                        name={speakingSplitQuick ? 'stop-circle-outline' : 'volume-high-outline'}
                        size={13}
                        color={speakingSplitQuick ? '#FFFFFF' : '#1D4ED8'}
                      />
                      <Text
                        style={[
                          styles.quickSplitSpeakText,
                          speakingSplitQuick && { color: '#FFFFFF' },
                        ]}
                        numberOfLines={1}
                      >
                        {speakingSplitQuick ? upiUi.splitStopSpeakBtn : upiUi.splitSpeakBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.miniFieldLabel}>{upiUi.splitCashReceivedLabel}</Text>
                  <View
                    style={[
                      styles.quickSplitInputRow,
                      listeningSplitCash && styles.quickSplitInputRowListening,
                    ]}
                  >
                    <Text style={styles.rupeePrefix}>₹</Text>
                    <TextInput
                      value={splitCashReceivedText}
                      onChangeText={(v) => setSplitCashReceivedText(sanitizeTypedPrice(v))}
                      placeholder={upiUi.splitCashPlaceholder}
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                      maxLength={10}
                      style={styles.quickSplitTextInput}
                    />
                    {splitCashReceivedText.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSplitCashReceivedText('')}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={upiUi.splitClearCashBtn}
                      >
                        <Ionicons name="close-circle" size={16} color={MUTED} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => void handleToggleSplitCashMic()}
                      style={[
                        styles.quickSplitMicBtn,
                        listeningSplitCash && styles.quickSplitMicBtnActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${upiUi.splitMicA11y} (${activeSttLocale})`}
                    >
                      <Ionicons
                        name={listeningSplitCash ? 'stop-circle' : 'mic-outline'}
                        size={15}
                        color={listeningSplitCash ? '#FFFFFF' : GREEN}
                      />
                    </TouchableOpacity>
                  </View>

                  {listeningSplitCash && (
                    <View style={styles.slipListeningStrip}>
                      <View style={styles.listeningDot} />
                      <Text style={styles.slipListeningText} numberOfLines={1}>
                        {splitCashInterim || upiUi.splitListeningHint}
                      </Text>
                      <View style={styles.slipLocaleBadge}>
                        <Text style={styles.slipLocaleText}>{activeSttLocale}</Text>
                      </View>
                    </View>
                  )}

                  <PortableHorizontalBar contentContainerStyle={styles.quickChipsRow}>
                    {SPLIT_CASH_PRESETS.map((amt) => {
                      const active = quickSplitCashNum === amt;
                      return (
                        <TouchableOpacity
                          key={amt}
                          onPress={() => setSplitCashReceivedText(String(amt))}
                          style={[
                            styles.quickSplitPresetChip,
                            active && styles.quickSplitPresetChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickSplitPresetText,
                              active && styles.quickSplitPresetTextActive,
                            ]}
                          >
                            ₹{amt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {splitCashReceivedText.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSplitCashReceivedText('')}
                        style={styles.quickSplitClearChip}
                      >
                        <Text style={styles.quickSplitClearText}>{upiUi.splitClearCashBtn}</Text>
                      </TouchableOpacity>
                    )}
                  </PortableHorizontalBar>

                  <View style={styles.quickSplitSummaryRow}>
                    <View style={styles.quickSplitStat}>
                      <Text style={styles.quickSplitStatLabel} numberOfLines={1}>
                        {upiUi.splitBillTotalLabel}
                      </Text>
                      <Text style={styles.quickSplitStatVal}>
                        {formatINR(quickSplitCalc.billTotal)}
                      </Text>
                    </View>
                    <View style={styles.quickSplitStat}>
                      <Text style={styles.quickSplitStatLabel} numberOfLines={1}>
                        {upiUi.splitCashPaidLabel}
                      </Text>
                      <Text style={[styles.quickSplitStatVal, { color: GREEN }]}>
                        {formatINR(quickSplitCalc.cashReceived)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.quickSplitStat,
                        styles.quickSplitStatAccent,
                        quickSplitCalc.isFullyCoveredByCash && styles.quickSplitStatDone,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickSplitStatLabel,
                          { color: quickSplitCalc.isFullyCoveredByCash ? GREEN : '#1D4ED8' },
                        ]}
                        numberOfLines={2}
                      >
                        {quickSplitCalc.isFullyCoveredByCash
                          ? upiUi.splitReturnChangeLabel
                          : upiUi.splitUpiBalanceLabel}
                      </Text>
                      <Text
                        style={[
                          styles.quickSplitStatVal,
                          { color: quickSplitCalc.isFullyCoveredByCash ? GREEN : '#1D4ED8' },
                        ]}
                      >
                        {formatINR(
                          quickSplitCalc.isFullyCoveredByCash
                            ? quickSplitCalc.returnChange
                            : quickSplitCalc.remainingUpiAmount
                        )}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {paymentMode === 'partial' && (
                <View style={[styles.twoColRow, { marginTop: 10 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniFieldLabel}>{t.billPaidNowLabel}</Text>
                    <VoiceTextInput
                      value={paidNowText}
                      onChangeText={setPaidNowText}
                      placeholder="0"
                      placeholderTextColor="#94A3B8"
                      numericMode="decimal"
                      language={language}
                      maxLength={10}
                      compact
                      onStatusChange={setRowVoiceStatus}
                      leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                      containerStyle={styles.paidNowInputWrap}
                      inputStyle={styles.inlineNumericInput}
                    />
                  </View>
                  <View style={styles.duePreviewBox}>
                    <Text style={styles.duePreviewLabel}>{t.billBalanceDueLabel}</Text>
                    <Text style={styles.duePreviewVal}>{formatINR(balanceDueNow)}</Text>
                  </View>
                </View>
              )}

              {paymentMode === 'udhaar' && (
                <View style={styles.udhaarSummaryBar}>
                  <Ionicons name="alert-circle-outline" size={15} color="#B45309" />
                  <Text style={styles.udhaarSummaryText}>
                    {t.billPaidShort}: {formatINR(0)} · {t.billDueShort}:{' '}
                    {formatINR(totalPayableNow)}
                  </Text>
                </View>
              )}

              {/* 1-Tap Add Loose Change ("Chillar") to Customer Wallet */}
              <View style={styles.chillarSection}>
                <View style={styles.miniHeaderRow}>
                  <Ionicons name="wallet-outline" size={14} color="#0F766E" />
                  <Text style={[styles.miniHeaderText, { color: '#0F766E' }]}>
                    {t.walletChillarHeading}
                  </Text>
                </View>
                <View style={styles.chipWrapRow}>
                  {([2, 5, 10] as const).map(amt => {
                    const active = chillarPreset === amt;
                    return (
                      <TouchableOpacity
                        key={amt}
                        onPress={() =>
                          setChillarPreset(prev => (prev === amt ? null : amt))
                        }
                        style={[
                          styles.chillarChip,
                          active && styles.chillarChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chillarChipText,
                            active && styles.chillarChipTextActive,
                          ]}
                        >
                          +₹{amt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    onPress={() =>
                      setChillarPreset(prev => (prev === 'custom' ? null : 'custom'))
                    }
                    style={[
                      styles.chillarChip,
                      chillarPreset === 'custom' && styles.chillarChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chillarChipText,
                        chillarPreset === 'custom' && styles.chillarChipTextActive,
                      ]}
                    >
                      {t.walletChillarCustomBtn}
                    </Text>
                  </TouchableOpacity>
                </View>

                {chillarPreset === 'custom' && (
                  <VoiceTextInput
                    value={chillarCustomText}
                    onChangeText={setChillarCustomText}
                    placeholder={t.walletChillarCustomPlaceholder}
                    placeholderTextColor="#94A3B8"
                    numericMode="decimal"
                    language={language}
                    maxLength={7}
                    compact
                    onStatusChange={setRowVoiceStatus}
                    leftAdornment={<Text style={[styles.rupeePrefix, { color: '#0F766E' }]}>+₹</Text>}
                    containerStyle={styles.flatDiscountInputRow}
                    inputStyle={styles.inlineNumericInput}
                  />
                )}

                {chillarPreset !== null && !normalizedCustomerPhone && (
                  <View style={styles.chillarHintRow}>
                    <Ionicons name="information-circle-outline" size={14} color="#B45309" />
                    <Text style={styles.chillarHintText}>{t.walletPhoneRequiredHint}</Text>
                  </View>
                )}

                {walletCreditNow > 0 && (
                  <View style={styles.chillarSummaryPill}>
                    <Ionicons name="checkmark-circle-outline" size={14} color="#0F766E" />
                    <Text style={styles.chillarSummaryText}>
                      {t.walletCreditedLabel}: +{formatINR(walletCreditNow)} ·{' '}
                      {t.walletUpdatedBalanceLabel}: {formatINR(projectedWalletBalanceAfter)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Recent Customer Bills with All / Udhaar / Pending Bags Filter Tabs */}
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="time-outline" size={16} color={GREEN} />
                  <Text style={styles.sectionHeading}>{t.recentBillsHeading}</Text>
                </View>
              </View>

              <View style={styles.recentTabsRow}>
                <TouchableOpacity
                  onPress={() => setRecentTab('all')}
                  style={[styles.recentTabBtn, recentTab === 'all' && styles.recentTabBtnActive]}
                >
                  <Text
                    style={[
                      styles.recentTabText,
                      recentTab === 'all' && styles.recentTabTextActive,
                    ]}
                  >
                    {t.billTabAll} ({recentBills.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRecentTab('dues')}
                  style={[styles.recentTabBtn, recentTab === 'dues' && styles.recentTabBtnActive]}
                >
                  <Text
                    style={[
                      styles.recentTabText,
                      recentTab === 'dues' && styles.recentTabTextActive,
                    ]}
                  >
                    {t.billTabUdhaarDue} ({pendingDueBills.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRecentTab('bags')}
                  style={[styles.recentTabBtn, recentTab === 'bags' && styles.recentTabBtnActive]}
                >
                  <Text
                    style={[
                      styles.recentTabText,
                      recentTab === 'bags' && styles.recentTabTextActive,
                    ]}
                  >
                    {t.billTabPendingBags} ({pendingBagBills.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {displayedRecentBills.length === 0 ? (
                <Text style={styles.emptyTabText}>
                  {recentTab === 'dues'
                    ? t.billNoPendingDues
                    : recentTab === 'bags'
                      ? t.billNoPendingBags
                      : t.noDataYet}
                </Text>
              ) : (
                <View style={{ gap: 9 }}>
                  {displayedRecentBills.map(bill => {
                    const remainingBags = Math.max(
                      0,
                      bill.containerQty - bill.containerReturnedQty
                    );
                    const remainingDepositHeld = round2(
                      Math.max(0, bill.containerDepositTotal - bill.containerRefundedAmount)
                    );
                    const isOverdue =
                      remainingBags > 0 && isReturnDeadlineOverdue(bill.containerReturnBy);
                    const statusStyle =
                      bill.status === 'paid' && bill.balanceDue <= 0
                        ? { bg: '#DCFCE7', text: '#15803D', label: t.billStatusPaid }
                        : bill.status === 'cancelled'
                          ? { bg: '#FEE2E2', text: '#B91C1C', label: t.billStatusCancelled }
                          : { bg: '#FEF3C7', text: '#B45309', label: t.billStatusPending };

                    const isCollectingThis = collectDueBillId === bill.id;
                    const isReturningThis = returnBagsBillId === bill.id;
                    const isBusyThis = busyActionBillId === bill.id;

                    const returnQtyPreview = Math.min(
                      remainingBags,
                      Math.max(0, Math.floor(parseAmount(returnBagsQtyText) ?? 0))
                    );
                    const refundPreview =
                      returnQtyPreview === remainingBags
                        ? remainingDepositHeld
                        : round2(
                            Math.min(
                              remainingDepositHeld,
                              returnQtyPreview * bill.containerDepositPerUnit
                            )
                          );

                    return (
                      <View key={bill.id} style={styles.recentBillCard}>
                        <TouchableOpacity
                          onPress={() => {
                            setActiveBillCustomerPhone(bill.customerPhone ?? '');
                            setActiveBillSplitCash(
                              bill.paymentMethod === 'split' ? bill.cashPaidAmount : 0
                            );
                            setActiveBill(bill);
                          }}
                          style={styles.recentBillTop}
                          activeOpacity={0.75}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 6,
                                flexWrap: 'wrap',
                              }}
                            >
                              <Text style={styles.recentBillCode}>{bill.billCode}</Text>
                              <View
                                style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}
                              >
                                <Text
                                  style={[styles.statusPillText, { color: statusStyle.text }]}
                                >
                                  {statusStyle.label}
                                </Text>
                              </View>
                              {isOverdue && (
                                <View style={styles.overduePill}>
                                  <Text style={styles.overduePillText}>
                                    {t.billOverdueBadge}
                                  </Text>
                                </View>
                              )}
                              {bill.paidAmount > 0 && (
                                <View style={styles.metaBadgePill}>
                                  <Text style={styles.metaBadgeText}>
                                    {bill.paymentMethod === 'split'
                                      ? `${upiUi.splitPaymentOption} (${formatINR(bill.cashPaidAmount)} + ${formatINR(bill.upiPaidAmount)})`
                                      : bill.paymentMethod === 'upi'
                                        ? t.billPaymentMethodUpi
                                        : t.billPaymentMethodCash}
                                  </Text>
                                </View>
                              )}
                              {bill.pricingTier === 'wholesale' && (
                                <View style={[styles.metaBadgePill, { backgroundColor: '#EFF6FF' }]}>
                                  <Text style={[styles.metaBadgeText, { color: '#1D4ED8' }]}>
                                    {t.pricingTierWholesale}
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.recentBillMeta} numberOfLines={1}>
                              {[
                                bill.customerName,
                                bill.items.map(i => i.name).join(', '),
                                formatShortDate(bill.createdAt, locale),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <Text style={styles.recentBillAmount}>
                              {formatINR(bill.totalAmount)}
                            </Text>
                            <Ionicons name="qr-code-outline" size={15} color={GREEN} />
                          </View>
                        </TouchableOpacity>

                        {/* Pending Udhaar / Pending Bags Details & 1-Tap Actions */}
                        {bill.status !== 'cancelled' &&
                          (bill.balanceDue > 0 || remainingBags > 0) && (
                            <View style={styles.recentBillActionBar}>
                              {bill.balanceDue > 0 && (
                                <View style={styles.pendingInfoRow}>
                                  <Text style={styles.pendingDueText}>
                                    {t.billDueShort}: {formatINR(bill.balanceDue)}
                                  </Text>
                                  <TouchableOpacity
                                    onPress={() => {
                                      setReturnBagsBillId(null);
                                      if (isCollectingThis) {
                                        setCollectDueBillId(null);
                                      } else {
                                        setCollectDueBillId(bill.id);
                                        setCollectDueAmountText(String(bill.balanceDue));
                                      }
                                    }}
                                    style={styles.collectActionBtn}
                                  >
                                    <Ionicons name="cash-outline" size={13} color="#FFFFFF" />
                                    <Text style={styles.collectActionBtnText}>
                                      {t.billCollectDueBtn}
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              )}

                              {remainingBags > 0 && (
                                <View style={styles.pendingInfoRow}>
                                  <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text style={styles.pendingBagsText}>
                                      {t.billBagsOutSummary
                                        .replace('{remaining}', String(remainingBags))
                                        .replace('{total}', String(bill.containerQty))
                                        .replace('{amount}', formatINR(remainingDepositHeld))}
                                    </Text>
                                    {!!bill.containerReturnBy && (
                                      <Text style={styles.pendingBagsSub}>
                                        {t.billDepositReturnByShort}:{' '}
                                        {formatReturnDeadlineDisplay(
                                          bill.containerReturnBy,
                                          locale
                                        )}
                                      </Text>
                                    )}
                                  </View>
                                  <TouchableOpacity
                                    onPress={() => {
                                      setCollectDueBillId(null);
                                      if (isReturningThis) {
                                        setReturnBagsBillId(null);
                                      } else {
                                        setReturnBagsBillId(bill.id);
                                        setReturnBagsQtyText(String(remainingBags));
                                      }
                                    }}
                                    style={styles.returnActionBtn}
                                  >
                                    <Ionicons
                                      name="return-down-back-outline"
                                      size={13}
                                      color="#FFFFFF"
                                    />
                                    <Text style={styles.collectActionBtnText}>
                                      {t.billReturnBagsBtn}
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>
                          )}

                        {/* Inline 1-Tap Collect Udhaar Drawer */}
                        {isCollectingThis && (
                          <View style={styles.inlineActionDrawer}>
                            <Text style={styles.miniFieldLabel}>
                              {t.billCollectAmountLabel}
                            </Text>
                            <View style={styles.drawerInputRow}>
                              <VoiceTextInput
                                value={collectDueAmountText}
                                onChangeText={setCollectDueAmountText}
                                numericMode="decimal"
                                language={language}
                                compact
                                onStatusChange={setRowVoiceStatus}
                                containerStyle={{ flex: 1, minHeight: 38, backgroundColor: '#FFFFFF' }}
                              />
                              <TouchableOpacity
                                onPress={() => void handleConfirmCollectDue(bill)}
                                disabled={isBusyThis}
                                style={styles.drawerConfirmBtn}
                              >
                                {isBusyThis ? (
                                  <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                  <Text style={styles.drawerConfirmText}>
                                    {t.billConfirmCollectBtn}
                                  </Text>
                                )}
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}

                        {/* Inline 1-Tap Return Bags & Exact Refund Drawer */}
                        {isReturningThis && (
                          <View style={[styles.inlineActionDrawer, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                            <Text style={styles.miniFieldLabel}>
                              {t.billReturnQtyPrompt} ({remainingBags})
                            </Text>
                            <View style={styles.drawerInputRow}>
                              <VoiceTextInput
                                value={returnBagsQtyText}
                                onChangeText={setReturnBagsQtyText}
                                numericMode="integer"
                                language={language}
                                compact
                                onStatusChange={setRowVoiceStatus}
                                containerStyle={{ width: 148, minHeight: 38, backgroundColor: '#FFFFFF' }}
                              />
                              <TouchableOpacity
                                onPress={() => void handleConfirmReturnBags(bill)}
                                disabled={isBusyThis || returnQtyPreview <= 0}
                                style={[
                                  styles.drawerConfirmBtn,
                                  { flex: 1, backgroundColor: '#1D4ED8' },
                                  (isBusyThis || returnQtyPreview <= 0) && { opacity: 0.6 },
                                ]}
                              >
                                {isBusyThis ? (
                                  <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                  <Text style={styles.drawerConfirmText} numberOfLines={1}>
                                    {t.billConfirmReturnBtn} ({formatINR(refundPreview)})
                                  </Text>
                                )}
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Sticky Live Total & Show Payment / Bill QR Bar */}
          <View
            style={[
              styles.stickyFooter,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}
          >
            {(discountAmount > 0 ||
              containerDepositTotal > 0 ||
              walletUsedNow > 0 ||
              walletCreditNow > 0 ||
              balanceDueNow > 0) && (
              <View style={styles.footerBreakdownRow}>
                <Text style={styles.footerBreakdownText}>
                  {t.billProduceTotalLabel}: {formatINR(produceNetTotal)}
                </Text>
                {containerDepositTotal > 0 && (
                  <Text style={[styles.footerBreakdownText, { color: '#1D4ED8' }]}>
                    +{t.billDepositHeldLabel}: {formatINR(containerDepositTotal)}
                  </Text>
                )}
                {walletUsedNow > 0 && (
                  <Text style={[styles.footerBreakdownText, { color: '#0F766E' }]}>
                    -{t.walletUsedLabel}: {formatINR(walletUsedNow)}
                  </Text>
                )}
                {walletCreditNow > 0 && (
                  <Text style={[styles.footerBreakdownText, { color: '#0F766E' }]}>
                    +{t.walletChillarShort}: {formatINR(walletCreditNow)}
                  </Text>
                )}
                {balanceDueNow > 0 && (
                  <Text style={[styles.footerBreakdownText, { color: '#B45309' }]}>
                    {t.billDueShort}: {formatINR(balanceDueNow)}
                  </Text>
                )}
              </View>
            )}
            <View style={styles.totalBarRow}>
              <Text style={styles.totalBarLabel}>
                {paymentMode === 'partial'
                  ? `${t.billCollectingNowLabel} / ${t.walletNetPayableLabel}`
                  : walletUsedNow > 0
                    ? t.walletNetPayableLabel
                    : t.billTotalPayableNowLabel}
              </Text>
              <Text style={styles.totalBarValue}>
                {paymentMode === 'partial'
                  ? `${formatINR(paidAmountNow)} / ${formatINR(totalPayableNow)}`
                  : formatINR(totalPayableNow)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => void handleGenerateQr()}
              disabled={savingBill}
              style={[styles.generateQrBtn, savingBill && { opacity: 0.7 }]}
            >
              {savingBill ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="qr-code-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.generateQrBtnText}>{t.showPaymentAndBillQrBtn}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Customer Counter Ready-Slip Overlay (Checkboxes + Read Aloud + Packing Mode + WhatsApp BS-ORDER) */}
      {showReadySlipOverlay && (
        <View style={styles.slipOverlayBackdrop}>
          <View style={styles.slipOverlayCard}>
            <View style={styles.slipOverlayHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="list-circle-outline" size={20} color={GREEN} />
                  <Text style={styles.slipOverlayTitle} numberOfLines={1}>
                    {slipUi.overlayTitle}
                  </Text>
                </View>
                <Text style={styles.slipOverlaySub} numberOfLines={2}>
                  {slipUi.overlaySubtitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  stopSpeaking('quick_bill');
                  setSlipSpeaking(false);
                  setShowReadySlipOverlay(false);
                }}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={slipUi.closeBtn}
              >
                <Ionicons name="close" size={22} color={MUTED} />
              </TouchableOpacity>
            </View>

            {/* Packing Slip (No Prices) Toggle + Checked Counter */}
            <View style={styles.slipControlsRow}>
              <View style={styles.packingToggleWrap}>
                <Ionicons name="cube-outline" size={15} color={GREEN} />
                <Text style={styles.packingToggleLabel}>{slipUi.packingModeLabel}</Text>
                <Switch
                  value={packingSlipNoPrices}
                  onValueChange={setPackingSlipNoPrices}
                  trackColor={{ false: '#CBD5E1', true: '#81C784' }}
                  thumbColor={packingSlipNoPrices ? GREEN : '#F8FAFC'}
                />
              </View>
              {readySlipPreviewItems.length > 0 && (
                <View style={styles.slipProgressPill}>
                  <Ionicons name="checkmark-done-outline" size={13} color={GREEN} />
                  <Text style={styles.slipProgressText}>
                    {slipUi.checkedProgress
                      .replace('{done}', String(checkedSlipCount))
                      .replace('{total}', String(readySlipPreviewItems.length))}
                  </Text>
                </View>
              )}
            </View>

            <ScrollView style={styles.slipListScroll} contentContainerStyle={{ gap: 8 }}>
              {readySlipPreviewItems.length === 0 ? (
                <View style={styles.slipEmptyBox}>
                  <Ionicons name="basket-outline" size={26} color={MUTED} />
                  <Text style={styles.slipEmptyText}>{slipUi.noItemsHint}</Text>
                </View>
              ) : (
                readySlipPreviewItems.map((item, idx) => {
                  const checked = Boolean(checkedSlipKeys[item.rowKey]);
                  const unitLbl = localizeReadySlipUnit(item.unit, vaaniLang);
                  return (
                    <TouchableOpacity
                      key={item.rowKey}
                      onPress={() =>
                        setCheckedSlipKeys(prev => ({
                          ...prev,
                          [item.rowKey]: !prev[item.rowKey],
                        }))
                      }
                      style={[
                        styles.slipCheckRow,
                        checked && styles.slipCheckRowChecked,
                      ]}
                      activeOpacity={0.8}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? GREEN : MUTED}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[
                            styles.slipItemTitle,
                            checked && styles.slipItemTitleChecked,
                          ]}
                          numberOfLines={1}
                        >
                          {idx + 1}. {item.name}
                        </Text>
                        <Text style={styles.slipItemQty}>
                          {item.qty} {unitLbl}
                        </Text>
                      </View>
                      {!packingSlipNoPrices && (
                        <Text style={styles.slipItemPrice}>
                          {item.lineTotal > 0 ? formatINR(item.lineTotal) : slipUi.ratePendingLabel}
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            {!packingSlipNoPrices && readySlipPreviewItems.length > 0 && subtotalAmount > 0 && (
              <View style={styles.slipTotalStrip}>
                <Text style={styles.slipTotalLabel}>{slipUi.estimatedTotalLabel}</Text>
                <Text style={styles.slipTotalValue}>{formatINR(subtotalAmount)}</Text>
              </View>
            )}

            <VoiceLanguageBar
              selectedLang={voiceLang}
              onSelectLang={handleSelectVoiceLang}
              style={{ marginBottom: 8 }}
              accessibilityLabel="Select read aloud language for ready-slip"
            />

            <View style={styles.slipFooterActions}>
              <TouchableOpacity
                onPress={handleReadSlipAloud}
                disabled={readySlipPreviewItems.length === 0}
                style={[
                  styles.slipReadBtn,
                  slipSpeaking && styles.slipReadBtnActive,
                  readySlipPreviewItems.length === 0 && { opacity: 0.5 },
                ]}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`${
                  slipSpeaking ? slipUi.stopReadingBtn : slipUi.readAloudBtn
                } (${activeTtsLocale})`}
              >
                <Ionicons
                  name={slipSpeaking ? 'stop-circle-outline' : 'volume-high-outline'}
                  size={17}
                  color={slipSpeaking ? '#FFFFFF' : GREEN}
                />
                <Text
                  style={[
                    styles.slipReadBtnText,
                    slipSpeaking && { color: '#FFFFFF' },
                  ]}
                >
                  {slipSpeaking ? slipUi.stopReadingBtn : slipUi.readAloudBtn}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => void handleShareReadySlipWhatsApp()}
                disabled={readySlipPreviewItems.length === 0}
                style={[
                  styles.slipWhatsappBtn,
                  readySlipPreviewItems.length === 0 && { opacity: 0.5 },
                ]}
                activeOpacity={0.85}
              >
                <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                <Text style={styles.slipWhatsappBtnText}>{slipUi.shareWhatsappBtn}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Wholesaler Load Customer Slip Overlay (Paste BS-ORDER or plain list) */}
      {showLoadSlipOverlay && (
        <View style={styles.slipOverlayBackdrop}>
          <View style={styles.slipOverlayCard}>
            <View style={styles.slipOverlayHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="download-outline" size={19} color="#1D4ED8" />
                  <Text style={styles.slipOverlayTitle} numberOfLines={1}>
                    {slipUi.loadModalTitle}
                  </Text>
                </View>
                <Text style={styles.slipOverlaySub} numberOfLines={2}>
                  {slipUi.loadModalSubtitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowLoadSlipOverlay(false)}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={t.cancel}
              >
                <Ionicons name="close" size={22} color={MUTED} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={loadSlipInput}
              onChangeText={(v) => {
                setLoadSlipInput(v);
                if (loadSlipError) setLoadSlipError('');
              }}
              placeholder={slipUi.loadInputPlaceholder}
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              style={styles.loadSlipTextArea}
            />

            {!!loadSlipError && (
              <View style={styles.voiceErrorBanner}>
                <Ionicons name="alert-circle-outline" size={15} color={DANGER} />
                <Text style={[styles.voiceErrorText, { color: DANGER }]}>{loadSlipError}</Text>
              </View>
            )}

            <View style={styles.slipFooterActions}>
              <TouchableOpacity
                onPress={() => setShowLoadSlipOverlay(false)}
                style={styles.slipCancelBtn}
              >
                <Text style={styles.slipCancelBtnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleLoadCustomerSlipSubmit}
                style={styles.loadSlipSubmitBtn}
                activeOpacity={0.85}
              >
                <Ionicons name="flash-outline" size={16} color="#FFFFFF" />
                <Text style={styles.slipWhatsappBtnText}>{slipUi.loadIntoBillBtn}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Persistent Checkout QR Modal */}
      <BillQrModal
        visible={Boolean(activeBill)}
        bill={activeBill}
        farmProfile={farmProfile}
        workspaceName={workspaceName}
        initialCustomerPhone={activeBillCustomerPhone}
        initialSplitCash={activeBillSplitCash}
        walletBalanceAfter={activeBillWalletAfter}
        t={t}
        language={language}
        busy={updatingBillStatus}
        onPaymentDone={handlePaymentDone}
        onCancelBill={handleCancelBill}
      />

      {/* Fresh Today Pre-Order Stock Share Modal */}
      <FreshStockShareModal
        visible={showFreshStockModal}
        isMobile={isMobile}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setShowFreshStockModal(false)}
        onError={onError}
      />

      {/* Saved Rate Book Modal */}
      <RateBookModal
        visible={showRateBookModal}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        t={t}
        language={language}
        onClose={() => setShowRateBookModal(false)}
        onChanged={handleRateBookItemsChanged}
        onError={onError}
      />

      {/* End-of-Day Galla Cash Drawer Summary Modal */}
      <GallaSummaryModal
        visible={showGallaModal}
        isMobile={isMobile}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        initialBridgeRole={pricingTier === 'wholesale' ? 'wholesaler' : 'retailer'}
        onClose={() => setShowGallaModal(false)}
        onError={onError}
      />

      {/* Wholesaler Supplier Book & 4-Role Order Relay Hub */}
      <WholesaleProcurementModal
        visible={showWholesaleOrdersModal}
        db={db}
        ownerId={ownerId}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        initialTab={pricingTier === 'wholesale' ? 'suppliers' : 'inbox'}
        onOpenInQuickBill={(prefill) => {
          setShowWholesaleOrdersModal(false);
          if (prefill.customerName) setCustomerName(prefill.customerName);
          if (prefill.customerPhone) setCustomerPhone(prefill.customerPhone);
          setPricingTier(prefill.pricingTier);
          if (prefill.items.length > 0) {
            setRows(
              prefill.items.map((it) => {
                const qty = Math.max(0.01, Number(it.qty) || 1);
                const rate = it.rate && it.rate > 0 ? Number(it.rate) : null;
                const total = rate ? round2(qty * rate) : null;
                return {
                  key: uuidv4(),
                  name: it.name,
                  quantity: qty,
                  qtyText: String(qty),
                  priceText: total ? String(total) : '',
                  rateBookItemId: null,
                  unitRate: rate,
                  unitCostPrice: null,
                  unit: null,
                  measureUnit: detectSmartMeasureUnit(it.name),
                  unitManuallySet: false,
                  showMeasureBox: true,
                  measureLang: vaaniLang,
                  slipUnit: normalizeReadySlipUnit(it.unit),
                };
              })
            );
          }
        }}
        onClose={() => setShowWholesaleOrdersModal(false)}
      />

      {/* Customer Khata (Grouped Udhaar Ledger) Modal */}
      <CustomerKhataModal
        visible={showKhataModal}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setShowKhataModal(false)}
        onUpdated={loadRecentBills}
        onError={onError}
      />

      <OwnerLockModal
        visible={pendingProtectedModal !== null}
        mode="unlock"
        subtitle={
          pendingProtectedModal === 'galla'
            ? t.ownerLockUnlockGallaSubtitle
            : t.ownerLockUnlockKhataSubtitle
        }
        t={t}
        onSuccess={handleOwnerLockUnlocked}
        onCancel={() => setPendingProtectedModal(null)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#F5F9F5',
    overflow: 'hidden',
  },
  sheetDesktop: {
    borderRadius: 22,
    width: '100%',
    maxWidth: 660,
    maxHeight: '92%',
    height: '92%',
  },
  header: {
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
  headerBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  headerSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 3,
    lineHeight: 16,
  },
  headerActionPill: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 24,
    gap: 12,
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: GREEN,
  },
  shopIdentityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EDF7EE',
    borderWidth: 1,
    borderColor: '#C2DFC6',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  shopIdentityIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  shopIdentityName: {
    fontSize: 15,
    fontWeight: '800',
    color: GREEN,
  },
  shopIdentityMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  shopIdentityMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shopIdentityMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: INK,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  sectionTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: GREEN,
  },
  strikeSubtotal: {
    fontSize: 12,
    color: MUTED,
    textDecorationLine: 'line-through',
  },
  quickChipsRow: {
    gap: 6,
    paddingBottom: 10,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: INK,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 8,
  },
  listeningDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  listeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  voiceErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 8,
  },
  voiceErrorText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
  },
  rowsContainer: {
    gap: 8,
  },
  itemRowCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 6,
  },
  indexPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  indexPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  itemNameBox: {
    flex: 1.5,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingLeft: 8,
    paddingRight: 2,
    minHeight: 40,
  },
  rowTextInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
    paddingVertical: 6,
    minWidth: 0,
  },
  itemPriceBox: {
    flex: 1,
    minWidth: 145,
    maxWidth: 196,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingLeft: 7,
    paddingRight: 2,
    minHeight: 40,
  },
  rupeePrefix: {
    fontSize: 13,
    fontWeight: '700',
    color: GREEN,
    marginRight: 3,
  },
  priceTextInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    paddingVertical: 6,
    minWidth: 0,
  },
  removeRowBtn: {
    width: 30,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  addItemBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 11,
    paddingVertical: 10,
  },
  addItemBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  subSectionDivider: {
    height: 1,
    backgroundColor: '#E5EFE7',
    marginVertical: 12,
  },
  miniHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  miniHeaderText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  modeChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  blueChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  modeChipTextActive: {
    color: '#FFFFFF',
  },
  flatDiscountInputRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 9,
    paddingHorizontal: 10,
    minHeight: 38,
    maxWidth: 180,
  },
  inlineNumericInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: INK,
    paddingVertical: 6,
    minWidth: 0,
  },
  discountSavedStrip: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  discountSavedLeft: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
  },
  discountSavedRight: {
    fontSize: 12,
    color: '#15803D',
    fontWeight: '800',
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  depositMiniBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  depositMiniBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  depositHintText: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 16,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-end',
  },
  miniFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    marginBottom: 4,
  },
  compactBoxInput: {
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '700',
    color: INK,
  },
  deadlineChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  deadlineChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  depositCalcBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  depositCalcText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  payModeBtn: {
    flex: 1,
    minWidth: 94,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  payModeBtnPaid: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  payModeBtnPartial: {
    backgroundColor: '#B45309',
    borderColor: '#B45309',
  },
  payModeBtnUdhaar: {
    backgroundColor: DANGER,
    borderColor: DANGER,
  },
  payModeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  paidNowInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#D5E2D8',
    borderRadius: 9,
    paddingLeft: 9,
    paddingRight: 2,
    minHeight: 40,
  },
  duePreviewBox: {
    flex: 1,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    justifyContent: 'center',
  },
  duePreviewLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#92400E',
  },
  duePreviewVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B45309',
    marginTop: 1,
  },
  udhaarSummaryBar: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  udhaarSummaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
    flex: 1,
  },
  recentTabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  recentTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 9,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  recentTabBtnActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  recentTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  recentTabTextActive: {
    color: '#FFFFFF',
  },
  emptyTabText: {
    fontSize: 12,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 12,
  },
  recentBillCard: {
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#E2EDE4',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  recentBillTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  recentBillCode: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  recentBillMeta: {
    fontSize: 12,
    color: MUTED,
    marginTop: 3,
  },
  recentBillAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  overduePill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  overduePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
  },
  recentBillActionBar: {
    borderTopWidth: 1,
    borderTopColor: '#E5EFE7',
    paddingTop: 8,
    gap: 7,
  },
  pendingInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pendingDueText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  pendingBagsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  pendingBagsSub: {
    fontSize: 11,
    color: MUTED,
    marginTop: 1,
  },
  collectActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#B45309',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  returnActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  collectActionBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  inlineActionDrawer: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 9,
    gap: 6,
  },
  drawerInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  drawerConfirmBtn: {
    backgroundColor: GREEN,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerConfirmText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  stickyFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D3E6D6',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
  },
  footerBreakdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerBreakdownText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  totalBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  totalBarLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
    flexShrink: 1,
  },
  totalBarValue: {
    fontSize: 20,
    fontWeight: '800',
    color: GREEN,
  },
  generateQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  generateQrBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  tierToggleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    gap: 10,
  },
  tierHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  tierLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  tierLabelText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  tierSuppliersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
  },
  tierSuppliersBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1B5E20',
    flexShrink: 1,
  },
  tierSegmented: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#F1F6F2',
    borderRadius: 11,
    padding: 4,
    gap: 6,
    minWidth: 0,
  },
  tierSegBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  tierSegBtnActive: {
    backgroundColor: GREEN,
  },
  tierSegBtnWholesale: {
    backgroundColor: '#1D4ED8',
  },
  tierSegText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  tierSegTextActive: {
    color: '#FFFFFF',
  },
  rateBookStripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  rateBookStripTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  rateBookManageLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: LIGHT_GREEN,
  },
  rateBookManageText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  rateBookChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rateBookChipWholesale: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  rateBookChipName: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  rateBookChipPrice: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  itemRowWrap: {
    gap: 4,
  },
  rateQtyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#F1F8F2',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  rateQtyLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 8,
    overflow: 'hidden',
  },
  qtyStepBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4FAF5',
  },
  qtyInput: {
    minWidth: 38,
    maxWidth: 52,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    color: INK,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  rateCalcHint: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  paymentMethodRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
  },
  paymentMethodLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  paymentMethodChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  methodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#F4FAF5',
  },
  methodChipCashActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  methodChipUpiActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  methodChipSplitActive: {
    backgroundColor: '#1E40AF',
    borderColor: '#1E40AF',
  },
  methodChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  quickSplitCard: {
    marginTop: 10,
    backgroundColor: '#F8FBFF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  quickSplitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickSplitTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 135,
  },
  quickSplitTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  quickSplitSpeakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    flexShrink: 0,
  },
  quickSplitSpeakBtnActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  quickSplitSpeakText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  quickSplitInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 10,
    paddingLeft: 10,
    paddingRight: 5,
    minHeight: 40,
  },
  quickSplitInputRowListening: {
    borderColor: '#DC2626',
    borderWidth: 1.5,
  },
  quickSplitTextInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '800',
    color: INK,
    paddingVertical: 6,
  },
  quickSplitMicBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quickSplitMicBtnActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  quickSplitPresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  quickSplitPresetChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  quickSplitPresetText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  quickSplitPresetTextActive: {
    color: '#FFFFFF',
  },
  quickSplitClearChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  quickSplitClearText: {
    fontSize: 11,
    fontWeight: '800',
    color: DANGER,
  },
  quickSplitSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
  },
  quickSplitStat: {
    flex: 1,
    minWidth: 84,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  quickSplitStatAccent: {
    backgroundColor: '#EFF6FF',
    borderColor: '#60A5FA',
  },
  quickSplitStatDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  quickSplitStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  quickSplitStatVal: {
    fontSize: 13.5,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  metaBadgePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  metaBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: MUTED,
  },
  belowCostWarnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  belowCostWarnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  walletFoundBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 12,
    padding: 10,
  },
  walletFoundLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 120,
  },
  walletFoundIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletFoundLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F766E',
  },
  walletFoundAmt: {
    fontSize: 15,
    fontWeight: '900',
    color: '#115E59',
  },
  walletApplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#0F766E',
    backgroundColor: '#FFFFFF',
  },
  walletApplyBtnActive: {
    backgroundColor: '#0F766E',
  },
  walletApplyBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  walletApplyBtnTextActive: {
    color: '#FFFFFF',
  },
  chillarSection: {
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
    gap: 8,
  },
  chillarChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: '#F0FDFA',
  },
  chillarChipActive: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  chillarChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  chillarChipTextActive: {
    color: '#FFFFFF',
  },
  chillarHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  chillarHintText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  chillarSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chillarSummaryText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  readySlipBar: {
    marginTop: 4,
    marginBottom: 10,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  readySlipBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  readySlipBarTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
  readySlipActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  readySlipMicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  readySlipMicBtnActive: {
    backgroundColor: '#C62828',
  },
  readySlipMicBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  readySlipSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  readySlipSecondaryBtnText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '800',
  },
  readySlipLoadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  readySlipLoadBtnText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '800',
  },
  slipListeningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  slipListeningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: INK,
  },
  slipOverlayBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 22, 14, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
    zIndex: 40,
  },
  slipOverlayCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    padding: 15,
    gap: 10,
  },
  slipOverlayHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  slipOverlayTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: INK,
    flexShrink: 1,
  },
  slipOverlaySub: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
    lineHeight: 16,
  },
  slipControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F4FAF5',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#DCECE0',
  },
  packingToggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  packingToggleLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  slipProgressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  slipProgressText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  slipListScroll: {
    maxHeight: 280,
  },
  slipEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  slipEmptyText: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
  },
  slipCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FBF8',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  slipCheckRowChecked: {
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
  },
  slipItemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  slipItemTitleChecked: {
    textDecorationLine: 'line-through',
    color: MUTED,
  },
  slipItemQty: {
    fontSize: 13,
    fontWeight: '700',
    color: GREEN,
    marginTop: 2,
  },
  slipItemPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  slipTotalStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#DCECE0',
    paddingTop: 8,
  },
  slipTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: MUTED,
  },
  slipTotalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: GREEN,
  },
  slipFooterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  slipReadBtn: {
    flex: 1,
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  slipReadBtnActive: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  slipReadBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
  slipWhatsappBtn: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  slipWhatsappBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  loadSlipTextArea: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    padding: 12,
    minHeight: 110,
    fontSize: 13,
    color: INK,
  },
  slipCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slipCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: INK,
  },
  loadSlipSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  pinLookupBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: -4,
    marginBottom: 8,
  },
  pinLookupTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
  },
  pinLookupArea: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  pinApplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  pinApplyBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  measureBox: {
    backgroundColor: '#F4FBF5',
    borderWidth: 1,
    borderColor: '#CFE3D2',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
    marginTop: 4,
    gap: 6,
  },
  measureTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  measureQtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 8,
    paddingHorizontal: 3,
    paddingVertical: 2,
    gap: 2,
  },
  measureQtyInput: {
    minWidth: 42,
    maxWidth: 64,
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '800',
    color: INK,
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  activeUnitPill: {
    backgroundColor: '#E6F4E8',
    borderWidth: 1,
    borderColor: '#BBDAC0',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  activeUnitPillText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: GREEN,
  },
  measureLangBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  measureLangBtnText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: GREEN,
  },
  measureMicBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  measureMicBtnActive: {
    backgroundColor: DANGER,
    borderColor: DANGER,
  },
  measureCloseBtn: {
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  measureListenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  measureListenText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: GREEN,
  },
  measureErrText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  unitChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CFE3D2',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  unitChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  unitChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  restoreMeasureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  restoreMeasureChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: GREEN,
  },
  slipDraftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  slipDraftInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DBC9',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12.5,
    color: INK,
  },
  slipDraftInputListening: {
    borderColor: '#DC2626',
    borderWidth: 1.5,
  },
  slipDraftAddBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  slipLocaleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    flexShrink: 0,
  },
  slipLocaleText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
  },
});
