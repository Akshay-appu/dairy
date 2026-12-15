import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
  getDailyGallaSummary,
  shiftDateYmd,
  type DailyGallaSummary,
} from '../db/customerBillsRepo';
import type { FarmProfile } from '../db/schema';
import { auth } from '../firebase/config';
import { useActiveLanguage } from '../i18n/LanguageContext';
import type { Copy, Language } from '../i18n/copy';
import { shareDailyGallaPdf } from '../services/billPdf';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { resolveShopIdentity } from '../utils/billing';
import { formatINR, formatLongDate, todayDateString } from '../utils/format';
import { stopAllVoiceActivity } from '../vaani/voiceService';
import { getWholesaleBridgeStrings } from '../vaani/wholesaleBridgeI18n';
import { PortableHorizontalBar } from './PortableHorizontalBar';
import {
  WholesaleRateBridgePanel,
  type WholesaleBridgeMode,
} from './WholesaleRateBridgePanel';

function emptySummary(dateYmd: string): DailyGallaSummary {
  return {
    dateYmd,
    billsCount: 0,
    retailBillsCount: 0,
    wholesaleBillsCount: 0,
    grossProduceSales: 0,
    discountsGiven: 0,
    netProduceSales: 0,
    cashCollected: 0,
    upiCollected: 0,
    cashBillsCount: 0,
    upiBillsCount: 0,
    newUdhaarGiven: 0,
    udhaarBillsCount: 0,
    depositsHeld: 0,
    cashDepositsHeld: 0,
    depositsRefunded: 0,
    containersOut: 0,
    containersReturned: 0,
    expectedCashInDrawer: 0,
    trackedRevenue: 0,
    trackedCostOfGoods: 0,
    estimatedNetProfit: 0,
    averageMarginPct: 0,
    trackedItemsCount: 0,
    topProfitableItemName: null,
    topProfitableItemProfit: 0,
    topProfitableItemMarginPct: 0,
  };
}

export type GallaSectionTab = 'galla' | 'wholesale_bridge';

