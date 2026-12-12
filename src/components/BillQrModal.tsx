import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import type { CustomerBill } from '../db/customerBillsRepo';
import type { FarmProfile } from '../db/schema';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { getSpeechLocale } from '../i18n/languageUtils';
import {
  buildCustomerBillWhatsAppUrl,
  normalizeWhatsAppPhone,
  shareCustomerBillPdf,
} from '../services/billPdf';
import {
  buildSplitPaymentSpeech,
  buildUpiPayUri,
  computeSplitUpiAmounts,
  getCachedUpiSettings,
  getUpiSettings,
  getUpiUiStrings,
  resolveEffectiveUpiSettings,
  SPLIT_CASH_PRESETS,
  subscribeUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  buildCustomerBillQrUrl,
  extractSpokenPrice,
  formatReturnDeadlineDisplay,
  resolveShopIdentity,
  sanitizeTypedPrice,
  type SharedCustomerBillPayload,
} from '../utils/billing';
import { formatINR, formatShortDate, parseAmount } from '../utils/format';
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
import { VoiceTextInput } from './FormField';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import { ShopUpiSetupCard } from './ShopUpiSetupCard';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';

type QrTab = 'pay' | 'pdf';
type PaySource = 'upi' | 'scanner1' | 'scanner2' | 'scanner3';

