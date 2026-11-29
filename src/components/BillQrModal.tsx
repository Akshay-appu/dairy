import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import type { CustomerBill } from '../db/customerBillsRepo';
import type { FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { buildCustomerBillQrUrl, buildUpiPaymentUri } from '../utils/billing';
import { formatINR, formatShortDate } from '../utils/format';

type QrTab = 'pay' | 'pdf';
type PaySource = 'upi' | 'scanner1' | 'scanner2' | 'scanner3';

export function BillQrModal({
  visible,
  bill,
  farmProfile,
  workspaceName,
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
  t: Copy;
  language: Language;
  busy?: boolean;
  onPaymentDone: (bill: CustomerBill) => void | Promise<void>;
  onCancelBill: (bill: CustomerBill) => void | Promise<void>;
}) {
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const upiId = farmProfile?.upiId?.trim() || '';
  const shopName =
    farmProfile?.farmName?.trim() ||
    farmProfile?.farmerName?.trim() ||
    workspaceName?.trim() ||
    'BS Diary';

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
  const [lastBillId, setLastBillId] = useState<number | null>(null);

  const currentBillId = bill?.id ?? null;
  if (visible && currentBillId !== lastBillId) {
    setLastBillId(currentBillId);
    setActiveTab('pay');
    setPaySource(defaultPaySource);
  }

  const upiUri = useMemo(() => {
    if (!bill || !upiId) return '';
    return buildUpiPaymentUri({
      upiId,
      payeeName: shopName,
      amount: bill.totalAmount,
      note: bill.billCode,
    });
  }, [bill, shopName, upiId]);

  const billQrUrl = useMemo(() => {
    if (!bill) return '';
    return buildCustomerBillQrUrl({
      billCode: bill.billCode,
      shopName,
      customerName: bill.customerName ?? undefined,
      date: bill.createdAt,
      totalAmount: bill.totalAmount,
      upiId: upiId || undefined,
      items: bill.items,
    });
  }, [bill, shopName, upiId]);

  if (!bill) return null;

  const activeScanner = scannerSlots.find(s => s.key === paySource);
  const formattedTotal = formatINR(bill.totalAmount);
  const payTabLabel = t.billQrTabPayUpi.replace('{amount}', formattedTotal);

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
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.billCodeRow}>
                <Ionicons name="receipt-outline" size={14} color={GREEN} />
                <Text style={styles.billCodeText}>
                  {t.billNumberLabel}: {bill.billCode}
                </Text>
              </View>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t.billQrModalTitle}
              </Text>
              {!!bill.customerName && (
                <Text style={styles.customerSub} numberOfLines={1}>
                  {bill.customerName} · {formatShortDate(bill.createdAt, locale)}
                </Text>
              )}
            </View>
            <View style={styles.totalBadge}>
              <Text style={styles.totalBadgeLabel}>{t.billTotalPriceLabel}</Text>
              <Text style={styles.totalBadgeAmount}>{formattedTotal}</Text>
            </View>
          </View>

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
                {/* Switcher between Dynamic UPI QR and Owner's 3 Static Scanners */}
                {(upiId || scannerSlots.length > 0) && (
                  <View style={styles.switcherRow}>
                    {!!upiId && (
                      <TouchableOpacity
                        onPress={() => setPaySource('upi')}
                        style={[
                          styles.switcherChip,
                          paySource === 'upi' && styles.switcherChipActive,
                        ]}
                      >
                        <Ionicons
                          name="flash-outline"
                          size={13}
                          color={paySource === 'upi' ? '#FFFFFF' : GREEN}
                        />
                        <Text
                          style={[
                            styles.switcherChipText,
                            paySource === 'upi' && styles.switcherChipTextActive,
                          ]}
                        >
                          {t.billQrDynamicUpiOption}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {scannerSlots.map(slot => {
                      const active = paySource === slot.key;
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
                )}

                {paySource === 'upi' && upiUri ? (
                  <View style={styles.qrFrame}>
                    <QRCode
                      value={upiUri}
                      size={216}
                      backgroundColor="#FFFFFF"
                      color="#111827"
                      ecl="M"
                    />
                    <View style={styles.upiPill}>
                      <Ionicons name="at-outline" size={14} color={GREEN} />
                      <Text style={styles.upiPillText}>{upiId}</Text>
                    </View>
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
                  </View>
                ) : (
                  <View style={styles.emptySetupBox}>
                    <Ionicons name="alert-circle-outline" size={30} color="#B45309" />
                    <Text style={styles.emptySetupText}>{t.billQrUpiNotConfigured}</Text>
                  </View>
                )}

                <Text style={styles.hintText}>{t.billQrScanToPayHint}</Text>
              </>
            ) : (
              <>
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

                <Text style={styles.hintText}>{t.billQrPdfHint}</Text>

                {/* Compact Itemized Bill Summary */}
                <View style={styles.itemsPreviewBox}>
                  {bill.items.map((item, idx) => (
                    <View key={`${item.name}-${idx}`} style={styles.previewItemRow}>
                      <Text style={styles.previewItemName} numberOfLines={1}>
                        {idx + 1}. {item.name}
                      </Text>
                      <Text style={styles.previewItemPrice}>{formatINR(item.price)}</Text>
                    </View>
                  ))}
                  <View style={styles.previewTotalRow}>
                    <Text style={styles.previewTotalLabel}>{t.billTotalPriceLabel}</Text>
                    <Text style={styles.previewTotalValue}>{formattedTotal}</Text>
                  </View>
                </View>
              </>
            )}
          </ScrollView>

          {/* Persistent Lock Hint + Explicit Close/Cancel Actions */}
          <View style={styles.footer}>
            <View style={styles.lockHintRow}>
              <Ionicons name="lock-closed-outline" size={13} color={MUTED} />
              <Text style={styles.lockHintText}>{t.billQrKeepOpenHint}</Text>
            </View>

            <TouchableOpacity
              onPress={() => void onPaymentDone(bill)}
              disabled={busy}
              style={[styles.doneBtn, busy && { opacity: 0.7 }]}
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

            <TouchableOpacity
              onPress={() => void onCancelBill(bill)}
              disabled={busy}
              style={[styles.cancelBillBtn, busy && { opacity: 0.6 }]}
            >
              <Ionicons name="close-circle-outline" size={17} color={DANGER} />
              <Text style={styles.cancelBillBtnText}>{t.billCancelBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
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
    gap: 4,
  },
  billCodeText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: INK,
    marginTop: 2,
  },
  customerSub: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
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
  previewItemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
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
});