export function GallaSummaryModal({
  visible,
  isMobile,
  db,
  ownerId = null,
  workspaceId,
  workspaceName,
  farmProfile,
  t,
  language,
  initialSection = 'galla',
  initialBridgeRole = 'wholesaler',
  authenticatedAccountEmail = null,
  authenticatedAccountUid = null,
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
  t: Copy;
  language: Language;
  initialSection?: GallaSectionTab;
  initialBridgeRole?: WholesaleBridgeMode;
  authenticatedAccountEmail?: string | null;
  authenticatedAccountUid?: string | null;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { vaaniLang } = useActiveLanguage();
  const bridgeStrings = getWholesaleBridgeStrings(vaaniLang);
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const todayYmd = todayDateString();
  const yesterdayYmd = useMemo(() => shiftDateYmd(todayYmd, -1), [todayYmd]);

  const [activeSection, setActiveSection] = useState<GallaSectionTab>(initialSection);
  const [prevOpenSig, setPrevOpenSig] = useState<string | null>(null);
  const openSig = visible ? `open::${initialSection}::${initialBridgeRole}` : null;
  if (openSig !== prevOpenSig) {
    setPrevOpenSig(openSig);
    if (visible) {
      setActiveSection(initialSection);
    }
  }

  const effectiveAccountEmail = authenticatedAccountEmail ?? auth?.currentUser?.email ?? null;
  const effectiveAccountUid = authenticatedAccountUid ?? auth?.currentUser?.uid ?? null;

  const [selectedDate, setSelectedDate] = useState(todayYmd);
  const [summary, setSummary] = useState<DailyGallaSummary>(() => emptySummary(todayYmd));
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const shopIdentity = useMemo(
    () => resolveShopIdentity(farmProfile, workspaceName),
    [farmProfile, workspaceName]
  );

  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    (async () => {
      try {
        const res = await getDailyGallaSummary(db, workspaceId, selectedDate);
        if (alive) {
          setSummary(res);
          setLoading(false);
        }
      } catch (err) {
        if (alive) {
          setLoading(false);
          onError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, db, workspaceId, selectedDate, onError]);

  const handleClose = () => {
    stopAllVoiceActivity('wholesale_rate_bridge');
    setToastMsg('');
    setLoading(false);
    setSelectedDate(todayDateString());
    setActiveSection('galla');
    onClose();
  };

  const handleSelectSection = (nextSection: GallaSectionTab) => {
    if (nextSection !== 'wholesale_bridge') {
      stopAllVoiceActivity('wholesale_rate_bridge');
    }
    setActiveSection(nextSection);
  };

  const handleSelectDate = (nextYmd: string) => {
    setToastMsg('');
    if (db) setLoading(true);
    else setSummary(emptySummary(nextYmd));
    setSelectedDate(nextYmd);
  };

  const isToday = selectedDate === todayYmd;
  const isYesterday = selectedDate === yesterdayYmd;
  const formattedDate = useMemo(
    () => formatLongDate(`${selectedDate}T12:00:00`, locale),
    [selectedDate, locale]
  );

  const handleExportPdf = async () => {
    setToastMsg('');
    setExportingPdf(true);
    try {
      await shareDailyGallaPdf({
        summary,
        shopIdentity,
        dateFormatted: formattedDate,
        t,
        language,
      });
      setToastMsg(t.gallaPdfReadyToast);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingPdf(false);
    }
  };

  const containersLine = t.gallaContainersLine
    .replace('{out}', String(summary.containersOut))
    .replace('{returned}', String(summary.containersReturned));

  return (
    <Modal
      visible={visible}
      animationType={isMobile ? 'slide' : 'fade'}
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={[shared.modalBackdrop, !isMobile && shared.modalBackdropCentered]}>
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.headerBadge}>
                  <Ionicons name="cash-outline" size={16} color={GREEN} />
                </View>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {t.gallaTitle}
                </Text>
              </View>
              <Text style={styles.headerSubtitle} numberOfLines={2}>
                {t.gallaSubtitle}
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

          {/* Segmented Section Tabs: Today's Galla | B2B Wholesale Rates */}
          <View style={styles.sectionTabBar}>
            <PortableHorizontalBar wrapOnDesktop contentContainerStyle={styles.sectionTabRow}>
              <TouchableOpacity
                onPress={() => handleSelectSection('galla')}
                style={[
                  styles.sectionTabPill,
                  activeSection === 'galla' && styles.sectionTabPillActive,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeSection === 'galla' }}
              >
                <Ionicons
                  name="cash-outline"
                  size={14}
                  color={activeSection === 'galla' ? '#FFFFFF' : GREEN}
                />
                <Text
                  style={[
                    styles.sectionTabText,
                    activeSection === 'galla' && styles.sectionTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {bridgeStrings.gallaTabSummary}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleSelectSection('wholesale_bridge')}
                style={[
                  styles.sectionTabPill,
                  activeSection === 'wholesale_bridge' && styles.sectionTabPillB2bActive,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeSection === 'wholesale_bridge' }}
              >
                <Ionicons
                  name="swap-horizontal-outline"
                  size={14}
                  color={activeSection === 'wholesale_bridge' ? '#FFFFFF' : '#1D4ED8'}
                />
                <Text
                  style={[
                    styles.sectionTabText,
                    { color: '#1D4ED8' },
                    activeSection === 'wholesale_bridge' && styles.sectionTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {bridgeStrings.gallaTabB2bRates}
                </Text>
              </TouchableOpacity>
            </PortableHorizontalBar>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {activeSection === 'wholesale_bridge' ? (
              <WholesaleRateBridgePanel
                visible={visible && activeSection === 'wholesale_bridge'}
                isMobile={isMobile}
                db={db}
                ownerId={ownerId}
                workspaceId={workspaceId}
                workspaceName={workspaceName}
                farmProfile={farmProfile}
                initialMode={initialBridgeRole}
                authenticatedAccountEmail={effectiveAccountEmail}
                authenticatedAccountUid={effectiveAccountUid}
                onError={onError}
              />
            ) : (
              <>
            {/* Shop Identity Strip */}
            <View style={styles.shopStrip}>
              <Ionicons name="storefront-outline" size={16} color={GREEN} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.shopName} numberOfLines={1}>
                  {shopIdentity.shopName}
                </Text>
                {!!shopIdentity.ownerName && (
                  <Text style={styles.shopOwner} numberOfLines={1}>
                    {t.billOwnerLabel}: {shopIdentity.ownerName}
                  </Text>
                )}
              </View>
              <View style={styles.billsCountBadge}>
                <Text style={styles.billsCountBadgeText}>
                  {t.gallaBillsCountLine.replace('{count}', String(summary.billsCount))}
                </Text>
              </View>
            </View>

            {/* Date Switcher */}
            <View style={styles.dateBar}>
              <TouchableOpacity
                onPress={() => handleSelectDate(shiftDateYmd(selectedDate, -1))}
                style={styles.dateArrowBtn}
                accessibilityRole="button"
                accessibilityLabel={t.gallaPrevDay}
              >
                <Ionicons name="chevron-back" size={18} color={GREEN} />
              </TouchableOpacity>

              <View style={styles.dateCenter}>
                <Ionicons name="calendar-outline" size={15} color={GREEN} />
                <Text style={styles.dateText} numberOfLines={1}>
                  {formattedDate}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => {
                  if (!isToday) handleSelectDate(shiftDateYmd(selectedDate, 1));
                }}
                disabled={isToday}
                style={[styles.dateArrowBtn, isToday && { opacity: 0.35 }]}
                accessibilityRole="button"
                accessibilityLabel={t.gallaNextDay}
              >
                <Ionicons name="chevron-forward" size={18} color={GREEN} />
              </TouchableOpacity>
            </View>

            <View style={styles.quickDateRow}>
              <TouchableOpacity
                onPress={() => handleSelectDate(todayYmd)}
                style={[styles.quickDatePill, isToday && styles.quickDatePillActive]}
              >
                <Text style={[styles.quickDateText, isToday && styles.quickDateTextActive]}>
                  {t.gallaToday}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleSelectDate(yesterdayYmd)}
                style={[styles.quickDatePill, isYesterday && styles.quickDatePillActive]}
              >
                <Text style={[styles.quickDateText, isYesterday && styles.quickDateTextActive]}>
                  {t.gallaYesterday}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleSelectDate(shiftDateYmd(todayYmd, -2))}
                style={[
                  styles.quickDatePill,
                  selectedDate === shiftDateYmd(todayYmd, -2) && styles.quickDatePillActive,
                ]}
              >
                <Text
                  style={[
                    styles.quickDateText,
                    selectedDate === shiftDateYmd(todayYmd, -2) && styles.quickDateTextActive,
                  ]}
                >
                  {formatLongDate(`${shiftDateYmd(todayYmd, -2)}T12:00:00`, locale).split(',')[0]}
                </Text>
              </TouchableOpacity>
            </View>

            {!!toastMsg && (
              <View style={styles.toastBox}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.toastText}>{toastMsg}</Text>
              </View>
            )}

            {!db ? (
              <View style={styles.emptyCard}>
                <Ionicons name="alert-circle-outline" size={24} color={MUTED} />
                <Text style={styles.emptyText}>{t.gallaNoDb}</Text>
              </View>
            ) : loading ? (
              <View style={styles.emptyCard}>
                <ActivityIndicator size="small" color={GREEN} />
              </View>
            ) : (
              <>
                {/* Highlighted Primary Card: Expected Cash in Drawer */}
                <View style={styles.heroCard}>
                  <View style={styles.heroHeaderRow}>
                    <View style={styles.heroIconWrap}>
                      <Ionicons name="wallet-outline" size={20} color="#FFFFFF" />
                    </View>
                    <Text style={styles.heroLabel}>{t.gallaExpectedCash}</Text>
                  </View>
                  <Text style={styles.heroValue}>
                    {formatINR(summary.expectedCashInDrawer)}
                  </Text>
                  <Text style={styles.heroFormula}>{t.gallaExpectedCashFormula}</Text>
                </View>

                {summary.billsCount === 0 && (
                  <View style={styles.noBillsStrip}>
                    <Ionicons name="receipt-outline" size={16} color={MUTED} />
                    <Text style={styles.noBillsText}>{t.gallaNoBills}</Text>
                  </View>
                )}

                {/* Cash vs UPI Collected */}
                <View style={styles.twoColRow}>
                  <View style={[styles.metricCard, styles.cashCard]}>
                    <View style={styles.metricTop}>
                      <Ionicons name="cash-outline" size={16} color="#15803D" />
                      <Text style={styles.metricLabel} numberOfLines={2}>
                        {t.gallaCashCollected}
                      </Text>
                    </View>
                    <Text style={[styles.metricVal, { color: '#15803D' }]}>
                      {formatINR(summary.cashCollected)}
                    </Text>
                    <Text style={styles.metricSub}>
                      {t.gallaBillsCountLine.replace('{count}', String(summary.cashBillsCount))}
                    </Text>
                  </View>

                  <View style={[styles.metricCard, styles.upiCard]}>
                    <View style={styles.metricTop}>
                      <Ionicons name="qr-code-outline" size={16} color="#1D4ED8" />
                      <Text style={styles.metricLabel} numberOfLines={2}>
                        {t.gallaUpiCollected}
                      </Text>
                    </View>
                    <Text style={[styles.metricVal, { color: '#1D4ED8' }]}>
                      {formatINR(summary.upiCollected)}
                    </Text>
                    <Text style={styles.metricSub}>
                      {t.gallaBillsCountLine.replace('{count}', String(summary.upiBillsCount))}
                    </Text>
                  </View>
                </View>

                {/* Sales, Discounts & Udhaar */}
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons name="trending-up-outline" size={15} color={GREEN} />
                    <Text style={styles.cardTitle}>{t.gallaSalesSection}</Text>
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>{t.gallaTotalSales}</Text>
                    <Text style={styles.kvValue}>{formatINR(summary.grossProduceSales)}</Text>
                  </View>
                  <View style={styles.kvDivider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>{t.gallaDiscounts}</Text>
                    <Text style={[styles.kvValue, { color: '#15803D' }]}>
                      -{formatINR(summary.discountsGiven)}
                    </Text>
                  </View>
                  <View style={styles.kvDivider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>{t.gallaNetSales}</Text>
                    <Text style={styles.kvValue}>{formatINR(summary.netProduceSales)}</Text>
                  </View>
                  <View style={styles.kvDivider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>{t.gallaNewUdhaar}</Text>
                    <Text style={[styles.kvValue, { color: '#B45309' }]}>
                      {formatINR(summary.newUdhaarGiven)}
                    </Text>
                  </View>
                </View>

                {/* Owner Profit & Margin Summary */}
                <View style={styles.card}>
                  <View style={styles.profitHeaderRow}>
                    <View style={[styles.cardTitleRow, { marginBottom: 0 }]}>
                      <Ionicons name="analytics-outline" size={15} color={GREEN} />
                      <Text style={styles.cardTitle}>{t.gallaProfitSection}</Text>
                    </View>
                    <View style={styles.ownerLockPill}>
                      <Ionicons name="lock-closed-outline" size={11} color="#92400E" />
                      <Text style={styles.ownerLockPillText}>{t.gallaOwnerOnlyTag}</Text>
                    </View>
                  </View>

                  {summary.trackedItemsCount > 0 ? (
                    <>
                      <View style={styles.kvRow}>
                        <Text style={styles.kvLabel}>{t.gallaProfitRevenueLabel}</Text>
                        <Text style={styles.kvValue}>{formatINR(summary.netProduceSales)}</Text>
                      </View>
                      <View style={styles.kvDivider} />
                      <View style={styles.kvRow}>
                        <Text style={styles.kvLabel}>{t.gallaProfitCogsLabel}</Text>
                        <Text style={styles.kvValue}>
                          {formatINR(summary.trackedCostOfGoods)}
                        </Text>
                      </View>

                      <View style={[styles.twoColRow, { marginTop: 4 }]}>
                        <View
                          style={[
                            styles.profitMetricBox,
                            summary.estimatedNetProfit < 0 && styles.profitMetricBoxLoss,
                          ]}
                        >
                          <Text style={styles.depositBoxLabel}>
                            {t.gallaEstimatedNetProfit}
                          </Text>
                          <Text
                            style={[
                              styles.profitMetricVal,
                              summary.estimatedNetProfit < 0 && styles.profitMetricValLoss,
                            ]}
                          >
                            {formatINR(summary.estimatedNetProfit)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.profitMetricBox,
                            summary.averageMarginPct < 0 && styles.profitMetricBoxLoss,
                          ]}
                        >
                          <Text style={styles.depositBoxLabel}>{t.gallaAverageMargin}</Text>
                          <Text
                            style={[
                              styles.profitMetricVal,
                              summary.averageMarginPct < 0 && styles.profitMetricValLoss,
                            ]}
                          >
                            {summary.averageMarginPct.toFixed(1)}%
                          </Text>
                        </View>
                      </View>

                      {!!summary.topProfitableItemName && (
                        <View style={styles.topItemStrip}>
                          <View style={styles.topItemIcon}>
                            <Ionicons name="trophy-outline" size={15} color={GREEN} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.topItemLabel}>
                              {t.gallaTopProfitableItem}
                            </Text>
                            <Text style={styles.topItemName} numberOfLines={1}>
                              {summary.topProfitableItemName}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.topItemProfit,
                              summary.topProfitableItemProfit < 0 && { color: DANGER },
                            ]}
                          >
                            {formatINR(summary.topProfitableItemProfit)} (
                            {summary.topProfitableItemMarginPct.toFixed(0)}%)
                          </Text>
                        </View>
                      )}
                    </>
                  ) : (
                    <View style={styles.profitHintBox}>
                      <Ionicons
                        name="information-circle-outline"
                        size={16}
                        color={GREEN}
                        style={{ marginTop: 1 }}
                      />
                      <Text style={styles.profitHintText}>{t.gallaProfitEmptyHint}</Text>
                    </View>
                  )}
                </View>

                {/* Gunny Bag / Crate Deposits */}
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons name="cube-outline" size={15} color="#1D4ED8" />
                    <Text style={styles.cardTitle}>{t.gallaDepositsSection}</Text>
                  </View>
                  <View style={styles.twoColRow}>
                    <View style={styles.depositBox}>
                      <Text style={styles.depositBoxLabel}>{t.gallaDepositsHeld}</Text>
                      <Text style={[styles.depositBoxVal, { color: '#1D4ED8' }]}>
                        {formatINR(summary.depositsHeld)}
                      </Text>
                    </View>
                    <View style={styles.depositBox}>
                      <Text style={styles.depositBoxLabel}>{t.gallaDepositsRefunded}</Text>
                      <Text style={styles.depositBoxVal}>
                        {formatINR(summary.depositsRefunded)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.containersSubText}>{containersLine}</Text>
                </View>

                {/* Retail vs Wholesale Breakdown */}
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons name="pricetags-outline" size={15} color={GREEN} />
                    <Text style={styles.cardTitle}>{t.gallaTierBreakdown}</Text>
                  </View>
                  <View style={styles.twoColRow}>
                    <View style={styles.tierBox}>
                      <Text style={styles.tierBoxLabel}>{t.gallaRetailBills}</Text>
                      <Text style={styles.tierBoxVal}>{summary.retailBillsCount}</Text>
                    </View>
                    <View style={styles.tierBox}>
                      <Text style={styles.tierBoxLabel}>{t.gallaWholesaleBills}</Text>
                      <Text style={styles.tierBoxVal}>{summary.wholesaleBillsCount}</Text>
                    </View>
                  </View>
                </View>
              </>
            )}
              </>
            )}
          </ScrollView>

          {/* Sticky Footer: Export / Share Closing PDF (Galla Tab only) */}
          {activeSection === 'galla' && (
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}
          >
            <TouchableOpacity
              onPress={() => void handleExportPdf()}
              disabled={exportingPdf || loading}
              style={[
                styles.exportBtn,
                (exportingPdf || loading) && { opacity: 0.7 },
              ]}
            >
              {exportingPdf ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.exportBtnText}>{t.gallaExportBtn}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
          )}
        </View>
      </View>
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
    maxWidth: 600,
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
  sectionTabBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE8DE',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sectionTabRow: {
    gap: 8,
    paddingVertical: 1,
  },
  sectionTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    flexShrink: 0,
  },
  sectionTabPillActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  sectionTabPillB2bActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  sectionTabText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: GREEN,
  },
  sectionTabTextActive: {
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 20,
    gap: 11,
  },
  shopStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  shopName: {
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  shopOwner: {
    fontSize: 11,
    color: MUTED,
    marginTop: 1,
  },
  billsCountBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
  },
  billsCountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 6,
  },
  dateArrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickDatePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBE0CF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  quickDatePillActive: {
    backgroundColor: GREEN,
    borderColor: GREEN,
  },
  quickDateText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  quickDateTextActive: {
    color: '#FFFFFF',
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
    paddingVertical: 9,
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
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
  },
  heroCard: {
    backgroundColor: GREEN,
    borderRadius: 18,
    padding: 16,
    gap: 6,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#E8F5E9',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flex: 1,
  },
  heroValue: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 2,
  },
  heroFormula: {
    fontSize: 11,
    color: '#C8E6C9',
    fontWeight: '600',
  },
  noBillsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8DE',
  },
  noBillsText: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
  },
  cashCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  upiCard: {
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
  metricVal: {
    fontSize: 18,
    fontWeight: '900',
    marginTop: 6,
  },
  metricSub: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    gap: 8,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 3,
  },
  kvLabel: {
    fontSize: 13,
    color: MUTED,
    fontWeight: '600',
    flex: 1,
  },
  kvValue: {
    fontSize: 14,
    fontWeight: '800',
    color: INK,
  },
  kvDivider: {
    height: 1,
    backgroundColor: '#EDF3EE',
  },
  depositBox: {
    flex: 1,
    backgroundColor: '#F8FBF9',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2EDE4',
    padding: 10,
  },
  depositBoxLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  depositBoxVal: {
    fontSize: 16,
    fontWeight: '800',
    color: INK,
    marginTop: 4,
  },
  containersSubText: {
    fontSize: 12,
    color: MUTED,
    fontWeight: '600',
    marginTop: 2,
  },
  tierBox: {
    flex: 1,
    backgroundColor: '#F4FAF5',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 10,
    alignItems: 'center',
  },
  tierBoxLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
  },
  tierBoxVal: {
    fontSize: 20,
    fontWeight: '900',
    color: GREEN,
    marginTop: 3,
  },
  profitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  ownerLockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  ownerLockPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  profitMetricBox: {
    flex: 1,
    backgroundColor: '#F0FDF4',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 10,
  },
  profitMetricBoxLoss: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  profitMetricVal: {
    fontSize: 17,
    fontWeight: '900',
    color: GREEN,
    marginTop: 4,
  },
  profitMetricValLoss: {
    color: DANGER,
  },
  topItemStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 4,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#CBE0CF',
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  topItemIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topItemLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
    textTransform: 'uppercase',
  },
  topItemName: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
    marginTop: 1,
  },
  topItemProfit: {
    fontSize: 13,
    fontWeight: '900',
    color: GREEN,
  },
  profitHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    padding: 10,
  },
  profitHintText: {
    flex: 1,
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
    fontWeight: '600',
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DCE8DE',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 13,
    paddingVertical: 13,
  },
  exportBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
