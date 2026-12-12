import * as SQLite from 'expo-sqlite';
import { notifyDataChanged } from './dataChangeBus';
import {
  Crop,
  CropSchedule,
  CustomerBill,
  Entry,
  FarmProfile,
  FinanceEntry,
  Harvest,
  MarketRecord,
  Plot,
  VaultDocument,
} from './schema';
import {
  defaultDepositForContainer,
  ensureCrateCustodyTable,
  listCrateCustody,
  normalizeCrateContainerType,
  type CrateCustodyRecord,
} from './crateCustodyRepo';
import {
  ensureHarvestIntentsTable,
  listHarvestIntents,
  normalizeHarvestIntentSource,
  type HarvestIntentRecord,
} from './glutRadarRepo';
import {
  DEFAULT_CUSTOMER_MILK_RATE,
  ensureCustomerHubTables,
  listCustomerKitchenItems,
  listCustomerMilkEntries,
  normalizeKitchenItemStatus,
  normalizeKitchenStorageMode,
  type CustomerKitchenItem,
  type CustomerMilkEntry,
} from './customerHubRepo';
import {
  cleanIndianPhone,
  ensureWholesaleOrderTables,
  generatePoCode,
  generateRelayCode,
  listPurchaseOrders,
  listRelayOrders,
  listSuppliers,
  normalizePurchaseOrderStatus,
  normalizeRelayChannelType,
  normalizeRelayCounterpartyRole,
  normalizeRelayDirection,
  normalizeRelayOrderStatus,
  normalizeSupplierType,
  sanitizePoItems,
  sanitizeRelayItems,
  type TradeRelayOrder,
  type WholesalePurchaseOrder,
  type WholesaleSupplier,
} from './wholesaleOrdersRepo';
import {
  ensureSmartAlarmsTable,
  listSmartAlarms,
  normalizeHhmm,
  normalizeSmartAlarmCategory,
  normalizeSmartAlarmRole,
  type SmartAlarmRecord,
} from './smartAlarmsRepo';
import {
  ensureFarmDiaryProTables,
  listBreakEvenTargets,
  listMusterEntries,
  listRecentPumpLogs,
  normalizeMusterEntryType,
  type BorewellPumpLog,
  type FarmBreakEvenTarget,
  type FarmMusterEntry,
} from './farmDiaryProRepo';
import { normalizeAlarmRingtoneId } from '../services/alarmRingtoneService';
import {
  ensureDairyShieldTables,
  listDairyChillSessions,
  listDairyCows,
  listDairyDungChecks,
  listDairyWeightLogs,
  normalizeChillStatus,
  normalizeDungScore,
  normalizeDungSource,
  type DairyChillSessionRecord,
  type DairyCowRecord,
  type DairyDungCheckRecord,
  type DairyWeightLogRecord,
  type MilkPourRecord,
} from './dairyShieldRepo';
import { listCropSchedules } from './cropSchedulesRepo';
import {
  encodePaymentMethodColumn,
  listCustomerBills,
  normalizePaymentMethod,
  normalizePricingTier,
} from './customerBillsRepo';
import {
  listCustomerWallets,
  listWalletTransactions,
  normalizeWalletPhone,
  type CustomerWallet,
  type WalletTransaction,
} from './customerWalletsRepo';
import {
  computeSafeHarvestDate,
  listAllWorkspaceAttendance,
  listAllWorkspaceBatchEntries,
  listCropBatches,
  listFarmWorkers,
  listSprayLogs,
  type CropBatch,
  type CropBatchEntry,
  type FarmWorker,
  type SprayLog,
  type WorkerAttendance,
} from './farmOpsRepo';
import {
  computeExpectedCalvingDate,
  listColdStorageLots,
  listLivestockAnimals,
  normalizeLivestockSpecies,
  type ColdStorageLot,
  type LivestockAnimal,
} from './farmUtilityRepo';
import {
  calculateMandiPattiTotals,
  listHarvestPrebooks,
  listMandiPattis,
  normalizeHarvestGrade,
  normalizeMandiUnit,
  type HarvestPrebook,
  type MandiPatti,
} from './mandiPrebookRepo';
import { listMarketRecords } from './marketRecordsRepo';
import {
  generatePassportCode,
  listSafeHarvestPassports,
  normalizePassportGrade,
  normalizePassportPhiStatus,
  normalizePassportUnit,
  type SafeHarvestPassport,
} from './passportRepo';
import { getProfile } from './profileRepo';
import { listRateBookItems, normalizeRateBookUnit, type RateBookItem } from './rateBookRepo';
import { listVaultDocuments } from './vaultRepo';
import { uuidv4 } from '../utils/uuid';
import {
  loadVaaniPreferences,
  restoreVaaniPreferences,
  sanitizeVaaniPreferences,
  type VaaniPreferences,
} from '../vaani/vaaniPrefs';

export const BACKUP_FORMAT = 'bhoomishakti-backup';
export const BACKUP_VERSION = 4;

export type BackupData = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  farmProfile: FarmProfile | null;
  plots: Plot[];
  crops: Crop[];
  diaryEntries: Entry[];
  financeEntries: FinanceEntry[];
  harvests: Harvest[];
  marketRecords: MarketRecord[];
  cropSchedules: CropSchedule[];
  vaultDocuments: VaultDocument[];
  customerBills: CustomerBill[];
  rateBookItems: RateBookItem[];
  customerWallets?: CustomerWallet[];
  walletTransactions?: WalletTransaction[];
  cropBatches?: CropBatch[];
  cropBatchEntries?: CropBatchEntry[];
  farmWorkers?: FarmWorker[];
  workerAttendance?: WorkerAttendance[];
  sprayLogs?: SprayLog[];
  mandiPattis?: MandiPatti[];
  harvestPrebooks?: HarvestPrebook[];
  livestockAnimals?: LivestockAnimal[];
  coldStorageLots?: ColdStorageLot[];
  safeHarvestPassports?: SafeHarvestPassport[];
  crateCustody?: CrateCustodyRecord[];
  harvestIntents?: HarvestIntentRecord[];
  milkPours?: MilkPourRecord[];
  dairyCows?: DairyCowRecord[];
  dairyWeightLogs?: DairyWeightLogRecord[];
  dairyDungChecks?: DairyDungCheckRecord[];
  dairyChillSessions?: DairyChillSessionRecord[];
  customerMilkPassbook?: CustomerMilkEntry[];
  customerKitchenItems?: CustomerKitchenItem[];
  wholesaleSuppliers?: WholesaleSupplier[];
  wholesalePurchaseOrders?: WholesalePurchaseOrder[];
  tradeRelayOrders?: TradeRelayOrder[];
  smartAlarms?: SmartAlarmRecord[];
  farmBreakEvenTargets?: FarmBreakEvenTarget[];
  farmMusterEntries?: FarmMusterEntry[];
  borewellPumpLogs?: BorewellPumpLog[];
  vaaniPreferences?: VaaniPreferences | null;
};

export type BackupCounts = {
  farmProfile: number;
  plots: number;
  crops: number;
  diaryEntries: number;
  financeEntries: number;
  harvests: number;
  marketRecords: number;
  cropSchedules: number;
  vaultDocuments: number;
  customerBills: number;
  rateBookItems: number;
  customerWallets: number;
  walletTransactions: number;
  cropBatches: number;
  farmWorkers: number;
  sprayLogs: number;
  mandiPattis: number;
  harvestPrebooks: number;
  livestockAnimals: number;
  coldStorageLots: number;
  safeHarvestPassports: number;
  crateCustody: number;
  harvestIntents: number;
  milkPours: number;
  dairyCows: number;
  dairyWeightLogs: number;
  dairyDungChecks: number;
  dairyChillSessions: number;
  customerMilkPassbook: number;
  customerKitchenItems: number;
  wholesaleSuppliers: number;
  wholesalePurchaseOrders: number;
  tradeRelayOrders: number;
  smartAlarms: number;
  farmBreakEvenTargets: number;
  farmMusterEntries: number;
  borewellPumpLogs: number;
};

type MilkPourDbRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  pour_date: string | null;
  shift: string | null;
  animal_type: string | null;
  litres: number | null;
  fat: number | null;
  snf: number | null;
  clr: number | null;
  rate_per_litre: number | null;
  total_amount: number | null;
  amcs_synced: number | null;
  subsidy_paid: number | null;
  society_name: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeNonNeg(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

async function listAllMilkPoursForBackup(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string
): Promise<MilkPourRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<MilkPourDbRow>(
    `SELECT * FROM milk_pours
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY pour_date DESC, created_at DESC`,
    safeWs,
    ownerId
  );
  const now = new Date().toISOString();
  return rows.map(row => {
    const litres = safeNonNeg(row.litres);
    const rate = safeNonNeg(row.rate_per_litre);
    const storedTotal = safeNonNeg(row.total_amount);
    return {
      id: row.id,
      ownerId: row.owner_id ?? null,
      workspaceId: row.workspace_id || 'default',
      pourDate: (row.pour_date || '').trim() || now.slice(0, 10),
      shift: row.shift === 'evening' ? 'evening' : 'morning',
      animalType: row.animal_type === 'buffalo' ? 'buffalo' : 'cow',
      litres,
      fat: safeNonNeg(row.fat),
      snf: safeNonNeg(row.snf),
      clr: safeNonNeg(row.clr),
      ratePerLitre: rate,
      totalAmount: storedTotal > 0 ? storedTotal : round2(litres * rate),
      amcsSynced: Number(row.amcs_synced) === 1,
      subsidyPaid: Number(row.subsidy_paid) === 1,
      societyName: (row.society_name || '').trim(),
      notes: (row.notes || '').trim(),
      createdAt: row.created_at || now,
      updatedAt: row.updated_at || row.created_at || now,
    };
  });
}

