import * as SQLite from 'expo-sqlite';
import { listEntries } from '../db/activitiesRepo';
import { getCrateSummary } from '../db/crateCustodyRepo';
import {
  getDailyGallaSummary,
  listCustomerBills,
  listCustomerKhataSummaries,
} from '../db/customerBillsRepo';
import {
  computeMonthlyMilkmanSummary,
  listCustomerKitchenItems,
  listCustomerMilkEntries,
} from '../db/customerHubRepo';
import {
  listDairyChillSessions,
  listDairyCows,
  listMilkPours,
} from '../db/dairyShieldRepo';
import { listSprayLogs } from '../db/farmOpsRepo';
import {
  getActivePumpSession,
  getMusterSummaryByPerson,
  listMusterEntries,
  listRecentPumpLogs,
} from '../db/farmDiaryProRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { listMarketRecords } from '../db/marketRecordsRepo';
import {
  computeSupplierPayablesSummary,
  listPurchaseOrders,
  listRelayOrders,
} from '../db/wholesaleOrdersRepo';
import { formatINR, todayDateString } from '../utils/format';
import { evaluateKitchenItemFreshness } from './customerHubEngine';
import { getActiveWithdrawalCows } from './dairyShieldEngine';
import { getDailyPulseUiStrings } from './dailyPulseI18n';
import { getFarmDiaryProStrings } from './farmDiaryProI18n';
import type { VaaniLang, VaaniRole } from './types';
import { getLocalizedUnits } from './vaaniI18n';

export type DailyPulseTileId =
  | 'galla'
  | 'khata'
  | 'bills'
  | 'orders'
  | 'mandi_crates'
  | 'dairy'
  | 'farm_phi'
  | 'customer_hub';

export type DailyPulseTargetAction =
  | 'galla'
  | 'khata'
  | 'bills'
  | 'wholesale_hub'
  | 'dairy_shield'
  | 'customer_hub'
  | 'farm';

export interface DailyActivityTile {
  id: DailyPulseTileId;
  category: DailyPulseTileId;
  icon:
    | 'wallet-outline'
    | 'book-outline'
    | 'receipt-outline'
    | 'business-outline'
    | 'cube-outline'
    | 'water-outline'
    | 'leaf-outline'
    | 'basket-outline';
  label: string;
  primaryValue: string;
  secondaryMeta: string;
  tone: 'good' | 'caution' | 'alert' | 'neutral';
  hasActivity: boolean;
  spokenDetail: string;
  targetAction: DailyPulseTargetAction;
}

