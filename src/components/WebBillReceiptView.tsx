import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { copy, languages, type Copy, type Language } from '../i18n/copy';
import { buildCustomerBillHtml, printHtmlOnWeb } from '../services/billPdf';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  decodeBillReceiptPayload,
  formatReturnDeadlineDisplay,
  type SharedCustomerBillPayload,
} from '../utils/billing';
import { languageToVaaniLang } from '../i18n/LanguageContext';
import { getUpiUiStrings } from '../services/upiService';

import { formatINR } from '../utils/format';

function formatReceiptDateTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getContainerDisplayName(bill: SharedCustomerBillPayload, t: Copy): string {
  const qty = bill.containerQty ?? 0;
  if (bill.containerType === 'crate') {
    return qty === 1 ? t.billContainerCrate : t.billContainerCrates;
  }
  return qty === 1 ? t.billContainerGunnyBag : t.billContainerGunnyBags;
}

function triggerCleanReceiptPrint(
  bill: SharedCustomerBillPayload,
  locale: string,
  t: Copy,
  language: Language
): void {
  const html = buildCustomerBillHtml(bill, locale, t, language);
  printHtmlOnWeb(html);
}

export function WebBillReceiptView({
  encodedBill,
  onOpenApp,
}: {
  encodedBill: string;
  onOpenApp: () => void;
}) {
  const [language, setLanguage] = useState<Language>('en');
  const t = copy[language];
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const bill = decodeBillReceiptPayload(encodedBill);
  const autoPrintedRef = useRef(false);

  useEffect(() => {
    if (!bill || autoPrintedRef.current || Platform.OS !== 'web') return;
    autoPrintedRef.current = true;
    const timer = setTimeout(() => {
      triggerCleanReceiptPrint(bill, locale, t, language);
    }, 550);
    return () => clearTimeout(timer);
  }, [bill, language, locale, t]);

  const hasDiscount = Boolean(bill && (bill.discountAmount ?? 0) > 0);
  const hasDeposit = Boolean(
    bill && (bill.containerQty ?? 0) > 0 && (bill.containerDepositTotal ?? 0) > 0
  );
  const hasPartialOrUdhaar = Boolean(
    bill &&
      (bill.paymentMode === 'partial' ||
        bill.paymentMode === 'udhaar' ||
        (bill.balanceDue ?? 0) > 0)
  );
  const depositContainerName = bill ? getContainerDisplayName(bill, t) : '';

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Language Switcher */}
        <View style={styles.langRow}>
          {(['en', 'kn', 'te', 'ta', 'ml', 'hi'] as Language[]).map(lang => (
            <TouchableOpacity
              key={lang}
              onPress={() => setLanguage(lang)}
              style={[styles.langChip, language === lang && styles.langChipActive]}
            >
              <Text
                style={[styles.langChipText, language === lang && styles.langChipTextActive]}
              >
                {languages[lang]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {!bill ? (
          <View style={styles.card}>
            <View style={styles.invalidBox}>
              <Ionicons name="alert-circle-outline" size={34} color="#B45309" />
              <Text style={styles.invalidText}>{t.webReceiptInvalidMsg}</Text>
              <TouchableOpacity onPress={onOpenApp} style={styles.primaryBtn}>
                <Ionicons name="leaf-outline" size={17} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t.webReceiptOpenAppBtn}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            {/* Prominent Shop Name & Owner Name Brand Header (Above Customer Name) */}
            <View style={styles.brandHeader}>
              <View style={styles.brandBadge}>
                <Ionicons name="storefront-outline" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.brandTitle}>{bill.shopName}</Text>
                {(bill.ownerName || bill.shopPhone) && (
                  <Text style={styles.brandOwnerLine}>
                    {[
                      bill.ownerName ? `${t.billOwnerLabel}: ${bill.ownerName}` : '',
                      bill.shopPhone ? `${t.billPhoneLabel}: ${bill.shopPhone}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                )}
                <Text style={styles.brandSub}>
                  {t.webReceiptTitle} · {t.billNumberLabel}: {bill.billCode}
                </Text>
              </View>
            </View>

            {/* Customer & Bill Metadata (Below Shop / Owner Header) */}
            <View style={styles.metaSection}>
              {!!bill.customerName && (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>{t.webReceiptCustomerLabel}</Text>
                  <Text style={styles.metaValue}>{bill.customerName}</Text>
                </View>
              )}
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>{t.webReceiptDateLabel}</Text>
                <Text style={styles.metaValue}>{formatReceiptDateTime(bill.date, locale)}</Text>
              </View>
              {!!bill.upiId && (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>UPI</Text>
                  <Text style={styles.metaValue}>{bill.upiId}</Text>
                </View>
              )}
            </View>

            {/* Itemized Table */}
            <View style={styles.tableWrap}>
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeadText, { flex: 1 }]}>{t.webReceiptItemCol}</Text>
                <Text style={[styles.tableHeadText, { width: 44, textAlign: 'center' }]}>
                  {t.webReceiptQtyCol}
                </Text>
                <Text style={[styles.tableHeadText, { width: 96, textAlign: 'right' }]}>
                  {t.webReceiptPriceCol}
                </Text>
              </View>

              {bill.items.map((item, idx) => (
                <View key={`${item.name}-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.tableCellText, { flex: 1 }]}>
                    {idx + 1}. {item.name}
                  </Text>
                  <Text style={[styles.tableCellText, { width: 44, textAlign: 'center' }]}>
                    {item.qty}
                  </Text>
                  <Text
                    style={[
                      styles.tableCellText,
                      { width: 96, textAlign: 'right', fontWeight: '700' },
                    ]}
                  >
                    {formatINR(item.price)}
                  </Text>
                </View>
              ))}

              {/* Struck-through Subtotal & Clearance Savings */}
              {hasDiscount && (
                <View style={styles.discountSummaryWrap}>
                  <View style={styles.summaryLine}>
                    <Text style={styles.summaryMutedLabel}>{t.billSubtotalLabel}</Text>
                    <Text style={styles.strikeText}>
                      {formatINR(bill.subtotalAmount ?? bill.totalAmount)}
                    </Text>
                  </View>
                  <View style={styles.summaryLine}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name="pricetag-outline" size={14} color="#15803D" />
                      <Text style={styles.savingsLabel}>{t.billClearanceSavingsLabel}</Text>
                    </View>
                    <Text style={styles.savingsValue}>
                      -{formatINR(bill.discountAmount ?? 0)}
                    </Text>
                  </View>
                </View>
              )}

              {/* Highlighted Refundable Deposit Token Box */}
              {hasDeposit && (
                <View style={styles.depositTokenBox}>
                  <View style={styles.depositTokenHeader}>
                    <Ionicons name="cube-outline" size={16} color="#1D4ED8" />
                    <Text style={styles.depositTokenTitle}>{t.billDepositTokenTitle}</Text>
                  </View>
                  <Text style={styles.depositTokenMath}>
                    {bill.containerQty} {depositContainerName} ×{' '}
                    {formatINR(bill.containerDepositPerUnit ?? 0)} ={' '}
                    {formatINR(bill.containerDepositTotal ?? 0)}
                  </Text>
                  {!!bill.containerReturnBy && (
                    <View style={styles.depositTokenMetaRow}>
                      <Ionicons name="time-outline" size={13} color="#1D4ED8" />
                      <Text style={styles.depositTokenMetaText}>
                        {t.billDepositReturnByShort}:{' '}
                        {formatReturnDeadlineDisplay(bill.containerReturnBy, locale)}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.depositTokenRefundLine}>
                    {t.billDepositTokenRefundLine.replace(
                      '{amount}',
                      formatINR(bill.containerDepositTotal ?? 0)
                    )}
                  </Text>
                </View>
              )}

              {/* Grand Total */}
              <View style={styles.grandTotalRow}>
                <Text style={styles.grandTotalLabel}>{t.webReceiptGrandTotal}</Text>
                <Text style={styles.grandTotalValue}>{formatINR(bill.totalAmount)}</Text>
              </View>

              {/* Split Cash + UPI Breakdown */}
              {bill.paymentMethod === 'split' && (bill.cashPaidAmount ?? 0) > 0 && (() => {
                const upiUi = getUpiUiStrings(languageToVaaniLang(language));
                const splitCash = Math.max(0, bill.cashPaidAmount ?? 0);
                const splitUpi = Math.max(
                  0,
                  bill.upiPaidAmount != null
                    ? bill.upiPaidAmount
                    : Number((bill.totalAmount - splitCash).toFixed(2))
                );
                return (
                  <View style={styles.splitSummaryBox}>
                    <View style={styles.paymentSummaryHeader}>
                      <Ionicons name="swap-horizontal-outline" size={15} color="#1D4ED8" />
                      <Text style={styles.splitSummaryTitle}>{upiUi.splitReceiptHeading}</Text>
                    </View>
                    <View style={styles.paymentSummarySplit}>
                      <View style={styles.paymentSummaryCol}>
                        <Text style={styles.paymentColLabel}>{upiUi.splitCashPaidLabel}</Text>
                        <Text style={[styles.paymentColVal, { color: '#15803D' }]}>
                          {formatINR(splitCash)}
                        </Text>
                      </View>
                      <View style={styles.paymentSummaryDivider} />
                      <View style={[styles.paymentSummaryCol, { alignItems: 'flex-end' }]}>
                        <Text style={styles.paymentColLabel}>{upiUi.splitUpiShortLabel}</Text>
                        <Text style={[styles.paymentColVal, { color: '#1D4ED8' }]}>
                          {formatINR(splitUpi)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })()}

              {/* Payment Summary Box for Partial / Udhaar */}
              {hasPartialOrUdhaar && (
                <View style={styles.paymentSummaryBox}>
                  <View style={styles.paymentSummaryHeader}>
                    <Ionicons name="wallet-outline" size={15} color="#92400E" />
                    <Text style={styles.paymentSummaryTitle}>{t.billPaymentSummaryTitle}</Text>
                  </View>
                  <View style={styles.paymentSummarySplit}>
                    <View style={styles.paymentSummaryCol}>
                      <Text style={styles.paymentColLabel}>{t.billPaidShort}</Text>
                      <Text style={[styles.paymentColVal, { color: '#15803D' }]}>
                        {formatINR(bill.paidAmount ?? 0)}
                      </Text>
                    </View>
                    <View style={styles.paymentSummaryDivider} />
                    <View style={[styles.paymentSummaryCol, { alignItems: 'flex-end' }]}>
                      <Text style={styles.paymentColLabel}>{t.billDueShort}</Text>
                      <Text style={[styles.paymentColVal, { color: '#B45309' }]}>
                        {formatINR(bill.balanceDue ?? 0)}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* 1-Tap Download PDF & Open App Actions */}
            <View style={styles.actionsSection}>
              <TouchableOpacity
                onPress={() => triggerCleanReceiptPrint(bill, locale, t, language)}
                style={styles.primaryBtn}
              >
                <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t.webReceiptDownloadPdfBtn}</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={onOpenApp} style={styles.secondaryBtn}>
                <Ionicons name="leaf-outline" size={17} color={GREEN} />
                <Text style={styles.secondaryBtnText}>{t.webReceiptOpenAppBtn}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.footerBar}>
              <Text style={styles.footerText}>{t.webReceiptPoweredBy}</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#EEF5EF',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 12,
  },
  langRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE0CF',
  },
  langChipActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  langChipTextActive: {
    color: '#FFFFFF',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    shadowColor: '#0F2B15',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: GREEN,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  brandBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  brandOwnerLine: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E8F5E9',
    marginTop: 2,
  },
  brandSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#C8E6C9',
    marginTop: 3,
  },
  metaSection: {
    backgroundColor: '#F4FAF5',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#DCECE0',
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: INK,
    flexShrink: 1,
    textAlign: 'right',
  },
  tableWrap: {
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: '#CBE0CF',
  },
  tableHeadText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF4EE',
  },
  tableCellText: {
    fontSize: 13,
    color: INK,
  },
  discountSummaryWrap: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    gap: 4,
  },
  summaryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryMutedLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
  },
  strikeText: {
    fontSize: 13,
    color: MUTED,
    textDecorationLine: 'line-through',
  },
  savingsLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  savingsValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
  },
  depositTokenBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    gap: 4,
  },
  depositTokenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  depositTokenTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
    textTransform: 'uppercase',
  },
  depositTokenMath: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  depositTokenMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  depositTokenMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E40AF',
  },
  depositTokenRefundLine: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
    marginTop: 2,
  },
  grandTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: GREEN,
  },
  grandTotalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: GREEN,
  },
  grandTotalValue: {
    fontSize: 21,
    fontWeight: '800',
    color: GREEN,
  },
  paymentSummaryBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    gap: 8,
  },
  paymentSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  paymentSummaryTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
    textTransform: 'uppercase',
  },
  paymentSummarySplit: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentSummaryCol: {
    flex: 1,
  },
  paymentSummaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#FDE68A',
    marginHorizontal: 10,
  },
  paymentColLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  paymentColVal: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  actionsSection: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    color: GREEN,
    fontSize: 14,
    fontWeight: '700',
  },
  footerBar: {
    backgroundColor: '#F8FBF8',
    borderTopWidth: 1,
    borderTopColor: '#E5EFE7',
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 11,
    fontWeight: '600',
    color: MUTED,
  },
  invalidBox: {
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  invalidText: {
    fontSize: 14,
    color: INK,
    textAlign: 'center',
    fontWeight: '600',
  },
  splitSummaryBox: {
    marginTop: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  splitSummaryTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
    textTransform: 'uppercase',
  },
});
