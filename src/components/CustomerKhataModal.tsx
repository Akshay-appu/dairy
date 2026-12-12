import React, { useEffect, useMemo, useState } from 'react';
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
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SQLite from 'expo-sqlite';
import {
  listBillsForCustomer,
  listCustomerKhataSummaries,
  settleCustomerLumpSum,
  type BillPaymentMethod,
  type CustomerBill,
  type CustomerKhataSummary,
} from '../db/customerBillsRepo';
import {
  listCustomerWallets,
  listWalletTransactions,
  normalizeWalletPhone,
  type CustomerWallet,
  type WalletTransaction,
} from '../db/customerWalletsRepo';
import type { FarmProfile } from '../db/schema';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy, Language } from '../i18n/copy';
import {
  useActiveLanguage,
  type VoiceSpeechLocale,
} from '../i18n/LanguageContext';
import type { VaaniLang } from '../vaani/types';
import {
  registerVoiceOwnerYield,
  resolveSttLocale,
  stopAllVoiceActivity,
  unlockWebAudio,
} from '../vaani/voiceService';
import {
  buildKhataWhatsAppReminderUrl,
  shareCustomerKhataPdf,
} from '../services/billPdf';
import { getUpiUiStrings } from '../services/upiService';
import { shared } from '../styles/shared';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { resolveShopIdentity } from '../utils/billing';
import {
  formatINR,
  formatLongDate,
  formatShortDate,
  parseAmount,
  todayDateString,
} from '../utils/format';
import { VoiceTextInput } from './FormField';
import { useSyncedVoiceLang, VoiceLanguageBar } from './VoiceLanguageBar';

type KhataFilter = 'all' | 'due' | 'bags';