export interface DailyActivitySnapshot {
  dateYmd: string;
  role: VaaniRole;
  tiles: DailyActivityTile[];
  fullSpokenBriefing: string;
  fullTextBriefing: string;
  metrics: {
    gallaIn: number;
    gallaOut: number;
    gallaNet: number;
    khataDueTotal: number;
    khataCustomerCount: number;
    billsTodayCount: number;
    billsTodayTotal: number;
    openPoCount: number;
    supplierPayableTotal: number;
    pendingRelayOrderCount: number;
    cratesOutCount: number;
    cratesDepositRisk: number;
    dairyLitresToday: number;
    dairyPayoutToday: number;
    withdrawalLockedCowsCount: number;
    phiLockedPlotsCount: number;
    farmTasksTodayCount: number;
    kitchenCookTodayCount: number;
    customerMilkMonthTotal: number;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function rolePriorityOrder(role: VaaniRole): DailyPulseTileId[] {
  switch (role) {
    case 'wholesaler':
      return ['orders', 'galla', 'khata', 'bills', 'mandi_crates', 'dairy', 'farm_phi', 'customer_hub'];
    case 'retail':
      return ['galla', 'khata', 'bills', 'orders', 'mandi_crates', 'customer_hub', 'dairy', 'farm_phi'];
    case 'market':
      return ['mandi_crates', 'galla', 'orders', 'khata', 'bills', 'farm_phi', 'dairy', 'customer_hub'];
    case 'customer':
      return ['customer_hub', 'orders', 'galla', 'bills', 'khata', 'dairy', 'farm_phi', 'mandi_crates'];
    case 'farmer':
    default:
      return ['dairy', 'farm_phi', 'galla', 'mandi_crates', 'orders', 'khata', 'bills', 'customer_hub'];
  }
}

export async function collectDailyActivitySnapshot(
  db: SQLite.SQLiteDatabase | null,
  ownerId: string | null,
  workspaceId: string,
  role: VaaniRole,
  lang: VaaniLang
): Promise<DailyActivitySnapshot> {
  const ui = getDailyPulseUiStrings(lang);
  const u = getLocalizedUnits(lang);
  const today = todayDateString();
  const currentMonth = today.slice(0, 7);

  if (!db) {
    return {
      dateYmd: today,
      role,
      tiles: [],
      fullSpokenBriefing: ui.briefingAllClear,
      fullTextBriefing: ui.noActivityToday,
      metrics: {
        gallaIn: 0,
        gallaOut: 0,
        gallaNet: 0,
        khataDueTotal: 0,
        khataCustomerCount: 0,
        billsTodayCount: 0,
        billsTodayTotal: 0,
        openPoCount: 0,
        supplierPayableTotal: 0,
        pendingRelayOrderCount: 0,
        cratesOutCount: 0,
        cratesDepositRisk: 0,
        dairyLitresToday: 0,
        dairyPayoutToday: 0,
        withdrawalLockedCowsCount: 0,
        phiLockedPlotsCount: 0,
        farmTasksTodayCount: 0,
        kitchenCookTodayCount: 0,
        customerMilkMonthTotal: 0,
      },
    };
  }

  const [
    financeEntries,
    gallaPos,
    khataSummaries,
    allBills,
    crateSummary,
    marketRecords,
    pos,
    relayOrders,
    milkPours,
    dairyCows,
    chillSessions,
    sprayLogs,
    diaryEntries,
    customerMilkEntries,
    customerKitchenItems,
    musterEntries,
    activePump,
    pumpLogs,
  ] = await Promise.all([
    listFinanceEntries(db, ownerId, workspaceId).catch(() => []),
    getDailyGallaSummary(db, workspaceId, today).catch(() => null),
    listCustomerKhataSummaries(db, workspaceId).catch(() => []),
    listCustomerBills(db, workspaceId).catch(() => []),
    getCrateSummary(db, ownerId, workspaceId).catch(() => ({
      totalPendingCount: 0,
      totalDepositAtRisk: 0,
      pendingPartiesCount: 0,
      parties: [],
    })),
    listMarketRecords(db, ownerId, workspaceId).catch(() => []),
    listPurchaseOrders(db, workspaceId, 150).catch(() => []),
    listRelayOrders(db, workspaceId, 200).catch(() => []),
    listMilkPours(db, ownerId, workspaceId, 60).catch(() => []),
    listDairyCows(db, ownerId, workspaceId).catch(() => []),
    listDairyChillSessions(db, ownerId, workspaceId, 10).catch(() => []),
    listSprayLogs(db, workspaceId).catch(() => []),
    listEntries(db, ownerId, workspaceId).catch(() => []),
    listCustomerMilkEntries(db, ownerId, workspaceId, 120).catch(() => []),
    listCustomerKitchenItems(db, ownerId, workspaceId, 120).catch(() => []),
    listMusterEntries(db, ownerId, workspaceId, 200).catch(() => []),
    getActivePumpSession(db, ownerId, workspaceId).catch(() => null),
    listRecentPumpLogs(db, ownerId, workspaceId, 25).catch(() => []),
  ]);

  // 1. Galla (Cashflow today: finance ledger + POS cash/UPI collected today)
  const todayFinance = financeEntries.filter((e) => (e.date || '').startsWith(today));
  const finIn = round2(
    todayFinance.filter((e) => e.type === 'income').reduce((s, e) => s + (Number(e.amount) || 0), 0)
  );
  const finOut = round2(
    todayFinance.filter((e) => e.type === 'expense').reduce((s, e) => s + (Number(e.amount) || 0), 0)
  );
  const posCollected = round2((gallaPos?.cashCollected ?? 0) + (gallaPos?.upiCollected ?? 0));
  const gallaIn = round2(finIn + posCollected);
  const gallaOut = finOut;
  const gallaNet = round2(gallaIn - gallaOut);
  const gallaTxnCount = todayFinance.length + (gallaPos?.billsCount ?? 0);

  // 2. Khata (Active Udhaar Receivables)
  const activeKhata = khataSummaries.filter((k) => k.totalBalanceDue > 0);
  const khataDueTotal = round2(activeKhata.reduce((s, k) => s + k.totalBalanceDue, 0));
  const topKhata = activeKhata[0] ?? null;

  // 3. Quick Bills / POS Sales Today
  const todayBills = allBills.filter(
    (b) => b.status !== 'cancelled' && (b.createdAt || '').startsWith(today)
  );
  const billsTodayCount = todayBills.length;
  const billsTodayTotal = round2(todayBills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0));
  const retailBillsCount = todayBills.filter((b) => b.pricingTier !== 'wholesale').length;
  const wholesaleBillsCount = todayBills.filter((b) => b.pricingTier === 'wholesale').length;

  // 4. Wholesaler POs & Connected 4-Role Orders
  const openPos = pos.filter((p) => p.status === 'sent' || p.status === 'partial');
  const payables = computeSupplierPayablesSummary(pos);
  const supplierPayableTotal = round2(payables.reduce((s, p) => s + p.balanceDue, 0));
  const pendingRelayOrders = relayOrders.filter(
    (o) => o.status === 'new' || o.status === 'accepted' || o.status === 'packed'
  );

  // 5. Mandi & Ghost Crates
  const todayMarket = marketRecords.filter((m) => (m.marketDate || '').startsWith(today));
  const todayMarketNet = round2(todayMarket.reduce((s, m) => s + (Number(m.netProfit) || 0), 0));
  const cratesOutCount = crateSummary.totalPendingCount;
  const cratesDepositRisk = round2(crateSummary.totalDepositAtRisk);

  // 6. Dairy Shield & Cow Care
  const todayPours = milkPours.filter((p) => (p.pourDate || '').startsWith(today));
  const dairyLitresToday = round2(todayPours.reduce((s, p) => s + (Number(p.litres) || 0), 0));
  const dairyPayoutToday = round2(
    todayPours.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0)
  );
  const withdrawalLocks = getActiveWithdrawalCows(dairyCows, today);
  const activeChill = chillSessions.find((c) => c.status === 'active') ?? null;

