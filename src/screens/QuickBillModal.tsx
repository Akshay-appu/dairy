import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
import { BillQrModal } from '../components/BillQrModal';
import { CustomerKhataModal } from '../components/CustomerKhataModal';
import { FormField, VoiceMicButton } from '../components/FormField';
import { FreshStockShareModal } from '../components/FreshStockShareModal';
import { GallaSummaryModal } from '../components/GallaSummaryModal';
import { OwnerLockModal } from '../components/OwnerLockModal';
import { getRateBookUnitLabel, RateBookModal } from '../components/RateBookModal';
import {
  createCustomerBill,
  listCustomerBills,
  recordContainerReturn,
  recordUdhaarPayment,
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
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { shouldPromptOwnerLock } from '../services/ownerLock';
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
import { uuidv4 } from '../utils/uuid';

type BillRowDraft = {
  key: string;
  name: string;
  qtyText: string;
  priceText: string;
  rateBookItemId?: string | null;
  unitRate?: number | null;
  unitCostPrice?: number | null;
  unit?: RateBookUnit | null;
};

type RecentBillsTab = 'all' | 'dues' | 'bags';

function makeEmptyRow(name: string = ''): BillRowDraft {
  return {
    key: uuidv4(),
    name,
    qtyText: '1',
    priceText: '',
    rateBookItemId: null,
    unitRate: null,
    unitCostPrice: null,
    unit: null,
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
  workspaceId,
  workspaceName,
  farmProfile,
  onRefreshProfile,
  t,
  language,
  onClose,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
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
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const shopIdentity = resolveShopIdentity(farmProfile, workspaceName);

  // Core POS form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [activeBillCustomerPhone, setActiveBillCustomerPhone] = useState('');
  const [rows, setRows] = useState<BillRowDraft[]>(() => [makeEmptyRow()]);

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

  // Payment Mode (Full Paid / Partial Pay / Full Udhaar) & Method (Cash / UPI)
  const [paymentMode, setPaymentMode] = useState<BillPaymentMode>('paid');
  const [paymentMethod, setPaymentMethod] = useState<BillPaymentMethod>('cash');
  const [paidNowText, setPaidNowText] = useState('');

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

  const loadRecentBills = useCallback(async () => {
    if (!db) return;
    try {
      const list = await listCustomerBills(db, workspaceId, 40);
      setRecentBills(list);
    } catch (err) {
      console.warn('Failed to load recent customer bills:', err);
    }
  }, [db, workspaceId]);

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
    setActiveBillCustomerPhone('');
    setRows([makeEmptyRow()]);
    setDiscountType('none');
    setDiscountPercent(0);
    setFlatDiscountText('');
    setDepositExpanded(false);
    setContainerQtyText('');
    setPaymentMode('paid');
    setPaymentMethod('cash');
    setPaidNowText('');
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
    setRows(prev =>
      prev.map(r => {
        if (r.key !== key) return r;
        if (r.unitRate != null && r.unitRate > 0) {
          const parsed = parseAmount(cleanQty);
          const effectiveQty = cleanQty.trim() === '' ? 1 : (parsed ?? 0);
          const lineTotal = round2(effectiveQty * r.unitRate);
          return {
            ...r,
            qtyText: cleanQty,
            priceText: lineTotal > 0 ? String(lineTotal) : '',
          };
        }
        return { ...r, qtyText: cleanQty };
      })
    );
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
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
    [pricingTier]
  );

  const handleRateBookChip = (item: RateBookItem) => {
    const unitRate = rateForTier(item, pricingTier);
    const lineTotal = round2(unitRate);
    const nextDraft: BillRowDraft = {
      key: uuidv4(),
      name: item.name,
      qtyText: '1',
      priceText: lineTotal > 0 ? String(lineTotal) : '',
      rateBookItemId: item.id,
      unitRate,
      unitCostPrice: item.costPrice ?? null,
      unit: item.unit,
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
    setRows(prev => [...prev, makeEmptyRow()]);
    if (toastMessage) setToastMessage('');
  };

  const handleQuickChip = (vegName: string) => {
    setRows(prev => {
      const last = prev[prev.length - 1];
      if (last && !last.name.trim() && !last.priceText.trim()) {
        return prev.map((r, idx) => (idx === prev.length - 1 ? { ...r, name: vegName } : r));
      }
      return [...prev, makeEmptyRow(vegName)];
    });
    if (validationError) setValidationError('');
    if (toastMessage) setToastMessage('');
  };

  const handleRemoveRow = (key: string) => {
    setRows(prev => (prev.length <= 1 ? [makeEmptyRow()] : prev.filter(r => r.key !== key)));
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
        paymentMethod,
        pricingTier,
        walletUsed: walletUsedNow,
        walletCredited: walletCreditNow,
      });
      setActiveBillCustomerPhone(customerPhone.trim());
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
          paymentMethod,
          pricingTier,
          walletUsed: walletUsedNow,
          walletCredited: walletCreditNow,
        },
        workspaceId
      );
      setActiveBillCustomerPhone(customerPhone.trim());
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
    if (
      activeBill ||
      showFreshStockModal ||
      showRateBookModal ||
      showGallaModal ||
      showKhataModal ||
      pendingProtectedModal !== null
    ) {
      return;
    }
    Keyboard.dismiss();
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
              <View style={styles.tierLabelRow}>
                <Ionicons name="pricetags-outline" size={14} color={GREEN} />
                <Text style={styles.tierLabelText}>{t.pricingTierLabel}</Text>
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
                onChangeText={setCustomerName}
                placeholder={t.customerNamePlaceholder}
                language={language}
                maxLength={80}
              />
              <FormField
                label={t.billCustomerWhatsappLabel}
                value={customerPhone}
                onChangeText={v => {
                  setCustomerPhone(v.replace(/[^0-9+ ]/g, ''));
                  setApplyWallet(false);
                }}
                placeholder={t.billCustomerWhatsappPlaceholder}
                keyboardType="phone-pad"
                enableVoice={false}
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
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickChipsRow}
                >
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
                </ScrollView>
              )}

              {/* Quick Vegetable Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickChipsRow}
              >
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
              </ScrollView>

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
                        <View style={styles.itemNameBox}>
                          <TextInput
                            value={row.name}
                            onChangeText={v => updateRow(row.key, { name: v })}
                            placeholder={t.billItemNamePlaceholder}
                            placeholderTextColor="#94A3B8"
                            style={styles.rowTextInput}
                            maxLength={80}
                          />
                          <VoiceMicButton
                            value={row.name}
                            onChangeText={v => updateRow(row.key, { name: v })}
                            language={language}
                            compact
                            onStatusChange={setRowVoiceStatus}
                          />
                        </View>

                        {/* Price ₹ + Voice Number Extractor Mic */}
                        <View style={styles.itemPriceBox}>
                          <Text style={styles.rupeePrefix}>₹</Text>
                          <TextInput
                            value={row.priceText}
                            onChangeText={v =>
                              updateRow(row.key, { priceText: sanitizeTypedPrice(v) })
                            }
                            placeholder="0"
                            placeholderTextColor="#94A3B8"
                            keyboardType="decimal-pad"
                            style={styles.priceTextInput}
                            maxLength={10}
                          />
                          <VoiceMicButton
                            value=""
                            onChangeText={spoken => {
                              const extracted = extractSpokenPrice(spoken);
                              if (extracted) {
                                updateRow(row.key, { priceText: extracted });
                              }
                            }}
                            language={language}
                            compact
                            onStatusChange={setRowVoiceStatus}
                          />
                        </View>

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

                      {hasRateBookRate && (
                        <View style={styles.rateQtyStrip}>
                          <Text style={styles.rateQtyLabel}>{t.rateBookQtyLabel}</Text>
                          <View style={styles.qtyStepper}>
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
                              style={styles.qtyInput}
                              maxLength={6}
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
                          <Text style={styles.rateCalcHint} numberOfLines={1}>
                            × ₹{row.unitRate}
                            {unitLbl}
                          </Text>
                        </View>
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
                <View style={styles.flatDiscountInputRow}>
                  <Text style={styles.rupeePrefix}>₹</Text>
                  <TextInput
                    value={flatDiscountText}
                    onChangeText={v => setFlatDiscountText(sanitizeTypedPrice(v))}
                    placeholder={t.billDiscountFlatPlaceholder}
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    style={styles.inlineNumericInput}
                    maxLength={8}
                  />
                  <VoiceMicButton
                    value=""
                    onChangeText={spoken => {
                      const extracted = extractSpokenPrice(spoken);
                      if (extracted) setFlatDiscountText(extracted);
                    }}
                    language={language}
                    compact
                    onStatusChange={setRowVoiceStatus}
                  />
                </View>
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
                      <View style={styles.flatDiscountInputRow}>
                        <TextInput
                          value={containerQtyText}
                          onChangeText={v =>
                            setContainerQtyText(sanitizeTypedPrice(v).replace(/\./g, ''))
                          }
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          style={styles.inlineNumericInput}
                          maxLength={4}
                        />
                        <VoiceMicButton
                          value=""
                          onChangeText={spoken => {
                            const extracted = extractSpokenPrice(spoken);
                            if (extracted) {
                              setContainerQtyText(String(Math.round(Number(extracted))));
                            }
                          }}
                          language={language}
                          compact
                          onStatusChange={setRowVoiceStatus}
                        />
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniFieldLabel}>
                        {t.billContainerDepositUnitLabel}
                      </Text>
                      <View style={styles.flatDiscountInputRow}>
                        <TextInput
                          value={containerDepositUnitText}
                          onChangeText={v =>
                            setContainerDepositUnitText(sanitizeTypedPrice(v))
                          }
                          placeholder="30"
                          placeholderTextColor="#94A3B8"
                          keyboardType="decimal-pad"
                          style={styles.inlineNumericInput}
                          maxLength={6}
                        />
                        <VoiceMicButton
                          value=""
                          onChangeText={spoken => {
                            const extracted = extractSpokenPrice(spoken);
                            if (extracted) setContainerDepositUnitText(extracted);
                          }}
                          language={language}
                          compact
                          onStatusChange={setRowVoiceStatus}
                        />
                      </View>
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
                    <TextInput
                      value={containerReturnBy}
                      onChangeText={setContainerReturnBy}
                      placeholder={t.billReturnCustomPlaceholder}
                      placeholderTextColor="#94A3B8"
                      style={styles.compactBoxInput}
                      maxLength={24}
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
                  </View>
                </View>
              )}

              {paymentMode === 'partial' && (
                <View style={[styles.twoColRow, { marginTop: 10 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniFieldLabel}>{t.billPaidNowLabel}</Text>
                    <View style={styles.paidNowInputWrap}>
                      <Text style={styles.rupeePrefix}>₹</Text>
                      <TextInput
                        value={paidNowText}
                        onChangeText={v => setPaidNowText(sanitizeTypedPrice(v))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        style={styles.inlineNumericInput}
                        maxLength={10}
                      />
                      <VoiceMicButton
                        value=""
                        onChangeText={spoken => {
                          const extracted = extractSpokenPrice(spoken);
                          if (extracted) setPaidNowText(extracted);
                        }}
                        language={language}
                        compact
                        onStatusChange={setRowVoiceStatus}
                      />
                    </View>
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
                  <View style={styles.flatDiscountInputRow}>
                    <Text style={[styles.rupeePrefix, { color: '#0F766E' }]}>+₹</Text>
                    <TextInput
                      value={chillarCustomText}
                      onChangeText={v => setChillarCustomText(sanitizeTypedPrice(v))}
                      placeholder={t.walletChillarCustomPlaceholder}
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                      style={styles.inlineNumericInput}
                      maxLength={7}
                    />
                    <VoiceMicButton
                      value=""
                      onChangeText={spoken => {
                        const extracted = extractSpokenPrice(spoken);
                        if (extracted) setChillarCustomText(extracted);
                      }}
                      language={language}
                      compact
                      onStatusChange={setRowVoiceStatus}
                    />
                  </View>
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
                                    {bill.paymentMethod === 'upi'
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
                              <TextInput
                                value={collectDueAmountText}
                                onChangeText={v =>
                                  setCollectDueAmountText(sanitizeTypedPrice(v))
                                }
                                keyboardType="decimal-pad"
                                style={[styles.compactBoxInput, { flex: 1 }]}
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
                              {t.billReturnQtyPrompt} (max {remainingBags})
                            </Text>
                            <View style={styles.drawerInputRow}>
                              <TextInput
                                value={returnBagsQtyText}
                                onChangeText={v =>
                                  setReturnBagsQtyText(sanitizeTypedPrice(v).replace(/\./g, ''))
                                }
                                keyboardType="number-pad"
                                style={[styles.compactBoxInput, { width: 76 }]}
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

      {/* Persistent Checkout QR Modal */}
      <BillQrModal
        visible={Boolean(activeBill)}
        bill={activeBill}
        farmProfile={farmProfile}
        workspaceName={workspaceName}
        initialCustomerPhone={activeBillCustomerPhone}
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
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setShowGallaModal(false)}
        onError={onError}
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
    padding: 10,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tierLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tierLabelText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  tierSegmented: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#F1F6F2',
    borderRadius: 11,
    padding: 3,
    gap: 4,
    maxWidth: 260,
  },
  tierSegBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 9,
  },
  tierSegBtnActive: {
    backgroundColor: GREEN,
  },
  tierSegBtnWholesale: {
    backgroundColor: '#1D4ED8',
  },
  tierSegText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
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
    gap: 8,
  },
  methodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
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
  methodChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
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
});
