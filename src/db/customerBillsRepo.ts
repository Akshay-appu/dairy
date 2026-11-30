import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import type { PricingTier } from './rateBookRepo';

export type CustomerBillStatus = 'pending' | 'paid' | 'cancelled';
export type BillDiscountType = 'none' | 'percent' | 'flat';
export type BillPaymentMode = 'paid' | 'partial' | 'udhaar';
export type BillContainerType = 'gunny_bag' | 'crate';
export type BillPaymentMethod = 'cash' | 'upi';
export type BillPricingTier = PricingTier;

export type CustomerBillItem = {
  name: string;
  qty: number;
  price: number;
};

type CustomerBillRow = {
  id: number;
  workspaceId: string;
  billCode: string;
  customerName: string | null;
  itemsJson: string;
  totalAmount: number;
  status: string;
  createdAt: string;
  subtotalAmount?: number | null;
  discountType?: string | null;
  discountValue?: number | null;
  discountAmount?: number | null;
  paymentMode?: string | null;
  paidAmount?: number | null;
  balanceDue?: number | null;
  containerType?: string | null;
  containerQty?: number | null;
  containerDepositPerUnit?: number | null;
  containerDepositTotal?: number | null;
  containerReturnBy?: string | null;
  containerReturnedQty?: number | null;
  containerRefundedAmount?: number | null;
  paymentMethod?: string | null;
  pricingTier?: string | null;
};

export type CustomerBill = {
  id: number;
  workspaceId: string;
  billCode: string;
  customerName: string | null;
  itemsJson: string;
  items: CustomerBillItem[];
  totalAmount: number;
  status: CustomerBillStatus;
  createdAt: string;
  // Evening clearance / quick discount
  subtotalAmount: number;
  discountType: BillDiscountType;
  discountValue: number;
  discountAmount: number;
  // Partial-pay & Udhaar
  paymentMode: BillPaymentMode;
  paidAmount: number;
  balanceDue: number;
  // Returnable Gunny Bag / Crate deposit (separate from produce sales profit)
  containerType: BillContainerType;
  containerQty: number;
  containerDepositPerUnit: number;
  containerDepositTotal: number;
  containerReturnBy: string | null;
  containerReturnedQty: number;
  containerRefundedAmount: number;
  // Cash vs UPI collection & Retail vs Wholesale pricing tier (V12)
  paymentMethod: BillPaymentMethod;
  pricingTier: BillPricingTier;
};

export type CustomerBillInput = {
  customerName?: string | null;
  items: CustomerBillItem[];
  totalAmount: number;
  status?: CustomerBillStatus;
  subtotalAmount?: number;
  discountType?: BillDiscountType;
  discountValue?: number;
  discountAmount?: number;
  paymentMode?: BillPaymentMode;
  paidAmount?: number;
  balanceDue?: number;
  containerType?: BillContainerType;
  containerQty?: number;
  containerDepositPerUnit?: number;
  containerDepositTotal?: number;
  containerReturnBy?: string | null;
  containerReturnedQty?: number;
  containerRefundedAmount?: number;
  paymentMethod?: BillPaymentMethod;
  pricingTier?: BillPricingTier;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizePaymentMethod(raw: unknown): BillPaymentMethod {
  return raw === 'upi' ? 'upi' : 'cash';
}

export function normalizePricingTier(raw: unknown): BillPricingTier {
  return raw === 'wholesale' ? 'wholesale' : 'retail';
}

export function parseBillItemsJson(itemsJson: string | null | undefined): CustomerBillItem[] {
  if (!itemsJson) return [];
  try {
    const parsed = JSON.parse(itemsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it): it is Record<string, unknown> => Boolean(it) && typeof it === 'object')
      .map(it => ({
        name: String(it.name ?? '').trim(),
        qty: Number(it.qty) > 0 ? Number(it.qty) : 1,
        price: Number.isFinite(Number(it.price)) ? Number(it.price) : 0,
      }));
  } catch {
    return [];
  }
}