  // 7. Farm, Safe-Harvest PHI, Muster Unpaid & Borewell Irrigation
  const farmUi = getFarmDiaryProStrings(lang);
  const phiLockedLogs = sprayLogs.filter((s) => (s.safeHarvestDate || '') > today);
  const todayDiaryTasks = diaryEntries.filter((e) => (e.createdAt || '').startsWith(today));
  const unpaidMusterTotal = round2(
    getMusterSummaryByPerson(musterEntries).reduce((s, p) => s + p.netPayable, 0)
  );
  const todayIrrigationMin = pumpLogs
    .filter((l) => (l.startedAt || '').startsWith(today))
    .reduce((s, l) => s + (l.durationMinutes || 0), 0);

  // 8. Customer Hub (Milkman Passbook + Kitchen Guard)
  const milkmanSummary = computeMonthlyMilkmanSummary(customerMilkEntries, currentMonth, '');
  const evaluatedKitchen = customerKitchenItems.map((it) =>
    evaluateKitchenItemFreshness(it, null, today, lang)
  );
  const cookTodayItems = evaluatedKitchen.filter((e) => e.urgency === 'cook_today');

  // --- Build All 8 Tiles ---
  const tileMap: Record<DailyPulseTileId, DailyActivityTile> = {
    galla: {
      id: 'galla',
      category: 'galla',
      icon: 'wallet-outline',
      label: ui.tileGalla,
      primaryValue: formatINR(gallaNet),
      secondaryMeta:
        gallaTxnCount > 0
          ? `${ui.cashInLabel} ${formatINR(gallaIn)} · ${ui.cashOutLabel} ${formatINR(gallaOut)}`
          : ui.allClearLabel,
      tone: gallaNet < 0 ? 'caution' : gallaTxnCount > 0 ? 'good' : 'neutral',
      hasActivity: gallaTxnCount > 0 || gallaIn > 0 || gallaOut > 0,
      spokenDetail:
        gallaTxnCount > 0
          ? `${ui.tileGalla}: ${ui.cashInLabel} ${formatINR(gallaIn)}, ${ui.cashOutLabel} ${formatINR(gallaOut)}, ${ui.netLabel} ${formatINR(gallaNet)} (${gallaTxnCount} ${ui.txnsLabel}).`
          : `${ui.tileGalla}: ${ui.allClearLabel}.`,
      targetAction: 'galla',
    },
    khata: {
      id: 'khata',
      category: 'khata',
      icon: 'book-outline',
      label: ui.tileKhata,
      primaryValue: formatINR(khataDueTotal),
      secondaryMeta:
        activeKhata.length > 0
          ? `${activeKhata.length} ${ui.customersDueLabel}` +
            (topKhata ? ` · ${ui.topDueLabel}: ${topKhata.customerName}` : '')
          : ui.noDueLabel,
      tone: khataDueTotal > 0 ? 'caution' : 'good',
      hasActivity: khataDueTotal > 0,
      spokenDetail:
        activeKhata.length > 0
          ? `${ui.tileKhata}: ${formatINR(khataDueTotal)} (${activeKhata.length} ${ui.customersDueLabel}` +
            (topKhata ? `, ${ui.topDueLabel} ${topKhata.customerName} ${formatINR(topKhata.totalBalanceDue)}` : '') +
            `).`
          : `${ui.tileKhata}: ${ui.noDueLabel}.`,
      targetAction: 'khata',
    },
    bills: {
      id: 'bills',
      category: 'bills',
      icon: 'receipt-outline',
      label: ui.tileBills,
      primaryValue: billsTodayCount > 0 ? formatINR(billsTodayTotal) : '0',
      secondaryMeta:
        billsTodayCount > 0
          ? `${billsTodayCount} · ${ui.retailLabel} ${retailBillsCount} / ${ui.wholesaleLabel} ${wholesaleBillsCount}`
          : ui.allClearLabel,
      tone: billsTodayCount > 0 ? 'good' : 'neutral',
      hasActivity: billsTodayCount > 0,
      spokenDetail:
        billsTodayCount > 0
          ? `${ui.tileBills}: ${billsTodayCount}, ${formatINR(billsTodayTotal)} (${ui.retailLabel} ${retailBillsCount}, ${ui.wholesaleLabel} ${wholesaleBillsCount}).`
          : `${ui.tileBills}: 0.`,
      targetAction: 'bills',
    },
    orders: {
      id: 'orders',
      category: 'orders',
      icon: 'business-outline',
      label: ui.tileOrders,
      primaryValue: `${pendingRelayOrders.length} / ${openPos.length}`,
      secondaryMeta:
        supplierPayableTotal > 0
          ? `${openPos.length} ${ui.openPosLabel} · ${ui.payableLabel} ${formatINR(supplierPayableTotal)}`
          : `${pendingRelayOrders.length} ${ui.pendingOrdersLabel}`,
      tone:
        openPos.length > 0 || pendingRelayOrders.length > 0
          ? 'caution'
          : 'neutral',
      hasActivity: openPos.length > 0 || pendingRelayOrders.length > 0 || supplierPayableTotal > 0,
      spokenDetail: `${ui.tileOrders}: ${pendingRelayOrders.length} ${ui.pendingOrdersLabel}, ${openPos.length} ${ui.openPosLabel}` +
        (supplierPayableTotal > 0 ? `, ${ui.payableLabel} ${formatINR(supplierPayableTotal)}.` : '.'),
      targetAction: 'wholesale_hub',
    },
    mandi_crates: {
      id: 'mandi_crates',
      category: 'mandi_crates',
      icon: 'cube-outline',
      label: ui.tileMandiCrates,
      primaryValue:
        cratesOutCount > 0
          ? `${cratesOutCount} ${u.crates}`
          : todayMarket.length > 0
            ? formatINR(todayMarketNet)
            : '0',
      secondaryMeta:
        cratesOutCount > 0
          ? `${ui.depositRiskLabel}: ${formatINR(cratesDepositRisk)}`
          : todayMarket.length > 0
            ? `${todayMarket.length} · ${formatINR(todayMarketNet)}`
            : ui.allClearLabel,
      tone: cratesOutCount > 0 ? 'caution' : todayMarket.length > 0 ? 'good' : 'neutral',
      hasActivity: cratesOutCount > 0 || todayMarket.length > 0,
      spokenDetail:
        cratesOutCount > 0
          ? `${ui.tileMandiCrates}: ${cratesOutCount} ${ui.cratesPendingLabel}, ${ui.depositRiskLabel} ${formatINR(cratesDepositRisk)}.`
          : todayMarket.length > 0
            ? `${ui.tileMandiCrates}: ${todayMarket.length}, ${ui.netLabel} ${formatINR(todayMarketNet)}.`
            : `${ui.tileMandiCrates}: ${ui.allClearLabel}.`,
      targetAction: 'farm',
    },
    dairy: {
      id: 'dairy',
      category: 'dairy',
      icon: 'water-outline',
      label: ui.tileDairy,
      primaryValue:
        dairyLitresToday > 0
          ? `${dairyLitresToday} ${u.litre}`
          : withdrawalLocks.length > 0
            ? `${withdrawalLocks.length} !`
            : `0 ${u.litre}`,
      secondaryMeta:
        withdrawalLocks.length > 0
          ? `${withdrawalLocks.length} ${ui.withdrawalLockLabel}`
          : activeChill
            ? ui.chillActiveLabel
            : dairyPayoutToday > 0
              ? formatINR(dairyPayoutToday)
              : ui.allClearLabel,
      tone:
        withdrawalLocks.length > 0
          ? 'alert'
          : activeChill
            ? 'caution'
            : dairyLitresToday > 0
              ? 'good'
              : 'neutral',
      hasActivity: dairyLitresToday > 0 || withdrawalLocks.length > 0 || Boolean(activeChill),
      spokenDetail:
        `${ui.tileDairy}: ${dairyLitresToday} ${u.litre}` +
        (dairyPayoutToday > 0 ? ` (${formatINR(dairyPayoutToday)})` : '') +
        (withdrawalLocks.length > 0 ? `. ${withdrawalLocks.length} ${ui.withdrawalLockLabel}` : '') +
        (activeChill ? `. ${ui.chillActiveLabel}` : '') +
        '.',
      targetAction: 'dairy_shield',
    },
    farm_phi: {
      id: 'farm_phi',
      category: 'farm_phi',
      icon: 'leaf-outline',
      label: ui.tileFarmPhi,
      primaryValue:
        phiLockedLogs.length > 0
          ? `${phiLockedLogs.length} PHI`
          : activePump
            ? farmUi.pumpRunningBadge
            : unpaidMusterTotal > 0
              ? formatINR(unpaidMusterTotal)
              : `${todayDiaryTasks.length}`,
      secondaryMeta: [
        phiLockedLogs.length > 0 ? `${phiLockedLogs.length} ${ui.phiLockedLabel}` : '',
        unpaidMusterTotal > 0 ? `${farmUi.musterUnpaidLabel} ${formatINR(unpaidMusterTotal)}` : '',
        activePump
          ? `${activePump.plotName}`
          : todayIrrigationMin > 0
            ? `${farmUi.todayIrrigationLabel} ${todayIrrigationMin} ${farmUi.minutesShort}`
            : '',
        `${todayDiaryTasks.length} ${ui.tasksTodayLabel}`,
      ]
        .filter(Boolean)
        .slice(0, 2)
        .join(' · '),
      tone:
        phiLockedLogs.length > 0
          ? 'alert'
          : activePump || unpaidMusterTotal > 0
            ? 'caution'
            : todayDiaryTasks.length > 0 || todayIrrigationMin > 0
              ? 'good'
              : 'neutral',
      hasActivity:
        phiLockedLogs.length > 0 ||
        todayDiaryTasks.length > 0 ||
        unpaidMusterTotal > 0 ||
        Boolean(activePump) ||
        todayIrrigationMin > 0,
      spokenDetail:
        `${ui.tileFarmPhi}: ${todayDiaryTasks.length} ${ui.tasksTodayLabel}` +
        (phiLockedLogs.length > 0 ? `, ${phiLockedLogs.length} ${ui.phiLockedLabel}` : '') +
        (unpaidMusterTotal > 0
          ? `, ${farmUi.musterTitle} ${farmUi.musterUnpaidLabel} ${formatINR(unpaidMusterTotal)}`
          : '') +
        (activePump
          ? `, ${farmUi.pumpRunningBadge} (${activePump.plotName})`
          : todayIrrigationMin > 0
            ? `, ${farmUi.todayIrrigationLabel} ${todayIrrigationMin} ${farmUi.minutesShort}`
            : '') +
        '.',
      targetAction: 'farm',
    },
    customer_hub: {
      id: 'customer_hub',
      category: 'customer_hub',
      icon: 'basket-outline',
      label: ui.tileCustomerHub,
      primaryValue:
        cookTodayItems.length > 0
          ? `${cookTodayItems.length} ${ui.cookTodayLabel}`
          : milkmanSummary.totalPayableInr > 0
            ? formatINR(milkmanSummary.totalPayableInr)
            : ui.allClearLabel,
      secondaryMeta:
        milkmanSummary.totalLitres > 0
          ? `${ui.milkBillMonthLabel}: ${milkmanSummary.totalLitres} ${u.litre} (${formatINR(milkmanSummary.totalPayableInr)})`
          : `${cookTodayItems.length} ${ui.cookTodayLabel}`,
      tone: cookTodayItems.length > 0 ? 'caution' : milkmanSummary.totalLitres > 0 ? 'good' : 'neutral',
      hasActivity: cookTodayItems.length > 0 || milkmanSummary.totalLitres > 0,
      spokenDetail:
        `${ui.tileCustomerHub}: ` +
        (cookTodayItems.length > 0
          ? `${cookTodayItems.length} ${ui.cookTodayLabel} (${cookTodayItems.map((c) => c.item.cropName).slice(0, 3).join(', ')}). `
          : '') +
        (milkmanSummary.totalLitres > 0
          ? `${ui.milkBillMonthLabel}: ${milkmanSummary.totalLitres} ${u.litre}, ${formatINR(milkmanSummary.totalPayableInr)}.`
          : ui.allClearLabel + '.'),
      targetAction: 'customer_hub',
    },
  };