export function countBackup(data: BackupData): BackupCounts {
  return {
    farmProfile: data.farmProfile ? 1 : 0,
    plots: data.plots.length,
    crops: data.crops.length,
    diaryEntries: data.diaryEntries.length,
    financeEntries: data.financeEntries.length,
    harvests: data.harvests.length,
    marketRecords: (data.marketRecords ?? []).length,
    cropSchedules: (data.cropSchedules ?? []).length,
    vaultDocuments: (data.vaultDocuments ?? []).length,
    customerBills: (data.customerBills ?? []).length,
    rateBookItems: (data.rateBookItems ?? []).length,
    customerWallets: (data.customerWallets ?? []).length,
    walletTransactions: (data.walletTransactions ?? []).length,
    cropBatches: (data.cropBatches ?? []).length,
    farmWorkers: (data.farmWorkers ?? []).length,
    sprayLogs: (data.sprayLogs ?? []).length,
    mandiPattis: (data.mandiPattis ?? []).length,
    harvestPrebooks: (data.harvestPrebooks ?? []).length,
    livestockAnimals: (data.livestockAnimals ?? []).length,
    coldStorageLots: (data.coldStorageLots ?? []).length,
    safeHarvestPassports: (data.safeHarvestPassports ?? []).length,
    crateCustody: (data.crateCustody ?? []).length,
    harvestIntents: (data.harvestIntents ?? []).length,
    milkPours: (data.milkPours ?? []).length,
    dairyCows: (data.dairyCows ?? []).length,
    dairyWeightLogs: (data.dairyWeightLogs ?? []).length,
    dairyDungChecks: (data.dairyDungChecks ?? []).length,
    dairyChillSessions: (data.dairyChillSessions ?? []).length,
    customerMilkPassbook: (data.customerMilkPassbook ?? []).length,
    customerKitchenItems: (data.customerKitchenItems ?? []).length,
    wholesaleSuppliers: (data.wholesaleSuppliers ?? []).length,
    wholesalePurchaseOrders: (data.wholesalePurchaseOrders ?? []).length,
    tradeRelayOrders: (data.tradeRelayOrders ?? []).length,
    smartAlarms: (data.smartAlarms ?? []).length,
    farmBreakEvenTargets: (data.farmBreakEvenTargets ?? []).length,
    farmMusterEntries: (data.farmMusterEntries ?? []).length,
    borewellPumpLogs: (data.borewellPumpLogs ?? []).length,
  };
}