function hydrateRow(row: CustomerBillRow): CustomerBill {
  const safeStatus: CustomerBillStatus =
    row.status === 'paid' || row.status === 'cancelled' ? row.status : 'pending';
  const safeDiscountType: BillDiscountType =
    row.discountType === 'percent' || row.discountType === 'flat' ? row.discountType : 'none';
  const safePaymentMode: BillPaymentMode =
    row.paymentMode === 'partial' || row.paymentMode === 'udhaar' ? row.paymentMode : 'paid';
  const safeContainerType: BillContainerType =
    row.containerType === 'crate' ? 'crate' : 'gunny_bag';

  const items = parseBillItemsJson(row.itemsJson);
  const totalAmount = round2(Number(row.totalAmount) || 0);
  const itemsSum = round2(items.reduce((acc, it) => acc + it.price, 0));
  const subtotalAmount =
    row.subtotalAmount != null && Number(row.subtotalAmount) > 0
      ? round2(Number(row.subtotalAmount))
      : itemsSum > 0
        ? itemsSum
        : totalAmount;
  const discountValue = round2(Number(row.discountValue) || 0);
  const discountAmount = round2(Number(row.discountAmount) || 0);
  const containerQty = Math.max(0, Math.floor(Number(row.containerQty) || 0));
  const containerDepositPerUnit = round2(Math.max(0, Number(row.containerDepositPerUnit) || 0));
  const containerDepositTotal =
    row.containerDepositTotal != null
      ? round2(Math.max(0, Number(row.containerDepositTotal) || 0))
      : round2(containerQty * containerDepositPerUnit);
  const containerReturnedQty = Math.min(
    containerQty,
    Math.max(0, Math.floor(Number(row.containerReturnedQty) || 0))
  );
  const containerRefundedAmount = round2(Math.max(0, Number(row.containerRefundedAmount) || 0));

  const paidAmount =
    row.paidAmount != null
      ? round2(Math.max(0, Number(row.paidAmount) || 0))
      : safeStatus === 'paid'
        ? totalAmount
        : 0;
  const balanceDue =
    row.balanceDue != null
      ? round2(Math.max(0, Number(row.balanceDue) || 0))
      : safePaymentMode === 'paid'
        ? 0
        : round2(Math.max(0, totalAmount - paidAmount));

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    billCode: row.billCode,
    customerName: row.customerName ?? null,
    itemsJson: row.itemsJson || '[]',
    items,
    totalAmount,
    status: safeStatus,
    createdAt: row.createdAt,
    subtotalAmount,
    discountType: safeDiscountType,
    discountValue,
    discountAmount,
    paymentMode: safePaymentMode,
    paidAmount,
    balanceDue,
    containerType: safeContainerType,
    containerQty,
    containerDepositPerUnit,
    containerDepositTotal,
    containerReturnBy: row.containerReturnBy?.trim() || null,
    containerReturnedQty,
    containerRefundedAmount,
    paymentMethod: normalizePaymentMethod(row.paymentMethod),
    pricingTier: normalizePricingTier(row.pricingTier),
  };
}