  const orderedIds = rolePriorityOrder(role);
  const tiles = orderedIds.map((id) => tileMap[id]);
  const activeTiles = tiles.filter((t) => t.hasActivity);

  const spokenParts =
    activeTiles.length > 0
      ? [ui.briefingIntro, ...activeTiles.slice(0, 5).map((t) => t.spokenDetail)]
      : [ui.briefingAllClear];
  const textLines =
    activeTiles.length > 0
      ? [ui.pulseBarTitle, ...activeTiles.map((t) => `• ${t.spokenDetail}`)]
      : [ui.noActivityToday];

  return {
    dateYmd: today,
    role,
    tiles,
    fullSpokenBriefing: spokenParts.join(' '),
    fullTextBriefing: textLines.join('\n'),
    metrics: {
      gallaIn,
      gallaOut,
      gallaNet,
      khataDueTotal,
      khataCustomerCount: activeKhata.length,
      billsTodayCount,
      billsTodayTotal,
      openPoCount: openPos.length,
      supplierPayableTotal,
      pendingRelayOrderCount: pendingRelayOrders.length,
      cratesOutCount,
      cratesDepositRisk,
      dairyLitresToday,
      dairyPayoutToday,
      withdrawalLockedCowsCount: withdrawalLocks.length,
      phiLockedPlotsCount: phiLockedLogs.length,
      farmTasksTodayCount: todayDiaryTasks.length,
      kitchenCookTodayCount: cookTodayItems.length,
      customerMilkMonthTotal: milkmanSummary.totalPayableInr,
    },
  };
}