// Scoped to the active owner and workspace — a backup never includes another local
// account's or workspace's data.
export async function buildBackup(db: SQLite.SQLiteDatabase, ownerId: string | null, workspaceId: string = 'default'): Promise<BackupData> {
  const [
    farmProfile,
    plots,
    crops,
    diaryEntries,
    financeEntries,
    harvests,
    marketRecords,
    cropSchedules,
    vaultDocuments,
    customerBills,
    rateBookItems,
    customerWallets,
    walletTransactions,
    cropBatches,
    cropBatchEntries,
    farmWorkers,
    workerAttendance,
    sprayLogs,
    mandiPattis,
    harvestPrebooks,
    livestockAnimals,
    coldStorageLots,
    safeHarvestPassports,
    crateCustody,
    harvestIntents,
    milkPours,
    dairyCows,
    dairyWeightLogs,
    dairyDungChecks,
    dairyChillSessions,
    customerMilkPassbook,
    customerKitchenItems,
    wholesaleSuppliers,
    wholesalePurchaseOrders,
    tradeRelayOrders,
    smartAlarms,
    farmBreakEvenTargets,
    farmMusterEntries,
    borewellPumpLogs,
    vaaniPreferences,
  ] = await Promise.all([
    getProfile(db, ownerId, workspaceId),
    db.getAllAsync<Plot>('SELECT * FROM plots WHERE deletedAt IS NULL AND (userId IS ?) AND workspaceId = ?', ownerId, workspaceId),
    db.getAllAsync<Crop>('SELECT * FROM crops WHERE deletedAt IS NULL AND (userId IS ?) AND workspaceId = ?', ownerId, workspaceId),
    db.getAllAsync<Entry>('SELECT * FROM diary_entries WHERE deletedAt IS NULL AND (userId IS ?) AND workspaceId = ?', ownerId, workspaceId),
    db.getAllAsync<FinanceEntry>('SELECT * FROM finance_entries WHERE deletedAt IS NULL AND (userId IS ?) AND workspaceId = ?', ownerId, workspaceId),
    db.getAllAsync<Harvest>('SELECT * FROM harvests WHERE deletedAt IS NULL AND (userId IS ?) AND workspaceId = ?', ownerId, workspaceId),
    listMarketRecords(db, ownerId, workspaceId),
    listCropSchedules(db, workspaceId),
    listVaultDocuments(db, workspaceId),
    listCustomerBills(db, workspaceId),
    listRateBookItems(db, workspaceId),
    listCustomerWallets(db, workspaceId),
    listWalletTransactions(db, workspaceId),
    listCropBatches(db, workspaceId),
    listAllWorkspaceBatchEntries(db, workspaceId),
    listFarmWorkers(db, workspaceId),
    listAllWorkspaceAttendance(db, workspaceId),
    listSprayLogs(db, workspaceId),
    listMandiPattis(db, workspaceId),
    listHarvestPrebooks(db, workspaceId),
    listLivestockAnimals(db, workspaceId),
    listColdStorageLots(db, workspaceId),
    listSafeHarvestPassports(db, workspaceId),
    listCrateCustody(db, ownerId, workspaceId),
    listHarvestIntents(db, ownerId, workspaceId),
    listAllMilkPoursForBackup(db, ownerId, workspaceId),
    listDairyCows(db, ownerId, workspaceId),
    listDairyWeightLogs(db, ownerId, workspaceId),
    listDairyDungChecks(db, ownerId, workspaceId),
    listDairyChillSessions(db, ownerId, workspaceId),
    listCustomerMilkEntries(db, ownerId, workspaceId, 500),
    listCustomerKitchenItems(db, ownerId, workspaceId, 500),
    listSuppliers(db, workspaceId),
    listPurchaseOrders(db, workspaceId, 500),
    listRelayOrders(db, workspaceId, 500),
    listSmartAlarms(db, workspaceId),
    listBreakEvenTargets(db, ownerId, workspaceId),
    listMusterEntries(db, ownerId, workspaceId, 500),
    listRecentPumpLogs(db, ownerId, workspaceId, 250),
    loadVaaniPreferences(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    farmProfile: farmProfile ?? null,
    plots,
    crops,
    diaryEntries,
    financeEntries,
    harvests,
    marketRecords,
    cropSchedules,
    vaultDocuments,
    customerBills,
    rateBookItems,
    customerWallets,
    walletTransactions,
    cropBatches,
    cropBatchEntries,
    farmWorkers,
    workerAttendance,
    sprayLogs,
    mandiPattis,
    harvestPrebooks,
    livestockAnimals,
    coldStorageLots,
    safeHarvestPassports,
    crateCustody,
    harvestIntents,
    milkPours,
    dairyCows,
    dairyWeightLogs,
    dairyDungChecks,
    dairyChillSessions,
    customerMilkPassbook,
    customerKitchenItems,
    wholesaleSuppliers,
    wholesalePurchaseOrders,
    tradeRelayOrders,
    smartAlarms,
    farmBreakEvenTargets,
    farmMusterEntries,
    borewellPumpLogs,
    vaaniPreferences,
  };
}

// Validates shape only (not exhaustively) before anything touches the DB.
// Backward-compatible with v1/v2/v3 backups where newer collections were absent.
export function parseBackup(text: string): BackupData {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('invalid-json');
  }
  const obj = json as Record<string, unknown>;
  if (
    typeof json !== 'object' || json === null ||
    obj.format !== BACKUP_FORMAT ||
    !Array.isArray(obj.plots) ||
    !Array.isArray(obj.crops) ||
    !Array.isArray(obj.diaryEntries) ||
    !Array.isArray(obj.financeEntries) ||
    !Array.isArray(obj.harvests) ||
    (obj.marketRecords !== undefined && !Array.isArray(obj.marketRecords)) ||
    (obj.cropSchedules !== undefined && !Array.isArray(obj.cropSchedules)) ||
    (obj.vaultDocuments !== undefined && !Array.isArray(obj.vaultDocuments)) ||
    (obj.customerBills !== undefined && !Array.isArray(obj.customerBills)) ||
    (obj.rateBookItems !== undefined && !Array.isArray(obj.rateBookItems)) ||
    (obj.customerWallets !== undefined && !Array.isArray(obj.customerWallets)) ||
    (obj.walletTransactions !== undefined && !Array.isArray(obj.walletTransactions)) ||
    (obj.cropBatches !== undefined && !Array.isArray(obj.cropBatches)) ||
    (obj.cropBatchEntries !== undefined && !Array.isArray(obj.cropBatchEntries)) ||
    (obj.farmWorkers !== undefined && !Array.isArray(obj.farmWorkers)) ||
    (obj.workerAttendance !== undefined && !Array.isArray(obj.workerAttendance)) ||
    (obj.sprayLogs !== undefined && !Array.isArray(obj.sprayLogs)) ||
    (obj.mandiPattis !== undefined && !Array.isArray(obj.mandiPattis)) ||
    (obj.harvestPrebooks !== undefined && !Array.isArray(obj.harvestPrebooks)) ||
    (obj.livestockAnimals !== undefined && !Array.isArray(obj.livestockAnimals)) ||
    (obj.coldStorageLots !== undefined && !Array.isArray(obj.coldStorageLots)) ||
    (obj.safeHarvestPassports !== undefined && !Array.isArray(obj.safeHarvestPassports)) ||
    (obj.crateCustody !== undefined && !Array.isArray(obj.crateCustody)) ||
    (obj.harvestIntents !== undefined && !Array.isArray(obj.harvestIntents)) ||
    (obj.milkPours !== undefined && !Array.isArray(obj.milkPours)) ||
    (obj.dairyCows !== undefined && !Array.isArray(obj.dairyCows)) ||
    (obj.dairyWeightLogs !== undefined && !Array.isArray(obj.dairyWeightLogs)) ||
    (obj.dairyDungChecks !== undefined && !Array.isArray(obj.dairyDungChecks)) ||
    (obj.dairyChillSessions !== undefined && !Array.isArray(obj.dairyChillSessions)) ||
    (obj.customerMilkPassbook !== undefined && !Array.isArray(obj.customerMilkPassbook)) ||
    (obj.customerKitchenItems !== undefined && !Array.isArray(obj.customerKitchenItems)) ||
    (obj.wholesaleSuppliers !== undefined && !Array.isArray(obj.wholesaleSuppliers)) ||
    (obj.wholesalePurchaseOrders !== undefined && !Array.isArray(obj.wholesalePurchaseOrders)) ||
    (obj.tradeRelayOrders !== undefined && !Array.isArray(obj.tradeRelayOrders)) ||
    (obj.smartAlarms !== undefined && !Array.isArray(obj.smartAlarms)) ||
    (obj.farmBreakEvenTargets !== undefined && !Array.isArray(obj.farmBreakEvenTargets)) ||
    (obj.farmMusterEntries !== undefined && !Array.isArray(obj.farmMusterEntries)) ||
    (obj.borewellPumpLogs !== undefined && !Array.isArray(obj.borewellPumpLogs))
  ) {
    throw new Error('invalid-shape');
  }
  return {
    ...(obj as BackupData),
    marketRecords: Array.isArray(obj.marketRecords) ? (obj.marketRecords as MarketRecord[]) : [],
    cropSchedules: Array.isArray(obj.cropSchedules) ? (obj.cropSchedules as CropSchedule[]) : [],
    vaultDocuments: Array.isArray(obj.vaultDocuments) ? (obj.vaultDocuments as VaultDocument[]) : [],
    customerBills: Array.isArray(obj.customerBills) ? (obj.customerBills as CustomerBill[]) : [],
    rateBookItems: Array.isArray(obj.rateBookItems) ? (obj.rateBookItems as RateBookItem[]) : [],
    customerWallets: Array.isArray(obj.customerWallets) ? (obj.customerWallets as CustomerWallet[]) : [],
    walletTransactions: Array.isArray(obj.walletTransactions) ? (obj.walletTransactions as WalletTransaction[]) : [],
    cropBatches: Array.isArray(obj.cropBatches) ? (obj.cropBatches as CropBatch[]) : [],
    cropBatchEntries: Array.isArray(obj.cropBatchEntries) ? (obj.cropBatchEntries as CropBatchEntry[]) : [],
    farmWorkers: Array.isArray(obj.farmWorkers) ? (obj.farmWorkers as FarmWorker[]) : [],
    workerAttendance: Array.isArray(obj.workerAttendance) ? (obj.workerAttendance as WorkerAttendance[]) : [],
    sprayLogs: Array.isArray(obj.sprayLogs) ? (obj.sprayLogs as SprayLog[]) : [],
    mandiPattis: Array.isArray(obj.mandiPattis) ? (obj.mandiPattis as MandiPatti[]) : [],
    harvestPrebooks: Array.isArray(obj.harvestPrebooks) ? (obj.harvestPrebooks as HarvestPrebook[]) : [],
    livestockAnimals: Array.isArray(obj.livestockAnimals) ? (obj.livestockAnimals as LivestockAnimal[]) : [],
    coldStorageLots: Array.isArray(obj.coldStorageLots) ? (obj.coldStorageLots as ColdStorageLot[]) : [],
    safeHarvestPassports: Array.isArray(obj.safeHarvestPassports)
      ? (obj.safeHarvestPassports as SafeHarvestPassport[])
      : [],
    crateCustody: Array.isArray(obj.crateCustody)
      ? (obj.crateCustody as CrateCustodyRecord[])
      : [],
    harvestIntents: Array.isArray(obj.harvestIntents)
      ? (obj.harvestIntents as HarvestIntentRecord[])
      : [],
    milkPours: Array.isArray(obj.milkPours)
      ? (obj.milkPours as MilkPourRecord[])
      : [],
    dairyCows: Array.isArray(obj.dairyCows)
      ? (obj.dairyCows as DairyCowRecord[])
      : [],
    dairyWeightLogs: Array.isArray(obj.dairyWeightLogs)
      ? (obj.dairyWeightLogs as DairyWeightLogRecord[])
      : [],
    dairyDungChecks: Array.isArray(obj.dairyDungChecks)
      ? (obj.dairyDungChecks as DairyDungCheckRecord[])
      : [],
    dairyChillSessions: Array.isArray(obj.dairyChillSessions)
      ? (obj.dairyChillSessions as DairyChillSessionRecord[])
      : [],
    customerMilkPassbook: Array.isArray(obj.customerMilkPassbook)
      ? (obj.customerMilkPassbook as CustomerMilkEntry[])
      : [],
    customerKitchenItems: Array.isArray(obj.customerKitchenItems)
      ? (obj.customerKitchenItems as CustomerKitchenItem[])
      : [],
    wholesaleSuppliers: Array.isArray(obj.wholesaleSuppliers)
      ? (obj.wholesaleSuppliers as WholesaleSupplier[])
      : [],
    wholesalePurchaseOrders: Array.isArray(obj.wholesalePurchaseOrders)
      ? (obj.wholesalePurchaseOrders as WholesalePurchaseOrder[])
      : [],
    tradeRelayOrders: Array.isArray(obj.tradeRelayOrders)
      ? (obj.tradeRelayOrders as TradeRelayOrder[])
      : [],
    smartAlarms: Array.isArray(obj.smartAlarms)
      ? (obj.smartAlarms as SmartAlarmRecord[])
      : [],
    farmBreakEvenTargets: Array.isArray(obj.farmBreakEvenTargets)
      ? (obj.farmBreakEvenTargets as FarmBreakEvenTarget[])
      : [],
    farmMusterEntries: Array.isArray(obj.farmMusterEntries)
      ? (obj.farmMusterEntries as FarmMusterEntry[])
      : [],
    borewellPumpLogs: Array.isArray(obj.borewellPumpLogs)
      ? (obj.borewellPumpLogs as BorewellPumpLog[])
      : [],
    vaaniPreferences:
      obj.vaaniPreferences && typeof obj.vaaniPreferences === 'object'
        ? sanitizeVaaniPreferences(obj.vaaniPreferences)
        : null,
  };
}

// Replaces only the *active owner's and workspace's* rows with the backup's contents, inside
// one transaction (all-or-nothing).
export async function restoreBackup(db: SQLite.SQLiteDatabase, data: BackupData, ownerId: string | null, workspaceId: string = 'default'): Promise<void> {
  await ensureCrateCustodyTable(db);
  await ensureHarvestIntentsTable(db);
  await ensureDairyShieldTables(db);
  await ensureCustomerHubTables(db);
  await ensureWholesaleOrderTables(db);
  await ensureSmartAlarmsTable(db);
  await ensureFarmDiaryProTables(db);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'DELETE FROM market_vegetable_items WHERE recordId IN (SELECT id FROM market_records WHERE (userId IS ?) AND workspaceId = ?)',
      ownerId, workspaceId
    );
    await db.runAsync(
      'DELETE FROM market_expenses WHERE recordId IN (SELECT id FROM market_records WHERE (userId IS ?) AND workspaceId = ?)',
      ownerId, workspaceId
    );
    await db.runAsync('DELETE FROM market_records WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM customer_bills WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM rate_book_items WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM customer_wallets WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM wallet_transactions WHERE workspaceId = ?', workspaceId);
    await db.runAsync(
      'DELETE FROM crop_batch_entries WHERE batchId IN (SELECT id FROM crop_batches WHERE workspaceId = ?)',
      workspaceId
    );
    await db.runAsync('DELETE FROM crop_batches WHERE workspaceId = ?', workspaceId);
    await db.runAsync(
      'DELETE FROM worker_attendance WHERE workerId IN (SELECT id FROM farm_workers WHERE workspaceId = ?)',
      workspaceId
    );
    await db.runAsync('DELETE FROM farm_workers WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM spray_logs WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM mandi_pattis WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM harvest_prebooks WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM livestock_animals WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM cold_storage_lots WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM safe_harvest_passports WHERE workspaceId = ?', workspaceId);
    await db.runAsync(
      'DELETE FROM crate_custody WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM harvest_intents WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM milk_pours WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM dairy_cows WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM dairy_weight_logs WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM dairy_dung_checks WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM dairy_chill_sessions WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM customer_milk_passbook WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync(
      'DELETE FROM customer_kitchen_items WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)',
      workspaceId,
      ownerId
    );
    await db.runAsync('DELETE FROM wholesale_suppliers WHERE workspace_id = ?', workspaceId);
    await db.runAsync('DELETE FROM wholesale_purchase_orders WHERE workspace_id = ?', workspaceId);
    await db.runAsync('DELETE FROM trade_relay_orders WHERE workspace_id = ?', workspaceId);
    await db.runAsync('DELETE FROM smart_alarms WHERE workspace_id = ?', workspaceId);
    await db.runAsync('DELETE FROM farm_break_even_targets WHERE (owner_id IS ?) AND workspace_id = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM farm_muster_entries WHERE (owner_id IS ?) AND workspace_id = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM borewell_pump_logs WHERE (owner_id IS ?) AND workspace_id = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM crop_schedules WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM vault_documents WHERE workspaceId = ?', workspaceId);
    await db.runAsync('DELETE FROM harvests WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM finance_entries WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM diary_entries WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM crops WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync('DELETE FROM plots WHERE (userId IS ?) AND workspaceId = ?', ownerId, workspaceId);
    await db.runAsync(
      "DELETE FROM farm_profile WHERE workspaceId = ? AND COALESCE(userId, '') = COALESCE(?, '')",
      workspaceId, ownerId
    );

    if (data.farmProfile) {
      const p = data.farmProfile;
      await db.runAsync(
        `INSERT INTO farm_profile (
           farmName, farmerName, village, taluk, district, state,
           totalArea, areaUnit, upiId, paymentScanner1Uri, paymentScanner2Uri, paymentScanner3Uri,
           shopName, ownerName, shopPhone,
           updatedAt, userId, workspaceId
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.farmName ?? '',
        p.farmerName ?? '',
        p.village ?? '',
        p.taluk ?? '',
        p.district ?? '',
        p.state ?? '',
        p.totalArea ?? null,
        p.areaUnit ?? 'acres',
        p.upiId ?? null,
        p.paymentScanner1Uri ?? null,
        p.paymentScanner2Uri ?? null,
        p.paymentScanner3Uri ?? null,
        p.shopName ?? null,
        p.ownerName ?? null,
        p.shopPhone ?? null,
        p.updatedAt ?? new Date().toISOString(),
        ownerId,
        workspaceId
      );
    }

    const plotIdMap = new Map<number, number>();
    for (const plot of data.plots) {
      const result = await db.runAsync(
        'INSERT INTO plots (name, area, areaUnit, notes, createdAt, updatedAt, uuid, userId, workspaceId, deletedAt, lastSyncedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)',
        plot.name, plot.area, plot.areaUnit, plot.notes, plot.createdAt, plot.updatedAt, plot.uuid ?? uuidv4(), ownerId, workspaceId
      );
      plotIdMap.set(plot.id, result.lastInsertRowId);
    }

    const cropIdMap = new Map<number, number>();
    for (const crop of data.crops) {
      const mappedPlotId = crop.plotId !== null ? (plotIdMap.get(crop.plotId) ?? null) : null;
      const result = await db.runAsync(
        `INSERT INTO crops (cropName, season, plotId, sowingDate, expectedHarvestDate, createdAt, updatedAt, uuid, userId, workspaceId, deletedAt, lastSyncedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        crop.cropName, crop.season, mappedPlotId, crop.sowingDate, crop.expectedHarvestDate, crop.createdAt, crop.updatedAt, crop.uuid ?? uuidv4(), ownerId, workspaceId
      );
      cropIdMap.set(crop.id, result.lastInsertRowId);
    }

    for (const entry of data.diaryEntries) {
      const mappedPlotId = entry.plotId !== null ? (plotIdMap.get(entry.plotId) ?? null) : null;
      const mappedCropId = entry.cropId !== null ? (cropIdMap.get(entry.cropId) ?? null) : null;
      await db.runAsync(
        `INSERT INTO diary_entries (title, category, note, createdAt, updatedAt, plotId, cropId, uuid, userId, workspaceId, deletedAt, lastSyncedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        entry.title, entry.category, entry.note, entry.createdAt, entry.updatedAt, mappedPlotId, mappedCropId, entry.uuid ?? uuidv4(), ownerId, workspaceId
      );
    }
    for (const fin of data.financeEntries) {
      await db.runAsync(
        'INSERT INTO finance_entries (type, amount, category, date, notes, createdAt, updatedAt, uuid, userId, workspaceId, deletedAt, lastSyncedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)',
        fin.type, fin.amount, fin.category, fin.date, fin.notes, fin.createdAt, fin.updatedAt, fin.uuid ?? uuidv4(), ownerId, workspaceId
      );
    }
    for (const h of data.harvests) {
      const mappedPlotId = h.plotId !== null ? (plotIdMap.get(h.plotId) ?? null) : null;
      const mappedCropId = h.cropId !== null ? (cropIdMap.get(h.cropId) ?? null) : null;
      await db.runAsync(
        `INSERT INTO harvests (cropId, plotId, harvestDate, quantity, quantityUnit, sellingPrice, buyer, notes, createdAt, updatedAt, uuid, userId, workspaceId, deletedAt, lastSyncedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        mappedCropId, mappedPlotId, h.harvestDate, h.quantity, h.quantityUnit, h.sellingPrice, h.buyer, h.notes, h.createdAt, h.updatedAt, h.uuid ?? uuidv4(), ownerId, workspaceId
      );
    }

    const now = new Date().toISOString();
    for (const rec of data.marketRecords ?? []) {
      const result = await db.runAsync(
        `INSERT INTO market_records (
          uuid, userId, workspaceId,
          marketDate, marketOpenTime,
          state, district, taluk, village, marketName,
          grossIncome, totalExpense, netProfit,
          paymentStatus, pendingAmount, agentName,
          cratesSent, cratesReturned,
          pattiPhotoUri, notes,
          customItemsNote, buyerIncome, buyerExpense, settledAmount,
          createdAt, updatedAt, deletedAt, lastSyncedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        rec.uuid ?? uuidv4(),
        ownerId,
        workspaceId,
        rec.marketDate,
        rec.marketOpenTime ?? '03:30',
        rec.state ?? '',
        rec.district ?? '',
        rec.taluk ?? '',
        rec.village ?? '',
        rec.marketName ?? '',
        rec.grossIncome ?? 0,
        rec.totalExpense ?? 0,
        rec.netProfit ?? 0,
        rec.paymentStatus ?? 'cash',
        rec.pendingAmount ?? 0,
        rec.agentName ?? '',
        rec.cratesSent ?? 0,
        rec.cratesReturned ?? 0,
        rec.pattiPhotoUri ?? null,
        rec.notes ?? '',
        rec.customItemsNote ?? null,
        rec.buyerIncome ?? 0,
        rec.buyerExpense ?? 0,
        rec.settledAmount ?? 0,
        rec.createdAt ?? now,
        rec.updatedAt ?? now
      );
      const recordId = result.lastInsertRowId;

      for (let i = 0; i < (rec.vegetables ?? []).length; i += 1) {
        const veg = rec.vegetables[i];
        await db.runAsync(
          `INSERT INTO market_vegetable_items (
            recordId, vegetableName, grade, unit, quantity, weightPerUnitKg, ratePerUnit, totalAmount, sortOrder
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          recordId,
          veg.vegetableName ?? '',
          veg.grade ?? '',
          veg.unit ?? 'box',
          veg.quantity ?? 0,
          veg.weightPerUnitKg ?? null,
          veg.ratePerUnit ?? 0,
          veg.totalAmount ?? 0,
          veg.sortOrder ?? i
        );
      }

      for (let i = 0; i < (rec.expenses ?? []).length; i += 1) {
        const exp = rec.expenses[i];
        await db.runAsync(
          `INSERT INTO market_expenses (
            recordId, label, isPercentage, percentageValue, amount, sortOrder
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          recordId,
          exp.label ?? '',
          exp.isPercentage ? 1 : 0,
          exp.percentageValue ?? null,
          exp.amount ?? 0,
          exp.sortOrder ?? i
        );
      }
    }

    for (const sch of data.cropSchedules ?? []) {
      await db.runAsync(
        `INSERT OR REPLACE INTO crop_schedules (id, workspaceId, cropName, sowingDate, totalDays, createdAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        sch.id || uuidv4(),
        workspaceId,
        sch.cropName,
        sch.sowingDate,
        sch.totalDays ?? null,
        sch.createdAt ?? now
      );
    }

    for (const doc of data.vaultDocuments ?? []) {
      await db.runAsync(
        `INSERT OR REPLACE INTO vault_documents (
           id, workspaceId, title, category, localUri, capturedAt,
           warrantyExpiryDate, warrantyItemName, warrantyAlertDaysBefore
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        doc.id || uuidv4(),
        workspaceId,
        doc.title,
        doc.category,
        doc.localUri,
        doc.capturedAt ?? now,
        doc.warrantyExpiryDate ?? null,
        doc.warrantyItemName ?? null,
        doc.warrantyAlertDaysBefore ?? null
      );
    }

    for (const bill of data.customerBills ?? []) {
      const itemsJson =
        typeof bill.itemsJson === 'string'
          ? bill.itemsJson
          : JSON.stringify(Array.isArray(bill.items) ? bill.items : []);
      const safeStatus =
        bill.status === 'paid' || bill.status === 'cancelled' ? bill.status : 'pending';
      const totalAmount = Number(bill.totalAmount) || 0;
      const subtotalAmount =
        bill.subtotalAmount != null ? Number(bill.subtotalAmount) || 0 : totalAmount;
      const discountType =
        bill.discountType === 'percent' || bill.discountType === 'flat'
          ? bill.discountType
          : 'none';
      const discountValue = Number(bill.discountValue) || 0;
      const discountAmount = Number(bill.discountAmount) || 0;
      const paymentMode =
        bill.paymentMode === 'partial' || bill.paymentMode === 'udhaar'
          ? bill.paymentMode
          : 'paid';
      const paidAmount =
        bill.paidAmount != null
          ? Number(bill.paidAmount) || 0
          : safeStatus === 'paid'
            ? totalAmount
            : 0;
      const balanceDue =
        bill.balanceDue != null
          ? Number(bill.balanceDue) || 0
          : Math.max(0, totalAmount - paidAmount);
      const containerType = bill.containerType === 'crate' ? 'crate' : 'gunny_bag';
      const containerQty = Math.max(0, Math.floor(Number(bill.containerQty) || 0));
      const containerDepositPerUnit = Number(bill.containerDepositPerUnit) || 0;
      const containerDepositTotal =
        bill.containerDepositTotal != null
          ? Number(bill.containerDepositTotal) || 0
          : containerQty * containerDepositPerUnit;
      const containerReturnBy = bill.containerReturnBy ?? null;
      const containerReturnedQty = Math.max(0, Math.floor(Number(bill.containerReturnedQty) || 0));
      const containerRefundedAmount = Number(bill.containerRefundedAmount) || 0;
      const normalizedMethod = normalizePaymentMethod(bill.paymentMethod);
      const paymentMethod = encodePaymentMethodColumn(
        normalizedMethod,
        bill.cashPaidAmount,
        bill.upiPaidAmount
      );
      const pricingTier = normalizePricingTier(bill.pricingTier);
      const customerPhone = bill.customerPhone?.trim() || null;
      const walletUsed = Math.max(0, Number(bill.walletUsed) || 0);
      const walletCredited = Math.max(0, Number(bill.walletCredited) || 0);

      await db.runAsync(
        `INSERT INTO customer_bills (
           workspaceId, billCode, customerName, itemsJson, totalAmount, status, createdAt,
           subtotalAmount, discountType, discountValue, discountAmount,
           paymentMode, paidAmount, balanceDue,
           containerType, containerQty, containerDepositPerUnit, containerDepositTotal,
           containerReturnBy, containerReturnedQty, containerRefundedAmount,
           paymentMethod, pricingTier, customerPhone, walletUsed, walletCredited
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        workspaceId,
        bill.billCode || `BILL-${Date.now()}`,
        bill.customerName ?? null,
        itemsJson,
        totalAmount,
        safeStatus,
        bill.createdAt ?? now,
        subtotalAmount,
        discountType,
        discountValue,
        discountAmount,
        paymentMode,
        paidAmount,
        balanceDue,
        containerType,
        containerQty,
        containerDepositPerUnit,
        containerDepositTotal,
        containerReturnBy,
        containerReturnedQty,
        containerRefundedAmount,
        paymentMethod,
        pricingTier,
        customerPhone,
        walletUsed,
        walletCredited
      );
    }

    for (const item of data.rateBookItems ?? []) {
      const name = String(item?.name ?? '').trim();
      if (!name) continue;
      const retail = Number(item.retailPrice);
      const wholesale = Number(item.wholesalePrice);
      const cost = item.costPrice != null ? Number(item.costPrice) : NaN;
      await db.runAsync(
        `INSERT OR REPLACE INTO rate_book_items (
           id, workspaceId, name, unit, retailPrice, wholesalePrice, costPrice, createdAt, updatedAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id || uuidv4(),
        workspaceId,
        name,
        normalizeRateBookUnit(item.unit),
        Number.isFinite(retail) && retail > 0 ? retail : 0,
        Number.isFinite(wholesale) && wholesale > 0 ? wholesale : 0,
        Number.isFinite(cost) && cost > 0 ? cost : null,
        item.createdAt || now,
        item.updatedAt || item.createdAt || now
      );
    }

    for (const wallet of data.customerWallets ?? []) {
      const phone = normalizeWalletPhone(wallet?.phone);
      if (!phone) continue;
      const bal = Number(wallet.balance);
      await db.runAsync(
        `INSERT OR REPLACE INTO customer_wallets (
           phone, workspaceId, customerName, balance, updatedAt
         ) VALUES (?, ?, ?, ?, ?)`,
        phone,
        workspaceId,
        wallet.customerName?.trim() || null,
        Number.isFinite(bal) && bal > 0 ? Math.round(bal * 100) / 100 : 0,
        wallet.updatedAt || now
      );
    }

    for (const txn of data.walletTransactions ?? []) {
      const phone = normalizeWalletPhone(txn?.phone);
      if (!phone) continue;
      const amt = Number(txn.amount);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO wallet_transactions (
           id, workspaceId, phone, type, amount, billId, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        txn.id || uuidv4(),
        workspaceId,
        phone,
        txn.type === 'redeem' ? 'redeem' : 'credit',
        Math.round(amt * 100) / 100,
        txn.billId != null ? Number(txn.billId) : null,
        txn.note?.trim() || null,
        txn.createdAt || now
      );
    }

    const batchIds = new Set<string>();
    for (const batch of data.cropBatches ?? []) {
      const cropName = String(batch?.cropName ?? '').trim();
      if (!cropName) continue;
      const id = batch.id || uuidv4();
      batchIds.add(id);
      await db.runAsync(
        `INSERT OR REPLACE INTO crop_batches (
           id, workspaceId, cropName, season, areaValue, areaUnit, expectedYieldKg, status, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        workspaceId,
        cropName,
        batch.season?.trim() || '',
        Math.max(0, Number(batch.areaValue) || 0),
        batch.areaUnit === 'gunta' ? 'gunta' : 'acre',
        Math.max(0, Number(batch.expectedYieldKg) || 0),
        batch.status === 'harvested' ? 'harvested' : 'active',
        batch.createdAt || now
      );
    }

    for (const entry of data.cropBatchEntries ?? []) {
      if (!entry?.batchId || !batchIds.has(entry.batchId)) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO crop_batch_entries (
           id, batchId, type, category, amount, quantityKg, date, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        entry.id || uuidv4(),
        entry.batchId,
        entry.type === 'harvest_sale' ? 'harvest_sale' : 'expense',
        entry.category?.trim() || '',
        Math.max(0, Number(entry.amount) || 0),
        entry.quantityKg != null && Number.isFinite(Number(entry.quantityKg)) && Number(entry.quantityKg) > 0
          ? Number(entry.quantityKg)
          : null,
        entry.date || now.slice(0, 10),
        entry.note?.trim() || null,
        entry.createdAt || now
      );
    }

    const workerIds = new Set<string>();
    for (const worker of data.farmWorkers ?? []) {
      const name = String(worker?.name ?? '').trim();
      if (!name) continue;
      const id = worker.id || uuidv4();
      workerIds.add(id);
      await db.runAsync(
        `INSERT OR REPLACE INTO farm_workers (
           id, workspaceId, name, phone, dailyWage, active, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        workspaceId,
        name,
        worker.phone?.trim() || null,
        Math.max(0, Number(worker.dailyWage) || 0),
        worker.active === false ? 0 : 1,
        worker.createdAt || now
      );
    }

    for (const att of data.workerAttendance ?? []) {
      if (!att?.workerId || !workerIds.has(att.workerId)) continue;
      const status = att.status === 'half' || att.status === 'absent' ? att.status : 'full';
      await db.runAsync(
        `INSERT OR REPLACE INTO worker_attendance (
           id, workerId, date, status, advancePaid, settled, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        att.id || uuidv4(),
        att.workerId,
        att.date || now.slice(0, 10),
        status,
        Math.max(0, Number(att.advancePaid) || 0),
        att.settled ? 1 : 0,
        att.note?.trim() || null,
        att.createdAt || now
      );
    }

    for (const log of data.sprayLogs ?? []) {
      const cropName = String(log?.cropName ?? '').trim();
      const chemicalName = String(log?.chemicalName ?? '').trim();
      if (!cropName || !chemicalName) continue;
      const sprayDate = log.sprayDate?.trim() || now.slice(0, 10);
      const phiDays = Math.max(0, Math.round(Number(log.phiDays) || 0));
      await db.runAsync(
        `INSERT OR REPLACE INTO spray_logs (
           id, workspaceId, cropName, plotName, chemicalName, sprayDate, phiDays,
           safeHarvestDate, reminderScheduled, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        log.id || uuidv4(),
        workspaceId,
        cropName,
        log.plotName?.trim() || null,
        chemicalName,
        sprayDate,
        phiDays,
        log.safeHarvestDate?.trim() || computeSafeHarvestDate(sprayDate, phiDays),
        log.reminderScheduled ? 1 : 0,
        log.note?.trim() || null,
        log.createdAt || now
      );
    }

    for (const patti of data.mandiPattis ?? []) {
      const agentName = String(patti?.agentName ?? '').trim();
      const cropName = String(patti?.cropName ?? '').trim();
      if (!agentName || !cropName) continue;
      const quantity = Math.max(0, Number(patti.quantity) || 0);
      const ratePerUnit = Math.max(0, Number(patti.ratePerUnit) || 0);
      const commissionPct = Math.max(0, Number(patti.commissionPct) || 0);
      const hamali = Math.max(0, Number(patti.hamali) || 0);
      const weighing = Math.max(0, Number(patti.weighing) || 0);
      const transport = Math.max(0, Number(patti.transport) || 0);
      const otherDeductions = Math.max(0, Number(patti.otherDeductions) || 0);
      const amountReceived = Math.max(0, Number(patti.amountReceived) || 0);
      const calc = calculateMandiPattiTotals({
        quantity,
        ratePerUnit,
        commissionPct,
        hamali,
        weighing,
        transport,
        otherDeductions,
        amountReceived,
      });
      await db.runAsync(
        `INSERT OR REPLACE INTO mandi_pattis (
           id, workspaceId, agentName, agentPhone, mandiName, cropName, date,
           quantity, unit, ratePerUnit, grossAmount, commissionPct, commissionAmount,
           hamali, weighing, transport, otherDeductions, netReceivable, amountReceived,
           status, pattiImageUri, driveFileId, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        patti.id || uuidv4(),
        workspaceId,
        agentName,
        patti.agentPhone?.trim() || null,
        patti.mandiName?.trim() || null,
        cropName,
        patti.date?.trim() || now.slice(0, 10),
        quantity,
        normalizeMandiUnit(patti.unit),
        ratePerUnit,
        Number.isFinite(Number(patti.grossAmount)) ? Math.max(0, Number(patti.grossAmount)) : calc.grossAmount,
        commissionPct,
        Number.isFinite(Number(patti.commissionAmount)) ? Math.max(0, Number(patti.commissionAmount)) : calc.commissionAmount,
        hamali,
        weighing,
        transport,
        otherDeductions,
        Number.isFinite(Number(patti.netReceivable)) ? Math.max(0, Number(patti.netReceivable)) : calc.netReceivable,
        amountReceived,
        patti.status === 'settled' || patti.status === 'partial' || patti.status === 'pending'
          ? patti.status
          : calc.status,
        patti.pattiImageUri?.trim() || null,
        patti.driveFileId?.trim() || null,
        patti.note?.trim() || null,
        patti.createdAt || now
      );
    }

    for (const prebook of data.harvestPrebooks ?? []) {
      const cropName = String(prebook?.cropName ?? '').trim();
      if (!cropName) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO harvest_prebooks (
           id, workspaceId, cropName, grade, quantity, unit, farmGateRate,
           harvestDate, pickupWindow, farmLocation, contactPhone, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        prebook.id || uuidv4(),
        workspaceId,
        cropName,
        normalizeHarvestGrade(prebook.grade),
        Math.max(0, Number(prebook.quantity) || 0),
        normalizeMandiUnit(prebook.unit),
        Math.max(0, Number(prebook.farmGateRate) || 0),
        prebook.harvestDate?.trim() || now.slice(0, 10),
        prebook.pickupWindow?.trim() || '6:00 AM - 9:00 AM',
        prebook.farmLocation?.trim() || null,
        prebook.contactPhone?.trim() || null,
        prebook.note?.trim() || null,
        prebook.createdAt || now
      );
    }

    for (const animal of data.livestockAnimals ?? []) {
      const nameOrTag = String(animal?.nameOrTag ?? '').trim();
      if (!nameOrTag) continue;
      const species = normalizeLivestockSpecies(animal.species);
      const aiDate = animal.aiDate?.trim() || null;
      const expectedCalvingDate =
        animal.expectedCalvingDate?.trim() ||
        (aiDate ? computeExpectedCalvingDate(aiDate, species) : null);
      await db.runAsync(
        `INSERT OR REPLACE INTO livestock_animals (
           id, workspaceId, nameOrTag, species, breed, aiDate, expectedCalvingDate,
           lastVaccinationName, lastVaccinationDate, nextVaccinationDate, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        animal.id || uuidv4(),
        workspaceId,
        nameOrTag,
        species,
        animal.breed?.trim() || null,
        aiDate,
        expectedCalvingDate,
        animal.lastVaccinationName?.trim() || null,
        animal.lastVaccinationDate?.trim() || null,
        animal.nextVaccinationDate?.trim() || null,
        animal.note?.trim() || null,
        animal.createdAt || now
      );
    }

    for (const lot of data.coldStorageLots ?? []) {
      const godownName = String(lot?.godownName ?? '').trim();
      const cropName = String(lot?.cropName ?? '').trim();
      if (!godownName || !cropName) continue;
      const totalBags = Math.max(0, Math.round(Number(lot.totalBags) || 0));
      const remainingBags = Math.max(
        0,
        Math.min(totalBags, Math.round(Number(lot.remainingBags ?? totalBags) || 0))
      );
      const status =
        lot.status === 'cleared' || lot.status === 'partial' || lot.status === 'stored'
          ? lot.status
          : remainingBags <= 0
            ? 'cleared'
            : remainingBags < totalBags
              ? 'partial'
              : 'stored';
      await db.runAsync(
        `INSERT OR REPLACE INTO cold_storage_lots (
           id, workspaceId, godownName, cropName, lotNumber, totalBags, remainingBags,
           bagWeightKg, entryDate, monthlyRentPerBag, purchaseOrCostPerKg, status, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        lot.id || uuidv4(),
        workspaceId,
        godownName,
        cropName,
        lot.lotNumber?.trim() || null,
        totalBags,
        remainingBags,
        lot.bagWeightKg != null && Number.isFinite(Number(lot.bagWeightKg)) && Number(lot.bagWeightKg) > 0
          ? Number(lot.bagWeightKg)
          : null,
        lot.entryDate?.trim() || now.slice(0, 10),
        Math.max(0, Number(lot.monthlyRentPerBag) || 0),
        lot.purchaseOrCostPerKg != null &&
          Number.isFinite(Number(lot.purchaseOrCostPerKg)) &&
          Number(lot.purchaseOrCostPerKg) > 0
          ? Number(lot.purchaseOrCostPerKg)
          : null,
        status,
        lot.note?.trim() || null,
        lot.createdAt || now
      );
    }

    for (const passport of data.safeHarvestPassports ?? []) {
      const cropName = String(passport?.cropName ?? '').trim();
      const farmerName = String(passport?.farmerName ?? '').trim();
      const villageLocation = String(passport?.villageLocation ?? '').trim();
      if (!cropName || !farmerName || !villageLocation) continue;
      const harvestDate = passport.harvestDate?.trim() || now.slice(0, 10);
      await db.runAsync(
        `INSERT OR REPLACE INTO safe_harvest_passports (
           id, workspaceId, passportCode, cropName, grade, quantity, unit,
           harvestDate, farmerName, villageLocation, contactPhone,
           lastSprayChemical, lastSprayDate, phiDays, phiStatus, note, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        passport.id || uuidv4(),
        workspaceId,
        passport.passportCode?.trim() || generatePassportCode(harvestDate),
        cropName,
        normalizePassportGrade(passport.grade),
        Math.max(0, Number(passport.quantity) || 0),
        normalizePassportUnit(passport.unit),
        harvestDate,
        farmerName,
        villageLocation,
        passport.contactPhone?.trim() || null,
        passport.lastSprayChemical?.trim() || null,
        passport.lastSprayDate?.trim() || null,
        passport.phiDays != null && Number.isFinite(Number(passport.phiDays))
          ? Math.max(0, Math.round(Number(passport.phiDays)))
          : null,
        normalizePassportPhiStatus(passport.phiStatus),
        passport.note?.trim() || null,
        passport.createdAt || now
      );
    }

    for (const crate of data.crateCustody ?? []) {
      const partyName = String(crate?.partyName ?? '').trim();
      if (!partyName) continue;
      const containerType = normalizeCrateContainerType(crate.containerType);
      const dep = Number(crate.depositPerUnit);
      const depositPerUnit =
        Number.isFinite(dep) && dep > 0
          ? Math.round(dep * 100) / 100
          : defaultDepositForContainer(containerType);
      await db.runAsync(
        `INSERT OR REPLACE INTO crate_custody (
           id, owner_id, workspace_id, party_name, container_type, crop_note,
           qty_out, qty_returned, deposit_per_unit, updated_at, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        crate.id || uuidv4(),
        ownerId,
        workspaceId,
        partyName,
        containerType,
        String(crate.cropNote ?? '').trim(),
        Math.max(0, Math.round(Number(crate.qtyOut) || 0)),
        Math.max(0, Math.round(Number(crate.qtyReturned) || 0)),
        depositPerUnit,
        crate.updatedAt || now,
        crate.createdAt || now
      );
    }

    for (const hi of data.harvestIntents ?? []) {
      const crop = String(hi?.crop ?? '').trim();
      if (!crop) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO harvest_intents (
           id, owner_id, workspace_id, crop, crates_qty, target_date,
           target_market, village_area, source, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        hi.id || uuidv4(),
        ownerId,
        workspaceId,
        crop,
        Math.max(1, Math.round(Number(hi.cratesQty) || 1)),
        String(hi.targetDate ?? '').trim() || now.slice(0, 10),
        String(hi.targetMarket ?? '').trim(),
        String(hi.villageArea ?? '').trim(),
        normalizeHarvestIntentSource(hi.source),
        hi.createdAt || now
      );
    }

    for (const pour of data.milkPours ?? []) {
      if (!pour || typeof pour !== 'object') continue;
      const litres = safeNonNeg(pour.litres);
      if (litres <= 0) continue;
      const fat = safeNonNeg(pour.fat);
      const clr = safeNonNeg(pour.clr);
      const rawSnf = safeNonNeg(pour.snf);
      const snf =
        rawSnf > 0 ? rawSnf : clr > 0 && fat > 0 ? round2(clr / 4 + 0.21 * fat + 0.36) : 0;
      const ratePerLitre = safeNonNeg(pour.ratePerLitre);
      const rawTotal = safeNonNeg(pour.totalAmount);
      const totalAmount = rawTotal > 0 ? rawTotal : round2(litres * ratePerLitre);
      const effectiveRate =
        ratePerLitre > 0
          ? ratePerLitre
          : litres > 0 && totalAmount > 0
            ? round2(totalAmount / litres)
            : 0;
      const createdAt = pour.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO milk_pours (
           id, owner_id, workspace_id, pour_date, shift, animal_type,
           litres, fat, snf, clr, rate_per_litre, total_amount,
           amcs_synced, subsidy_paid, society_name, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        pour.id || uuidv4(),
        ownerId,
        workspaceId,
        String(pour.pourDate ?? '').trim() || now.slice(0, 10),
        pour.shift === 'evening' ? 'evening' : 'morning',
        pour.animalType === 'buffalo' ? 'buffalo' : 'cow',
        litres,
        fat,
        snf,
        clr,
        effectiveRate,
        totalAmount,
        pour.amcsSynced ? 1 : 0,
        pour.subsidyPaid ? 1 : 0,
        String(pour.societyName ?? '').trim(),
        String(pour.notes ?? '').trim(),
        createdAt,
        pour.updatedAt || createdAt
      );
    }

    for (const cow of data.dairyCows ?? []) {
      const name = String(cow?.name ?? '').trim();
      if (!name) continue;
      const createdAt = cow.createdAt || now;
      const avgL = Number(cow.avgDailyLitres);
      await db.runAsync(
        `INSERT OR REPLACE INTO dairy_cows (
           id, owner_id, workspace_id, name, species, breed, tag_no,
           last_ai_date, last_heat_date, withdrawal_until_date, withdrawal_medicine,
           avg_daily_litres, calving_date, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        cow.id || uuidv4(),
        ownerId,
        workspaceId,
        name,
        cow.species === 'buffalo' ? 'buffalo' : 'cow',
        String(cow.breed ?? '').trim(),
        String(cow.tagNo ?? '').trim(),
        cow.lastAiDate ? String(cow.lastAiDate).trim() || null : null,
        cow.lastHeatDate ? String(cow.lastHeatDate).trim() || null : null,
        cow.withdrawalUntilDate ? String(cow.withdrawalUntilDate).trim() || null : null,
        String(cow.withdrawalMedicine ?? '').trim(),
        Number.isFinite(avgL) && avgL > 0 ? round2(avgL) : null,
        cow.calvingDate ? String(cow.calvingDate).trim() || null : null,
        String(cow.notes ?? '').trim(),
        createdAt,
        cow.updatedAt || createdAt
      );
    }

    for (const wlog of data.dairyWeightLogs ?? []) {
      if (!wlog || typeof wlog !== 'object') continue;
      const girthIn = safeNonNeg(wlog.girthIn);
      const lengthIn = safeNonNeg(wlog.lengthIn);
      const estimatedKg = safeNonNeg(wlog.estimatedKg);
      if (girthIn <= 0 || lengthIn <= 0 || estimatedKg <= 0) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO dairy_weight_logs (
           id, owner_id, workspace_id, cow_id, cow_name, animal_type,
           girth_in, length_in, estimated_kg, daily_dm_kg, heifer_ai_ready,
           measured_date, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        wlog.id || uuidv4(),
        ownerId,
        workspaceId,
        wlog.cowId ? String(wlog.cowId).trim() || null : null,
        String(wlog.cowName ?? '').trim() || 'Cow',
        wlog.animalType === 'buffalo' ? 'buffalo' : 'cow',
        girthIn,
        lengthIn,
        estimatedKg,
        safeNonNeg(wlog.dailyDmKg),
        wlog.heiferAiReady ? 1 : 0,
        String(wlog.measuredDate ?? '').trim() || now.slice(0, 10),
        wlog.createdAt || now
      );
    }

    for (const dcheck of data.dairyDungChecks ?? []) {
      if (!dcheck || typeof dcheck !== 'object') continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO dairy_dung_checks (
           id, owner_id, workspace_id, cow_id, cow_name,
           score, undigested_grain, source, advisory_text, checked_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        dcheck.id || uuidv4(),
        ownerId,
        workspaceId,
        dcheck.cowId ? String(dcheck.cowId).trim() || null : null,
        String(dcheck.cowName ?? '').trim(),
        normalizeDungScore(dcheck.score),
        dcheck.undigestedGrain ? 1 : 0,
        normalizeDungSource(dcheck.source),
        String(dcheck.advisoryText ?? '').trim(),
        dcheck.checkedAt || now
      );
    }

    for (const sess of data.dairyChillSessions ?? []) {
      if (!sess || typeof sess !== 'object') continue;
      const tempRaw = Number(sess.ambientTempC);
      const humRaw = Number(sess.humidityPct);
      const safeMins = Math.max(15, Math.round(Number(sess.safeMinutes) || 165));
      await db.runAsync(
        `INSERT OR REPLACE INTO dairy_chill_sessions (
           id, owner_id, workspace_id, shift, milking_done_at,
           ambient_temp_c, humidity_pct, safe_minutes, water_bath_applied,
           status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        sess.id || uuidv4(),
        ownerId,
        workspaceId,
        sess.shift === 'evening' ? 'evening' : 'morning',
        sess.milkingDoneAt || now,
        Number.isFinite(tempRaw) ? round2(tempRaw) : 28,
        Number.isFinite(humRaw) ? Math.max(0, Math.min(100, round2(humRaw))) : 60,
        safeMins,
        sess.waterBathApplied ? 1 : 0,
        normalizeChillStatus(sess.status),
        sess.createdAt || now
      );
    }

    for (const milk of data.customerMilkPassbook ?? []) {
      if (!milk || typeof milk !== 'object') continue;
      const skipped = Boolean(milk.skipped);
      const morningL = skipped ? 0 : safeNonNeg(milk.morningLitres);
      const eveningL = skipped ? 0 : safeNonNeg(milk.eveningLitres);
      const rate = safeNonNeg(milk.ratePerLitre) || DEFAULT_CUSTOMER_MILK_RATE;
      const createdAt = milk.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO customer_milk_passbook (
           id, owner_id, workspace_id, entry_date, morning_litres, evening_litres,
           rate_per_litre, skipped, vendor_name, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        milk.id || uuidv4(),
        ownerId,
        workspaceId,
        String(milk.entryDate ?? '').trim() || now.slice(0, 10),
        morningL,
        eveningL,
        rate,
        skipped ? 1 : 0,
        String(milk.vendorName ?? '').trim(),
        String(milk.notes ?? '').trim(),
        createdAt,
        milk.updatedAt || createdAt
      );
    }

    for (const kitem of data.customerKitchenItems ?? []) {
      if (!kitem || typeof kitem !== 'object') continue;
      const cropName = String(kitem.cropName ?? '').trim();
      if (!cropName) continue;
      const shelfDays = Math.max(1, Math.round(Number(kitem.shelfDays) || 4));
      await db.runAsync(
        `INSERT OR REPLACE INTO customer_kitchen_items (
           id, owner_id, workspace_id, crop_name, qty_text,
           bought_date, storage_mode, shelf_days, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        kitem.id || uuidv4(),
        ownerId,
        workspaceId,
        cropName,
        String(kitem.qtyText ?? '').trim(),
        String(kitem.boughtDate ?? '').trim() || now.slice(0, 10),
        normalizeKitchenStorageMode(kitem.storageMode),
        shelfDays,
        normalizeKitchenItemStatus(kitem.status),
        kitem.createdAt || now
      );
    }

    for (const sup of data.wholesaleSuppliers ?? []) {
      if (!sup || typeof sup !== 'object') continue;
      const contactName = String(sup.contactName ?? '').trim();
      const phone = cleanIndianPhone(sup.phone);
      if (!contactName || phone.length < 10) continue;
      const createdAt = sup.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO wholesale_suppliers (
           id, owner_id, workspace_id, contact_name, company_name, phone,
           supplier_type, items_supplied, upi_id, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        sup.id || uuidv4(),
        ownerId,
        workspaceId,
        contactName,
        sup.companyName ? String(sup.companyName).trim() || null : null,
        phone,
        normalizeSupplierType(sup.supplierType),
        sup.itemsSupplied ? String(sup.itemsSupplied).trim() || null : null,
        sup.upiId ? String(sup.upiId).trim() || null : null,
        sup.notes ? String(sup.notes).trim() || null : null,
        createdAt,
        sup.updatedAt || createdAt
      );
    }

    for (const po of data.wholesalePurchaseOrders ?? []) {
      if (!po || typeof po !== 'object') continue;
      const contactName = String(po.contactName ?? '').trim();
      const items = sanitizePoItems(po.items);
      if (!contactName || items.length === 0) continue;
      const orderedAt = po.orderedAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO wholesale_purchase_orders (
           id, owner_id, workspace_id, po_code, supplier_id, contact_name, company_name, phone,
           items_json, expected_total, actual_total, paid_amount, status, notes, ordered_at, received_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        po.id || uuidv4(),
        ownerId,
        workspaceId,
        String(po.poCode ?? '').trim() || generatePoCode(),
        po.supplierId ? String(po.supplierId).trim() || null : null,
        contactName,
        po.companyName ? String(po.companyName).trim() || null : null,
        cleanIndianPhone(po.phone),
        JSON.stringify(items),
        safeNonNeg(po.expectedTotal),
        po.actualTotal != null ? safeNonNeg(po.actualTotal) : null,
        safeNonNeg(po.paidAmount),
        normalizePurchaseOrderStatus(po.status),
        po.notes ? String(po.notes).trim() || null : null,
        orderedAt,
        po.receivedAt ? String(po.receivedAt).trim() || null : null,
        po.updatedAt || orderedAt
      );
    }

    for (const ord of data.tradeRelayOrders ?? []) {
      if (!ord || typeof ord !== 'object') continue;
      const items = sanitizeRelayItems(ord.items);
      if (items.length === 0) continue;
      const channelType = normalizeRelayChannelType(ord.channelType);
      const createdAt = ord.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO trade_relay_orders (
           id, owner_id, workspace_id, relay_code, direction, channel_type,
           counterparty_role, counterparty_name, counterparty_company, counterparty_phone,
           items_json, estimated_total, phi_safe_badge, status, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ord.id || uuidv4(),
        ownerId,
        workspaceId,
        String(ord.relayCode ?? '').trim() || generateRelayCode(channelType),
        normalizeRelayDirection(ord.direction),
        channelType,
        normalizeRelayCounterpartyRole(ord.counterpartyRole),
        String(ord.counterpartyName ?? '').trim() || 'Counterparty',
        ord.counterpartyCompany ? String(ord.counterpartyCompany).trim() || null : null,
        ord.counterpartyPhone ? cleanIndianPhone(ord.counterpartyPhone) || null : null,
        JSON.stringify(items),
        safeNonNeg(ord.estimatedTotal),
        ord.phiSafeBadge ? 1 : 0,
        normalizeRelayOrderStatus(ord.status),
        ord.notes ? String(ord.notes).trim() || null : null,
        createdAt,
        ord.updatedAt || createdAt
      );
    }

    for (const alarm of data.smartAlarms ?? []) {
      if (!alarm || typeof alarm !== 'object') continue;
      const title = String(alarm.title ?? '').trim();
      if (!title) continue;
      const createdAt = alarm.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO smart_alarms (
           id, owner_id, workspace_id, role_scope, category, title, voice_message,
           trigger_time_hhmm, trigger_date, repeat_daily, enabled, ringtone_id, notification_id,
           linked_entity_type, linked_entity_id, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        alarm.id || uuidv4(),
        ownerId,
        workspaceId,
        normalizeSmartAlarmRole(alarm.roleScope),
        normalizeSmartAlarmCategory(alarm.category),
        title,
        String(alarm.voiceMessage ?? title).trim() || title,
        normalizeHhmm(alarm.triggerTimeHhmm),
        alarm.triggerDate ? String(alarm.triggerDate).trim() || null : null,
        alarm.repeatDaily ? 1 : 0,
        alarm.enabled ? 1 : 0,
        normalizeAlarmRingtoneId(alarm.ringtoneId),
        null,
        alarm.linkedEntityType ? String(alarm.linkedEntityType).trim() || null : null,
        alarm.linkedEntityId ? String(alarm.linkedEntityId).trim() || null : null,
        createdAt,
        alarm.updatedAt || createdAt
      );
    }

    for (const target of data.farmBreakEvenTargets ?? []) {
      if (!target || typeof target !== 'object') continue;
      const cropName = String(target.cropName ?? '').trim();
      if (!cropName) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO farm_break_even_targets (
           id, owner_id, workspace_id, crop_name, plot_name, area_acres,
           expected_yield_kg, manual_extra_cost, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        target.id || uuidv4(),
        ownerId,
        workspaceId,
        cropName,
        target.plotName ? String(target.plotName).trim() || null : null,
        Math.max(0.1, Number(target.areaAcres) || 1),
        Math.max(1, Number(target.expectedYieldKg) || 1000),
        Math.max(0, Number(target.manualExtraCost) || 0),
        target.updatedAt || now
      );
    }

    for (const muster of data.farmMusterEntries ?? []) {
      if (!muster || typeof muster !== 'object') continue;
      const name = String(muster.workerOrOwnerName ?? '').trim();
      if (!name) continue;
      const units = Math.max(0.1, Number(muster.units) || 1);
      const rate = Math.max(0, Number(muster.unitRate) || 0);
      const advance = Math.max(0, Number(muster.advancePaid) || 0);
      const total = Math.max(0, Number(muster.totalAmount) || units * rate);
      const net = Number.isFinite(Number(muster.netPayable))
        ? Math.max(0, Number(muster.netPayable))
        : Math.max(0, total - advance);
      const createdAt = muster.createdAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO farm_muster_entries (
           id, owner_id, workspace_id, entry_type, worker_or_owner_name, phone, upi_id,
           crop_name, work_date, task_label, units, unit_rate, advance_paid,
           total_amount, net_payable, settled, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        muster.id || uuidv4(),
        ownerId,
        workspaceId,
        normalizeMusterEntryType(muster.entryType),
        name,
        muster.phone ? String(muster.phone).trim() || null : null,
        muster.upiId ? String(muster.upiId).trim() || null : null,
        muster.cropName ? String(muster.cropName).trim() || null : null,
        String(muster.workDate || now.slice(0, 10)).trim(),
        muster.taskLabel ? String(muster.taskLabel).trim() || null : null,
        units,
        rate,
        advance,
        total,
        net,
        muster.settled ? 1 : 0,
        muster.notes ? String(muster.notes).trim() || null : null,
        createdAt,
        muster.updatedAt || createdAt
      );
    }

    for (const pump of data.borewellPumpLogs ?? []) {
      if (!pump || typeof pump !== 'object') continue;
      const plotName = String(pump.plotName ?? '').trim() || 'Plot 1';
      const createdAt = pump.createdAt || pump.startedAt || now;
      await db.runAsync(
        `INSERT OR REPLACE INTO borewell_pump_logs (
           id, owner_id, workspace_id, plot_name, crop_name, power_slot_label,
           started_at, ended_at, duration_minutes, stopped_due_to_dry_run, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        pump.id || uuidv4(),
        ownerId,
        workspaceId,
        plotName,
        pump.cropName ? String(pump.cropName).trim() || null : null,
        pump.powerSlotLabel ? String(pump.powerSlotLabel).trim() || null : null,
        pump.startedAt || createdAt,
        pump.endedAt ? String(pump.endedAt).trim() || null : null,
        Math.max(0, Math.round(Number(pump.durationMinutes) || 0)),
        pump.stoppedDueToDryRun ? 1 : 0,
        pump.notes ? String(pump.notes).trim() || null : null,
        createdAt
      );
    }
  });

  if (data.vaaniPreferences) {
    await restoreVaaniPreferences(data.vaaniPreferences);
  }
  notifyDataChanged('activities');
  notifyDataChanged('finance');
  notifyDataChanged('dairy');
  notifyDataChanged('customer');
  notifyDataChanged('orders');
  notifyDataChanged('alarms');
  notifyDataChanged('backup');
}