export function CustomerKhataModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
  t,
  language,
  onClose,
  onUpdated,
  onError,
}: {
  visible: boolean;
  isMobile: boolean;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  t: Copy;
  language: Language;
  onClose: () => void;
  onUpdated?: () => void | Promise<void>;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const { vaaniLang, setVoiceLocale } = useActiveLanguage();
  const upiUi = getUpiUiStrings(vaaniLang);
  const [voiceLang, setVoiceLang] = useSyncedVoiceLang(vaaniLang);
  const locale = resolveSttLocale(voiceLang);
  useStopVoiceOnHide(visible);

  const handleSelectVoiceLang = (next: VaaniLang) => {
    unlockWebAudio();
    setVoiceLang(next);
    setVoiceLocale(resolveSttLocale(next) as VoiceSpeechLocale);
  };

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  // Master list state
  const [summaries, setSummaries] = useState<CustomerKhataSummary[]>([]);
  const [walletsByPhone, setWalletsByPhone] = useState<Record<string, CustomerWallet>>({});
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<KhataFilter>('all');

  // Detail view state
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [customerBills, setCustomerBills] = useState<CustomerBill[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [paymentDrawerOpen, setPaymentDrawerOpen] = useState(false);
  const [lumpSumText, setLumpSumText] = useState('');
  const [lumpSumMethod, setLumpSumMethod] = useState<BillPaymentMethod>('cash');
  const [waPhoneOverride, setWaPhoneOverride] = useState('');
  const [settling, setSettling] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  useEffect(() => {
    if (!visible) {
      stopAllVoiceActivity('customer_khata');
      return;
    }
    const unreg = registerVoiceOwnerYield('customer_khata', () => {
      setVoiceStatus({ isListening: false, listeningLabel: '', errorMessage: null });
    });
    return () => {
      unreg();
      stopAllVoiceActivity('customer_khata');
    };
  }, [visible]);

  // Load grouped customer summaries & wallets whenever modal opens
  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    (async () => {
      try {
        const [list, wallets] = await Promise.all([
          listCustomerKhataSummaries(db, workspaceId),
          listCustomerWallets(db, workspaceId),
        ]);
        if (alive) {
          setSummaries(list);
          const map: Record<string, CustomerWallet> = {};
          for (const w of wallets) {
            map[w.phone] = w;
          }
          setWalletsByPhone(map);
          setLoadingList(false);
        }
      } catch (err) {
        if (alive) {
          setLoadingList(false);
          onError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId, onError]);

  const getPhoneForSummary = (item: CustomerKhataSummary | null): string => {
    if (!item) return '';
    const fromPhone = normalizeWalletPhone(item.customerPhone);
    if (fromPhone) return fromPhone;
    if (item.customerKey.startsWith('phone:')) {
      return normalizeWalletPhone(item.customerKey.slice('phone:'.length));
    }
    return '';
  };

  const selectedCustomer = useMemo(
    () => (selectedKey ? summaries.find(s => s.customerKey === selectedKey) ?? null : null),
    [selectedKey, summaries]
  );

  const selectedCustomerPhone = useMemo(
    () => getPhoneForSummary(selectedCustomer),
    [selectedCustomer]
  );

  // Load selected customer's bill history & recent wallet transactions
  useEffect(() => {
    if (!visible || !db || !selectedKey) return;
    let alive = true;
    (async () => {
      try {
        const [bills, txns] = await Promise.all([
          listBillsForCustomer(db, workspaceId, selectedKey),
          selectedCustomerPhone
            ? listWalletTransactions(db, workspaceId, selectedCustomerPhone, 10)
            : Promise.resolve([]),
        ]);
        if (alive) {
          setCustomerBills(bills);
          setWalletTransactions(txns);
          setLoadingDetail(false);
        }
      } catch (err) {
        if (alive) {
          setLoadingDetail(false);
          onError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId, selectedKey, selectedCustomerPhone, onError]);

  const selectedWalletBalance = selectedCustomerPhone
    ? walletsByPhone[selectedCustomerPhone]?.balance ?? 0
    : 0;

  const marketTotals = useMemo(() => {
    let totalDue = 0;
    let pendingCustomers = 0;
    let pendingBagsCustomers = 0;
    for (const s of summaries) {
      totalDue += s.totalBalanceDue;
      if (s.totalBalanceDue > 0) pendingCustomers += 1;
      if (s.pendingBagsCount > 0) pendingBagsCustomers += 1;
    }
    return {
      totalDue: Math.round(totalDue * 100) / 100,
      pendingCustomers,
      pendingBagsCustomers,
    };
  }, [summaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaries.filter(item => {
      if (filter === 'due' && item.totalBalanceDue <= 0) return false;
      if (filter === 'bags' && item.pendingBagsCount <= 0) return false;
      if (!q) return true;
      const inName = item.customerName.toLowerCase().includes(q);
      const inPhone = (item.customerPhone ?? '').toLowerCase().includes(q);
      return inName || inPhone;
    });
  }, [filter, searchQuery, summaries]);

  const handleOpenCustomer = (item: CustomerKhataSummary) => {
    setSelectedKey(item.customerKey);
    setLoadingDetail(Boolean(db));
    setPaymentDrawerOpen(false);
    setLumpSumText(item.totalBalanceDue > 0 ? String(item.totalBalanceDue) : '');
    setLumpSumMethod('cash');
    setWaPhoneOverride(item.customerPhone ?? '');
    setDetailError('');
    setToastMsg('');
  };

  const handleBackToList = () => {
    Keyboard.dismiss();
    setSelectedKey(null);
    setCustomerBills([]);
    setWalletTransactions([]);
    setPaymentDrawerOpen(false);
    setDetailError('');
    setToastMsg('');
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setSelectedKey(null);
    setCustomerBills([]);
    setWalletTransactions([]);
    setSearchQuery('');
    setFilter('all');
    setPaymentDrawerOpen(false);
    setDetailError('');
    setToastMsg('');
    onClose();
  };

  const handleApplyLumpSum = async () => {
    if (!db || !selectedCustomer) return;
    setDetailError('');
    setToastMsg('');

    const amount = parseAmount(lumpSumText) ?? 0;
    if (amount <= 0) {
      setDetailError(t.khataInvalidAmountError);
      return;
    }

    Keyboard.dismiss();
    setSettling(true);
    try {
      const result = await settleCustomerLumpSum(
        db,
        workspaceId,
        selectedCustomer.customerKey,
        amount,
        lumpSumMethod
      );
      const [nextSummaries, nextBills] = await Promise.all([
        listCustomerKhataSummaries(db, workspaceId),
        listBillsForCustomer(db, workspaceId, selectedCustomer.customerKey),
      ]);
      setSummaries(nextSummaries);
      setCustomerBills(nextBills);
      setPaymentDrawerOpen(false);
      setLumpSumText(result.remainingBalance > 0 ? String(result.remainingBalance) : '');

      if (result.remainingBalance <= 0) {
        setToastMsg(
          t.khataAccountClearedToast.replace('{amount}', formatINR(result.appliedAmount))
        );
      } else {
        setToastMsg(
          t.khataPaymentAppliedToast
            .replace('{amount}', formatINR(result.appliedAmount))
            .replace('{count}', String(result.settledBillCodes.length))
            .replace('{due}', formatINR(result.remainingBalance))
        );
      }
      void onUpdated?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSettling(false);
    }
  };

  const handleSendWhatsApp = async () => {
    if (!selectedCustomer) return;
    setDetailError('');
    setToastMsg('');
    try {
      const waUrl = buildKhataWhatsAppReminderUrl({
        phone: waPhoneOverride.trim() || selectedCustomer.customerPhone,
        summary: selectedCustomer,
        shopIdentity,
        upiId: farmProfile?.upiId,
        t,
      });
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(waUrl);
      }
    } catch {
      setDetailError(t.billWhatsappOpenFailed);
    }
  };

  const handleExportPdf = async () => {
    if (!selectedCustomer) return;
    setDetailError('');
    setToastMsg('');
    setExportingPdf(true);
    try {
      const dateFormatted = formatLongDate(`${todayDateString()}T12:00:00`, locale);
      await shareCustomerKhataPdf({
        summary: selectedCustomer,
        bills: customerBills,
        shopIdentity,
        upiId: farmProfile?.upiId,
        dateFormatted,
        locale,
        t,
        language,
      });
      setToastMsg(t.khataPdfReadyToast);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent
      statusBarTranslucent
      onRequestClose={selectedCustomer ? handleBackToList : handleClose}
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
            {selectedCustomer ? (
              <TouchableOpacity
                onPress={handleBackToList}
                style={styles.backBtn}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t.khataBackToList}
              >
                <Ionicons name="arrow-back" size={20} color={GREEN} />
              </TouchableOpacity>
            ) : (
              <View style={styles.headerBadge}>
                <Ionicons name="book-outline" size={17} color={GREEN} />
              </View>
            )}

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {selectedCustomer ? selectedCustomer.customerName : t.khataTitle}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {selectedCustomer
                  ? selectedCustomer.customerPhone ||
                    t.gallaBillsCountLine.replace(
                      '{count}',
                      String(selectedCustomer.totalBillsCount)
                    )
                  : t.khataSubtitle}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              hitSlop={8}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t.cancel}
            >
              <Ionicons name="close" size={22} color={MUTED} />
            </TouchableOpacity>
          </View>

          {!db ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="alert-circle-outline" size={28} color={MUTED} />
              <Text style={styles.emptyText}>{t.khataNoDb}</Text>
            </View>
          ) : selectedCustomer ? (
            /* ======================== KHATA DETAIL VIEW ======================== */
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: Math.max(24, insets.bottom + 16) },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {!!toastMsg && (
                <View style={styles.toastBox}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                  <Text style={styles.toastText}>{toastMsg}</Text>
                </View>
              )}

              {!!detailError && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={16} color="#B91C1C" />
                  <Text style={styles.errorText}>{detailError}</Text>
                </View>
              )}

              {voiceStatus.isListening && (
                <View style={styles.listeningBanner}>
                  <View style={styles.listeningDot} />
                  <Text style={styles.listeningText}>{voiceStatus.listeningLabel}</Text>
                </View>
              )}

              {/* Running Balance Due & Pending Bags Hero Cards */}
              <View style={styles.twoColRow}>
                <View
                  style={[
                    styles.detailHeroCard,
                    selectedCustomer.totalBalanceDue > 0
                      ? styles.detailDueCard
                      : styles.detailSettledCard,
                  ]}
                >
                  <View style={styles.metricTop}>
                    <Ionicons
                      name="wallet-outline"
                      size={16}
                      color={selectedCustomer.totalBalanceDue > 0 ? '#B45309' : '#15803D'}
                    />
                    <Text style={styles.metricLabel} numberOfLines={2}>
                      {t.khataRunningBalanceDue}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.detailHeroValue,
                      {
                        color:
                          selectedCustomer.totalBalanceDue > 0 ? '#B45309' : '#15803D',
                      },
                    ]}
                  >
                    {formatINR(selectedCustomer.totalBalanceDue)}
                  </Text>
                  <Text style={styles.metricSub}>
                    {t.khataTotalPaidLabel}: {formatINR(selectedCustomer.totalPaid)} /{' '}
                    {formatINR(selectedCustomer.totalBilled)}
                  </Text>
                </View>

                <View style={[styles.detailHeroCard, styles.detailBagsCard]}>
                  <View style={styles.metricTop}>
                    <Ionicons name="cube-outline" size={16} color="#1D4ED8" />
                    <Text style={styles.metricLabel} numberOfLines={2}>
                      {t.khataPendingBagsTitle}
                    </Text>
                  </View>
                  <Text style={[styles.detailHeroValue, { color: '#1D4ED8' }]}>
                    {selectedCustomer.pendingBagsCount}
                  </Text>
                  <Text style={styles.metricSub}>
                    {t.khataDepositHeldShort}:{' '}
                    {formatINR(selectedCustomer.pendingDepositHeld)}
                  </Text>
                </View>
              </View>

              {/* Customer Wallet (Credit) Card — Clearly Separated From Udhaar Dues */}
              {(selectedWalletBalance > 0 || walletTransactions.length > 0) && (
                <View style={styles.walletCard}>
                  <View style={styles.walletHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                      <View style={styles.walletIconBadge}>
                        <Ionicons name="wallet-outline" size={16} color="#0F766E" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.walletCardTitle}>{t.walletKhataCardTitle}</Text>
                        <Text style={styles.walletCardSub}>{t.walletKhataCreditHint}</Text>
                      </View>
                    </View>
                    <View style={styles.walletCreditPill}>
                      <Text style={styles.walletCreditPillText}>{t.walletCreditBadge}</Text>
                    </View>
                  </View>

                  <Text style={styles.walletBalanceBig}>
                    {formatINR(selectedWalletBalance)}
                  </Text>

                  {walletTransactions.length > 0 && (
                    <View style={styles.walletTxnList}>
                      <Text style={styles.walletTxnHeading}>{t.walletRecentHistoryHeading}</Text>
                      {walletTransactions.slice(0, 6).map(txn => {
                        const isCredit = txn.type === 'credit';
                        return (
                          <View key={txn.id} style={styles.walletTxnRow}>
                            <Ionicons
                              name={isCredit ? 'add-circle-outline' : 'remove-circle-outline'}
                              size={15}
                              color={isCredit ? '#0F766E' : '#475569'}
                            />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.walletTxnLabel} numberOfLines={1}>
                                {isCredit ? t.walletTxnCreditLabel : t.walletTxnRedeemLabel}
                                {txn.note ? ` · ${txn.note}` : ''}
                              </Text>
                              <Text style={styles.walletTxnDate}>
                                {formatShortDate(txn.createdAt, locale)}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.walletTxnAmt,
                                { color: isCredit ? '#0F766E' : '#334155' },
                              ]}
                            >
                              {isCredit ? '+' : '-'}
                              {formatINR(txn.amount)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {/* Record Lump-Sum Payment Action & Drawer */}
              {selectedCustomer.totalBalanceDue > 0 && (
                <View style={styles.card}>
                  <TouchableOpacity
                    onPress={() => {
                      setPaymentDrawerOpen(v => !v);
                      setDetailError('');
                    }}
                    style={styles.drawerToggleHeader}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <View style={styles.drawerIconBadge}>
                        <Ionicons name="cash-outline" size={16} color="#FFFFFF" />
                      </View>
                      <Text style={styles.drawerToggleTitle}>
                        {t.khataRecordPaymentBtn}
                      </Text>
                    </View>
                    <Ionicons
                      name={paymentDrawerOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={GREEN}
                    />
                  </TouchableOpacity>

                  {paymentDrawerOpen && (
                    <View style={styles.lumpSumDrawerBody}>
                      <Text style={styles.drawerSubHint}>
                        {t.khataRecordPaymentTitle}
                      </Text>

                      <View style={styles.amountLabelRow}>
                        <Text style={styles.fieldLabel}>{t.khataEnterAmountLabel}</Text>
                        <TouchableOpacity
                          onPress={() =>
                            setLumpSumText(String(selectedCustomer.totalBalanceDue))
                          }
                          style={styles.fullDuePill}
                        >
                          <Text style={styles.fullDuePillText}>
                            {t.khataFullDueBtn} ({formatINR(selectedCustomer.totalBalanceDue)})
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <VoiceLanguageBar
                        selectedLang={voiceLang}
                        onSelectLang={handleSelectVoiceLang}
                        style={{ marginBottom: 8 }}
                        accessibilityLabel="Select voice language for khata payment"
                      />

                      <VoiceTextInput
                        value={lumpSumText}
                        onChangeText={v => {
                          setLumpSumText(v);
                          if (detailError) setDetailError('');
                        }}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        numericMode="decimal"
                        language={language}
                        maxLength={10}
                        compact
                        onStatusChange={setVoiceStatus}
                        leftAdornment={<Text style={styles.rupeePrefix}>₹</Text>}
                        containerStyle={styles.amountInputWrap}
                        inputStyle={styles.amountInput}
                      />

                      {/* Cash / UPI Selector */}
                      <View style={styles.methodRow}>
                        <Text style={styles.methodLabel}>{t.billPaymentMethodLabel}:</Text>
                        <View style={styles.methodChips}>
                          <TouchableOpacity
                            onPress={() => setLumpSumMethod('cash')}
                            style={[
                              styles.methodChip,
                              lumpSumMethod === 'cash' && styles.methodChipCashActive,
                            ]}
                          >
                            <Ionicons
                              name="cash-outline"
                              size={14}
                              color={lumpSumMethod === 'cash' ? '#FFFFFF' : GREEN}
                            />
                            <Text
                              style={[
                                styles.methodChipText,
                                lumpSumMethod === 'cash' && styles.methodChipTextActive,
                              ]}
                            >
                              {t.billPaymentMethodCash}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setLumpSumMethod('upi')}
                            style={[
                              styles.methodChip,
                              lumpSumMethod === 'upi' && styles.methodChipUpiActive,
                            ]}
                          >
                            <Ionicons
                              name="qr-code-outline"
                              size={14}
                              color={lumpSumMethod === 'upi' ? '#FFFFFF' : '#1D4ED8'}
                            />
                            <Text
                              style={[
                                styles.methodChipText,
                                lumpSumMethod === 'upi' && styles.methodChipTextActive,
                              ]}
                            >
                              {t.billPaymentMethodUpi}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      <TouchableOpacity
                        onPress={() => void handleApplyLumpSum()}
                        disabled={settling}
                        style={[styles.applyPaymentBtn, settling && { opacity: 0.7 }]}
                      >
                        {settling ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={18}
                              color="#FFFFFF"
                            />
                            <Text style={styles.applyPaymentBtnText}>
                              {t.khataApplyPaymentBtn}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* 1-Tap WhatsApp Reminder & Export Statement PDF */}
              <View style={styles.card}>
                {!selectedCustomer.customerPhone && (
                  <VoiceTextInput
                    value={waPhoneOverride}
                    onChangeText={v => setWaPhoneOverride(v.replace(/[^0-9+ ]/g, ''))}
                    placeholder={t.khataWhatsappPhonePlaceholder}
                    placeholderTextColor="#94A3B8"
                    numericMode="phone"
                    language={language}
                    maxLength={15}
                    compact
                    onStatusChange={setVoiceStatus}
                    leftAdornment={<Ionicons name="call-outline" size={15} color={MUTED} />}
                    containerStyle={styles.phoneInputWrap}
                    inputStyle={styles.phoneInput}
                  />
                )}

                <View style={styles.actionBtnsRow}>
                  <TouchableOpacity
                    onPress={() => void handleSendWhatsApp()}
                    style={styles.whatsappBtn}
                  >
                    <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                    <Text style={styles.actionBtnWhiteText} numberOfLines={1}>
                      {t.khataSendWhatsappBtn}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => void handleExportPdf()}
                    disabled={exportingPdf}
                    style={[styles.pdfBtn, exportingPdf && { opacity: 0.7 }]}
                  >
                    {exportingPdf ? (
                      <ActivityIndicator size="small" color={GREEN} />
                    ) : (
                      <>
                        <Ionicons name="document-text-outline" size={17} color={GREEN} />
                        <Text style={styles.pdfBtnText} numberOfLines={1}>
                          {t.khataExportPdfBtn}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {/* Full Chronological Bill History */}
              <View style={styles.card}>
                <View style={styles.sectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="receipt-outline" size={16} color={GREEN} />
                    <Text style={styles.sectionHeading}>
                      {t.khataBillHistoryHeading} ({customerBills.length})
                    </Text>
                  </View>
                  {loadingDetail && <ActivityIndicator size="small" color={GREEN} />}
                </View>

                <View style={{ gap: 8 }}>
                  {customerBills.map(bill => {
                    const isPaid = bill.balanceDue <= 0;
                    const remBags = Math.max(0, bill.containerQty - bill.containerReturnedQty);
                    return (
                      <View key={bill.id} style={styles.billRowCard}>
                        <View style={styles.billRowTop}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={styles.billCodeLine}>
                              <Text style={styles.billCodeText}>{bill.billCode}</Text>
                              <View
                                style={[
                                  styles.statusPill,
                                  isPaid ? styles.statusPillPaid : styles.statusPillDue,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusPillText,
                                    { color: isPaid ? '#15803D' : '#B45309' },
                                  ]}
                                >
                                  {isPaid ? t.khataSettledBadge : t.khataDueBadge}
                                </Text>
                              </View>
                              {bill.paidAmount > 0 && (
                                <View style={styles.tinyMetaPill}>
                                  <Text style={styles.tinyMetaText}>
                                    {bill.paymentMethod === 'split'
                                      ? `${upiUi.splitPaymentOption} (${formatINR(bill.cashPaidAmount)} + ${formatINR(bill.upiPaidAmount)})`
                                      : bill.paymentMethod === 'upi'
                                        ? t.billPaymentMethodUpi
                                        : t.billPaymentMethodCash}
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.billDateText}>
                              {formatShortDate(bill.createdAt, locale)}
                            </Text>
                          </View>

                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.billTotalText}>
                              {formatINR(bill.totalAmount)}
                            </Text>
                            <Text
                              style={[
                                styles.billBalText,
                                { color: isPaid ? '#15803D' : '#B45309' },
                              ]}
                            >
                              {isPaid
                                ? `${t.billPaidShort}: ${formatINR(bill.paidAmount)}`
                                : `${t.billDueShort}: ${formatINR(bill.balanceDue)}`}
                            </Text>
                          </View>
                        </View>

                        {bill.items.length > 0 && (
                          <Text style={styles.billItemsText} numberOfLines={2}>
                            {bill.items
                              .map(i => (i.qty > 1 ? `${i.name} (${i.qty})` : i.name))
                              .join(', ')}
                          </Text>
                        )}

                        {remBags > 0 && (
                          <View style={styles.billBagsStrip}>
                            <Ionicons name="cube-outline" size={13} color="#1D4ED8" />
                            <Text style={styles.billBagsText}>
                              {t.khataBagsBadge.replace('{count}', String(remBags))}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          ) : (
            /* ======================== KHATA MASTER LIST VIEW ======================== */
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: Math.max(24, insets.bottom + 16) },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Top Summary Strip */}
              <View style={styles.summaryStrip}>
                <View style={styles.summaryPrimaryBox}>
                  <View style={styles.summaryIconRow}>
                    <Ionicons name="wallet-outline" size={16} color="#E8F5E9" />
                    <Text style={styles.summaryPrimaryLabel} numberOfLines={2}>
                      {t.khataTotalMarketUdhaar}
                    </Text>
                  </View>
                  <Text style={styles.summaryPrimaryValue}>
                    {formatINR(marketTotals.totalDue)}
                  </Text>
                </View>

                <View style={styles.summarySecondaryBox}>
                  <View style={styles.summaryIconRow}>
                    <Ionicons name="people-outline" size={16} color={GREEN} />
                    <Text style={styles.summarySecondaryLabel} numberOfLines={2}>
                      {t.khataCustomersWithDue}
                    </Text>
                  </View>
                  <Text style={styles.summarySecondaryValue}>
                    {marketTotals.pendingCustomers}
                  </Text>
                </View>
              </View>

              <VoiceLanguageBar
                selectedLang={voiceLang}
                onSelectLang={handleSelectVoiceLang}
                style={{ marginBottom: 8 }}
                accessibilityLabel="Select voice language for khata search"
              />

              {/* Search Bar */}
              <VoiceTextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t.khataSearchPlaceholder}
                placeholderTextColor="#94A3B8"
                language={language}
                maxLength={60}
                compact
                onStatusChange={setVoiceStatus}
                leftAdornment={<Ionicons name="search-outline" size={17} color={MUTED} />}
                rightAdornment={
                  searchQuery.length > 0 ? (
                    <TouchableOpacity
                      onPress={() => setSearchQuery('')}
                      hitSlop={8}
                      accessibilityRole="button"
                    >
                      <Ionicons name="close-circle" size={18} color={MUTED} />
                    </TouchableOpacity>
                  ) : null
                }
                containerStyle={styles.searchWrap}
                inputStyle={styles.searchInput}
              />

              {/* Filter Chips */}
              <View style={styles.filterRow}>
                <TouchableOpacity
                  onPress={() => setFilter('all')}
                  style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      filter === 'all' && styles.filterChipTextActive,
                    ]}
                  >
                    {t.khataFilterAll} ({summaries.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setFilter('due')}
                  style={[styles.filterChip, filter === 'due' && styles.filterChipDueActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      filter === 'due' && styles.filterChipTextActive,
                    ]}
                  >
                    {t.khataFilterPendingDue} ({marketTotals.pendingCustomers})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setFilter('bags')}
                  style={[styles.filterChip, filter === 'bags' && styles.filterChipBagsActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      filter === 'bags' && styles.filterChipTextActive,
                    ]}
                  >
                    {t.khataFilterPendingBags} ({marketTotals.pendingBagsCustomers})
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Customer List */}
              {loadingList ? (
                <View style={styles.emptyCard}>
                  <ActivityIndicator size="small" color={GREEN} />
                </View>
              ) : filteredSummaries.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="people-outline" size={28} color={MUTED} />
                  <Text style={styles.emptyText}>
                    {summaries.length === 0
                      ? t.khataNoCustomers
                      : t.khataNoMatchingCustomers}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 9 }}>
                  {filteredSummaries.map(item => {
                    const hasDue = item.totalBalanceDue > 0;
                    const itemPhone = getPhoneForSummary(item);
                    const itemWalletBal = itemPhone ? walletsByPhone[itemPhone]?.balance ?? 0 : 0;
                    return (
                      <TouchableOpacity
                        key={item.customerKey}
                        onPress={() => handleOpenCustomer(item)}
                        style={styles.customerCard}
                        activeOpacity={0.75}
                      >
                        <View style={styles.customerAvatar}>
                          <Ionicons name="person-outline" size={18} color={GREEN} />
                        </View>

                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.customerName} numberOfLines={1}>
                            {item.customerName}
                          </Text>
                          <Text style={styles.customerMeta} numberOfLines={1}>
                            {[
                              item.customerPhone,
                              t.gallaBillsCountLine.replace(
                                '{count}',
                                String(item.totalBillsCount)
                              ),
                              formatShortDate(item.lastActivityAt, locale),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                          {(item.pendingBagsCount > 0 || itemWalletBal > 0) && (
                            <View style={styles.customerPillsRow}>
                              {itemWalletBal > 0 && (
                                <View style={styles.walletMiniPill}>
                                  <Ionicons name="wallet-outline" size={12} color="#0F766E" />
                                  <Text style={styles.walletMiniPillText}>
                                    {t.walletCreditShort}: {formatINR(itemWalletBal)}
                                  </Text>
                                </View>
                              )}
                              {item.pendingBagsCount > 0 && (
                                <View style={styles.bagsPill}>
                                  <Ionicons name="cube-outline" size={12} color="#1D4ED8" />
                                  <Text style={styles.bagsPillText}>
                                    {t.khataBagsBadge.replace(
                                      '{count}',
                                      String(item.pendingBagsCount)
                                    )}
                                  </Text>
                                </View>
                              )}
                            </View>
                          )}
                        </View>

                        <View style={{ alignItems: 'flex-end', gap: 3 }}>
                          <Text
                            style={[
                              styles.customerDueVal,
                              { color: hasDue ? '#B45309' : '#15803D' },
                            ]}
                          >
                            {formatINR(item.totalBalanceDue)}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              hasDue ? styles.statusPillDue : styles.statusPillPaid,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                { color: hasDue ? '#B45309' : '#15803D' },
                              ]}
                            >
                              {hasDue ? t.khataDueBadge : t.khataSettledBadge}
                            </Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={17} color={MUTED} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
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
    maxWidth: 640,
    maxHeight: '92%',
    height: '92%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
  },
  headerBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: INK,
  },
  headerSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 11,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 19,
  },
  summaryStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryPrimaryBox: {
    flex: 1.4,
    backgroundColor: GREEN,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  summarySecondaryBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 6,
  },
  summaryIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryPrimaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E8F5E9',
    flex: 1,
  },
  summaryPrimaryValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  summarySecondaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
    flex: 1,
  },
  summarySecondaryValue: {
    fontSize: 22,
    fontWeight: '900',
    color: INK,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: INK,
    paddingVertical: 8,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  filterChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  filterChipDueActive: {
    backgroundColor: '#B45309',
    borderColor: '#B45309',
  },
  filterChipBagsActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  customerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  customerMeta: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
  bagsPill: {
    marginTop: 5,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  bagsPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  customerDueVal: {
    fontSize: 15,
    fontWeight: '900',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
  statusPillPaid: {
    backgroundColor: '#DCFCE7',
  },
  statusPillDue: {
    backgroundColor: '#FEF3C7',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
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
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  detailHeroCard: {
    flex: 1,
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
  },
  detailDueCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  detailSettledCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  detailBagsCard: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  metricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
    flex: 1,
  },
  detailHeroValue: {
    fontSize: 21,
    fontWeight: '900',
    marginTop: 6,
  },
  metricSub: {
    fontSize: 11,
    color: MUTED,
    marginTop: 3,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 10,
  },
  drawerToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  drawerIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerToggleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  lumpSumDrawerBody: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF3EE',
    gap: 10,
  },
  drawerSubHint: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
  },
  amountLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  fullDuePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: LIGHT_GREEN,
  },
  fullDuePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 11,
    paddingLeft: 10,
    paddingRight: 4,
    minHeight: 44,
  },
  rupeePrefix: {
    fontSize: 15,
    fontWeight: '800',
    color: GREEN,
    marginRight: 5,
  },
  amountInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: INK,
    paddingVertical: 7,
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  methodLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  methodChips: {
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
  methodChipTextActive: {
    color: '#FFFFFF',
  },
  applyPaymentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 12,
  },
  applyPaymentBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FBF9',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 40,
  },
  phoneInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
    paddingVertical: 6,
  },
  actionBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  whatsappBtn: {
    flex: 1,
    minWidth: 155,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  actionBtnWhiteText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  pdfBtn: {
    flex: 1,
    minWidth: 155,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  pdfBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: GREEN,
    flexShrink: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  billRowCard: {
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 12,
    padding: 11,
    gap: 5,
  },
  billRowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  billCodeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  billCodeText: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  tinyMetaPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  tinyMetaText: {
    fontSize: 10,
    fontWeight: '800',
    color: MUTED,
  },
  billDateText: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
  },
  billTotalText: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  billBalText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  billItemsText: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
  },
  billBagsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#E5EFE7',
  },
  billBagsText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  customerPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  walletMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  walletMiniPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  walletCard: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#5EEAD4',
    borderRadius: 16,
    padding: 13,
    gap: 8,
  },
  walletHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  walletIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#115E59',
  },
  walletCardSub: {
    fontSize: 11,
    color: '#0F766E',
    marginTop: 1,
  },
  walletCreditPill: {
    backgroundColor: '#CCFBF1',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  walletCreditPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F766E',
  },
  walletBalanceBig: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F766E',
  },
  walletTxnList: {
    borderTopWidth: 1,
    borderTopColor: '#99F6E4',
    paddingTop: 8,
    gap: 6,
  },
  walletTxnHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#115E59',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  walletTxnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  walletTxnLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  walletTxnDate: {
    fontSize: 10,
    color: MUTED,
    marginTop: 1,
  },
  walletTxnAmt: {
    fontSize: 13,
    fontWeight: '900',
  },
});