export function BillQrModal({
  visible,
  bill,
  farmProfile,
  workspaceName,
  initialCustomerPhone = '',
  initialSplitCash = 0,
  walletBalanceAfter,
  t,
  language,
  busy = false,
  onPaymentDone,
  onCancelBill,
}: {
  visible: boolean;
  bill: CustomerBill | null;
  farmProfile?: FarmProfile | null;
  workspaceName: string;
  initialCustomerPhone?: string;
  initialSplitCash?: number;
  walletBalanceAfter?: number;
  t: Copy;
  language: Language;
  busy?: boolean;
  onPaymentDone: (bill: CustomerBill) => void | Promise<void>;
  onCancelBill: (bill: CustomerBill) => void | Promise<void>;
}) {
  const { vaaniLang } = useActiveLanguage();
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const voiceLangRef = useRef<VaaniLang>(voiceLang);
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);
  const upiUi = getUpiUiStrings(vaaniLang);
  const activeSttLocale = resolveSttLocale(voiceLang);
  const activeTtsLocale = resolveTtsLocale(voiceLang);
  const locale = getSpeechLocale(language);
  useStopVoiceOnHide(visible);
  const [storedUpi, setStoredUpi] = useState<UpiSettings>(() => getCachedUpiSettings());

  useEffect(() => {
    let alive = true;
    void getUpiSettings().then((s) => {
      if (alive) setStoredUpi(s);
    });
    const unsub = subscribeUpiSettings((s) => {
      if (alive) setStoredUpi(s);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [visible]);

  const { shopName, ownerName, shopPhone } = resolveShopIdentity(farmProfile, workspaceName);
  const effectiveUpi = useMemo(
    () => resolveEffectiveUpiSettings(storedUpi, farmProfile, shopName),
    [farmProfile, shopName, storedUpi]
  );
  const upiId = effectiveUpi.upiId;

  const scanner1Uri = farmProfile?.paymentScanner1Uri ?? null;
  const scanner2Uri = farmProfile?.paymentScanner2Uri ?? null;
  const scanner3Uri = farmProfile?.paymentScanner3Uri ?? null;

  const scannerSlots = useMemo(() => {
    const slots: { key: PaySource; slotNum: number; uri: string }[] = [];
    if (scanner1Uri) {
      slots.push({ key: 'scanner1', slotNum: 1, uri: scanner1Uri });
    }
    if (scanner2Uri) {
      slots.push({ key: 'scanner2', slotNum: 2, uri: scanner2Uri });
    }
    if (scanner3Uri) {
      slots.push({ key: 'scanner3', slotNum: 3, uri: scanner3Uri });
    }
    return slots;
  }, [scanner1Uri, scanner2Uri, scanner3Uri]);

  const defaultPaySource: PaySource = upiId
    ? 'upi'
    : scannerSlots[0]?.key ?? 'upi';

  const [activeTab, setActiveTab] = useState<QrTab>('pay');
  const [paySource, setPaySource] = useState<PaySource>(defaultPaySource);
  const [lastOpenedKey, setLastOpenedKey] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');
  const [shareError, setShareError] = useState('');

  // Split Cash + Dynamic Remainder UPI QR state
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitCashText, setSplitCashText] = useState('');
  const [listeningCash, setListeningCash] = useState(false);
  const [cashInterim, setCashInterim] = useState('');
  const [speakingSplit, setSpeakingSplit] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const cashTranscriptRef = useRef('');
  const cashProcessedRef = useRef(false);

  const currentOpenedKey = visible && bill ? `${bill.id}` : null;
  if (currentOpenedKey !== lastOpenedKey) {
    setLastOpenedKey(currentOpenedKey);
    if (currentOpenedKey !== null && bill) {
      setActiveTab('pay');
      setPaySource(defaultPaySource);
      setCustomerPhone(initialCustomerPhone);
      setShareFeedback('');
      setShareError('');
      const prefillCash =
        initialSplitCash > 0
          ? initialSplitCash
          : bill.paymentMethod === 'split' && bill.cashPaidAmount > 0
            ? bill.cashPaidAmount
            : 0;
      const shouldEnableSplit = bill.paymentMethod === 'split' || prefillCash > 0;
      setSplitEnabled(shouldEnableSplit);
      setSplitCashText(prefillCash > 0 ? String(prefillCash) : '');
      setListeningCash(false);
      setCashInterim('');
      setSpeakingSplit(false);
      setVoiceError('');
    }
  }

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('bill_qr_modal');
      return;
    }
    const unreg = registerVoiceOwnerYield('bill_qr_modal', () => {
      setListeningCash(false);
      setCashInterim('');
      setSpeakingSplit(false);
    });
    return () => {
      unreg();
      stopAllVoiceActivity('bill_qr_modal');
    };
  }, [visible]);

  // Base full amount to collect right now (before Split Cash deduction):
  // - Partial Pay -> exact paidAmount collected now
  // - Full Udhaar -> balanceDue (in case customer scans to pay now or during collection)
  // - Full Paid   -> totalAmount (produce net + refundable deposit)
  const baseCollectAmount = useMemo(() => {
    if (!bill) return 0;
    if (bill.paymentMode === 'partial' && bill.paidAmount > 0) {
      return bill.paidAmount;
    }
    if (bill.paymentMode === 'udhaar' && bill.balanceDue > 0) {
      return bill.balanceDue;
    }
    return bill.totalAmount;
  }, [bill]);

  const parsedCashReceived = useMemo(() => {
    if (!splitEnabled) return 0;
    return Math.max(0, parseAmount(splitCashText) ?? 0);
  }, [splitCashText, splitEnabled]);

  const splitCalc = useMemo(
    () => computeSplitUpiAmounts(baseCollectAmount, parsedCashReceived),
    [baseCollectAmount, parsedCashReceived]
  );

  const isSplitActive = splitEnabled && splitCalc.cashReceived > 0;
  const upiCollectAmount = isSplitActive ? splitCalc.remainingUpiAmount : baseCollectAmount;

  const effectiveBill = useMemo<CustomerBill | null>(() => {
    if (!bill) return null;
    if (!isSplitActive) return bill;
    if (splitCalc.isFullyCoveredByCash) {
      return {
        ...bill,
        paymentMethod: 'cash',
        cashPaidAmount: baseCollectAmount,
        upiPaidAmount: 0,
      };
    }
    return {
      ...bill,
      paymentMethod: 'split',
      cashPaidAmount: splitCalc.appliedCashPaid,
      upiPaidAmount: splitCalc.remainingUpiAmount,
    };
  }, [baseCollectAmount, bill, isSplitActive, splitCalc]);

  const upiUri = useMemo(() => {
    if (!bill || !upiId || upiCollectAmount <= 0) return '';
    const note = effectiveUpi.defaultNote
      ? `${effectiveUpi.defaultNote} ${bill.billCode}`.trim()
      : bill.billCode;
    return buildUpiPayUri({
      upiId,
      payeeName: effectiveUpi.payeeName || shopName,
      amount: upiCollectAmount,
      note,
    });
  }, [bill, effectiveUpi.defaultNote, effectiveUpi.payeeName, shopName, upiCollectAmount, upiId]);

  const billPayload = useMemo<SharedCustomerBillPayload | null>(() => {
    if (!effectiveBill) return null;
    return {
      billCode: effectiveBill.billCode,
      shopName,
      ownerName: ownerName || undefined,
      shopPhone: shopPhone || undefined,
      customerName: effectiveBill.customerName ?? undefined,
      date: effectiveBill.createdAt,
      totalAmount: effectiveBill.totalAmount,
      upiId: upiId || undefined,
      items: effectiveBill.items,
      subtotalAmount: effectiveBill.subtotalAmount,
      discountAmount: effectiveBill.discountAmount,
      paymentMode: effectiveBill.paymentMode,
      paymentMethod: effectiveBill.paymentMethod,
      cashPaidAmount:
        effectiveBill.paymentMethod === 'split' ? effectiveBill.cashPaidAmount : undefined,
      upiPaidAmount:
        effectiveBill.paymentMethod === 'split' ? effectiveBill.upiPaidAmount : undefined,
      paidAmount: effectiveBill.paidAmount,
      balanceDue: effectiveBill.balanceDue,
      containerType: effectiveBill.containerType,
      containerQty: effectiveBill.containerQty,
      containerDepositPerUnit: effectiveBill.containerDepositPerUnit,
      containerDepositTotal: effectiveBill.containerDepositTotal,
      containerReturnBy: effectiveBill.containerReturnBy ?? undefined,
      walletUsed: effectiveBill.walletUsed > 0 ? effectiveBill.walletUsed : undefined,
      walletCredited: effectiveBill.walletCredited > 0 ? effectiveBill.walletCredited : undefined,
      walletBalanceAfter:
        walletBalanceAfter != null &&
        (effectiveBill.walletUsed > 0 || effectiveBill.walletCredited > 0)
          ? walletBalanceAfter
          : undefined,
    };
  }, [effectiveBill, ownerName, shopName, shopPhone, upiId, walletBalanceAfter]);

  const billQrUrl = useMemo(() => {
    if (!billPayload) return '';
    return buildCustomerBillQrUrl(billPayload);
  }, [billPayload]);

  const effectivePaySource: PaySource = useMemo(() => {
    if (paySource === 'upi' && upiUri) return 'upi';
    if (paySource !== 'upi' && scannerSlots.some(s => s.key === paySource)) {
      return paySource;
    }
    if (upiUri) return 'upi';
    return scannerSlots[0]?.key ?? 'upi';
  }, [paySource, scannerSlots, upiUri]);

  if (!bill || !effectiveBill || !billPayload) return null;

  const handleSelectVoiceLang = (next: VaaniLang) => {
    unlockWebAudio();
    if (listeningCash) {
      stopVoiceListening('bill_qr_modal');
      setListeningCash(false);
      setCashInterim('');
    }
    if (speakingSplit) {
      stopSpeaking('bill_qr_modal');
      setSpeakingSplit(false);
    }
    setVoiceLang(next);
  };

  const applySpokenCashAmount = (spoken: string) => {
    const extracted = extractSpokenPrice(spoken);
    if (extracted) {
      setSplitEnabled(true);
      setSplitCashText(extracted);
      setVoiceError('');
    }
  };

  const handleToggleCashMic = async () => {
    unlockWebAudio();
    setVoiceError('');
    if (listeningCash) {
      stopVoiceListening('bill_qr_modal');
      setListeningCash(false);
      setCashInterim('');
      if (!cashProcessedRef.current && cashTranscriptRef.current.trim()) {
        cashProcessedRef.current = true;
        applySpokenCashAmount(cashTranscriptRef.current);
      }
      return;
    }
    if (speakingSplit) {
      stopSpeaking('bill_qr_modal');
      setSpeakingSplit(false);
    }
    cashTranscriptRef.current = '';
    cashProcessedRef.current = false;
    setCashInterim('');
    setListeningCash(true);
    await startVoiceListening(
      voiceLangRef.current,
      (transcript, isFinal) => {
        cashTranscriptRef.current = transcript;
        setCashInterim(transcript);
        applySpokenCashAmount(transcript);
        if (isFinal && !cashProcessedRef.current) {
          cashProcessedRef.current = true;
          setListeningCash(false);
          setCashInterim('');
        }
      },
      () => {
        setListeningCash(false);
        setCashInterim('');
        if (!cashProcessedRef.current && cashTranscriptRef.current.trim()) {
          cashProcessedRef.current = true;
          applySpokenCashAmount(cashTranscriptRef.current);
        }
      },
      (err) => {
        setListeningCash(false);
        setCashInterim('');
        if (err) setVoiceError(err);
      },
      { ownerId: 'bill_qr_modal' }
    );
  };

  const handleSpeakSplit = () => {
    unlockWebAudio();
    if (speakingSplit) {
      stopSpeaking('bill_qr_modal');
      setSpeakingSplit(false);
      return;
    }
    if (listeningCash) {
      stopVoiceListening('bill_qr_modal');
      setListeningCash(false);
      setCashInterim('');
    }
    const targetLang = voiceLangRef.current;
    const rawSpeech = buildSplitPaymentSpeech(splitCalc, targetLang);
    const formatted = formatTextForSpeech(rawSpeech, targetLang);
    setSpeakingSplit(true);
    speakText(
      formatted,
      targetLang,
      () => {
        setSpeakingSplit(false);
      },
      VAANI_RATE_NORMAL,
      'bill_qr_modal'
    );
  };

  const normalizedWhatsappDigits = normalizeWhatsAppPhone(customerPhone);
  const canOpenDirectWhatsapp = normalizedWhatsappDigits.length >= 10 || Platform.OS === 'web';

  const handleShareBillPdf = async () => {
    setShareError('');
    setShareFeedback('');
    setSharingPdf(true);
    try {
      await shareCustomerBillPdf(billPayload, locale, t, language, vaaniLang);
      setShareFeedback(t.billWhatsappShareSuccess);
    } catch (err) {
      setShareError(err instanceof Error && err.message ? err.message : t.exportErrorGeneric);
    } finally {
      setSharingPdf(false);
    }
  };

  const handleOpenDirectWhatsApp = async () => {
    setShareError('');
    setShareFeedback('');
    try {
      const waUrl = buildCustomerBillWhatsAppUrl({
        phone: customerPhone,
        bill: billPayload,
        billQrUrl,
        locale,
        t,
        vaaniLang,
      });
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(waUrl);
      }
    } catch {
      setShareError(t.billWhatsappOpenFailed);
    }
  };

  const activeScanner = scannerSlots.find(s => s.key === effectivePaySource);
  const formattedTotal = formatINR(bill.totalAmount);
  const formattedCollect = formatINR(upiCollectAmount);
  const payTabLabel = t.billQrTabPayUpi.replace('{amount}', formattedCollect);
  const hasDiscount = bill.discountAmount > 0;
  const hasDeposit = bill.containerQty > 0 && bill.containerDepositTotal > 0;
  const hasPartialOrUdhaar = bill.paymentMode !== 'paid' || bill.balanceDue > 0;
  const containerLabel =
    bill.containerType === 'crate'
      ? bill.containerQty === 1
        ? t.billContainerCrate
        : t.billContainerCrates
      : bill.containerQty === 1
        ? t.billContainerGunnyBag
        : t.billContainerGunnyBags;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Intentionally non-dismissible via hardware back or backdrop tap:
      // owner must explicitly tap Payment Done / Close or Cancel Bill.
      onRequestClose={() => {}}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.card}>
          {/* Header: Shop Name & Owner Name clearly above Customer Name */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.billCodeRow}>
                <Ionicons name="storefront-outline" size={14} color={GREEN} />
                <Text style={styles.shopHeaderName} numberOfLines={1}>
                  {shopName}
                </Text>
              </View>
              {(ownerName || shopPhone) && (
                <Text style={styles.ownerSubLine} numberOfLines={1}>
                  {[
                    ownerName ? `${t.billOwnerLabel}: ${ownerName}` : '',
                    shopPhone ? shopPhone : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
              <View style={[styles.billCodeRow, { marginTop: 3 }]}>
                <Ionicons name="receipt-outline" size={12} color={MUTED} />
                <Text style={styles.billCodeText}>
                  {t.billNumberLabel}: {bill.billCode}
                  {bill.customerName ? ` · ${bill.customerName}` : ''}
                </Text>
              </View>
            </View>
            <View style={styles.totalBadge}>
              <Text style={styles.totalBadgeLabel} numberOfLines={1}>
                {isSplitActive
                  ? splitCalc.isFullyCoveredByCash
                    ? upiUi.splitReturnChangeLabel
                    : upiUi.splitUpiShortLabel
                  : bill.paymentMode === 'partial'
                    ? t.billCollectingNowLabel
                    : t.billTotalPayableNowLabel}
              </Text>
              <Text style={styles.totalBadgeAmount}>
                {isSplitActive && splitCalc.isFullyCoveredByCash
                  ? formatINR(splitCalc.returnChange)
                  : formattedCollect}
              </Text>
            </View>
          </View>

          {/* Compact Payment / Deposit / Discount / Wallet Strip */}
          {(hasPartialOrUdhaar ||
            hasDeposit ||
            hasDiscount ||
            bill.walletUsed > 0 ||
            bill.walletCredited > 0) && (
            <View style={styles.metaChipsBar}>
              {hasDiscount && (
                <View style={styles.discountChip}>
                  <Ionicons name="pricetag-outline" size={12} color="#15803D" />
                  <Text style={styles.discountChipText}>
                    -{formatINR(bill.discountAmount)}
                  </Text>
                </View>
              )}
              {bill.walletUsed > 0 && (
                <View style={styles.walletMetaChip}>
                  <Ionicons name="wallet-outline" size={12} color="#0F766E" />
                  <Text style={styles.walletMetaChipText}>
                    {t.walletUsedLabel}: -{formatINR(bill.walletUsed)}
                  </Text>
                </View>
              )}
              {bill.walletCredited > 0 && (
                <View style={styles.walletMetaChip}>
                  <Ionicons name="add-circle-outline" size={12} color="#0F766E" />
                  <Text style={styles.walletMetaChipText}>
                    {t.walletCreditedLabel}: +{formatINR(bill.walletCredited)}
                  </Text>
                </View>
              )}
              {hasDeposit && (
                <View style={styles.depositChip}>
                  <Ionicons name="cube-outline" size={12} color="#1D4ED8" />
                  <Text style={styles.depositChipText}>
                    {bill.containerQty} {containerLabel}: {formatINR(bill.containerDepositTotal)}
                  </Text>
                </View>
              )}
              {hasPartialOrUdhaar && (
                <View style={styles.dueChip}>
                  <Ionicons name="wallet-outline" size={12} color="#92400E" />
                  <Text style={styles.dueChipText}>
                    {t.billPaidShort}: {formatINR(bill.paidAmount)} · {t.billDueShort}: {formatINR(bill.balanceDue)}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Two-Tab Switcher: Pay UPI QR vs Customer PDF Bill QR */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              onPress={() => setActiveTab('pay')}
              style={[styles.tabBtn, activeTab === 'pay' && styles.tabBtnActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'pay' }}
            >
              <Ionicons
                name="qr-code-outline"
                size={15}
                color={activeTab === 'pay' ? '#FFFFFF' : GREEN}
              />
              <Text
                style={[styles.tabBtnText, activeTab === 'pay' && styles.tabBtnTextActive]}
                numberOfLines={1}
              >
                {payTabLabel}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveTab('pdf')}
              style={[styles.tabBtn, activeTab === 'pdf' && styles.tabBtnActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'pdf' }}
            >
              <Ionicons
                name="document-text-outline"
                size={15}
                color={activeTab === 'pdf' ? '#FFFFFF' : GREEN}
              />
              <Text
                style={[styles.tabBtnText, activeTab === 'pdf' && styles.tabBtnTextActive]}
                numberOfLines={1}
              >
                {t.billQrTabPdfBill}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'pay' ? (
              <>
                {/* Switcher between Dynamic UPI QR, Owner's Static Scanners, and Cash + UPI Split */}
                <View style={styles.switcherRow}>
                  {!!upiId && (
                    <TouchableOpacity
                      onPress={() => setPaySource('upi')}
                      style={[
                        styles.switcherChip,
                        effectivePaySource === 'upi' && styles.switcherChipActive,
                      ]}
                    >
                      <Ionicons
                        name="flash-outline"
                        size={13}
                        color={effectivePaySource === 'upi' ? '#FFFFFF' : GREEN}
                      />
                      <Text
                        style={[
                          styles.switcherChipText,
                          effectivePaySource === 'upi' && styles.switcherChipTextActive,
                        ]}
                      >
                        {t.billQrDynamicUpiOption}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    onPress={() => {
                      unlockWebAudio();
                      setSplitEnabled((prev) => {
                        const next = !prev;
                        if (!next) {
                          setSplitCashText('');
                          if (listeningCash) {
                            stopVoiceListening('bill_qr_modal');
                            setListeningCash(false);
                            setCashInterim('');
                          }
                        }
                        return next;
                      });
                    }}
                    style={[
                      styles.switcherChip,
                      styles.splitToggleChip,
                      splitEnabled && styles.splitToggleChipActive,
                    ]}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: splitEnabled }}
                    accessibilityLabel={upiUi.splitPaymentOption}
                  >
                    <Ionicons
                      name="swap-horizontal-outline"
                      size={13}
                      color={splitEnabled ? '#FFFFFF' : '#1D4ED8'}
                    />
                    <Text
                      style={[
                        styles.switcherChipText,
                        styles.splitToggleChipText,
                        splitEnabled && styles.switcherChipTextActive,
                      ]}
                    >
                      {upiUi.splitPaymentOption}
                    </Text>
                  </TouchableOpacity>

                  {scannerSlots.map(slot => {
                    const active = effectivePaySource === slot.key;
                    return (
                      <TouchableOpacity
                        key={slot.key}
                        onPress={() => setPaySource(slot.key)}
                        style={[styles.switcherChip, active && styles.switcherChipActive]}
                      >
                        <Ionicons
                          name="scan-outline"
                          size={13}
                          color={active ? '#FFFFFF' : GREEN}
                        />
                        <Text
                          style={[
                            styles.switcherChipText,
                            active && styles.switcherChipTextActive,
                          ]}
                        >
                          {t.billQrScannerOption.replace('{num}', String(slot.slotNum))}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Split Cash + Dynamic Remainder UPI QR Control Box */}
                {splitEnabled && (
                  <View style={styles.splitCard}>
                    <View style={styles.splitHeaderRow}>
                      <View style={styles.splitTitleWrap}>
                        <Ionicons name="swap-horizontal-outline" size={15} color="#1D4ED8" />
                        <Text style={styles.splitCardTitle} numberOfLines={1}>
                          {upiUi.splitCardTitle}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={handleSpeakSplit}
                        style={[
                          styles.speakSplitBtn,
                          speakingSplit && styles.speakSplitBtnActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${
                          speakingSplit ? upiUi.splitStopSpeakBtn : upiUi.splitSpeakBtn
                        } (${activeTtsLocale})`}
                      >
                        <Ionicons
                          name={speakingSplit ? 'stop-circle-outline' : 'volume-high-outline'}
                          size={14}
                          color={speakingSplit ? '#FFFFFF' : '#1D4ED8'}
                        />
                        <Text
                          style={[
                            styles.speakSplitBtnText,
                            speakingSplit && { color: '#FFFFFF' },
                          ]}
                          numberOfLines={1}
                        >
                          {speakingSplit ? upiUi.splitStopSpeakBtn : upiUi.splitSpeakBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <VoiceLanguageBar
                      selectedLang={voiceLang}
                      onSelectLang={handleSelectVoiceLang}
                      accessibilityLabel={upiUi.splitMicA11y}
                    />

                    <Text style={styles.splitFieldLabel}>{upiUi.splitCashReceivedLabel}</Text>
                    <View
                      style={[
                        styles.splitInputRow,
                        listeningCash && styles.splitInputRowListening,
                      ]}
                    >
                      <Text style={styles.splitRupeePrefix}>₹</Text>
                      <TextInput
                        value={splitCashText}
                        onChangeText={(v) => {
                          setSplitCashText(sanitizeTypedPrice(v));
                          if (voiceError) setVoiceError('');
                        }}
                        placeholder={upiUi.splitCashPlaceholder}
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        maxLength={10}
                        style={styles.splitTextInput}
                      />
                      {splitCashText.length > 0 && (
                        <TouchableOpacity
                          onPress={() => setSplitCashText('')}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={upiUi.splitClearCashBtn}
                        >
                          <Ionicons name="close-circle" size={17} color={MUTED} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        onPress={() => void handleToggleCashMic()}
                        style={[
                          styles.splitMicBtn,
                          listeningCash && styles.splitMicBtnActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${upiUi.splitMicA11y} (${activeSttLocale})`}
                      >
                        <Ionicons
                          name={listeningCash ? 'stop-circle' : 'mic-outline'}
                          size={16}
                          color={listeningCash ? '#FFFFFF' : GREEN}
                        />
                      </TouchableOpacity>
                    </View>

                    {listeningCash && (
                      <View style={styles.splitListeningStrip}>
                        <Ionicons name="radio-outline" size={14} color="#B91C1C" />
                        <Text style={styles.splitListeningText} numberOfLines={1}>
                          {cashInterim || upiUi.splitListeningHint}
                        </Text>
                        <View style={styles.splitLocaleBadge}>
                          <Text style={styles.splitLocaleText}>{activeSttLocale}</Text>
                        </View>
                      </View>
                    )}

                    {!!voiceError && !listeningCash && (
                      <Text style={styles.splitVoiceErrText}>{voiceError}</Text>
                    )}

                    {/* Quick-Tap Indian Currency Presets */}
                    <PortableHorizontalBar contentContainerStyle={styles.presetRow}>
                      {SPLIT_CASH_PRESETS.map((amt) => {
                        const activePreset = parsedCashReceived === amt;
                        return (
                          <TouchableOpacity
                            key={amt}
                            onPress={() => setSplitCashText(String(amt))}
                            style={[
                              styles.presetChip,
                              activePreset && styles.presetChipActive,
                            ]}
                            accessibilityRole="button"
                          >
                            <Text
                              style={[
                                styles.presetChipText,
                                activePreset && styles.presetChipTextActive,
                              ]}
                            >
                              ₹{amt}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                      {splitCashText.length > 0 && (
                        <TouchableOpacity
                          onPress={() => setSplitCashText('')}
                          style={styles.presetClearChip}
                          accessibilityRole="button"
                        >
                          <Text style={styles.presetClearText}>{upiUi.splitClearCashBtn}</Text>
                        </TouchableOpacity>
                      )}
                    </PortableHorizontalBar>

                    {/* Live 3-Part Breakdown Badge */}
                    <View style={styles.splitBreakdownGrid}>
                      <View style={styles.splitStatCell}>
                        <Text style={styles.splitStatLabel} numberOfLines={1}>
                          {upiUi.splitBillTotalLabel}
                        </Text>
                        <Text style={styles.splitStatVal}>
                          {formatINR(splitCalc.billTotal)}
                        </Text>
                      </View>
                      <View style={styles.splitStatCell}>
                        <Text style={styles.splitStatLabel} numberOfLines={1}>
                          {upiUi.splitCashPaidLabel}
                        </Text>
                        <Text style={[styles.splitStatVal, { color: GREEN }]}>
                          {formatINR(splitCalc.cashReceived)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.splitStatCell,
                          styles.splitStatCellHighlight,
                          splitCalc.isFullyCoveredByCash && styles.splitStatCellCashDone,
                        ]}
                      >
                        <Text
                          style={[
                            styles.splitStatLabel,
                            {
                              color: splitCalc.isFullyCoveredByCash ? GREEN : '#1D4ED8',
                            },
                          ]}
                          numberOfLines={2}
                        >
                          {splitCalc.isFullyCoveredByCash
                            ? upiUi.splitReturnChangeLabel
                            : upiUi.splitUpiBalanceLabel}
                        </Text>
                        <Text
                          style={[
                            styles.splitStatVal,
                            {
                              color: splitCalc.isFullyCoveredByCash ? GREEN : '#1D4ED8',
                            },
                          ]}
                        >
                          {formatINR(
                            splitCalc.isFullyCoveredByCash
                              ? splitCalc.returnChange
                              : splitCalc.remainingUpiAmount
                          )}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {isSplitActive && splitCalc.isFullyCoveredByCash ? (
                  <View style={styles.cashCoveredCard}>
                    <View style={styles.cashCoveredIconWrap}>
                      <Ionicons name="checkmark-circle" size={34} color="#15803D" />
                    </View>
                    <Text style={styles.cashCoveredTitle}>
                      {splitCalc.returnChange > 0
                        ? upiUi.splitReturnChangeTitle
                        : upiUi.splitExactCashSettled}
                    </Text>
                    {splitCalc.returnChange > 0 && (
                      <View style={styles.returnChangePill}>
                        <Text style={styles.returnChangePillLabel}>
                          {upiUi.splitReturnChangeLabel}
                        </Text>
                        <Text style={styles.returnChangePillAmount}>
                          {formatINR(splitCalc.returnChange)}
                        </Text>
                      </View>
                    )}
                  </View>
                ) : effectivePaySource === 'upi' && upiUri ? (
                  <View style={styles.qrFrame}>
                    <View style={styles.zeroFeeBadge}>
                      <Ionicons name="shield-checkmark" size={13} color="#15803D" />
                      <Text style={styles.zeroFeeBadgeText}>{upiUi.zeroFeeBadge}</Text>
                    </View>
                    {isSplitActive && (
                      <View style={styles.qrBalanceBanner}>
                        <Text style={styles.qrBalanceBannerLabel}>
                          {upiUi.splitUpiBalanceLabel}
                        </Text>
                        <Text style={styles.qrBalanceBannerAmount}>
                          {formatINR(splitCalc.remainingUpiAmount)}
                        </Text>
                      </View>
                    )}
                    <QRCode
                      value={upiUri}
                      size={212}
                      backgroundColor="#FFFFFF"
                      color="#111827"
                      ecl="M"
                    />
                    <View style={styles.upiPill}>
                      <Ionicons name="at-outline" size={14} color={GREEN} />
                      <Text style={styles.upiPillText}>{upiId}</Text>
                    </View>
                    <Text style={styles.zeroFeeSubText}>{upiUi.zeroFeeNote}</Text>
                  </View>
                ) : activeScanner ? (
                  <View style={styles.qrFrame}>
                    <Image
                      source={{ uri: activeScanner.uri }}
                      style={styles.scannerImage}
                      resizeMode="contain"
                    />
                    <View style={styles.upiPill}>
                      <Ionicons name="scan-outline" size={14} color={GREEN} />
                      <Text style={styles.upiPillText}>
                        {t.billQrScannerOption.replace('{num}', String(activeScanner.slotNum))}
                        {upiId ? ` · ${upiId}` : ''}
                      </Text>
                    </View>
                    {!upiId && (
                      <ShopUpiSetupCard
                        variant="inline"
                        langOverride={vaaniLang}
                        defaultPayeeName={shopName}
                        onSaved={() => setPaySource('upi')}
                      />
                    )}
                  </View>
                ) : (
                  <View style={styles.emptySetupBox}>
                    <Ionicons name="qr-code-outline" size={28} color={GREEN} />
                    <Text style={styles.emptySetupText}>{t.billQrUpiNotConfigured}</Text>
                    <ShopUpiSetupCard
                      variant="inline"
                      langOverride={vaaniLang}
                      defaultPayeeName={shopName}
                      onSaved={() => setPaySource('upi')}
                    />
                  </View>
                )}

                <Text style={styles.hintText}>
                  {effectivePaySource === 'upi' && upiUri ? upiUi.scanAnyUpiAppHint : t.billQrScanToPayHint}
                </Text>
              </>
            ) : (
              <>
                {upiUri ? (
                  <View style={styles.pairedQrRow}>
                    <View style={styles.pairedQrCard}>
                      <View style={styles.zeroFeeBadge}>
                        <Ionicons name="flash" size={11} color="#15803D" />
                        <Text style={styles.zeroFeeBadgeText}>{upiUi.zeroFeeBadge}</Text>
                      </View>
                      <Text style={styles.pairedQrHeading}>{upiUi.dynamicQrPairedTitle}</Text>
                      <QRCode
                        value={upiUri}
                        size={140}
                        backgroundColor="#FFFFFF"
                        color="#111827"
                        ecl="M"
                      />
                      <Text style={styles.pairedQrMeta} numberOfLines={1}>
                        {formattedCollect} · {upiId}
                      </Text>
                    </View>

                    <View style={styles.pairedQrCard}>
                      <View style={styles.pdfBadge}>
                        <Ionicons name="document-text-outline" size={11} color={GREEN} />
                        <Text style={styles.pdfBadgeText}>{upiUi.pdfBillQrTitle}</Text>
                      </View>
                      <Text style={styles.pairedQrHeading}>{bill.billCode}</Text>
                      {billQrUrl ? (
                        <QRCode
                          value={billQrUrl}
                          size={140}
                          backgroundColor="#FFFFFF"
                          color="#111827"
                          ecl="L"
                        />
                      ) : null}
                      <Text style={styles.pairedQrMeta} numberOfLines={1}>
                        app.bhoomishakti.in
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.qrFrame}>
                    {billQrUrl ? (
                      <QRCode
                        value={billQrUrl}
                        size={216}
                        backgroundColor="#FFFFFF"
                        color="#111827"
                        ecl="L"
                      />
                    ) : null}
                    <View style={styles.upiPill}>
                      <Ionicons name="globe-outline" size={14} color={GREEN} />
                      <Text style={styles.upiPillText}>app.bhoomishakti.in</Text>
                    </View>
                  </View>
                )}

                <Text style={styles.hintText}>{t.billQrPdfHint}</Text>

                {/* Compact Itemized Bill Summary (Shop/Owner above Customer Name) */}
                <View style={styles.itemsPreviewBox}>
                  <View style={styles.previewShopHeader}>
                    <Text style={styles.previewShopTitle} numberOfLines={1}>
                      {shopName}
                    </Text>
                    {(ownerName || shopPhone) && (
                      <Text style={styles.previewOwnerLine} numberOfLines={1}>
                        {[
                          ownerName ? `${t.billOwnerLabel}: ${ownerName}` : '',
                          shopPhone ? `${t.billPhoneLabel}: ${shopPhone}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                    <Text style={styles.previewCustomerLine} numberOfLines={1}>
                      {[
                        bill.customerName ? `${t.webReceiptCustomerLabel}: ${bill.customerName}` : '',
                        formatShortDate(bill.createdAt, locale),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>

                  {bill.items.map((item, idx) => (
                    <View key={`${item.name}-${idx}`} style={styles.previewItemRow}>
                      <Text style={styles.previewItemName} numberOfLines={1}>
                        {idx + 1}. {item.name}
                      </Text>
                      <Text style={styles.previewItemPrice}>{formatINR(item.price)}</Text>
                    </View>
                  ))}

                  {hasDiscount && (
                    <>
                      <View style={styles.previewItemRow}>
                        <Text style={styles.previewSubLabel}>{t.billSubtotalLabel}</Text>
                        <Text style={styles.strikePrice}>{formatINR(bill.subtotalAmount)}</Text>
                      </View>
                      <View style={styles.previewItemRow}>
                        <Text style={[styles.previewSubLabel, { color: '#15803D' }]}>
                          {t.billClearanceSavingsLabel}
                        </Text>
                        <Text style={[styles.previewItemPrice, { color: '#15803D' }]}>
                          -{formatINR(bill.discountAmount)}
                        </Text>
                      </View>
                    </>
                  )}

                  {hasDeposit && (
                    <View style={styles.previewDepositBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name="cube-outline" size={14} color="#1D4ED8" />
                        <Text style={styles.previewDepositTitle}>{t.billDepositTokenTitle}</Text>
                      </View>
                      <Text style={styles.previewDepositLine}>
                        {bill.containerQty} {containerLabel} × {formatINR(bill.containerDepositPerUnit)} = {formatINR(bill.containerDepositTotal)}
                      </Text>
                      {!!bill.containerReturnBy && (
                        <Text style={styles.previewDepositSub}>
                          {t.billDepositReturnByShort}: {formatReturnDeadlineDisplay(bill.containerReturnBy, locale)}
                        </Text>
                      )}
                    </View>
                  )}

                  <View style={styles.previewTotalRow}>
                    <Text style={styles.previewTotalLabel}>{t.billTotalPayableNowLabel}</Text>
                    <Text style={styles.previewTotalValue}>{formattedTotal}</Text>
                  </View>

                  {hasPartialOrUdhaar && (
                    <View style={styles.previewPaymentRow}>
                      <Text style={styles.previewPaidText}>
                        {t.billPaidShort}: {formatINR(bill.paidAmount)}
                      </Text>
                      <Text style={styles.previewDueText}>
                        {t.billDueShort}: {formatINR(bill.balanceDue)}
                      </Text>
                    </View>
                  )}
                </View>
              </>
            )}
          </ScrollView>

          {/* Persistent Lock Hint + Explicit Close/Share/Cancel Actions */}
          <View style={styles.footer}>
            <View style={styles.lockHintRow}>
              <Ionicons name="lock-closed-outline" size={13} color={MUTED} />
              <Text style={styles.lockHintText}>{t.billQrKeepOpenHint}</Text>
            </View>

            <TouchableOpacity
              onPress={() => {
                stopAllVoiceActivity('bill_qr_modal');
                void onPaymentDone(effectiveBill);
              }}
              disabled={busy || sharingPdf}
              style={[styles.doneBtn, (busy || sharingPdf) && { opacity: 0.7 }]}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.doneBtnText}>{t.billPaymentDoneCloseBtn}</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Share Bill (WhatsApp / PDF) directly below Payment Done / Close */}
            <TouchableOpacity
              onPress={() => void handleShareBillPdf()}
              disabled={busy || sharingPdf}
              style={[styles.sharePdfBtn, (busy || sharingPdf) && { opacity: 0.7 }]}
            >
              {sharingPdf ? (
                <>
                  <ActivityIndicator size="small" color={GREEN} />
                  <Text style={styles.sharePdfBtnText}>{t.billGeneratingPdf}</Text>
                </>
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={17} color={GREEN} />
                  <Ionicons name="logo-whatsapp" size={16} color="#15803D" />
                  <Text style={styles.sharePdfBtnText}>{t.billSharePdfWhatsappBtn}</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Optional Customer WhatsApp Number + Direct WhatsApp Bill Link */}
            <View style={styles.whatsappRow}>
              <VoiceTextInput
                value={customerPhone}
                onChangeText={v => {
                  setCustomerPhone(v.replace(/[^0-9+ ]/g, ''));
                  if (shareError) setShareError('');
                }}
                placeholder={t.billCustomerWhatsappPlaceholder}
                placeholderTextColor="#94A3B8"
                numericMode="phone"
                language={language}
                maxLength={15}
                compact
                leftAdornment={
                  <>
                    <Ionicons name="logo-whatsapp" size={15} color="#15803D" />
                    <Text style={styles.whatsappPrefix}>+91</Text>
                  </>
                }
                containerStyle={styles.whatsappInputWrap}
                inputStyle={styles.whatsappInput}
              />
              <TouchableOpacity
                onPress={() => void handleOpenDirectWhatsApp()}
                disabled={busy || sharingPdf || !canOpenDirectWhatsapp}
                style={[
                  styles.whatsappSendBtn,
                  (busy || sharingPdf || !canOpenDirectWhatsapp) && styles.whatsappSendBtnDisabled,
                ]}
              >
                <Ionicons name="send-outline" size={14} color="#FFFFFF" />
                <Text style={styles.whatsappSendBtnText}>{t.billSendWhatsappDirectBtn}</Text>
              </TouchableOpacity>
            </View>

            {!!shareFeedback && (
              <View style={styles.shareFeedbackBox}>
                <Ionicons name="checkmark-circle" size={14} color={GREEN} />
                <Text style={styles.shareFeedbackText}>{shareFeedback}</Text>
              </View>
            )}

            {!!shareError && (
              <View style={styles.shareErrorBox}>
                <Ionicons name="alert-circle" size={14} color={DANGER} />
                <Text style={styles.shareErrorText}>{shareError}</Text>
              </View>
            )}

            <TouchableOpacity
              onPress={() => {
                stopAllVoiceActivity('bill_qr_modal');
                void onCancelBill(bill);
              }}
              disabled={busy || sharingPdf}
              style={[styles.cancelBillBtn, (busy || sharingPdf) && { opacity: 0.6 }]}
            >
              <Ionicons name="close-circle-outline" size={17} color={DANGER} />
              <Text style={styles.cancelBillBtnText}>{t.billCancelBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 14, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D5E7D8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#F4FAF5',
    borderBottomWidth: 1,
    borderBottomColor: '#DCECE0',
  },
  billCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  shopHeaderName: {
    fontSize: 16,
    fontWeight: '800',
    color: GREEN,
    flexShrink: 1,
  },
  ownerSubLine: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    marginTop: 2,
  },
  billCodeText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    flexShrink: 1,
  },
  previewShopHeader: {
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
    paddingBottom: 6,
    marginBottom: 4,
    gap: 2,
  },
  previewShopTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  previewOwnerLine: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
  },
  previewCustomerLine: {
    fontSize: 11,
    color: MUTED,
  },
  totalBadge: {
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  totalBadgeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#D1FAE5',
    textTransform: 'uppercase',
  },
  totalBadgeAmount: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },
  metaChipsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5EFE7',
  },
  discountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  discountChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  depositChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  depositChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  dueChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F9FCF9',
    borderBottomWidth: 1,
    borderBottomColor: '#E5EFE7',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  tabBtnActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
    flexShrink: 1,
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
    alignItems: 'center',
    gap: 12,
  },
  switcherRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    width: '100%',
  },
  switcherChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  switcherChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  switcherChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  switcherChipTextActive: {
    color: '#FFFFFF',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#DCE8DE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 300,
  },
  scannerImage: {
    width: 236,
    height: 236,
    borderRadius: 10,
    backgroundColor: '#F8FAF8',
  },
  upiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    maxWidth: '100%',
  },
  upiPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  emptySetupBox: {
    width: '100%',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptySetupText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#92400E',
    textAlign: 'center',
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    lineHeight: 17,
    color: MUTED,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  itemsPreviewBox: {
    width: '100%',
    backgroundColor: '#F8FBF8',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  previewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewItemName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: INK,
  },
  previewSubLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
  },
  previewItemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  strikePrice: {
    fontSize: 12,
    color: MUTED,
    textDecorationLine: 'line-through',
  },
  previewDepositBox: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 9,
    padding: 8,
    marginTop: 4,
    gap: 2,
  },
  previewDepositTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  previewDepositLine: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  previewDepositSub: {
    fontSize: 11,
    color: '#1D4ED8',
  },
  previewTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#DCE8DE',
    paddingTop: 6,
    marginTop: 2,
  },
  previewTotalLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
  },
  previewTotalValue: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  previewPaymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  previewPaidText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  previewDueText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#E5EFE7',
    backgroundColor: '#F9FCF9',
    gap: 8,
  },
  lockHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 2,
  },
  lockHintText: {
    fontSize: 11,
    color: MUTED,
    textAlign: 'center',
    flexShrink: 1,
  },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  sharePdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  sharePdfBtnText: {
    color: GREEN,
    fontSize: 14,
    fontWeight: '800',
  },
  whatsappRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  whatsappInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 9,
    minHeight: 38,
  },
  whatsappPrefix: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  whatsappInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
    paddingVertical: 6,
    minWidth: 0,
  },
  whatsappSendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#15803D',
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 38,
  },
  whatsappSendBtnDisabled: {
    backgroundColor: '#94A3B8',
    opacity: 0.65,
  },
  whatsappSendBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  shareFeedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  shareFeedbackText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  shareErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  shareErrorText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: DANGER,
  },
  cancelBillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  cancelBillBtnText: {
    color: DANGER,
    fontSize: 13,
    fontWeight: '700',
  },
  walletMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  walletMetaChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  zeroFeeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  zeroFeeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  zeroFeeSubText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#166534',
    textAlign: 'center',
  },
  pairedQrRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  pairedQrCard: {
    flex: 1,
    minWidth: 165,
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBE0CF',
    borderRadius: 16,
    padding: 12,
  },
  pairedQrHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: INK,
  },
  pairedQrMeta: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
    textAlign: 'center',
  },
  pdfBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pdfBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
  },
  splitToggleChip: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  splitToggleChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  splitToggleChipText: {
    color: '#1D4ED8',
  },
  splitCard: {
    width: '100%',
    backgroundColor: '#F8FBFF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    padding: 11,
    gap: 8,
  },
  splitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  splitTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 140,
  },
  splitCardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  speakSplitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexShrink: 0,
  },
  speakSplitBtnActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  speakSplitBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  splitFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  splitInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 10,
    paddingLeft: 10,
    paddingRight: 5,
    minHeight: 42,
  },
  splitInputRowListening: {
    borderColor: '#DC2626',
    borderWidth: 1.5,
  },
  splitRupeePrefix: {
    fontSize: 15,
    fontWeight: '800',
    color: GREEN,
  },
  splitTextInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '800',
    color: INK,
    paddingVertical: 7,
  },
  splitMicBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  splitMicBtnActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  splitListeningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  splitListeningText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  splitLocaleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    flexShrink: 0,
  },
  splitLocaleText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  splitVoiceErrText: {
    fontSize: 11,
    fontWeight: '700',
    color: DANGER,
  },
  presetRow: {
    gap: 6,
    paddingVertical: 1,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  presetChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  presetClearChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  presetClearText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: DANGER,
  },
  splitBreakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
  },
  splitStatCell: {
    flex: 1,
    minWidth: 86,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  splitStatCellHighlight: {
    backgroundColor: '#EFF6FF',
    borderColor: '#60A5FA',
  },
  splitStatCellCashDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  splitStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
  },
  splitStatVal: {
    fontSize: 14,
    fontWeight: '900',
    color: INK,
    marginTop: 2,
  },
  qrBalanceBanner: {
    width: '100%',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  qrBalanceBannerLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#1D4ED8',
    textAlign: 'center',
  },
  qrBalanceBannerAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1E3A8A',
    marginTop: 1,
  },
  cashCoveredCard: {
    width: '100%',
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  cashCoveredIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashCoveredTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#14532D',
    textAlign: 'center',
  },
  returnChangePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#4ADE80',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    minWidth: 160,
  },
  returnChangePillLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
    textTransform: 'uppercase',
  },
  returnChangePillAmount: {
    fontSize: 22,
    fontWeight: '900',
    color: '#14532D',
    marginTop: 2,
  },
});