export async function generateNextBillCode(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<string> {
  const ymd = todayDateString().replace(/-/g, '');
  const prefix = `BILL-${ymd}-`;
  const existing = await db.getAllAsync<{ billCode: string }>(
    'SELECT billCode FROM customer_bills WHERE workspaceId = ? AND billCode LIKE ?',
    workspaceId,
    `${prefix}%`
  );

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.billCode.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
}

export async function createCustomerBill(
  db: SQLite.SQLiteDatabase,
  input: CustomerBillInput,
  workspaceId: string = 'default'
): Promise<CustomerBill> {
  const billCode = await generateNextBillCode(db, workspaceId);
  const createdAt = new Date().toISOString();
  const status: CustomerBillStatus = input.status ?? 'pending';
  const cleanCustomer = input.customerName?.trim() || null;
  const normalizedItems = input.items.map(it => ({
    name: it.name.trim(),
    qty: it.qty > 0 ? it.qty : 1,
    price: round2(it.price),
  }));
  const itemsJson = JSON.stringify(normalizedItems);
  const itemsSum = round2(normalizedItems.reduce((sum, it) => sum + it.price, 0));

  const subtotalAmount = round2(input.subtotalAmount ?? itemsSum);
  const discountType: BillDiscountType = input.discountType ?? 'none';
  const discountValue = round2(Math.max(0, input.discountValue ?? 0));
  const discountAmount = round2(Math.min(subtotalAmount, Math.max(0, input.discountAmount ?? 0)));

  const containerType: BillContainerType =
    input.containerType === 'crate' ? 'crate' : 'gunny_bag';
  const containerQty = Math.max(0, Math.floor(input.containerQty ?? 0));
  const containerDepositPerUnit = round2(Math.max(0, input.containerDepositPerUnit ?? 0));
  const containerDepositTotal =
    input.containerDepositTotal != null
      ? round2(Math.max(0, input.containerDepositTotal))
      : round2(containerQty * containerDepositPerUnit);
  const containerReturnBy = input.containerReturnBy?.trim() || null;
  const containerReturnedQty = Math.min(
    containerQty,
    Math.max(0, Math.floor(input.containerReturnedQty ?? 0))
  );
  const containerRefundedAmount = round2(Math.max(0, input.containerRefundedAmount ?? 0));

  const totalAmount = round2(Math.max(0, input.totalAmount));
  const paymentMode: BillPaymentMode = input.paymentMode ?? 'paid';
  const paidAmount =
    input.paidAmount != null
      ? round2(Math.min(totalAmount, Math.max(0, input.paidAmount)))
      : paymentMode === 'paid'
        ? totalAmount
        : 0;
  const balanceDue =
    input.balanceDue != null
      ? round2(Math.max(0, input.balanceDue))
      : round2(Math.max(0, totalAmount - paidAmount));
  const paymentMethod = normalizePaymentMethod(input.paymentMethod);
  const pricingTier = normalizePricingTier(input.pricingTier);

  const result = await db.runAsync(
    `INSERT INTO customer_bills (
       workspaceId, billCode, customerName, itemsJson, totalAmount, status, createdAt,
       subtotalAmount, discountType, discountValue, discountAmount,
       paymentMode, paidAmount, balanceDue,
       containerType, containerQty, containerDepositPerUnit, containerDepositTotal,
       containerReturnBy, containerReturnedQty, containerRefundedAmount,
       paymentMethod, pricingTier
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    workspaceId,
    billCode,
    cleanCustomer,
    itemsJson,
    totalAmount,
    status,
    createdAt,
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
    pricingTier
  );

  return {
    id: result.lastInsertRowId,
    workspaceId,
    billCode,
    customerName: cleanCustomer,
    itemsJson,
    items: normalizedItems,
    totalAmount,
    status,
    createdAt,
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
  };
}

export async function getCustomerBillById(
  db: SQLite.SQLiteDatabase,
  billId: number,
  workspaceId?: string
): Promise<CustomerBill | null> {
  const row = workspaceId
    ? await db.getFirstAsync<CustomerBillRow>(
        'SELECT * FROM customer_bills WHERE id = ? AND workspaceId = ?',
        billId,
        workspaceId
      )
    : await db.getFirstAsync<CustomerBillRow>(
        'SELECT * FROM customer_bills WHERE id = ?',
        billId
      );
  return row ? hydrateRow(row) : null;
}

export async function updateCustomerBillStatus(
  db: SQLite.SQLiteDatabase,
  billId: number,
  status: CustomerBillStatus,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'UPDATE customer_bills SET status = ? WHERE id = ? AND workspaceId = ?',
    status,
    billId,
    workspaceId
  );
}

/**
 * Records full or partial return of gunny bags / crates and calculates the exact
 * refundable deposit amount to hand back to the customer.
 */
export async function recordContainerReturn(
  db: SQLite.SQLiteDatabase,
  billId: number,
  returnedNowQty: number
): Promise<{ bill: CustomerBill; returnedNowQty: number; refundNow: number }> {
  const bill = await getCustomerBillById(db, billId);
  if (!bill) {
    throw new Error('Customer bill not found.');
  }

  const remainingQty = Math.max(0, bill.containerQty - bill.containerReturnedQty);
  const clampedNow = Math.min(remainingQty, Math.max(0, Math.floor(returnedNowQty)));
  if (clampedNow <= 0) {
    return { bill, returnedNowQty: 0, refundNow: 0 };
  }

  const remainingDeposit = round2(
    Math.max(0, bill.containerDepositTotal - bill.containerRefundedAmount)
  );
  const perUnit =
    bill.containerDepositPerUnit > 0
      ? bill.containerDepositPerUnit
      : bill.containerQty > 0
        ? bill.containerDepositTotal / bill.containerQty
        : 0;

  const isCompletingAll = clampedNow === remainingQty;
  const refundNow = isCompletingAll
    ? remainingDeposit
    : round2(Math.min(remainingDeposit, clampedNow * perUnit));

  const nextReturnedQty = bill.containerReturnedQty + clampedNow;
  const nextRefundedAmount = round2(bill.containerRefundedAmount + refundNow);

  await db.runAsync(
    `UPDATE customer_bills
     SET containerReturnedQty = ?, containerRefundedAmount = ?
     WHERE id = ?`,
    nextReturnedQty,
    nextRefundedAmount,
    billId
  );

  return {
    bill: {
      ...bill,
      containerReturnedQty: nextReturnedQty,
      containerRefundedAmount: nextRefundedAmount,
    },
    returnedNowQty: clampedNow,
    refundNow,
  };
}

/**
 * Records an additional payment toward an Udhaar / Partial-Pay bill and flips
 * status & paymentMode to 'paid' once balanceDue reaches 0.
 */
export async function recordUdhaarPayment(
  db: SQLite.SQLiteDatabase,
  billId: number,
  additionalPaid: number
): Promise<{ bill: CustomerBill; appliedAmount: number }> {
  const bill = await getCustomerBillById(db, billId);
  if (!bill) {
    throw new Error('Customer bill not found.');
  }

  const applied = round2(Math.min(bill.balanceDue, Math.max(0, additionalPaid)));
  if (applied <= 0) {
    return { bill, appliedAmount: 0 };
  }

  const nextPaid = round2(Math.min(bill.totalAmount, bill.paidAmount + applied));
  const nextBalance = round2(Math.max(0, bill.totalAmount - nextPaid));
  const isSettled = nextBalance <= 0.009;
  const nextStatus: CustomerBillStatus = isSettled ? 'paid' : 'pending';
  const nextPaymentMode: BillPaymentMode = isSettled
    ? 'paid'
    : nextPaid > 0
      ? 'partial'
      : 'udhaar';

  await db.runAsync(
    `UPDATE customer_bills
     SET paidAmount = ?, balanceDue = ?, paymentMode = ?, status = ?
     WHERE id = ?`,
    nextPaid,
    isSettled ? 0 : nextBalance,
    nextPaymentMode,
    nextStatus,
    billId
  );

  return {
    bill: {
      ...bill,
      paidAmount: nextPaid,
      balanceDue: isSettled ? 0 : nextBalance,
      paymentMode: nextPaymentMode,
      status: nextStatus,
    },
    appliedAmount: applied,
  };
}

export async function listCustomerBills(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  limit?: number
): Promise<CustomerBill[]> {
  const sql =
    typeof limit === 'number' && limit > 0
      ? 'SELECT * FROM customer_bills WHERE workspaceId = ? ORDER BY createdAt DESC, id DESC LIMIT ?'
      : 'SELECT * FROM customer_bills WHERE workspaceId = ? ORDER BY createdAt DESC, id DESC';
  const rows =
    typeof limit === 'number' && limit > 0
      ? await db.getAllAsync<CustomerBillRow>(sql, workspaceId, limit)
      : await db.getAllAsync<CustomerBillRow>(sql, workspaceId);
  return rows.map(hydrateRow);
}

export async function deleteCustomerBill(
  db: SQLite.SQLiteDatabase,
  billId: number,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'DELETE FROM customer_bills WHERE id = ? AND workspaceId = ?',
    billId,
    workspaceId
  );
}


export type DailyGallaSummary = {
  dateYmd: string;
  billsCount: number;
  retailBillsCount: number;
  wholesaleBillsCount: number;
  /** Produce sales before clearance discounts (sum of subtotals). */
  grossProduceSales: number;
  /** Evening clearance / quick discounts given. */
  discountsGiven: number;
  /** Produce sales after discounts. */
  netProduceSales: number;
  /** Produce money actually collected via cash (excludes container deposits). */
  cashCollected: number;
  /** Produce money actually collected via UPI (excludes container deposits). */
  upiCollected: number;
  cashBillsCount: number;
  upiBillsCount: number;
  /** Outstanding Udhaar (balanceDue) on bills created that day. */
  newUdhaarGiven: number;
  udhaarBillsCount: number;
  /** Total gunny bag / crate deposits charged on that day's bills. */
  depositsHeld: number;
  /** Portion of deposits that were actually collected in cash (enters the drawer). */
  cashDepositsHeld: number;
  /** Deposit amounts refunded (handed back in cash) on that day's bills. */
  depositsRefunded: number;
  containersOut: number;
  containersReturned: number;
  /** Cash Collected + Cash Deposits Held - Cash Deposits Refunded */
  expectedCashInDrawer: number;
};

function localDayIsoBounds(dateYmd: string): { startIso: string; endIso: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  base.setHours(0, 0, 0, 0);
  const next = new Date(base);
  next.setDate(next.getDate() + 1);
  return { startIso: base.toISOString(), endIso: next.toISOString() };
}

/**
 * Builds the End-of-Day "Galla" cash drawer summary for one local calendar date.
 * Deposits are treated as collected first out of paidAmount, so produce sales
 * collections (Cash / UPI) never double count returnable container deposits.
 */
export async function getDailyGallaSummary(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  dateYmd: string = todayDateString()
): Promise<DailyGallaSummary> {
  const { startIso, endIso } = localDayIsoBounds(dateYmd);
  const rows = await db.getAllAsync<CustomerBillRow>(
    `SELECT * FROM customer_bills
     WHERE workspaceId = ? AND createdAt >= ? AND createdAt < ? AND status != 'cancelled'
     ORDER BY createdAt ASC, id ASC`,
    workspaceId,
    startIso,
    endIso
  );
  const bills = rows.map(hydrateRow);

  const summary: DailyGallaSummary = {
    dateYmd,
    billsCount: bills.length,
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
  };

  for (const bill of bills) {
    if (bill.pricingTier === 'wholesale') summary.wholesaleBillsCount += 1;
    else summary.retailBillsCount += 1;

    summary.grossProduceSales += bill.subtotalAmount;
    summary.discountsGiven += bill.discountAmount;
    summary.netProduceSales += Math.max(0, bill.subtotalAmount - bill.discountAmount);

    const depositCollected = Math.min(bill.paidAmount, bill.containerDepositTotal);
    const produceCollected = Math.max(0, bill.paidAmount - depositCollected);

    if (bill.paidAmount > 0) {
      if (bill.paymentMethod === 'upi') {
        summary.upiCollected += produceCollected;
        summary.upiBillsCount += 1;
      } else {
        summary.cashCollected += produceCollected;
        summary.cashBillsCount += 1;
        summary.cashDepositsHeld += depositCollected;
      }
    }

    if (bill.balanceDue > 0) {
      summary.newUdhaarGiven += bill.balanceDue;
      summary.udhaarBillsCount += 1;
    }

    summary.depositsHeld += bill.containerDepositTotal;
    summary.depositsRefunded += bill.containerRefundedAmount;
    summary.containersOut += bill.containerQty;
    summary.containersReturned += bill.containerReturnedQty;
  }

  summary.grossProduceSales = round2(summary.grossProduceSales);
  summary.discountsGiven = round2(summary.discountsGiven);
  summary.netProduceSales = round2(summary.netProduceSales);
  summary.cashCollected = round2(summary.cashCollected);
  summary.upiCollected = round2(summary.upiCollected);
  summary.newUdhaarGiven = round2(summary.newUdhaarGiven);
  summary.depositsHeld = round2(summary.depositsHeld);
  summary.cashDepositsHeld = round2(summary.cashDepositsHeld);
  summary.depositsRefunded = round2(summary.depositsRefunded);
  summary.expectedCashInDrawer = round2(
    summary.cashCollected + summary.cashDepositsHeld - summary.depositsRefunded
  );
  return summary;
}

/** Shifts a YYYY-MM-DD local date string by whole days. */
export function shiftDateYmd(dateYmd: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