const DAILY_PULSE_QUERY_RE =
  /\b(?:daily\s+activit(?:y|ies)|today'?s?\s+(?:report|summary|briefing|pulse|activit(?:y|ies)|galla|khata|bills?|milk|orders?|sales?)|full\s+daily|my\s+galla|pending\s+udhaar|pending\s+khata|how\s+much\s+pending\s+udhaar|show\s+my\s+today)\b|ಇಂದಿನ\s*(?:ಚಟುವಟಿಕೆ|ವರದಿ|ಸಾರಾಂಶ|ಗಲ್ಲಾ|ಖಾತಾ)|ఈరోజు\s*(?:కార్యకలాపాలు|నివేదిక|గల్లా|ఖాతా)|இன்றைய\s*(?:செயல்பாடு|அறிக்கை|கல்லா|கணக்கு)|ഇന്നത്തെ\s*(?:പ്രവർത്തന|റിപ്പോർട്ട്|ഗല്ല|ഖാത)|आज\s*की\s*(?:गतिविधि|रिपोर्ट|गल्ला|खाता)|बकाया\s*उधार/i;

export function hasDailyPulseSignal(normalized: string, raw: string): boolean {
  return DAILY_PULSE_QUERY_RE.test(`${normalized} ${raw.toLowerCase()}`);
}

/**
 * Answers either a targeted activity question ("my Galla", "pending Khata", "today's milk",
 * "pending orders", "crates") OR a full daily briefing from live SQLite data.
 */
export function answerSpecificActivityQuery(
  queryText: string,
  snapshot: DailyActivitySnapshot,
  lang: VaaniLang
): { text: string; spokenText: string; matchedTile: DailyActivityTile | null } {
  const lower = queryText.toLowerCase();
  const findTile = (id: DailyPulseTileId) =>
    snapshot.tiles.find((t) => t.id === id) ?? null;

  const asksFull =
    /\b(?:daily\s+activit|full\s+daily|today'?s?\s+(?:report|summary|briefing|pulse)|all\s+activit|galla\s+and\s+khata)\b|ಇಂದಿನ\s*(?:ಚಟುವಟಿಕೆ|ವರದಿ|ಸಾರಾಂಶ)|ఈరోజు\s*(?:కార్యకలాపాలు|నివేదిక)|இன்றைய\s*(?:செயல்பாடு|அறிக்கை)|ഇന്നത്തെ\s*(?:പ്രവർത്തന|റിപ്പോർട്ട്)|आज\s*की\s*(?:गतिविधि|रिपोर्ट)/i.test(
      lower
    );
  if (asksFull) {
    return {
      text: snapshot.fullTextBriefing,
      spokenText: snapshot.fullSpokenBriefing,
      matchedTile: null,
    };
  }

  let matched: DailyActivityTile | null = null;
  if (/\bgalla\b|ಗಲ್ಲಾ|గల్లా|கல்லா|ഗല്ല|गल्ला/i.test(lower)) {
    matched = findTile('galla');
  } else if (/\b(?:khata|udhaar|udhar|dues?)\b|ಖಾತಾ|ಉಧಾರ್|ఖాతా|கணக்கு|ഖാത|खाता|उधार/i.test(lower)) {
    matched = findTile('khata');
  } else if (/\b(?:bills?|pos\s+sales?|billing)\b|ಬಿಲ್|బిల్|பில்|ബിൽ|बिल/i.test(lower)) {
    matched = findTile('bills');
  } else if (/\b(?:orders?|po|purchase\s+order|supplier)\b|ಆರ್ಡರ್|ఆర్డర్|ஆர்டர்|ഓർഡർ|ऑर्डर/i.test(lower)) {
    matched = findTile('orders');
  } else if (/\b(?:crates?|bardana|mandi)\b|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट/i.test(lower)) {
    matched = findTile('mandi_crates');
  } else if (/\b(?:milk|dairy|cow)\b|ಹಾಲು|పాలు|பால்|പാൽ|दूध/i.test(lower)) {
    matched = findTile('dairy');
  } else if (/\b(?:kitchen|cook\s+today)\b|ಅಡುಗೆ|కిచెన్|சமையல்|കിച്ചൺ|किचन/i.test(lower)) {
    matched = findTile('customer_hub');
  }

  if (matched) {
    const ui = getDailyPulseUiStrings(lang);
    return {
      text: `${ui.pulseBarTitle} · ${matched.label}\n• ${matched.spokenDetail}`,
      spokenText: matched.spokenDetail,
      matchedTile: matched,
    };
  }

  return {
    text: snapshot.fullTextBriefing,
    spokenText: snapshot.fullSpokenBriefing,
    matchedTile: null,
  };
}
