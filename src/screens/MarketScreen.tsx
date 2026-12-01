import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  DimensionValue,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { PrimaryButton, SecondaryButton } from '../components/Buttons';
import { ColdStorageModal } from '../components/ColdStorageModal';
import { CustomerKhataModal } from '../components/CustomerKhataModal';
import { EmptyState } from '../components/EmptyState';
import { FreshClearanceModal } from '../components/FreshClearanceModal';
import { FreshStockShareModal } from '../components/FreshStockShareModal';
import { GallaSummaryModal } from '../components/GallaSummaryModal';
import { HarvestPrebookModal } from '../components/HarvestPrebookModal';
import { MandiPattiModal } from '../components/MandiPattiModal';
import { OwnerLockModal } from '../components/OwnerLockModal';
import { RateBookModal } from '../components/RateBookModal';
import { SafeHarvestPassportModal } from '../components/SafeHarvestPassportModal';
import { Stat } from '../components/Stat';
import {
  formatMarketSlipCode,
  summarizeMarketByBuyerOrMarket,
  type MarketLocationDefaults,
  type MarketRecord,
  type MarketRecordInput,
} from '../db/marketRecordsRepo';
import type { Crop, FarmProfile } from '../db/schema';
import type { Copy, Language } from '../i18n/copy';
import { marketPaymentStatusLabel, marketUnitLabel } from '../i18n/vocab';
import {
  buildMarketRecordDrivePayload,
  exportMarketLedgerCsv,
  exportMarketRecordCsv,
  exportMarketRecordPdf,
} from '../services/marketReports';
import type { GoogleDriveController } from '../services/googleDriveAuth';
import { formatDriveErrorMessage, uploadFileToBsDiaryDriveFolder } from '../services/googleDriveSync';
import { shouldPromptOwnerLock } from '../services/ownerLock';
import { shared } from '../styles/shared';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import {
  currentLocalTimeHHMM,
  formatDisplayTime12h,
  formatINR,
  formatShortDate,
  todayDateString,
} from '../utils/format';
import { MarketRecordModal } from './MarketRecordModal';

