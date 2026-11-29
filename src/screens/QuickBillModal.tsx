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
import { FormField, VoiceMicButton } from '../components/FormField';
import {
  createCustomerBill,
  listCustomerBills,
  updateCustomerBillStatus,
  type CustomerBill,
} from '../db/customerBillsRepo';
import type { FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { quickVegetableNames } from '../i18n/vocab';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { extractSpokenPrice, sanitizeTypedPrice } from '../utils/billing';
import { formatINR, formatShortDate, parseAmount } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

type BillRowDraft = {
  key: string;
  name: string;
  priceText: string;
};

function makeEmptyRow(name: string = ''): BillRowDraft {
  return {
    key: uuidv4(),
    name,
    priceText: '',
  };
}

export function QuickBillModal({
  visible,
  isMobile,
  db,
  workspaceId,
  workspaceName,
  farmProfile,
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

  const [customerName, setCustomerName] = useState('');
  const [rows, setRows] = useState<BillRowDraft[]>(() => [makeEmptyRow()]);
  const [validationError, setValidationError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [savingBill, setSavingBill] = useState(false);
  const [updatingBillStatus, setUpdatingBillStatus] = useState(false);
  const [activeBill, setActiveBill] = useState<CustomerBill | null>(null);
  const [recentBills, setRecentBills] = useState<CustomerBill[]>([]);
  const [rowVoiceStatus, setRowVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const loadRecentBills = useCallback(async () => {
    if (!db) return;
    try {
      const list = await listCustomerBills(db, workspaceId, 8);
      setRecentBills(list);
    } catch (err) {
      console.warn('Failed to load recent customer bills:', err);
    }
  }, [db, workspaceId]);

  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    (async () => {
      try {
        const list = await listCustomerBills(db, workspaceId, 8);
        if (alive) {
          setRecentBills(list);
        }
      } catch (err) {
        console.warn('Failed to load recent customer bills:', err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId]);

  const totalAmount = useMemo(() => {
    const sum = rows.reduce((acc, row) => {
      const parsed = parseAmount(row.priceText);
      return acc + (parsed ?? 0);
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [rows]);

  const updateRow = (key: string, patch: Partial<BillRowDraft>) => {
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)));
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

    const items = filledRows.map((r, idx) => ({
      name: r.name.trim() || `${t.billItemsHeading} #${idx + 1}`,
      qty: 1,
      price: parseAmount(r.priceText) ?? 0,
    }));

    const computedTotal = Math.round(items.reduce((acc, it) => acc + it.price, 0) * 100) / 100;
    if (computedTotal <= 0) {
      setValidationError(t.billInvalidPriceError);
      return;
    }

    Keyboard.dismiss();

    if (!db) {
      const fallbackBill: CustomerBill = {
        id: Date.now(),
        workspaceId,
        billCode: `BILL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
        customerName: customerName.trim() || null,
        itemsJson: JSON.stringify(items),
        items,
        totalAmount: computedTotal,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setActiveBill(fallbackBill);
      return;
    }

    setSavingBill(true);
    try {
      const saved = await createCustomerBill(
        db,
        {
          customerName: customerName.trim() || null,
          items,
          totalAmount: computedTotal,
          status: 'pending',
        },
        workspaceId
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
      if (db && bill.status !== 'paid') {
        await updateCustomerBillStatus(db, bill.id, 'paid', workspaceId);
      }
      setActiveBill(null);
      setCustomerName('');
      setRows([makeEmptyRow()]);
      setValidationError('');
      setToastMessage(t.billPaidSuccessToast);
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

  const handleCloseModal = () => {
    if (activeBill) return;
    Keyboard.dismiss();
    onClose();
  };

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

            {/* Optional Customer Name */}
            <View style={styles.card}>
              <FormField
                label={t.customerNameOptionalLabel}
                value={customerName}
                onChangeText={setCustomerName}
                placeholder={t.customerNamePlaceholder}
                language={language}
                maxLength={80}
              />
            </View>

            {/* Dynamic Items List */}
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="basket-outline" size={16} color={GREEN} />
                  <Text style={styles.sectionHeading}>
                    {t.billItemsHeading} ({rows.length})
                  </Text>
                </View>
                <Text style={styles.sectionTotal}>{formatINR(totalAmount)}</Text>
              </View>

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
                {rows.map((row, idx) => (
                  <View key={row.key} style={styles.itemRowCard}>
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
                ))}
              </View>

              {!!validationError && (
                <Text style={[shared.fieldError, { marginTop: 8 }]}>{validationError}</Text>
              )}

              <TouchableOpacity onPress={handleAddRow} style={styles.addItemBtn}>
                <Ionicons name="add-circle-outline" size={18} color={GREEN} />
                <Text style={styles.addItemBtnText}>{t.addBillItemBtn}</Text>
              </TouchableOpacity>
            </View>

            {/* Recent Customer Bills History */}
            {recentBills.length > 0 && (
              <View style={styles.card}>
                <View style={styles.sectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="time-outline" size={16} color={GREEN} />
                    <Text style={styles.sectionHeading}>{t.recentBillsHeading}</Text>
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  {recentBills.map(bill => {
                    const statusStyle =
                      bill.status === 'paid'
                        ? { bg: '#DCFCE7', text: '#15803D', label: t.billStatusPaid }
                        : bill.status === 'cancelled'
                          ? { bg: '#FEE2E2', text: '#B91C1C', label: t.billStatusCancelled }
                          : { bg: '#FEF3C7', text: '#B45309', label: t.billStatusPending };
                    return (
                      <TouchableOpacity
                        key={bill.id}
                        onPress={() => setActiveBill(bill)}
                        style={styles.recentBillRow}
                        activeOpacity={0.75}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.recentBillCode}>{bill.billCode}</Text>
                            <View style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}>
                              <Text style={[styles.statusPillText, { color: statusStyle.text }]}>
                                {statusStyle.label}
                              </Text>
                            </View>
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
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Sticky Live Total & Show Payment / Bill QR Bar */}
          <View
            style={[
              styles.stickyFooter,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}
          >
            <View style={styles.totalBarRow}>
              <Text style={styles.totalBarLabel}>{t.billTotalPriceLabel}</Text>
              <Text style={styles.totalBarValue}>{formatINR(totalAmount)}</Text>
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
        t={t}
        language={language}
        busy={updatingBillStatus}
        onPaymentDone={handlePaymentDone}
        onCancelBill={handleCancelBill}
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
    maxWidth: 640,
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
    flex: 1.45,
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
    minWidth: 100,
    maxWidth: 132,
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
  recentBillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F9FCF9',
    borderWidth: 1,
    borderColor: '#E2EDE4',
    borderRadius: 11,
    padding: 10,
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
  stickyFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D3E6D6',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  totalBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalBarLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: MUTED,
  },
  totalBarValue: {
    fontSize: 22,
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
});
