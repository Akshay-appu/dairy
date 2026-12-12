import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import {
  mergeDictatedText,
  useSyncedVoiceLang,
  VoiceLanguageBar,
} from './VoiceLanguageBar';
import { subscribeDataChanged } from '../db/dataChangeBus';
import type { FarmProfile } from '../db/schema';
import {
  aggregatePendingDemandItems,
  cleanIndianPhone,
  computePoDeliveryAudit,
  computePoExpectedTotal,
  computeSupplierPayablesSummary,
  deletePurchaseOrder,
  deleteRelayOrder,
  deleteSupplier,
  listPurchaseOrders,
  listRelayOrders,
  listSuppliers,
  recordPoPayment,
  savePurchaseOrder,
  saveRelayOrder,
  saveSupplier,
  updatePoDeliveryAudit,
  updateRelayOrderStatus,
  type PurchaseOrderItem,
  type RelayOrderStatus,
  type TradeRelayOrder,
  type WholesalePurchaseOrder,
  type WholesaleSupplier,
  type WholesaleSupplierType,
} from '../db/wholesaleOrdersRepo';
import { useActiveLanguage } from '../i18n/LanguageContext';
import {
  buildUpiPayUri,
  getCachedUpiSettings,
  getUpiSettings,
  resolveEffectiveUpiSettings,
  subscribeUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { sanitizeTypedPrice } from '../utils/billing';
import { formatINR } from '../utils/format';
import { localizeReadySlipUnit, normalizeReadySlipUnit } from '../utils/readySlipParser';
import { shareTextMessage } from '../utils/share';
import {
  buildDeliveryShortageWhatsAppText,
  buildFarmerHarvestOfferWhatsAppText,
  buildOrderStatusUpdateWhatsAppText,
  buildRetailRestockWhatsAppText,
  buildSupplierPoWhatsAppText,
  parseAnyRelayCode,
  parseWholesaleOrderVoiceCommand,
} from '../vaani/tradeRelayEngine';
import { getTradeRelayUiStrings, type WholesaleHubTab } from '../vaani/tradeRelayI18n';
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

const PRIMARY_GREEN = '#1B5E20';
const SUPPLIER_TYPES: WholesaleSupplierType[] = [
  'company',
  'farmer_fpo',
  'mandi_agent',
  'transport',
];

export interface QuickBillOrderPrefill {
  customerName: string;
  customerPhone: string;
  pricingTier: 'retail' | 'wholesale';
  items: { name: string; qty: number; unit: string; rate?: number | null }[];
}

export interface WholesaleProcurementModalProps {
  visible: boolean;
  db: SQLite.SQLiteDatabase | null;
  ownerId: string | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  initialTab?: WholesaleHubTab;
  initialPoVoiceText?: string;
  initialOpenFarmerBroadcast?: boolean;
  onOpenInQuickBill?: (prefill: QuickBillOrderPrefill) => void;
  onClose: () => void;
}

type InboxFilter = 'all' | 'customer_order' | 'retail_restock' | 'farmer_harvest';

function openExternalUrlSafe(url: string): void {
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

function nextRelayStatus(current: RelayOrderStatus): RelayOrderStatus {
  if (current === 'new') return 'accepted';
  if (current === 'accepted') return 'packed';
  if (current === 'packed') return 'dispatched';
  return 'completed';
}

export function WholesaleProcurementModal({
  visible,
  db,
  ownerId,
  workspaceId,
  workspaceName,
  farmProfile,
  initialTab,
  initialPoVoiceText,
  initialOpenFarmerBroadcast,
  onOpenInQuickBill,
  onClose,
}: WholesaleProcurementModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 768;
  const { vaaniLang } = useActiveLanguage();
  const ui = getTradeRelayUiStrings(vaaniLang);

  const [activeTab, setActiveTab] = useState<WholesaleHubTab>(initialTab || 'suppliers');
  const [suppliers, setSuppliers] = useState<WholesaleSupplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<WholesalePurchaseOrder[]>([]);
  const [relayOrders, setRelayOrders] = useState<TradeRelayOrder[]>([]);
  const [upiSettings, setUpiSettings] = useState<UpiSettings>(() => getCachedUpiSettings());
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // --- Tab 1: Supplier Form State ---
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supContactName, setSupContactName] = useState('');
  const [supCompanyName, setSupCompanyName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supType, setSupType] = useState<WholesaleSupplierType>('company');
  const [supItems, setSupItems] = useState('');
  const [supUpi, setSupUpi] = useState('');
  const [supSearch, setSupSearch] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  // --- Tab 2: Purchase Order & Gate-Check State ---
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [poVoiceText, setPoVoiceText] = useState('');
  const [activeVoiceTarget, setActiveVoiceTarget] = useState<'po' | 'harvest' | null>(null);
  const [voiceInterimText, setVoiceInterimText] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [poDraftItems, setPoDraftItems] = useState<PurchaseOrderItem[]>([
    { name: '', orderedQty: 10, unit: 'bag', expectedRate: 0 },
  ]);
  const [savingPo, setSavingPo] = useState(false);
  const [auditingPoId, setAuditingPoId] = useState<string | null>(null);
  const [auditItems, setAuditItems] = useState<PurchaseOrderItem[]>([]);
  const [paymentInputs, setPaymentInputs] = useState<Record<string, string>>({});

  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);

  const poListening = activeVoiceTarget === 'po';
  const harvestListening = activeVoiceTarget === 'harvest';
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);

  // --- Tab 3: Connected Orders Inbox State ---
  const [importText, setImportText] = useState('');
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [showFarmerOfferBox, setShowFarmerOfferBox] = useState(false);
  const [farmerCrop, setFarmerCrop] = useState('');
  const [farmerQty, setFarmerQty] = useState('25');
  const [farmerUnit, setFarmerUnit] = useState('crate');
  const [farmerRate, setFarmerRate] = useState('');
  const [farmerPhiSafe, setFarmerPhiSafe] = useState(true);
  const [showRestockBox, setShowRestockBox] = useState(false);
  const [restockItemsText, setRestockItemsText] = useState('');
  const [restockPhone, setRestockPhone] = useState('');

  // Refs for voice safety (zero stale closures)
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  const suppliersRef = useRef(suppliers);
  const poBaseTextRef = useRef('');
  const poTranscriptRef = useRef('');
  const poProcessedRef = useRef(false);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  useEffect(() => {
    suppliersRef.current = suppliers;
  }, [suppliers]);

  // Sync external initial tab / prefill when modal opens
  const [prevOpenSig, setPrevOpenSig] = useState<string | null>(null);
  const openSig = visible
    ? `open::${initialTab || ''}::${initialPoVoiceText || ''}::${initialOpenFarmerBroadcast ? '1' : '0'}`
    : null;
  if (openSig !== prevOpenSig) {
    setPrevOpenSig(openSig);
    if (visible) {
      if (initialTab) setActiveTab(initialTab);
      if (initialPoVoiceText) setPoVoiceText(initialPoVoiceText);
      if (initialOpenFarmerBroadcast) {
        setActiveTab('inbox');
        setShowFarmerOfferBox(true);
      }
      setErrorMsg('');
    } else {
      setActiveVoiceTarget(null);
      setVoiceInterimText('');
      setSpeakingId(null);
    }
  }

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToast(msg);
  }, []);

  const loadAll = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    try {
      const [sups, pos, ords] = await Promise.all([
        listSuppliers(db, workspaceId).catch(() => []),
        listPurchaseOrders(db, workspaceId, 150).catch(() => []),
        listRelayOrders(db, workspaceId, 200).catch(() => []),
      ]);
      setSuppliers(sups);
      setPurchaseOrders(pos);
      setRelayOrders(ords);
    } finally {
      setLoading(false);
    }
  }, [db, workspaceId]);

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('wholesaler_orders');
      return;
    }
    let alive = true;
    if (db) {
      void Promise.all([
        listSuppliers(db, workspaceId).catch(() => []),
        listPurchaseOrders(db, workspaceId, 150).catch(() => []),
        listRelayOrders(db, workspaceId, 200).catch(() => []),
      ]).then(([sups, pos, ords]) => {
        if (!alive) return;
        setSuppliers(sups);
        setPurchaseOrders(pos);
        setRelayOrders(ords);
        setLoading(false);
      });
    }
    void getUpiSettings()
      .then((s) => {
        if (alive) setUpiSettings(s);
      })
      .catch(() => {});
    const unsubData = subscribeDataChanged((scope) => {
      if (scope === 'orders' || scope === 'backup' || scope === 'all') {
        void loadAll();
      }
    });
    const unsubUpi = subscribeUpiSettings((next) => setUpiSettings(next));
    return () => {
      alive = false;
      unsubData();
      unsubUpi();
    };
  }, [visible, db, workspaceId, loadAll]);

  // Register global voice coordinator yield + unmount cleanup
  useEffect(() => {
    const unreg = registerVoiceOwnerYield('wholesaler_orders', () => {
      setActiveVoiceTarget(null);
      setVoiceInterimText('');
      setSpeakingId(null);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('wholesaler_orders');
    };
  }, []);

  const effectiveUpi = useMemo(
    () => resolveEffectiveUpiSettings(upiSettings, farmProfile, workspaceName),
    [upiSettings, farmProfile, workspaceName]
  );

  const businessName = useMemo(
    () =>
      farmProfile?.shopName?.trim() ||
      farmProfile?.farmName?.trim() ||
      farmProfile?.ownerName?.trim() ||
      farmProfile?.farmerName?.trim() ||
      workspaceName ||
      'BhoomiShakti',
    [farmProfile, workspaceName]
  );

  const payablesBySupplier = useMemo(() => {
    const summary = computeSupplierPayablesSummary(purchaseOrders);
    const map = new Map<string, number>();
    for (const row of summary) {
      if (row.supplierId) map.set(row.supplierId, row.balanceDue);
      map.set(`${row.contactName.toLowerCase()}::${row.phone}`, row.balanceDue);
    }
    return map;
  }, [purchaseOrders]);

  const filteredSuppliers = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.contactName.toLowerCase().includes(q) ||
        (s.companyName || '').toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        (s.itemsSupplied || '').toLowerCase().includes(q)
    );
  }, [suppliers, supSearch]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) ?? null,
    [suppliers, selectedSupplierId]
  );

  const poDraftTotal = useMemo(
    () => computePoExpectedTotal(poDraftItems.filter((it) => it.name.trim() && it.orderedQty > 0)),
    [poDraftItems]
  );

  const filteredRelayOrders = useMemo(() => {
    if (inboxFilter === 'all') return relayOrders;
    return relayOrders.filter((o) => o.channelType === inboxFilter);
  }, [relayOrders, inboxFilter]);

  const sendWhatsAppToPhone = useCallback(
    async (phone: string | null | undefined, title: string, text: string) => {
      const cleaned = cleanIndianPhone(phone);
      const waPhone = cleaned.length === 10 ? `91${cleaned}` : cleaned;
      const waUrl = waPhone
        ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
      try {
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

  // --- Tab 1 Handlers: Supplier CRUD ---
  const resetSupplierForm = () => {
    setEditingSupplierId(null);
    setSupContactName('');
    setSupCompanyName('');
    setSupPhone('');
    setSupType('company');
    setSupItems('');
    setSupUpi('');
  };

  const handleSaveSupplier = async () => {
    if (!db) return;
    const contact = supContactName.trim();
    const cleanedPhone = cleanIndianPhone(supPhone);
    if (!contact || cleanedPhone.length < 10) {
      setErrorMsg(ui.supplierValidationErr);
      return;
    }
    setSavingSupplier(true);
    setErrorMsg('');
    try {
      await saveSupplier(
        db,
        {
          id: editingSupplierId || undefined,
          contactName: contact,
          companyName: supCompanyName.trim() || null,
          phone: cleanedPhone,
          supplierType: supType,
          itemsSupplied: supItems.trim() || null,
          upiId: supUpi.trim() || null,
        },
        ownerId,
        workspaceId
      );
      resetSupplierForm();
      showToast(ui.supplierSavedToast);
      await loadAll();
    } catch {
      setErrorMsg(ui.supplierValidationErr);
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleEditSupplier = (sup: WholesaleSupplier) => {
    setEditingSupplierId(sup.id);
    setSupContactName(sup.contactName);
    setSupCompanyName(sup.companyName || '');
    setSupPhone(sup.phone);
    setSupType(sup.supplierType);
    setSupItems(sup.itemsSupplied || '');
    setSupUpi(sup.upiId || '');
  };

  const handleStartNewPoForSupplier = (sup: WholesaleSupplier, repeatLast: boolean) => {
    setSelectedSupplierId(sup.id);
    if (repeatLast) {
      const lastPo = purchaseOrders.find(
        (po) => po.supplierId === sup.id || po.phone === sup.phone
      );
      if (lastPo && lastPo.items.length > 0) {
        setPoDraftItems(
          lastPo.items.map((it) => ({
            name: it.name,
            orderedQty: it.orderedQty,
            unit: it.unit,
            expectedRate: it.expectedRate,
          }))
        );
      }
    }
    handleSwitchTab('pos');
  };

  const handleSwitchTab = useCallback((nextTab: WholesaleHubTab) => {
    stopAllVoiceActivity('wholesaler_orders');
    setActiveVoiceTarget(null);
    setVoiceInterimText('');
    setSpeakingId(null);
    setActiveTab(nextTab);
  }, []);

  const handleSelectVoiceLang = useCallback(
    (next: VaaniLang) => {
      unlockWebAudio();
      if (activeVoiceTarget) {
        stopVoiceListening('wholesaler_orders');
        setActiveVoiceTarget(null);
        setVoiceInterimText('');
      }
      if (speakingId) {
        stopSpeaking('wholesaler_orders');
        setSpeakingId(null);
      }
      setVoiceLang(next);
    },
    [activeVoiceTarget, setVoiceLang, speakingId]
  );

  const handleToggleReadAloud = useCallback(
    (id: string, rawText: string) => {
      unlockWebAudio();
      if (speakingId === id) {
        stopSpeaking('wholesaler_orders');
        setSpeakingId(null);
        return;
      }
      const clean = rawText.trim();
      if (!clean) return;
      if (activeVoiceTarget) {
        stopVoiceListening('wholesaler_orders');
        setActiveVoiceTarget(null);
        setVoiceInterimText('');
      }
      const targetLang = voiceLangRef.current;
      setSpeakingId(id);
      const formatted = formatTextForSpeech(clean, targetLang);
      speakText(
        formatted,
        targetLang,
        () => {
          setSpeakingId((cur) => (cur === id ? null : cur));
        },
        VAANI_RATE_NORMAL,
        'wholesaler_orders'
      );
    },
    [activeVoiceTarget, speakingId]
  );

  // --- Tab 2 Handlers: Voice PO, Merge Pending Orders, Save & Dispatch, 5 AM Gate-Check ---
  const applyVoicePoText = useCallback(
    (rawText: string) => {
      const parsed = parseWholesaleOrderVoiceCommand(
        rawText,
        suppliersRef.current,
        voiceLangRef.current
      );
      if (parsed.matchedSupplier) {
        setSelectedSupplierId(parsed.matchedSupplier.id);
      }
      if (parsed.items.length > 0) {
        setPoDraftItems(parsed.items);
        showToast(ui.voiceParsedToast);
      }
    },
    [showToast, ui.voiceParsedToast]
  );

  const applyVoiceHarvestText = useCallback(
    (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      const parsed = parseWholesaleOrderVoiceCommand(clean, [], voiceLangRef.current);
      if (parsed.items.length > 0) {
        const first = parsed.items[0];
        if (first.name.trim()) setFarmerCrop(first.name.trim());
        if (first.orderedQty > 0) setFarmerQty(String(first.orderedQty));
        if (first.unit.trim()) setFarmerUnit(first.unit.trim());
        if (first.expectedRate > 0) setFarmerRate(String(first.expectedRate));
      } else {
        setFarmerCrop(clean);
      }
      showToast(ui.voiceParsedToast);
    },
    [showToast, ui.voiceParsedToast]
  );

  const handleToggleVoiceDictation = async (target: 'po' | 'harvest') => {
    unlockWebAudio();
    if (activeVoiceTarget === target) {
      stopVoiceListening('wholesaler_orders');
      setActiveVoiceTarget(null);
      setVoiceInterimText('');
      if (!poProcessedRef.current && poTranscriptRef.current.trim()) {
        poProcessedRef.current = true;
        const merged = mergeDictatedText(
          poBaseTextRef.current,
          poTranscriptRef.current,
          target === 'po' ? 'comma' : 'space'
        );
        if (target === 'po') {
          setPoVoiceText(merged);
          applyVoicePoText(merged);
        } else {
          setFarmerCrop(merged);
          applyVoiceHarvestText(merged);
        }
      }
      return;
    }
    if (speakingId) {
      stopSpeaking('wholesaler_orders');
      setSpeakingId(null);
    }
    poBaseTextRef.current = target === 'po' ? poVoiceText : farmerCrop;
    poTranscriptRef.current = '';
    poProcessedRef.current = false;
    setErrorMsg('');
    setVoiceInterimText('');
    setActiveVoiceTarget(target);
    const chosenLang = voiceLangRef.current;
    await startVoiceListening(
      chosenLang,
      (transcript, isFinal) => {
        poTranscriptRef.current = transcript;
        const merged = mergeDictatedText(
          poBaseTextRef.current,
          transcript,
          target === 'po' ? 'comma' : 'space'
        );
        setVoiceInterimText(merged);
        if (target === 'po') {
          setPoVoiceText(merged);
        } else {
          setFarmerCrop(merged);
        }
        if (isFinal && !poProcessedRef.current) {
          poProcessedRef.current = true;
          setActiveVoiceTarget(null);
          setVoiceInterimText('');
          if (target === 'po') {
            applyVoicePoText(merged);
          } else {
            applyVoiceHarvestText(merged);
          }
        }
      },
      () => {
        setActiveVoiceTarget((cur) => (cur === target ? null : cur));
        setVoiceInterimText('');
        if (!poProcessedRef.current && poTranscriptRef.current.trim()) {
          poProcessedRef.current = true;
          const merged = mergeDictatedText(
            poBaseTextRef.current,
            poTranscriptRef.current,
            target === 'po' ? 'comma' : 'space'
          );
          if (target === 'po') {
            setPoVoiceText(merged);
            applyVoicePoText(merged);
          } else {
            setFarmerCrop(merged);
            applyVoiceHarvestText(merged);
          }
        }
      },
      (err) => {
        setActiveVoiceTarget((cur) => (cur === target ? null : cur));
        setVoiceInterimText('');
        if (err) setErrorMsg(err);
      },
      { ownerId: 'wholesaler_orders' }
    );
  };

  const handleMergePendingDemand = async () => {
    if (!db) return;
    unlockWebAudio();
    const merged = await aggregatePendingDemandItems(db, workspaceId);
    if (merged.length === 0) {
      showToast(ui.mergeDemandEmptyToast);
      return;
    }
    setPoDraftItems(
      merged.map((d) => ({
        name: d.name,
        orderedQty: d.totalQty,
        unit: d.unit,
        expectedRate: d.estimatedRate,
      }))
    );
    const msg = ui.mergeDemandLoadedToast.replace('{count}', String(merged.length));
    showToast(msg);
    setSpeakingId('merge_toast');
    const targetLang = voiceLangRef.current;
    speakText(
      formatTextForSpeech(msg, targetLang),
      targetLang,
      () => setSpeakingId((cur) => (cur === 'merge_toast' ? null : cur)),
      VAANI_RATE_NORMAL,
      'wholesaler_orders'
    );
  };

  const handleSavePo = async (sendOnWhatsApp: boolean) => {
    if (!db) return;
    unlockWebAudio();
    const validItems = poDraftItems.filter((it) => it.name.trim() && it.orderedQty > 0);
    if (!selectedSupplier || validItems.length === 0) {
      setErrorMsg(ui.poValidationErr);
      return;
    }
    setSavingPo(true);
    setErrorMsg('');
    try {
      const saved = await savePurchaseOrder(
        db,
        {
          supplierId: selectedSupplier.id,
          contactName: selectedSupplier.contactName,
          companyName: selectedSupplier.companyName,
          phone: selectedSupplier.phone,
          items: validItems,
          status: sendOnWhatsApp ? 'sent' : 'draft',
        },
        ownerId,
        workspaceId
      );
      showToast(ui.poSavedToast);
      setPoDraftItems([{ name: '', orderedQty: 10, unit: 'bag', expectedRate: 0 }]);
      setPoVoiceText('');
      await loadAll();
      if (sendOnWhatsApp) {
        const waText = buildSupplierPoWhatsAppText(saved, businessName, vaaniLang);
        await sendWhatsAppToPhone(saved.phone, ui.waPoHeading, waText);
      }
    } finally {
      setSavingPo(false);
    }
  };

  const handleOpenGateCheck = (po: WholesalePurchaseOrder) => {
    if (auditingPoId === po.id) {
      setAuditingPoId(null);
      setAuditItems([]);
      return;
    }
    setAuditingPoId(po.id);
    setAuditItems(
      po.items.map((it) => ({
        ...it,
        receivedQty: it.receivedQty ?? it.orderedQty,
        damagedQty: it.damagedQty ?? 0,
        actualRate: it.actualRate ?? it.expectedRate,
      }))
    );
  };

  const handleSaveGateCheck = async (po: WholesalePurchaseOrder) => {
    if (!db) return;
    unlockWebAudio();
    const res = await updatePoDeliveryAudit(db, po.id, auditItems, workspaceId);
    if (res) {
      showToast(ui.gateCheckSavedToast);
      setAuditingPoId(null);
      setAuditItems([]);
      await loadAll();
    }
  };

  const handleRecordPayment = async (po: WholesalePurchaseOrder) => {
    if (!db) return;
    const rawAmt = Number(paymentInputs[po.id] || 0);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) return;
    await recordPoPayment(db, po.id, rawAmt, workspaceId);
    setPaymentInputs((prev) => ({ ...prev, [po.id]: '' }));
    showToast(ui.paymentRecordedToast);
    await loadAll();
  };

  // --- Tab 3 Handlers: Connected Orders Inbox ---
  const handleImportRelayOrder = async () => {
    if (!db) return;
    unlockWebAudio();
    const parsed = parseAnyRelayCode(importText, vaaniLang);
    if (!parsed || parsed.items.length === 0) {
      setErrorMsg(ui.importOrderErr);
      return;
    }
    await saveRelayOrder(
      db,
      {
        relayCode: parsed.relayCode || undefined,
        direction: 'incoming',
        channelType: parsed.channelType,
        counterpartyRole: parsed.counterpartyRole,
        counterpartyName: parsed.counterpartyName,
        counterpartyCompany: parsed.counterpartyCompany,
        counterpartyPhone: parsed.counterpartyPhone,
        items: parsed.items,
        estimatedTotal: parsed.estimatedTotal,
        phiSafeBadge: parsed.phiSafeBadge,
        status: 'new',
      },
      ownerId,
      workspaceId
    );
    setImportText('');
    showToast(ui.importOrderSavedToast);
    await loadAll();
  };

  const handleBroadcastFarmerHarvest = async () => {
    if (!db || !farmerCrop.trim()) return;
    unlockWebAudio();
    const qty = Number(farmerQty) || 1;
    const rate = Number(farmerRate) || 0;
    const items = [
      { name: farmerCrop.trim(), qty, unit: farmerUnit, ...(rate > 0 ? { rate } : {}) },
    ];
    const saved = await saveRelayOrder(
      db,
      {
        direction: 'outgoing',
        channelType: 'farmer_harvest',
        counterpartyRole: 'farmer',
        counterpartyName: businessName,
        counterpartyPhone: farmProfile?.shopPhone || null,
        items,
        estimatedTotal: Math.round(qty * rate * 100) / 100,
        phiSafeBadge: farmerPhiSafe,
        status: 'dispatched',
      },
      ownerId,
      workspaceId
    );
    const waText = buildFarmerHarvestOfferWhatsAppText({
      farmerName: saved.counterpartyName,
      phone: saved.counterpartyPhone,
      items,
      phiSafe: farmerPhiSafe,
      locationLabel: farmProfile?.village || farmProfile?.district || '',
      lang: vaaniLang,
    });
    setFarmerCrop('');
    setFarmerRate('');
    setShowFarmerOfferBox(false);
    await loadAll();
    await sendWhatsAppToPhone(null, ui.farmerOfferTitle, waText);
  };

  const handleSendRetailRestock = async () => {
    if (!db || !restockItemsText.trim()) return;
    unlockWebAudio();
    const parsed = parseAnyRelayCode(restockItemsText, vaaniLang);
    if (!parsed || parsed.items.length === 0) {
      setErrorMsg(ui.importOrderErr);
      return;
    }
    const targetPhone = cleanIndianPhone(restockPhone);
    await saveRelayOrder(
      db,
      {
        direction: 'outgoing',
        channelType: 'retail_restock',
        counterpartyRole: 'wholesaler',
        counterpartyName: businessName,
        counterpartyPhone: targetPhone.length >= 10 ? targetPhone : null,
        items: parsed.items,
        estimatedTotal: parsed.estimatedTotal,
        status: 'dispatched',
      },
      ownerId,
      workspaceId
    );
    const waText = buildRetailRestockWhatsAppText({
      shopName: businessName,
      phone: farmProfile?.shopPhone || null,
      items: parsed.items,
      lang: vaaniLang,
    });
    setRestockItemsText('');
    setShowRestockBox(false);
    await loadAll();
    await sendWhatsAppToPhone(targetPhone, ui.waRestockHeading, waText);
  };

  const handleClose = () => {
    stopAllVoiceActivity('wholesaler_orders');
    setActiveVoiceTarget(null);
    setVoiceInterimText('');
    setSpeakingId(null);
    onClose();
  };

  const poDraftSpeechSummary = useMemo(() => {
    const valid = poDraftItems.filter((it) => it.name.trim() && it.orderedQty > 0);
    if (valid.length === 0) return '';
    const itemParts = valid.map((it) => {
      const unitLabel = localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), vaaniLang);
      const ratePart = it.expectedRate > 0 ? ` ${formatINR(it.expectedRate)}` : '';
      return `${it.name.trim()} ${it.orderedQty} ${unitLabel}${ratePart}`;
    });
    const parts = [
      selectedSupplier ? selectedSupplier.contactName : ui.createPoHeading,
      itemParts.join(', '),
      poDraftTotal > 0 ? `${ui.expectedTotalLabel} ${formatINR(poDraftTotal)}` : '',
    ].filter(Boolean);
    return parts.join('. ');
  }, [poDraftItems, poDraftTotal, selectedSupplier, ui.createPoHeading, ui.expectedTotalLabel, vaaniLang]);

  const harvestDraftSpeechSummary = useMemo(() => {
    const crop = farmerCrop.trim();
    if (!crop) return '';
    const qty = Number(farmerQty) || 1;
    const rate = Number(farmerRate) || 0;
    const unitLabel = localizeReadySlipUnit(normalizeReadySlipUnit(farmerUnit), vaaniLang);
    const parts = [
      `${crop} ${qty} ${unitLabel}`,
      rate > 0 ? formatINR(rate) : '',
      farmerPhiSafe ? ui.phiSafeBadgeLabel : '',
    ].filter(Boolean);
    return parts.join('. ');
  }, [farmerCrop, farmerPhiSafe, farmerQty, farmerRate, farmerUnit, ui.phiSafeBadgeLabel, vaaniLang]);

  const cleanAddItemLabel = useMemo(
    () => ui.addItemRowBtn.replace(/^\+\s*/, ''),
    [ui.addItemRowBtn]
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="business-outline" size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {ui.modalTitle}
              </Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {ui.modalSubtitle}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel={ui.closeAuditBtn}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* 3 Sub-Tabs */}
        <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.tabsBar}>
          {(
            [
              ['suppliers', 'people-outline', `${ui.tabSuppliers} (${suppliers.length})`],
              ['pos', 'document-text-outline', `${ui.tabPos} (${purchaseOrders.length})`],
              ['inbox', 'mail-unread-outline', `${ui.tabInbox} (${relayOrders.length})`],
            ] as [WholesaleHubTab, keyof typeof Ionicons.glyphMap, string][]
          ).map(([id, icon, label]) => {
            const active = activeTab === id;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => handleSwitchTab(id)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Ionicons name={icon} size={15} color={active ? '#FFFFFF' : PRIMARY_GREEN} />
                <Text
                  style={[styles.tabPillText, active && styles.tabPillTextActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </PortableHorizontalBar>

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
            {loading && (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={PRIMARY_GREEN} />
              </View>
            )}

            {/* ============================================================ */}
            {/* TAB 1: SUPPLIERS BOOK (Contact Name*, Company Optional, Phone*) */}
            {/* ============================================================ */}
            {activeTab === 'suppliers' && (
              <View style={[styles.sectionWrap, isWide && styles.twoColGrid]}>
                {/* Add / Edit Supplier Card */}
                <View style={[styles.card, isWide && styles.gridHalf]}>
                  <Text style={styles.cardTitle}>
                    {editingSupplierId ? ui.editSupplierHeading : ui.addSupplierHeading}
                  </Text>

                  <Text style={styles.fieldLabel}>{ui.contactNameLabel}</Text>
                  <TextInput
                    value={supContactName}
                    onChangeText={setSupContactName}
                    placeholder={ui.contactNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textInput}
                  />

                  <Text style={styles.fieldLabel}>{ui.companyNameLabel}</Text>
                  <TextInput
                    value={supCompanyName}
                    onChangeText={setSupCompanyName}
                    placeholder={ui.companyNamePlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textInput}
                  />

                  <Text style={styles.fieldLabel}>{ui.phoneLabel}</Text>
                  <TextInput
                    value={supPhone}
                    onChangeText={(v) => setSupPhone(v.replace(/[^\d+\s-]/g, ''))}
                    placeholder={ui.phonePlaceholder}
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    style={styles.textInput}
                  />

                  <Text style={styles.fieldLabel}>{ui.supplierTypeLabel}</Text>
                  <View style={styles.chipsWrap}>
                    {SUPPLIER_TYPES.map((st) => {
                      const active = supType === st;
                      return (
                        <TouchableOpacity
                          key={st}
                          onPress={() => setSupType(st)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {ui.supplierTypeLabels[st]}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>{ui.itemsSuppliedLabel}</Text>
                  <TextInput
                    value={supItems}
                    onChangeText={setSupItems}
                    placeholder={ui.itemsSuppliedPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textInput}
                  />

                  <Text style={styles.fieldLabel}>{ui.upiIdLabel}</Text>
                  <TextInput
                    value={supUpi}
                    onChangeText={setSupUpi}
                    placeholder={ui.upiIdPlaceholder}
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    style={styles.textInput}
                  />

                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => void handleSaveSupplier()}
                      disabled={savingSupplier}
                      style={[styles.primaryBtn, styles.actionFlexBtn]}
                    >
                      {savingSupplier ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
                      )}
                      <Text style={styles.primaryBtnText}>
                        {editingSupplierId ? ui.updateSupplierBtn : ui.saveSupplierBtn}
                      </Text>
                    </TouchableOpacity>
                    {editingSupplierId && (
                      <TouchableOpacity onPress={resetSupplierForm} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryBtnText}>{ui.cancelEditBtn}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Searchable Supplier Directory */}
                <View style={[styles.card, isWide && styles.gridHalf]}>
                  <TextInput
                    value={supSearch}
                    onChangeText={setSupSearch}
                    placeholder={ui.searchSuppliersPlaceholder}
                    placeholderTextColor="#94A3B8"
                    style={styles.textInput}
                  />

                  {filteredSuppliers.length === 0 ? (
                    <Text style={styles.emptyText}>{ui.noSuppliersYet}</Text>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {filteredSuppliers.map((sup) => {
                        const due =
                          payablesBySupplier.get(sup.id) ??
                          payablesBySupplier.get(`${sup.contactName.toLowerCase()}::${sup.phone}`) ??
                          0;
                        const hasLastPo = purchaseOrders.some(
                          (po) => po.supplierId === sup.id || po.phone === sup.phone
                        );
                        return (
                          <View key={sup.id} style={styles.itemCard}>
                            <View style={styles.cardHeaderRow}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={styles.rowTitle}>{sup.contactName}</Text>
                                <View style={styles.metaBadgeRow}>
                                  {!!sup.companyName && (
                                    <View style={styles.companyBadge}>
                                      <Ionicons name="business" size={11} color={PRIMARY_GREEN} />
                                      <Text style={styles.companyBadgeText} numberOfLines={1}>
                                        {sup.companyName}
                                      </Text>
                                    </View>
                                  )}
                                  <View style={styles.typeBadge}>
                                    <Text style={styles.typeBadgeText}>
                                      {ui.supplierTypeLabels[sup.supplierType]}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={styles.rowMeta}>
                                  {sup.phone}
                                  {sup.itemsSupplied ? ` · ${sup.itemsSupplied}` : ''}
                                </Text>
                              </View>
                              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                <View
                                  style={[
                                    styles.payablePill,
                                    due > 0 ? styles.payablePillDue : styles.payablePillOk,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.payablePillText,
                                      { color: due > 0 ? '#B45309' : PRIMARY_GREEN },
                                    ]}
                                  >
                                    {due > 0
                                      ? `${ui.pendingPayablePrefix} ${formatINR(due)}`
                                      : ui.settledBadge}
                                  </Text>
                                </View>
                                <View style={{ flexDirection: 'row', gap: 10 }}>
                                  <TouchableOpacity onPress={() => handleEditSupplier(sup)} hitSlop={6}>
                                    <Ionicons name="create-outline" size={16} color={MUTED} />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={() =>
                                      db &&
                                      void deleteSupplier(db, sup.id, workspaceId).then(() => {
                                        showToast(ui.supplierDeletedToast);
                                        return loadAll();
                                      })
                                    }
                                    hitSlop={6}
                                  >
                                    <Ionicons name="trash-outline" size={16} color={MUTED} />
                                  </TouchableOpacity>
                                </View>
                              </View>
                            </View>

                            <View style={styles.rowWrap}>
                              <TouchableOpacity
                                onPress={() => openExternalUrlSafe(`tel:${sup.phone}`)}
                                style={styles.miniBtn}
                              >
                                <Ionicons name="call-outline" size={14} color={PRIMARY_GREEN} />
                                <Text style={styles.miniBtnText}>{ui.callBtn}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() =>
                                  void sendWhatsAppToPhone(
                                    sup.phone,
                                    sup.contactName,
                                    `${sup.contactName}${sup.companyName ? ` (${sup.companyName})` : ''}`
                                  )
                                }
                                style={styles.miniBtn}
                              >
                                <Ionicons name="logo-whatsapp" size={14} color={PRIMARY_GREEN} />
                                <Text style={styles.miniBtnText}>{ui.whatsappBtn}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() => handleStartNewPoForSupplier(sup, false)}
                                style={[styles.miniBtn, styles.miniBtnPrimary]}
                              >
                                <Ionicons name="add-circle-outline" size={14} color="#FFFFFF" />
                                <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                                  {ui.newPoBtn}
                                </Text>
                              </TouchableOpacity>
                              {hasLastPo && (
                                <TouchableOpacity
                                  onPress={() => handleStartNewPoForSupplier(sup, true)}
                                  style={styles.miniBtn}
                                >
                                  <Ionicons name="repeat-outline" size={14} color={PRIMARY_GREEN} />
                                  <Text style={styles.miniBtnText}>{ui.repeatLastPoBtn}</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* ============================================================ */}
            {/* TAB 2: SUPPLIER POs & 5 AM DELIVERY GATE-CHECK               */}
            {/* ============================================================ */}
            {activeTab === 'pos' && (
              <View style={styles.sectionWrap}>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{ui.createPoHeading}</Text>

                  <VoiceLanguageBar
                    selectedLang={voiceLang}
                    onSelectLang={handleSelectVoiceLang}
                    accessibilityLabel="Select voice language for purchase order"
                  />

                  {/* 1-Tap Merge Pending Orders + Speak PO */}
                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => void handleMergePendingDemand()}
                      style={[styles.secondaryBtn, styles.actionFlexBtn]}
                    >
                      <Ionicons name="git-merge-outline" size={16} color={PRIMARY_GREEN} />
                      <Text style={styles.secondaryBtnText} numberOfLines={2}>
                        {ui.mergeDemandBtn}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void handleToggleVoiceDictation('po')}
                      style={[
                        styles.primaryBtn,
                        styles.actionCompactBtn,
                        poListening && styles.listeningBtnActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={poListening ? ui.stopListeningBtn : ui.speakPoBtn}
                    >
                      <Ionicons
                        name={poListening ? 'stop-circle-outline' : 'mic-outline'}
                        size={16}
                        color="#FFFFFF"
                      />
                      <Text style={styles.primaryBtnText} numberOfLines={1}>
                        {poListening ? ui.stopListeningBtn : ui.speakPoBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {poListening && (
                    <View style={styles.listeningBanner}>
                      <Ionicons name="radio-outline" size={15} color="#B91C1C" />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.listeningBannerText} numberOfLines={2}>
                          {voiceInterimText || ui.listeningStatusLabel}
                        </Text>
                      </View>
                      <View style={styles.listeningLocaleBadge}>
                        <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.inlineRow}>
                    <TextInput
                      value={poVoiceText}
                      onChangeText={setPoVoiceText}
                      placeholder={ui.poVoicePlaceholder}
                      placeholderTextColor="#94A3B8"
                      style={[styles.textInput, styles.flexInputGrow]}
                    />
                    <TouchableOpacity
                      onPress={() => {
                        unlockWebAudio();
                        applyVoicePoText(poVoiceText);
                      }}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="sparkles-outline" size={14} color={PRIMARY_GREEN} />
                      <Text style={styles.secondaryBtnText} numberOfLines={1}>
                        {ui.parseVoiceItemsBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Saved Supplier Selector */}
                  <Text style={styles.fieldLabel}>{ui.selectSupplierLabel}</Text>
                  {suppliers.length === 0 ? (
                    <Text style={styles.rowMeta}>{ui.noSupplierSelected}</Text>
                  ) : (
                    <PortableHorizontalBar contentContainerStyle={{ paddingVertical: 2 }}>
                      {suppliers.map((sup) => {
                        const active = selectedSupplierId === sup.id;
                        return (
                          <TouchableOpacity
                            key={sup.id}
                            onPress={() => setSelectedSupplierId(sup.id)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {sup.contactName}
                              {sup.companyName ? ` · ${sup.companyName}` : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </PortableHorizontalBar>
                  )}

                  {/* Editable PO Item Rows (360px-safe responsive 2-line card per item) */}
                  <View style={{ gap: 8, width: '100%' }}>
                    {poDraftItems.map((it, idx) => (
                      <View key={idx} style={styles.poDraftRowCard}>
                        <View style={styles.poDraftNameRow}>
                          <TextInput
                            value={it.name}
                            onChangeText={(val) =>
                              setPoDraftItems((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, name: val } : row))
                              )
                            }
                            placeholder={ui.itemNamePlaceholder}
                            placeholderTextColor="#94A3B8"
                            style={[styles.textInput, { flex: 1, minWidth: 0 }]}
                          />
                          <TouchableOpacity
                            onPress={() =>
                              setPoDraftItems((prev) =>
                                prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                              )
                            }
                            hitSlop={6}
                            style={styles.removeRowBtn}
                            disabled={poDraftItems.length <= 1}
                          >
                            <Ionicons
                              name="close-circle-outline"
                              size={20}
                              color={poDraftItems.length <= 1 ? '#CBD5E1' : MUTED}
                            />
                          </TouchableOpacity>
                        </View>
                        <View style={styles.poDraftMetricsRow}>
                          <View style={[styles.metricCol, { minWidth: 74 }]}>
                            <Text style={styles.miniFieldLabel} numberOfLines={1}>
                              {ui.qtyPlaceholder}
                            </Text>
                            <TextInput
                              value={it.orderedQty > 0 ? String(it.orderedQty) : ''}
                              onChangeText={(val) =>
                                setPoDraftItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, orderedQty: Number(sanitizeTypedPrice(val)) || 0 }
                                      : row
                                  )
                                )
                              }
                              placeholder={ui.qtyPlaceholder}
                              placeholderTextColor="#94A3B8"
                              keyboardType="decimal-pad"
                              style={[styles.textInput, styles.fullWidthInput]}
                            />
                          </View>
                          <View style={[styles.metricCol, { minWidth: 78 }]}>
                            <Text style={styles.miniFieldLabel} numberOfLines={1}>
                              {ui.unitPlaceholder}
                            </Text>
                            <TextInput
                              value={it.unit}
                              onChangeText={(val) =>
                                setPoDraftItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, unit: val } : row))
                                )
                              }
                              placeholder={ui.unitPlaceholder}
                              placeholderTextColor="#94A3B8"
                              style={[styles.textInput, styles.fullWidthInput]}
                            />
                          </View>
                          <View style={[styles.metricCol, { minWidth: 88 }]}>
                            <Text style={styles.miniFieldLabel} numberOfLines={1}>
                              {ui.ratePlaceholder}
                            </Text>
                            <TextInput
                              value={it.expectedRate > 0 ? String(it.expectedRate) : ''}
                              onChangeText={(val) =>
                                setPoDraftItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          expectedRate: Number(sanitizeTypedPrice(val)) || 0,
                                        }
                                      : row
                                  )
                                )
                              }
                              placeholder={ui.ratePlaceholder}
                              placeholderTextColor="#94A3B8"
                              keyboardType="decimal-pad"
                              style={[styles.textInput, styles.fullWidthInput]}
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>

                  <View style={styles.cardHeaderRow}>
                    <View style={styles.rowWrap}>
                      <TouchableOpacity
                        onPress={() =>
                          setPoDraftItems((prev) => [
                            ...prev,
                            { name: '', orderedQty: 10, unit: 'bag', expectedRate: 0 },
                          ])
                        }
                        style={styles.miniBtn}
                      >
                        <Ionicons name="add" size={14} color={PRIMARY_GREEN} />
                        <Text style={styles.miniBtnText} numberOfLines={1}>
                          {cleanAddItemLabel}
                        </Text>
                      </TouchableOpacity>
                      {!!poDraftSpeechSummary && (
                        <TouchableOpacity
                          onPress={() =>
                            handleToggleReadAloud('po_draft', poDraftSpeechSummary)
                          }
                          style={[
                            styles.miniBtn,
                            speakingId === 'po_draft' && styles.speakingBtnActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${
                            speakingId === 'po_draft' ? ui.stopAudioBtn : ui.listenBtn
                          } (${activeTtsLocale})`}
                        >
                          <Ionicons
                            name={
                              speakingId === 'po_draft'
                                ? 'stop-circle-outline'
                                : 'volume-high-outline'
                            }
                            size={14}
                            color={speakingId === 'po_draft' ? '#FFFFFF' : PRIMARY_GREEN}
                          />
                          <Text
                            style={[
                              styles.miniBtnText,
                              speakingId === 'po_draft' && { color: '#FFFFFF' },
                            ]}
                            numberOfLines={1}
                          >
                            {speakingId === 'po_draft' ? ui.stopAudioBtn : ui.listenBtn}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <Text style={styles.totalHighlight}>
                      {ui.expectedTotalLabel}: {formatINR(poDraftTotal)}
                    </Text>
                  </View>

                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => void handleSavePo(true)}
                      disabled={savingPo}
                      style={[styles.primaryBtn, styles.actionFlexBtn]}
                    >
                      {savingPo ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                      )}
                      <Text style={styles.primaryBtnText} numberOfLines={2}>
                        {ui.saveSendPoWhatsAppBtn}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void handleSavePo(false)}
                      disabled={savingPo}
                      style={[styles.secondaryBtn, styles.actionCompactBtn]}
                    >
                      <Ionicons name="document-outline" size={15} color={PRIMARY_GREEN} />
                      <Text style={styles.secondaryBtnText} numberOfLines={1}>
                        {ui.saveDraftPoBtn}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Active Purchase Orders & 5 AM Gate-Check */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{ui.activePosHeading}</Text>
                  {purchaseOrders.length === 0 ? (
                    <Text style={styles.emptyText}>{ui.noPosYet}</Text>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {purchaseOrders.map((po) => {
                        const isAuditing = auditingPoId === po.id;
                        const liveAudit = computePoDeliveryAudit(
                          isAuditing ? auditItems : po.items,
                          po.paidAmount
                        );
                        const linkedSup = suppliers.find(
                          (s) => s.id === po.supplierId || s.phone === po.phone
                        );
                        const payableAmt = po.actualTotal != null ? po.actualTotal : po.expectedTotal;
                        const balanceDue = Math.max(
                          0,
                          Math.round((payableAmt - po.paidAmount) * 100) / 100
                        );
                        return (
                          <View key={po.id} style={styles.itemCard}>
                            <View style={styles.cardHeaderRow}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={styles.rowTitle}>
                                  {po.poCode} · {po.contactName}
                                  {po.companyName ? ` (${po.companyName})` : ''}
                                </Text>
                                <Text style={styles.rowMeta}>
                                  {po.phone} · {po.items.length} · {ui.netPayableLabel}:{' '}
                                  {formatINR(payableAmt)} · {ui.balanceDueLabel}:{' '}
                                  {formatINR(balanceDue)}
                                </Text>
                              </View>
                              <View style={styles.typeBadge}>
                                <Text style={styles.typeBadgeText}>
                                  {ui.poStatusLabels[po.status]}
                                </Text>
                              </View>
                            </View>

                            {po.items.map((it, idx) => (
                              <Text key={`${po.id}-${idx}`} style={styles.rowMeta}>
                                • {it.name}: {it.orderedQty}{' '}
                                {localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), vaaniLang)}
                                {it.expectedRate > 0 ? ` @ ${formatINR(it.expectedRate)}` : ''}
                                {it.receivedQty != null
                                  ? ` -> ${ui.receivedCol}: ${it.receivedQty}`
                                  : ''}
                                {it.damagedQty ? ` (${ui.damagedCol}: ${it.damagedQty})` : ''}
                              </Text>
                            ))}

                            <View style={styles.rowWrap}>
                              <TouchableOpacity
                                onPress={() => handleOpenGateCheck(po)}
                                style={[styles.miniBtn, styles.miniBtnPrimary]}
                              >
                                <Ionicons name="clipboard-outline" size={14} color="#FFFFFF" />
                                <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                                  {isAuditing ? ui.closeAuditBtn : ui.verifyDeliveryBtn}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() => {
                                  const poSpokenId = `po:${po.id}`;
                                  const poItemsText = po.items
                                    .map(
                                      (it) =>
                                        `${it.name} ${it.orderedQty} ${localizeReadySlipUnit(
                                          normalizeReadySlipUnit(it.unit),
                                          vaaniLang
                                        )}`
                                    )
                                    .join(', ');
                                  const summary = [
                                    po.contactName,
                                    poItemsText,
                                    `${ui.netPayableLabel} ${formatINR(payableAmt)}`,
                                    balanceDue > 0
                                      ? `${ui.balanceDueLabel} ${formatINR(balanceDue)}`
                                      : ui.settledBadge,
                                  ]
                                    .filter(Boolean)
                                    .join('. ');
                                  handleToggleReadAloud(poSpokenId, summary);
                                }}
                                style={[
                                  styles.miniBtn,
                                  speakingId === `po:${po.id}` && styles.speakingBtnActive,
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`${
                                  speakingId === `po:${po.id}` ? ui.stopAudioBtn : ui.listenBtn
                                } (${activeTtsLocale})`}
                              >
                                <Ionicons
                                  name={
                                    speakingId === `po:${po.id}`
                                      ? 'stop-circle-outline'
                                      : 'volume-high-outline'
                                  }
                                  size={14}
                                  color={speakingId === `po:${po.id}` ? '#FFFFFF' : PRIMARY_GREEN}
                                />
                                <Text
                                  style={[
                                    styles.miniBtnText,
                                    speakingId === `po:${po.id}` && { color: '#FFFFFF' },
                                  ]}
                                >
                                  {speakingId === `po:${po.id}` ? ui.stopAudioBtn : ui.listenBtn}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() =>
                                  void sendWhatsAppToPhone(
                                    po.phone,
                                    ui.waPoHeading,
                                    buildSupplierPoWhatsAppText(po, businessName, vaaniLang)
                                  )
                                }
                                style={styles.miniBtn}
                              >
                                <Ionicons name="logo-whatsapp" size={14} color={PRIMARY_GREEN} />
                                <Text style={styles.miniBtnText}>{ui.whatsappBtn}</Text>
                              </TouchableOpacity>
                              {linkedSup?.upiId && balanceDue > 0 && (
                                <TouchableOpacity
                                  onPress={() =>
                                    openExternalUrlSafe(
                                      buildUpiPayUri({
                                        upiId: linkedSup.upiId || '',
                                        payeeName: po.contactName,
                                        amount: balanceDue,
                                        note: po.poCode,
                                      })
                                    )
                                  }
                                  style={styles.miniBtn}
                                >
                                  <Ionicons name="wallet-outline" size={14} color={PRIMARY_GREEN} />
                                  <Text style={styles.miniBtnText}>{ui.payUpiBtn}</Text>
                                </TouchableOpacity>
                              )}
                              <TouchableOpacity
                                onPress={() =>
                                  db && void deletePurchaseOrder(db, po.id, workspaceId).then(loadAll)
                                }
                                hitSlop={6}
                              >
                                <Ionicons name="trash-outline" size={16} color={MUTED} />
                              </TouchableOpacity>
                            </View>

                            {/* Payment Quick Entry */}
                            {balanceDue > 0 && (
                              <View style={styles.inlineRow}>
                                <TextInput
                                  value={paymentInputs[po.id] || ''}
                                  onChangeText={(val) =>
                                    setPaymentInputs((prev) => ({
                                      ...prev,
                                      [po.id]: sanitizeTypedPrice(val),
                                    }))
                                  }
                                  placeholder={`${ui.paymentAmountPlaceholder} (${balanceDue})`}
                                  placeholderTextColor="#94A3B8"
                                  keyboardType="decimal-pad"
                                  style={[styles.textInput, styles.flexInputGrow]}
                                />
                                <TouchableOpacity
                                  onPress={() => void handleRecordPayment(po)}
                                  style={styles.secondaryBtn}
                                >
                                  <Text style={styles.secondaryBtnText} numberOfLines={1}>
                                    {ui.recordPaymentBtn}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            )}

                            {/* 5 AM Delivery Gate-Check Drawer */}
                            {isAuditing && (
                              <View style={styles.auditBox}>
                                <Text style={styles.auditTitle}>{ui.gateCheckTitle}</Text>
                                {auditItems.map((ait, aIdx) => (
                                  <View key={aIdx} style={{ gap: 4 }}>
                                    <Text style={styles.rowTitle}>
                                      {ait.name} ({ui.orderedCol}: {ait.orderedQty}{' '}
                                      {localizeReadySlipUnit(
                                        normalizeReadySlipUnit(ait.unit),
                                        vaaniLang
                                      )}
                                      )
                                    </Text>
                                    <View style={styles.poDraftMetricsRow}>
                                      <View style={[styles.metricCol, { minWidth: 80 }]}>
                                        <Text style={styles.miniFieldLabel} numberOfLines={1}>
                                          {ui.receivedCol}
                                        </Text>
                                        <TextInput
                                          value={String(ait.receivedQty ?? ait.orderedQty)}
                                          onChangeText={(val) =>
                                            setAuditItems((prev) =>
                                              prev.map((r, i) =>
                                                i === aIdx
                                                  ? {
                                                      ...r,
                                                      receivedQty:
                                                        Number(sanitizeTypedPrice(val)) || 0,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                          keyboardType="decimal-pad"
                                          style={[styles.textInput, styles.fullWidthInput]}
                                        />
                                      </View>
                                      <View style={[styles.metricCol, { minWidth: 80 }]}>
                                        <Text style={styles.miniFieldLabel} numberOfLines={1}>
                                          {ui.damagedCol}
                                        </Text>
                                        <TextInput
                                          value={String(ait.damagedQty ?? 0)}
                                          onChangeText={(val) =>
                                            setAuditItems((prev) =>
                                              prev.map((r, i) =>
                                                i === aIdx
                                                  ? {
                                                      ...r,
                                                      damagedQty:
                                                        Number(sanitizeTypedPrice(val)) || 0,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                          keyboardType="decimal-pad"
                                          style={[styles.textInput, styles.fullWidthInput]}
                                        />
                                      </View>
                                      <View style={[styles.metricCol, { minWidth: 88 }]}>
                                        <Text style={styles.miniFieldLabel} numberOfLines={1}>
                                          {ui.actualRateCol}
                                        </Text>
                                        <TextInput
                                          value={String(ait.actualRate ?? ait.expectedRate)}
                                          onChangeText={(val) =>
                                            setAuditItems((prev) =>
                                              prev.map((r, i) =>
                                                i === aIdx
                                                  ? {
                                                      ...r,
                                                      actualRate:
                                                        Number(sanitizeTypedPrice(val)) || 0,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                          keyboardType="decimal-pad"
                                          style={[styles.textInput, styles.fullWidthInput]}
                                        />
                                      </View>
                                    </View>
                                  </View>
                                ))}

                                <View style={styles.auditSummaryBox}>
                                  <Text style={styles.rowMeta}>
                                    {ui.shortageSummaryLabel}: {liveAudit.totalShortageQty} +{' '}
                                    {liveAudit.totalDamagedQty} ({formatINR(liveAudit.shortageValue)})
                                  </Text>
                                  <Text style={styles.rowMeta}>
                                    {ui.rateVarianceLabel}: {formatINR(liveAudit.rateVariance)}
                                  </Text>
                                  <Text style={[styles.rowTitle, { color: PRIMARY_GREEN }]}>
                                    {ui.netPayableLabel}: {formatINR(liveAudit.netPayable)}
                                  </Text>
                                </View>

                                <View style={styles.rowWrap}>
                                  <TouchableOpacity
                                    onPress={() => void handleSaveGateCheck(po)}
                                    style={[styles.primaryBtn, styles.actionFlexBtn]}
                                  >
                                    <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>{ui.saveGateCheckBtn}</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={() => {
                                      const previewPo: WholesalePurchaseOrder = {
                                        ...po,
                                        items: auditItems,
                                        actualTotal: liveAudit.netPayable,
                                      };
                                      void sendWhatsAppToPhone(
                                        po.phone,
                                        ui.waShortageHeading,
                                        buildDeliveryShortageWhatsAppText(previewPo, vaaniLang)
                                      );
                                    }}
                                    style={styles.secondaryBtn}
                                  >
                                    <Ionicons name="logo-whatsapp" size={15} color={PRIMARY_GREEN} />
                                    <Text style={styles.secondaryBtnText}>
                                      {ui.sendShortageWhatsAppBtn}
                                    </Text>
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
              </View>
            )}

            {/* ============================================================ */}
            {/* TAB 3: CONNECTED ORDERS INBOX (4-ROLE ORDER RELAY)           */}
            {/* ============================================================ */}
            {activeTab === 'inbox' && (
              <View style={styles.sectionWrap}>
                {/* Import Incoming Code Card */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{ui.importOrderHeading}</Text>
                  <TextInput
                    value={importText}
                    onChangeText={setImportText}
                    placeholder={ui.importOrderPlaceholder}
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={3}
                    style={[styles.textInput, { minHeight: 68, textAlignVertical: 'top' }]}
                  />
                  <View style={styles.rowWrap}>
                    <TouchableOpacity
                      onPress={() => void handleImportRelayOrder()}
                      style={[styles.primaryBtn, styles.actionFlexBtn]}
                    >
                      <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{ui.importOrderBtn}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setShowRestockBox((p) => !p);
                        setShowFarmerOfferBox(false);
                      }}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="storefront-outline" size={15} color={PRIMARY_GREEN} />
                      <Text style={styles.secondaryBtnText}>{ui.sendRestockBtn}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setShowFarmerOfferBox((p) => !p);
                        setShowRestockBox(false);
                      }}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="leaf-outline" size={15} color={PRIMARY_GREEN} />
                      <Text style={styles.secondaryBtnText}>{ui.shareHarvestBtn}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Outgoing Farmer Harvest Offer Composer (360px-safe responsive layout + active STT/TTS) */}
                  {showFarmerOfferBox && (
                    <View style={styles.auditBox}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={[styles.auditTitle, { flex: 1, minWidth: 160 }]}>
                          {ui.farmerOfferTitle}
                        </Text>
                        <View style={styles.rowWrap}>
                          <TouchableOpacity
                            onPress={() => void handleToggleVoiceDictation('harvest')}
                            style={[
                              styles.miniBtn,
                              styles.miniBtnPrimary,
                              harvestListening && styles.listeningBtnActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={
                              harvestListening ? ui.stopListeningBtn : ui.speakHarvestBtn
                            }
                          >
                            <Ionicons
                              name={harvestListening ? 'stop-circle-outline' : 'mic-outline'}
                              size={14}
                              color="#FFFFFF"
                            />
                            <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                              {harvestListening ? ui.stopListeningBtn : ui.speakHarvestBtn}
                            </Text>
                          </TouchableOpacity>
                          {!!harvestDraftSpeechSummary && (
                            <TouchableOpacity
                              onPress={() =>
                                handleToggleReadAloud('harvest_draft', harvestDraftSpeechSummary)
                              }
                              style={[
                                styles.miniBtn,
                                speakingId === 'harvest_draft' && styles.speakingBtnActive,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`${
                                speakingId === 'harvest_draft' ? ui.stopAudioBtn : ui.listenBtn
                              } (${activeTtsLocale})`}
                            >
                              <Ionicons
                                name={
                                  speakingId === 'harvest_draft'
                                    ? 'stop-circle-outline'
                                    : 'volume-high-outline'
                                }
                                size={14}
                                color={speakingId === 'harvest_draft' ? '#FFFFFF' : PRIMARY_GREEN}
                              />
                              <Text
                                style={[
                                  styles.miniBtnText,
                                  speakingId === 'harvest_draft' && { color: '#FFFFFF' },
                                ]}
                                numberOfLines={1}
                              >
                                {speakingId === 'harvest_draft' ? ui.stopAudioBtn : ui.listenBtn}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                      <Text style={styles.rowMeta}>{ui.farmerOfferSubtitle}</Text>
                      <VoiceLanguageBar
                        selectedLang={voiceLang}
                        onSelectLang={handleSelectVoiceLang}
                        accessibilityLabel="Select voice language for harvest offer"
                      />
                      {harvestListening && (
                        <View style={styles.listeningBanner}>
                          <Ionicons name="radio-outline" size={15} color="#B91C1C" />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.listeningBannerText} numberOfLines={2}>
                              {voiceInterimText || ui.listeningStatusLabel}
                            </Text>
                          </View>
                          <View style={styles.listeningLocaleBadge}>
                            <Text style={styles.listeningLocaleText}>{activeSttLocale}</Text>
                          </View>
                        </View>
                      )}
                      <TextInput
                        value={farmerCrop}
                        onChangeText={setFarmerCrop}
                        placeholder={ui.farmerOfferCropPlaceholder}
                        placeholderTextColor="#94A3B8"
                        style={[styles.textInput, styles.fullWidthInput]}
                      />
                      <View style={styles.poDraftMetricsRow}>
                        <View style={[styles.metricCol, { minWidth: 78 }]}>
                          <Text style={styles.miniFieldLabel} numberOfLines={1}>
                            {ui.qtyPlaceholder}
                          </Text>
                          <TextInput
                            value={farmerQty}
                            onChangeText={(v) => setFarmerQty(sanitizeTypedPrice(v))}
                            placeholder={ui.farmerOfferQtyPlaceholder}
                            placeholderTextColor="#94A3B8"
                            keyboardType="decimal-pad"
                            style={[styles.textInput, styles.fullWidthInput]}
                          />
                        </View>
                        <View style={[styles.metricCol, { minWidth: 82 }]}>
                          <Text style={styles.miniFieldLabel} numberOfLines={1}>
                            {ui.unitPlaceholder}
                          </Text>
                          <TextInput
                            value={farmerUnit}
                            onChangeText={setFarmerUnit}
                            placeholder={ui.unitPlaceholder}
                            placeholderTextColor="#94A3B8"
                            style={[styles.textInput, styles.fullWidthInput]}
                          />
                        </View>
                        <View style={[styles.metricCol, { minWidth: 96 }]}>
                          <Text style={styles.miniFieldLabel} numberOfLines={1}>
                            {ui.ratePlaceholder}
                          </Text>
                          <TextInput
                            value={farmerRate}
                            onChangeText={(v) => setFarmerRate(sanitizeTypedPrice(v))}
                            placeholder={ui.farmerOfferRatePlaceholder}
                            placeholderTextColor="#94A3B8"
                            keyboardType="decimal-pad"
                            style={[styles.textInput, styles.fullWidthInput]}
                          />
                        </View>
                      </View>
                      <View style={styles.cardHeaderRow}>
                        <Text style={[styles.rowTitle, { flex: 1, minWidth: 0 }]}>
                          {ui.farmerOfferPhiToggle}
                        </Text>
                        <Switch
                          value={farmerPhiSafe}
                          onValueChange={setFarmerPhiSafe}
                          trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                          thumbColor={farmerPhiSafe ? PRIMARY_GREEN : '#F8FAFC'}
                        />
                      </View>
                      <TouchableOpacity
                        onPress={() => void handleBroadcastFarmerHarvest()}
                        style={styles.primaryBtn}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>{ui.farmerOfferShareBtn}</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Outgoing Retail Shop Restock Composer */}
                  {showRestockBox && (
                    <View style={styles.auditBox}>
                      <Text style={styles.auditTitle}>{ui.waRestockHeading}</Text>
                      <TextInput
                        value={restockPhone}
                        onChangeText={(v) => setRestockPhone(v.replace(/[^\d+\s-]/g, ''))}
                        placeholder={ui.preferredShopPhonePlaceholder}
                        placeholderTextColor="#94A3B8"
                        keyboardType="phone-pad"
                        style={styles.textInput}
                      />
                      <TextInput
                        value={restockItemsText}
                        onChangeText={setRestockItemsText}
                        placeholder={ui.poVoicePlaceholder}
                        placeholderTextColor="#94A3B8"
                        multiline
                        style={[styles.textInput, { minHeight: 54 }]}
                      />
                      <TouchableOpacity
                        onPress={() => void handleSendRetailRestock()}
                        style={styles.primaryBtn}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>{ui.sendRestockBtn}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Filter Pills + Order List */}
                <View style={styles.card}>
                  <PortableHorizontalBar wrapOnDesktop contentContainerStyle={{ paddingVertical: 2 }}>
                    {(
                      [
                        ['all', ui.filterAll],
                        ['customer_order', ui.filterCustomers],
                        ['retail_restock', ui.filterRetailers],
                        ['farmer_harvest', ui.filterFarmers],
                      ] as [InboxFilter, string][]
                    ).map(([fId, fLbl]) => {
                      const active = inboxFilter === fId;
                      return (
                        <TouchableOpacity
                          key={fId}
                          onPress={() => setInboxFilter(fId)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {fLbl}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </PortableHorizontalBar>

                  {filteredRelayOrders.length === 0 ? (
                    <Text style={styles.emptyText}>{ui.noInboxOrdersYet}</Text>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {filteredRelayOrders.map((ord) => (
                        <View key={ord.id} style={styles.itemCard}>
                          <View style={styles.cardHeaderRow}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.rowTitle}>
                                {ord.counterpartyName}
                                {ord.counterpartyCompany ? ` (${ord.counterpartyCompany})` : ''} ·{' '}
                                {ord.relayCode}
                              </Text>
                              <View style={styles.metaBadgeRow}>
                                <View style={styles.typeBadge}>
                                  <Text style={styles.typeBadgeText}>
                                    {ui.channelLabels[ord.channelType]}
                                  </Text>
                                </View>
                                {ord.phiSafeBadge && (
                                  <View style={styles.companyBadge}>
                                    <Ionicons
                                      name="shield-checkmark"
                                      size={11}
                                      color={PRIMARY_GREEN}
                                    />
                                    <Text style={styles.companyBadgeText}>
                                      {ui.phiSafeBadgeLabel}
                                    </Text>
                                  </View>
                                )}
                              </View>
                              {!!ord.counterpartyPhone && (
                                <Text style={styles.rowMeta}>{ord.counterpartyPhone}</Text>
                              )}
                            </View>
                            <View style={styles.payablePill}>
                              <Text style={[styles.payablePillText, { color: PRIMARY_GREEN }]}>
                                {ui.orderStatusLabels[ord.status]}
                              </Text>
                            </View>
                          </View>

                          {ord.items.map((it, idx) => (
                            <Text key={`${ord.id}-${idx}`} style={styles.rowMeta}>
                              • {it.name} — {it.qty}{' '}
                              {localizeReadySlipUnit(normalizeReadySlipUnit(it.unit), vaaniLang)}
                              {it.rate && it.rate > 0 ? ` @ ${formatINR(it.rate)}` : ''}
                            </Text>
                          ))}

                          <View style={styles.rowWrap}>
                            <TouchableOpacity
                              onPress={() => {
                                const ordSpokenId = `ord:${ord.id}`;
                                const ordItemsText = ord.items
                                  .map(
                                    (it) =>
                                      `${it.name} ${it.qty} ${localizeReadySlipUnit(
                                        normalizeReadySlipUnit(it.unit),
                                        vaaniLang
                                      )}`
                                  )
                                  .join(', ');
                                const summary = [
                                  ord.counterpartyName,
                                  ui.channelLabels[ord.channelType],
                                  ui.orderStatusLabels[ord.status],
                                  ordItemsText,
                                  ord.estimatedTotal > 0
                                    ? `${ui.waTotalLabel} ${formatINR(ord.estimatedTotal)}`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join('. ');
                                handleToggleReadAloud(ordSpokenId, summary);
                              }}
                              style={[
                                styles.miniBtn,
                                speakingId === `ord:${ord.id}` && styles.speakingBtnActive,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`${
                                speakingId === `ord:${ord.id}` ? ui.stopAudioBtn : ui.listenBtn
                              } (${activeTtsLocale})`}
                            >
                              <Ionicons
                                name={
                                  speakingId === `ord:${ord.id}`
                                    ? 'stop-circle-outline'
                                    : 'volume-high-outline'
                                }
                                size={14}
                                color={speakingId === `ord:${ord.id}` ? '#FFFFFF' : PRIMARY_GREEN}
                              />
                              <Text
                                style={[
                                  styles.miniBtnText,
                                  speakingId === `ord:${ord.id}` && { color: '#FFFFFF' },
                                ]}
                              >
                                {speakingId === `ord:${ord.id}` ? ui.stopAudioBtn : ui.listenBtn}
                              </Text>
                            </TouchableOpacity>
                            {ord.status !== 'completed' && ord.status !== 'cancelled' && (
                              <TouchableOpacity
                                onPress={() =>
                                  db &&
                                  void updateRelayOrderStatus(
                                    db,
                                    ord.id,
                                    nextRelayStatus(ord.status),
                                    workspaceId
                                  ).then(loadAll)
                                }
                                style={styles.miniBtn}
                              >
                                <Ionicons
                                  name="checkmark-circle-outline"
                                  size={14}
                                  color={PRIMARY_GREEN}
                                />
                                <Text style={styles.miniBtnText}>{ui.markNextStatusBtn}</Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              onPress={() => {
                                const nextSt =
                                  ord.status === 'new' ? 'accepted' : ord.status;
                                const upiParams =
                                  effectiveUpi.upiId && ord.estimatedTotal > 0
                                    ? {
                                        upiId: effectiveUpi.upiId,
                                        payeeName: effectiveUpi.payeeName || businessName,
                                        amount: ord.estimatedTotal,
                                        note: ord.relayCode,
                                      }
                                    : null;
                                void sendWhatsAppToPhone(
                                  ord.counterpartyPhone,
                                  ui.waStatusHeading,
                                  buildOrderStatusUpdateWhatsAppText(
                                    ord,
                                    nextSt,
                                    upiParams,
                                    vaaniLang
                                  )
                                );
                              }}
                              style={styles.miniBtn}
                            >
                              <Ionicons name="logo-whatsapp" size={14} color={PRIMARY_GREEN} />
                              <Text style={styles.miniBtnText}>{ui.sendStatusWhatsAppBtn}</Text>
                            </TouchableOpacity>
                            {onOpenInQuickBill && (
                              <TouchableOpacity
                                onPress={() => {
                                  handleClose();
                                  onOpenInQuickBill({
                                    customerName: ord.counterpartyName,
                                    customerPhone: ord.counterpartyPhone || '',
                                    pricingTier:
                                      ord.channelType === 'customer_order' ? 'retail' : 'wholesale',
                                    items: ord.items,
                                  });
                                }}
                                style={[styles.miniBtn, styles.miniBtnPrimary]}
                              >
                                <Ionicons name="receipt-outline" size={14} color="#FFFFFF" />
                                <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                                  {ui.openQuickBillBtn}
                                </Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              onPress={() =>
                                db && void deleteRelayOrder(db, ord.id, workspaceId).then(loadAll)
                              }
                              hitSlop={6}
                            >
                              <Ionicons name="trash-outline" size={16} color={MUTED} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )}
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
  tabsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DF',
  },
  tabPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBE0D0',
    backgroundColor: '#F5FAF6',
  },
  tabPillActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  tabPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  tabPillTextActive: {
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
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3B5241',
    marginBottom: -4,
  },
  miniFieldLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: MUTED,
    marginBottom: 2,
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
    minWidth: 0,
    maxWidth: '100%',
  },
  fullWidthInput: {
    width: '100%',
    minWidth: 0,
  },
  flexInputGrow: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 160,
    minWidth: 0,
  },
  poDraftRowCard: {
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    padding: 9,
    borderRadius: 11,
    backgroundColor: '#F6FBF7',
    borderWidth: 1,
    borderColor: '#DCE8DF',
    gap: 8,
  },
  poDraftNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  removeRowBtn: {
    flexShrink: 0,
    padding: 2,
  },
  poDraftMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  metricCol: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 80,
    minWidth: 74,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    width: '100%',
    maxWidth: '100%',
  },
  listeningBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
    flexShrink: 1,
  },
  listeningLocaleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#F87171',
    flexShrink: 0,
  },
  listeningLocaleText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#991B1B',
  },
  listeningBtnActive: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  speakingBtnActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBDAD0',
    backgroundColor: '#F5FAF6',
    flexShrink: 0,
  },
  chipActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: PRIMARY_GREEN,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
  },
  actionFlexBtn: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 165,
    minWidth: 140,
  },
  actionCompactBtn: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 104,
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
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'center',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 11,
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
  },
  secondaryBtnText: {
    color: PRIMARY_GREEN,
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'center',
  },
  itemCard: {
    borderWidth: 1,
    borderColor: '#DCE8DF',
    borderRadius: 13,
    padding: 11,
    backgroundColor: '#FAFDFB',
    gap: 7,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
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
  metaBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    marginBottom: 2,
  },
  companyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  companyBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  typeBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  payablePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBE0D0',
    backgroundColor: '#F0FDF4',
  },
  payablePillDue: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  payablePillOk: {
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
  },
  payablePillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C5DBC9',
    backgroundColor: '#FFFFFF',
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
  },
  miniBtnPrimary: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  miniBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
    flexShrink: 1,
  },
  totalHighlight: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  auditBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#B9D7C0',
    gap: 8,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  auditTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: PRIMARY_GREEN,
  },
  auditSummaryBox: {
    padding: 8,
    borderRadius: 9,
    backgroundColor: '#F0FDF4',
    gap: 2,
  },
  emptyText: {
    fontSize: 12.5,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 14,
  },
});