export function MarketScreen({
  t,
  language,
  lg,
  isMobile,
  gridColumns,
  cardWidth,
  db,
  workspaceId = 'default',
  workspaceName,
  farmProfile,
  crops,
  marketRecords,
  drive,
  onDeleteMarketConfirm,
  onOpenQuickBill,
  onError,
}: {
  t: Copy;
  language: Language;
  lg: boolean;
  isMobile: boolean;
  gridColumns: number;
  cardWidth: DimensionValue;
  db?: SQLite.SQLiteDatabase | null;
  workspaceId?: string;
  workspaceName: string;
  farmProfile?: FarmProfile | null;
  crops?: Crop[];
  marketRecords: {
    items: MarketRecord[];
    loading: boolean;
    add: (input: MarketRecordInput) => Promise<void>;
    update: (id: number, input: MarketRecordInput) => Promise<void>;
    getLastLocation: () => Promise<MarketLocationDefaults>;
  };
  drive?: GoogleDriveController;
  onDeleteMarketConfirm: (record: MarketRecord) => void;
  onOpenQuickBill?: () => void;
  onError: (message: string) => void;
}) {
  const locale = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';

  // Auto-fetching live local clock (updates on mount + every 30s)
  const [liveClock, setLiveClock] = useState(() => ({
    date: todayDateString(),
    time: currentLocalTimeHHMM(),
  }));
  const [lastLoc, setLastLoc] = useState<MarketLocationDefaults | null>(null);

  useEffect(() => {
    const tick = () => {
      setLiveClock({
        date: todayDateString(),
        time: currentLocalTimeHHMM(),
      });
    };
    tick();
    const interval = setInterval(tick, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let alive = true;
    void marketRecords
      .getLastLocation()
      .then(loc => {
        if (alive) setLastLoc(loc);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [marketRecords, marketRecords.items.length]);

  const [modalVisible, setModalVisible] = useState(false);
  const [freshStockVisible, setFreshStockVisible] = useState(false);
  const [freshClearanceVisible, setFreshClearanceVisible] = useState(false);
  const [rateBookVisible, setRateBookVisible] = useState(false);
  const [gallaVisible, setGallaVisible] = useState(false);
  const [khataVisible, setKhataVisible] = useState(false);
  const [mandiPattiVisible, setMandiPattiVisible] = useState(false);
  const [harvestPrebookVisible, setHarvestPrebookVisible] = useState(false);
  const [coldStorageVisible, setColdStorageVisible] = useState(false);
  const [passportVisible, setPassportVisible] = useState(false);
  const [pendingProtectedTarget, setPendingProtectedTarget] = useState<'galla' | 'khata' | null>(
    null
  );
  const [editingRecord, setEditingRecord] = useState<MarketRecord | null>(null);
  const [busyExportKey, setBusyExportKey] = useState<string | null>(null);
  const [driveStatusMsg, setDriveStatusMsg] = useState('');
  const [viewMode, setViewMode] = useState<'slips' | 'summary'>('slips');

  const entitySummaries = useMemo(
    () => summarizeMarketByBuyerOrMarket(marketRecords.items),
    [marketRecords.items]
  );

  const summary = useMemo(() => {
    let grossIncome = 0;
    let totalExpense = 0;
    let netProfit = 0;
    let pendingBaaki = 0;
    let pendingCrates = 0;
    for (const r of marketRecords.items) {
      grossIncome += r.grossIncome;
      totalExpense += r.totalExpense;
      netProfit += r.netProfit;
      pendingBaaki += r.pendingAmount;
      pendingCrates += Math.max(0, r.cratesSent - r.cratesReturned);
    }
    return { grossIncome, totalExpense, netProfit, pendingBaaki, pendingCrates };
  }, [marketRecords.items]);

  const liveLocationText = useMemo(() => {
    const parts = [
      lastLoc?.marketName,
      lastLoc?.village || farmProfile?.village,
      lastLoc?.taluk || farmProfile?.taluk,
      lastLoc?.district || farmProfile?.district,
    ]
      .map(s => s?.trim())
      .filter(Boolean);
    return parts.join(', ');
  }, [lastLoc, farmProfile]);

  const openNewRecord = () => {
    setEditingRecord(null);
    setModalVisible(true);
  };

  const openEditRecord = (record: MarketRecord) => {
    setEditingRecord(record);
    setModalVisible(true);
  };

  const handleOpenProtected = async (target: 'galla' | 'khata') => {
    const needsUnlock = await shouldPromptOwnerLock();
    if (!needsUnlock) {
      if (target === 'galla') setGallaVisible(true);
      else setKhataVisible(true);
      return;
    }
    setPendingProtectedTarget(target);
  };

  const handleOwnerLockUnlocked = () => {
    const target = pendingProtectedTarget;
    setPendingProtectedTarget(null);
    if (target === 'galla') setGallaVisible(true);
    else if (target === 'khata') setKhataVisible(true);
  };

  const handleSaveRecord = async (input: MarketRecordInput, editingId: number | null) => {
    if (editingId === null) {
      await marketRecords.add(input);
    } else {
      await marketRecords.update(editingId, input);
    }
  };

  const runExport = async (key: string, fn: () => Promise<void>) => {
    setBusyExportKey(key);
    setDriveStatusMsg('');
    try {
      await fn();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.exportErrorGeneric);
    } finally {
      setBusyExportKey(null);
    }
  };

  const handleSaveRecordToDrive = async (record: MarketRecord) => {
    if (!drive) return;
    const key = `drive-${record.id}`;
    setBusyExportKey(key);
    setDriveStatusMsg('');
    try {
      const token = drive.getValidAccessToken() ?? (await drive.connect());
      const payload = await buildMarketRecordDrivePayload(
        record,
        t,
        language,
        workspaceName,
        farmProfile
      );
      await uploadFileToBsDiaryDriveFolder(token, payload);
      setDriveStatusMsg(t.savedToDriveSuccess);
    } catch (err) {
      onError(formatDriveErrorMessage(err, t));
    } finally {
      setBusyExportKey(null);
    }
  };

  return (
    <View>
      {/* Live Visit Clock + Location Pill */}
      <View style={styles.liveBanner}>
        <View style={styles.liveClockRow}>
          <View style={styles.liveDot} />
          <Text style={styles.liveBadgeText}>
            {t.liveClockLabel} · {formatShortDate(liveClock.date, locale)} · {formatDisplayTime12h(liveClock.time)}
          </Text>
        </View>
        {!!liveLocationText && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
            <Ionicons name="location-outline" size={14} color={GREEN} />
            <Text style={styles.liveLocText} numberOfLines={1}>
              {liveLocationText}
            </Text>
          </View>
        )}
      </View>

      <Text style={[shared.pageSubtitle, { marginTop: 8, marginBottom: 10 }]}>
        {t.dailyMarketSubtitle}
      </Text>

      {/* Workspace Summary Cards */}
      <View style={[shared.statsRow, { marginVertical: 10 }]}>
        <Stat value={formatINR(summary.grossIncome)} label={t.marketGrossIncome} lg={lg} />
        <Stat value={formatINR(summary.totalExpense)} label={t.marketTotalExpenses} lg={lg} />
        <Stat
          value={formatINR(summary.netProfit)}
          label={summary.netProfit < 0 ? t.marketNetLoss : t.marketNetProfit}
          lg={lg}
        />
      </View>

      {(summary.pendingBaaki > 0 || summary.pendingCrates > 0) && (
        <View style={styles.alertsRow}>
          {summary.pendingBaaki > 0 && (
            <View style={styles.alertPill}>
              <Ionicons name="wallet-outline" size={14} color="#92400E" />
              <Text style={styles.alertPillText}>
                {t.pendingBaaki}: {formatINR(summary.pendingBaaki)}
              </Text>
            </View>
          )}
          {summary.pendingCrates > 0 && (
            <View style={styles.alertPill}>
              <Ionicons name="cube-outline" size={14} color="#92400E" />
              <Text style={styles.alertPillText}>
                {t.pendingCrates}: {summary.pendingCrates}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Primary Action Buttons */}
      <View style={styles.topButtonsRow}>
        <View style={{ flex: 1, minWidth: 165 }}>
          <PrimaryButton
            icon={<Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />}
            label={t.newMarketRecord}
            onPress={openNewRecord}
          />
        </View>
        {onOpenQuickBill && (
          <View style={{ flex: 1, minWidth: 165 }}>
            <SecondaryButton
              icon={<Ionicons name="qr-code-outline" size={16} color={GREEN} />}
              label={t.quickBillBtn}
              onPress={onOpenQuickBill}
            />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="book-outline" size={16} color={GREEN} />}
            label={t.khataBtn}
            onPress={() => void handleOpenProtected('khata')}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="pricetags-outline" size={16} color={GREEN} />}
            label={t.rateBookBtn}
            onPress={() => setRateBookVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="cash-outline" size={16} color={GREEN} />}
            label={t.gallaBtn}
            onPress={() => void handleOpenProtected('galla')}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="leaf-outline" size={16} color={GREEN} />}
            label={t.freshStockBtn}
            onPress={() => setFreshStockVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="flash-outline" size={16} color={GREEN} />}
            label={t.clearanceBtn}
            onPress={() => setFreshClearanceVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="document-text-outline" size={16} color={GREEN} />}
            label={t.pattiBtnTitle}
            onPress={() => setMandiPattiVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="megaphone-outline" size={16} color={GREEN} />}
            label={t.prebookBtnTitle}
            onPress={() => setHarvestPrebookVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="snow-outline" size={16} color={GREEN} />}
            label={t.storageBtnTitle}
            onPress={() => setColdStorageVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="qr-code-outline" size={16} color={GREEN} />}
            label={t.passportBtnTitle}
            onPress={() => setPassportVisible(true)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 165 }}>
          <SecondaryButton
            icon={<Ionicons name="download-outline" size={16} color={GREEN} />}
            label={busyExportKey === 'ledger' ? t.exportGeneratingCsv : t.exportMarketLedgerCsv}
            onPress={() =>
              void runExport('ledger', () =>
                exportMarketLedgerCsv(marketRecords.items, t, language, workspaceName)
              )
            }
          />
        </View>
      </View>

      {!!driveStatusMsg && (
        <View style={styles.driveToast}>
          <Ionicons name="cloud-done-outline" size={16} color={GREEN} />
          <Text style={styles.driveToastText}>{driveStatusMsg}</Text>
        </View>
      )}

      {/* View Toggle: Daily Slips vs By Market / Buyer */}
      {marketRecords.items.length > 0 && (
        <View style={styles.viewToggleRow}>
          <TouchableOpacity
            onPress={() => setViewMode('slips')}
            style={[styles.viewToggleBtn, viewMode === 'slips' && styles.viewToggleBtnActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'slips' }}
          >
            <Ionicons
              name="receipt-outline"
              size={15}
              color={viewMode === 'slips' ? '#FFFFFF' : GREEN}
            />
            <Text
              style={[
                styles.viewToggleText,
                viewMode === 'slips' && styles.viewToggleTextActive,
              ]}
            >
              {t.marketViewDailySlips} ({marketRecords.items.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setViewMode('summary')}
            style={[styles.viewToggleBtn, viewMode === 'summary' && styles.viewToggleBtnActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'summary' }}
          >
            <Ionicons
              name="stats-chart-outline"
              size={15}
              color={viewMode === 'summary' ? '#FFFFFF' : GREEN}
            />
            <Text
              style={[
                styles.viewToggleText,
                viewMode === 'summary' && styles.viewToggleTextActive,
              ]}
            >
              {t.marketViewByBuyerMarket} ({entitySummaries.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Records List or By Market / Buyer Summary */}
      {marketRecords.items.length === 0 ? (
        <EmptyState title={t.noMarketRecordsYet} detail={t.addFirstMarketRecord} lg={lg} />
      ) : viewMode === 'summary' ? (
        <View
          style={[
            styles.cardsGrid,
            gridColumns > 1 && { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
          ]}
        >
          {entitySummaries.map(item => {
            const isLoss = item.netProfit < 0;
            const tripsLabel =
              item.tripsCount === 1
                ? t.tripSingleLabel
                : t.tripsCountLabel.replace('{count}', String(item.tripsCount));
            const unitsLabel = t.unitsCountLabel.replace('{count}', String(item.totalBoxesUnits));

            return (
              <View
                key={item.key}
                style={[
                  styles.recordCard,
                  gridColumns > 1 ? { width: cardWidth } : { width: '100%' },
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons
                        name={item.marketName ? 'storefront-outline' : 'person-outline'}
                        size={16}
                        color={GREEN}
                      />
                      <Text style={styles.cardDate} numberOfLines={2}>
                        {item.displayName || t.unnamedMarketOrBuyer}
                      </Text>
                    </View>
                    {!!item.locationSummary && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                        <Ionicons name="location-outline" size={13} color={MUTED} />
                        <Text style={[styles.cardLocation, { marginTop: 0, flexShrink: 1 }]} numberOfLines={2}>
                          {item.locationSummary}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.netBox, isLoss && styles.netBoxLoss]}>
                    <Text style={[styles.netBoxLabel, isLoss && styles.netBoxLabelLoss]}>
                      {isLoss ? t.marketNetLoss : t.marketNetProfit}
                    </Text>
                    <Text style={[styles.netBoxValue, isLoss && styles.netBoxValueLoss]}>
                      {formatINR(item.netProfit)}
                    </Text>
                  </View>
                </View>

                <View style={styles.vegChipsRow}>
                  <View style={styles.boxCountChip}>
                    <Text style={styles.boxCountText}>{tripsLabel}</Text>
                  </View>
                  <View style={styles.vegChip}>
                    <Text style={styles.vegChipText}>{unitsLabel}</Text>
                  </View>
                  {!!item.latestMarketDate && (
                    <View style={styles.vegChip}>
                      <Text style={styles.vegChipText}>
                        {t.latestTripLabel}: {formatShortDate(item.latestMarketDate, locale)}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownText}>
                    {t.marketGrossIncome}: <Text style={styles.breakdownBold}>{formatINR(item.grossIncome)}</Text>
                  </Text>
                  <Text style={styles.breakdownText}>
                    {t.marketTotalExpenses}: <Text style={[styles.breakdownBold, { color: DANGER }]}>-{formatINR(item.totalExpense)}</Text>
                  </Text>
                </View>

                {(item.buyerIncome > 0 || item.buyerExpense > 0) && (
                  <View style={styles.buyerBreakdownStrip}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                      <Ionicons name="briefcase-outline" size={13} color={GREEN} />
                      <Text style={styles.buyerBreakdownTitle}>{t.buyerMarketerNetLabel}</Text>
                      <Text
                        style={[
                          styles.buyerBreakdownNet,
                          { color: item.buyerNet < 0 ? DANGER : '#15803D' },
                        ]}
                      >
                        {formatINR(item.buyerNet)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <Text style={styles.breakdownText}>
                        {t.buyerIncomeLabel}: <Text style={styles.breakdownBold}>{formatINR(item.buyerIncome)}</Text>
                      </Text>
                      <Text style={styles.breakdownText}>
                        {t.buyerExpenseLabel}: <Text style={[styles.breakdownBold, { color: DANGER }]}>-{formatINR(item.buyerExpense)}</Text>
                      </Text>
                    </View>
                  </View>
                )}

                {(item.pendingBaaki > 0 || item.pendingCrates > 0 || (item.settledAmount > 0 && item.pendingBaaki > 0)) && (
                  <View style={styles.badgesRow}>
                    {item.settledAmount > 0 && item.pendingBaaki > 0 && (
                      <View style={styles.statusChip}>
                        <Text style={styles.statusChipText}>
                          {t.settledAmountShort}: {formatINR(item.settledAmount)}
                        </Text>
                      </View>
                    )}
                    {item.pendingBaaki > 0 && (
                      <View style={styles.warnBadge}>
                        <Text style={styles.warnBadgeText}>
                          {t.pendingBaaki}: {formatINR(item.pendingBaaki)}
                        </Text>
                      </View>
                    )}
                    {item.pendingCrates > 0 && (
                      <View style={styles.warnBadge}>
                        <Text style={styles.warnBadgeText}>
                          {t.cratesPendingBadge.replace('{count}', String(item.pendingCrates))}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <View
          style={[
            styles.cardsGrid,
            gridColumns > 1 && { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
          ]}
        >
          {marketRecords.items.map(record => {
            const locText = [record.village, record.taluk, record.district, record.state]
              .map(p => p.trim())
              .filter(Boolean)
              .join(', ');
            const pendingCrates = Math.max(0, record.cratesSent - record.cratesReturned);
            const isLoss = record.netProfit < 0;
            const slipCode = formatMarketSlipCode(record);
            const pdfKey = `pdf-${record.id}`;
            const csvKey = `csv-${record.id}`;

            return (
              <View
                key={record.id}
                style={[
                  styles.recordCard,
                  gridColumns > 1 ? { width: cardWidth } : { width: '100%' },
                ]}
              >
                {/* Card Top: Date, Time, Slip Ref & Net Profit */}
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.dateTimeRow}>
                      <Text style={styles.cardDate}>
                        {formatShortDate(record.marketDate, locale)}
                      </Text>
                      <View style={styles.timePill}>
                        <Ionicons name="time-outline" size={12} color={GREEN} />
                        <Text style={styles.timePillText}>
                          {formatDisplayTime12h(record.marketOpenTime)}
                        </Text>
                      </View>
                      <View style={styles.slipCodePill}>
                        <Ionicons name="pricetag-outline" size={11} color={MUTED} />
                        <Text style={styles.slipCodeText}>{slipCode}</Text>
                      </View>
                      {record.pattiPhotoUri && (
                        <View style={styles.photoPill}>
                          <Ionicons name="image-outline" size={12} color={GREEN} />
                        </View>
                      )}
                    </View>
                    {(record.marketName || locText) && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                        <Ionicons name="storefront-outline" size={13} color={MUTED} />
                        <Text style={[styles.cardLocation, { marginTop: 0, flexShrink: 1 }]} numberOfLines={2}>
                          {[record.marketName, locText].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                    )}
                    {!!record.agentName && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
                        <Ionicons name="person-outline" size={13} color={MUTED} />
                        <Text style={[styles.cardLocation, { marginTop: 0, flexShrink: 1 }]} numberOfLines={1}>
                          {record.agentName}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.netBox, isLoss && styles.netBoxLoss]}>
                    <Text style={[styles.netBoxLabel, isLoss && styles.netBoxLabelLoss]}>
                      {isLoss ? t.marketNetLoss : t.marketNetProfit}
                    </Text>
                    <Text style={[styles.netBoxValue, isLoss && styles.netBoxValueLoss]}>
                      {formatINR(record.netProfit)}
                    </Text>
                  </View>
                </View>

                {/* Vegetable Boxes Preview Chips */}
                <View style={styles.vegChipsRow}>
                  <View style={styles.boxCountChip}>
                    <Text style={styles.boxCountText}>
                      {t.boxesCountLabel.replace('{count}', String(record.vegetables.length))}
                    </Text>
                  </View>
                  {record.vegetables.slice(0, 4).map(v => (
                    <View key={v.id} style={styles.vegChip}>
                      <Text style={styles.vegChipText} numberOfLines={1}>
                        {v.vegetableName} · {v.quantity} {marketUnitLabel(language, v.unit)}
                      </Text>
                    </View>
                  ))}
                  {record.vegetables.length > 4 && (
                    <View style={styles.vegChip}>
                      <Text style={styles.vegChipText}>+{record.vegetables.length - 4}</Text>
                    </View>
                  )}
                </View>

                {!!record.customItemsNote && (
                  <View style={styles.customItemsStrip}>
                    <Ionicons name="list-outline" size={13} color={GREEN} />
                    <Text style={styles.customItemsText} numberOfLines={2}>
                      {record.customItemsNote}
                    </Text>
                  </View>
                )}

                {/* Gross / Expense Strip */}
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownText}>
                    {t.marketGrossIncome}: <Text style={styles.breakdownBold}>{formatINR(record.grossIncome)}</Text>
                  </Text>
                  <Text style={styles.breakdownText}>
                    {t.marketTotalExpenses}: <Text style={[styles.breakdownBold, { color: DANGER }]}>-{formatINR(record.totalExpense)}</Text>
                  </Text>
                </View>

                {/* Status, Baaki, Settled, Buyer Net & Crates Badges */}
                <View style={styles.badgesRow}>
                  <View style={styles.statusChip}>
                    <Text style={styles.statusChipText}>
                      {marketPaymentStatusLabel(language, record.paymentStatus)}
                    </Text>
                  </View>
                  {record.settledAmount > 0 && record.pendingAmount > 0 && (
                    <View style={styles.statusChip}>
                      <Text style={styles.statusChipText}>
                        {t.settledAmountShort}: {formatINR(record.settledAmount)}
                      </Text>
                    </View>
                  )}
                  {record.pendingAmount > 0 && (
                    <View style={styles.warnBadge}>
                      <Text style={styles.warnBadgeText}>
                        {t.pendingBaaki}: {formatINR(record.pendingAmount)}
                      </Text>
                    </View>
                  )}
                  {(record.buyerIncome > 0 || record.buyerExpense > 0) && (
                    <View style={styles.buyerNetChip}>
                      <Text style={styles.buyerNetChipText}>
                        {t.buyerMarketerNetLabel}: {formatINR(record.buyerIncome - record.buyerExpense)}
                      </Text>
                    </View>
                  )}
                  {pendingCrates > 0 && (
                    <View style={styles.warnBadge}>
                      <Text style={styles.warnBadgeText}>
                        {t.cratesPendingBadge.replace('{count}', String(pendingCrates))}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Action Bar: PDF Patti, Excel CSV, Edit, Delete */}
                <View style={styles.cardActionsRow}>
                  <TouchableOpacity
                    onPress={() =>
                      void runExport(pdfKey, () =>
                        exportMarketRecordPdf(record, t, language, workspaceName, farmProfile)
                      )
                    }
                    disabled={busyExportKey !== null}
                    style={styles.exportActionBtn}
                  >
                    {busyExportKey === pdfKey ? (
                      <ActivityIndicator size="small" color="#B91C1C" />
                    ) : (
                      <MaterialCommunityIcons name="file-pdf-box" size={16} color="#B91C1C" />
                    )}
                    <Text style={styles.exportActionText}>{t.exportPattiPdf}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() =>
                      void runExport(csvKey, () =>
                        exportMarketRecordCsv(record, t, language, workspaceName)
                      )
                    }
                    disabled={busyExportKey !== null}
                    style={styles.exportActionBtn}
                  >
                    {busyExportKey === csvKey ? (
                      <ActivityIndicator size="small" color={GREEN} />
                    ) : (
                      <MaterialCommunityIcons name="file-excel-box" size={16} color={GREEN} />
                    )}
                    <Text style={styles.exportActionText}>{t.exportDayCsv}</Text>
                  </TouchableOpacity>

                  {drive?.isConnected && (
                    <TouchableOpacity
                      onPress={() => void handleSaveRecordToDrive(record)}
                      disabled={busyExportKey !== null}
                      style={[styles.exportActionBtn, styles.driveExportBtn]}
                    >
                      {busyExportKey === `drive-${record.id}` ? (
                        <ActivityIndicator size="small" color={GREEN} />
                      ) : (
                        <Ionicons name="cloud-upload-outline" size={15} color={GREEN} />
                      )}
                      <Text style={[styles.exportActionText, { color: GREEN }]}>
                        {busyExportKey === `drive-${record.id}` ? t.savingToDrive : t.saveToMyDrive}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View style={styles.rightIconActions}>
                    <TouchableOpacity
                      onPress={() => openEditRecord(record)}
                      style={styles.iconActionBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t.editMarketRecord}
                    >
                      <Ionicons name="create-outline" size={16} color={INK} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => onDeleteMarketConfirm(record)}
                      style={styles.iconActionBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t.delete}
                    >
                      <Ionicons name="trash-outline" size={16} color={DANGER} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <MarketRecordModal
        visible={modalVisible}
        isMobile={isMobile}
        t={t}
        language={language}
        editingRecord={editingRecord}
        getLastLocation={marketRecords.getLastLocation}
        onSave={handleSaveRecord}
        onClose={() => setModalVisible(false)}
        onError={onError}
      />

      <FreshStockShareModal
        visible={freshStockVisible}
        isMobile={isMobile}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setFreshStockVisible(false)}
        onError={onError}
      />

      <FreshClearanceModal
        visible={freshClearanceVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setFreshClearanceVisible(false)}
        onError={onError}
      />

      <RateBookModal
        visible={rateBookVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        t={t}
        language={language}
        onClose={() => setRateBookVisible(false)}
        onError={onError}
      />

      <GallaSummaryModal
        visible={gallaVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setGallaVisible(false)}
        onError={onError}
      />

      <CustomerKhataModal
        visible={khataVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        t={t}
        language={language}
        onClose={() => setKhataVisible(false)}
        onError={onError}
      />

      <MandiPattiModal
        visible={mandiPattiVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        crops={crops}
        drive={drive}
        t={t}
        language={language}
        onClose={() => setMandiPattiVisible(false)}
        onError={onError}
      />

      <HarvestPrebookModal
        visible={harvestPrebookVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops}
        t={t}
        language={language}
        onClose={() => setHarvestPrebookVisible(false)}
        onError={onError}
      />

      <ColdStorageModal
        visible={coldStorageVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        crops={crops}
        t={t}
        language={language}
        onClose={() => setColdStorageVisible(false)}
        onError={onError}
      />

      <SafeHarvestPassportModal
        visible={passportVisible}
        isMobile={isMobile}
        db={db ?? null}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops}
        t={t}
        language={language}
        onClose={() => setPassportVisible(false)}
        onError={onError}
      />

      <OwnerLockModal
        visible={pendingProtectedTarget !== null}
        mode="unlock"
        subtitle={
          pendingProtectedTarget === 'galla'
            ? t.ownerLockUnlockGallaSubtitle
            : t.ownerLockUnlockKhataSubtitle
        }
        t={t}
        onSuccess={handleOwnerLockUnlocked}
        onCancel={() => setPendingProtectedTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  liveClockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16A34A',
  },
  liveBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: GREEN,
  },
  liveLocText: {
    fontSize: 12,
    fontWeight: '600',
    color: INK,
    flexShrink: 1,
  },
  alertsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  alertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  alertPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  topButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  viewToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#EDF5EE',
    borderWidth: 1,
    borderColor: '#D5E7D8',
    borderRadius: 12,
    padding: 4,
    gap: 6,
    marginBottom: 14,
  },
  viewToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  viewToggleBtnActive: {
    backgroundColor: GREEN,
  },
  viewToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  viewToggleTextActive: {
    color: '#FFFFFF',
  },
  slipCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F3F6F4',
    borderWidth: 1,
    borderColor: '#DCE5DE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  slipCodeText: {
    fontSize: 10,
    fontWeight: '700',
    color: MUTED,
    letterSpacing: 0.3,
  },
  cardsGrid: {
    gap: 12,
  },
  recordCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  dateTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardDate: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  timePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  photoPill: {
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  cardLocation: {
    fontSize: 12,
    color: MUTED,
    marginTop: 4,
    lineHeight: 17,
  },
  netBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  netBoxLoss: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  netBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  netBoxLabelLoss: {
    color: DANGER,
  },
  netBoxValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#15803D',
  },
  netBoxValueLoss: {
    color: DANGER,
  },
  vegChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  boxCountChip: {
    backgroundColor: GREEN,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  boxCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  vegChip: {
    backgroundColor: '#F4F8F5',
    borderWidth: 1,
    borderColor: '#E1EBE3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  vegChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: INK,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF2EE',
    paddingTop: 8,
  },
  breakdownText: {
    fontSize: 12,
    color: MUTED,
  },
  breakdownBold: {
    fontWeight: '800',
    color: INK,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusChip: {
    backgroundColor: '#F0F4F1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
  },
  warnBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  warnBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  customItemsStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#DCECE0',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  customItemsText: {
    flex: 1,
    fontSize: 12,
    color: INK,
    lineHeight: 16,
  },
  buyerNetChip: {
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  buyerNetChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: GREEN,
  },
  buyerBreakdownStrip: {
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#DCECE0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  buyerBreakdownTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: GREEN,
  },
  buyerBreakdownNet: {
    fontSize: 12,
    fontWeight: '900',
    marginLeft: 'auto',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF2EE',
    paddingTop: 10,
    flexWrap: 'wrap',
  },
  exportActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F6FAF7',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  exportActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  driveExportBtn: {
    backgroundColor: LIGHT_GREEN,
    borderColor: '#B8DEC0',
  },
  driveToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#B8DEC0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  driveToastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GREEN,
  },
  rightIconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  iconActionBtn: {
    backgroundColor: '#F6FAF7',
    borderWidth: 1,
    borderColor: '#DCE8DE',
    borderRadius: 10,
    padding: 7,
  },
});
