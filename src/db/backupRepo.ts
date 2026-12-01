import * as SQLite from 'expo-sqlite';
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
import { listCropSchedules } from './cropSchedulesRepo';
import {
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
import { listMarketRecords } from './marketRecordsRepo';
import { getProfile } from './profileRepo';
import { listRateBookItems, normalizeRateBookUnit, type RateBookItem } from './rateBookRepo';
import { listVaultDocuments } from './vaultRepo';
import { uuidv4 } from '../utils/uuid';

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
};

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
    (obj.walletTransactions !== undefined && !Array.isArray(obj.walletTransactions))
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
  };
}

// Replaces only the *active owner's and workspace's* rows with the backup's contents, inside
// one transaction (all-or-nothing).
export async function restoreBackup(db: SQLite.SQLiteDatabase, data: BackupData, ownerId: string | null, workspaceId: string = 'default'): Promise<void> {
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
      const paymentMethod = normalizePaymentMethod(bill.paymentMethod);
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
  });
}
