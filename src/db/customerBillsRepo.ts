import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { notifyDataChanged } from './dataChangeBus';
import type { PricingTier } from './rateBookRepo';

export type CustomerBillStatus = 'pending' | 'paid' | 'cancelled';
export type BillDiscountType = 'none' | 'percent' | 'flat';
export type BillPaymentMode = 'paid' | 'partial' | 'udhaar';
export type BillContainerType = 'gunny_bag' | 'crate';
export type BillPaymentMethod = 'cash' | 'upi' | 'split';
export type BillPricingTier = PricingTier;

export type CustomerBillItem = {
  name: string;
  qty: number;
  price: number;
  /** Optional measuring unit (kg, g, pkt, L, pcs, box, bag, qtl, doz). */
  unit?: string;
  /** Optional snapshot of unit buy/cost price at billing time (owner-only; never shown on bills). */
  unitCostPrice?: number;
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
  customerPhone?: string | null;
  walletUsed?: number | null;
  walletCredited?: number | null;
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
  // Cash vs UPI vs Split Cash+UPI collection & Retail vs Wholesale pricing tier (V12)
  paymentMethod: BillPaymentMethod;
  /** Hydrated cash portion collected on this bill (exact split cash or full paidAmount for cash). */
  cashPaidAmount: number;
  /** Hydrated UPI portion collected on this bill (exact split UPI or full paidAmount for upi). */
  upiPaidAmount: number;
  pricingTier: BillPricingTier;
  // Optional customer WhatsApp phone number (V13)
  customerPhone: string | null;
  // Loose-change ("Chillar") & Repeat-Customer Wallet (V15)
  walletUsed: number;
  walletCredited: number;
};

export type CustomerBillInput = {
  customerName?: string | null;
  customerPhone?: string | null;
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
  cashPaidAmount?: number;
  upiPaidAmount?: number;
  pricingTier?: BillPricingTier;
  walletUsed?: number;
  walletCredited?: number;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizePaymentMethod(raw: unknown): BillPaymentMethod {
  if (raw === 'upi') return 'upi';
  if (raw === 'split') return 'split';
  if (typeof raw === 'string' && raw.startsWith('split:')) return 'split';
  return 'cash';
}

export function encodePaymentMethodColumn(
  method: BillPaymentMethod,
  cashPaid?: number,
  upiPaid?: number
): string {
  if (method === 'split') {
    const safeCash = round2(Math.max(0, Number(cashPaid) || 0));
    const safeUpi = round2(Math.max(0, Number(upiPaid) || 0));
    return `split:${safeCash.toFixed(2)}:${safeUpi.toFixed(2)}`;
  }
  return method === 'upi' ? 'upi' : 'cash';
}

export function parseStoredPaymentMethod(
  raw: unknown,
  paidAmount: number
): {
  paymentMethod: BillPaymentMethod;
  cashPaidAmount: number;
  upiPaidAmount: number;
} {
  const safePaid = round2(Math.max(0, Number(paidAmount) || 0));
  if (typeof raw === 'string' && raw.startsWith('split:')) {
    const parts = raw.split(':');
    const parsedCash = Number(parts[1]);
    const parsedUpi = Number(parts[2]);
    const cashPaidAmount = Number.isFinite(parsedCash)
      ? round2(Math.min(safePaid, Math.max(0, parsedCash)))
      : 0;
    const upiPaidAmount = Number.isFinite(parsedUpi)
      ? round2(Math.max(0, parsedUpi))
      : round2(Math.max(0, safePaid - cashPaidAmount));
    return {
      paymentMethod: 'split',
      cashPaidAmount,
      upiPaidAmount,
    };
  }
  if (raw === 'split') {
    return {
      paymentMethod: 'split',
      cashPaidAmount: 0,
      upiPaidAmount: safePaid,
    };
  }
  if (raw === 'upi') {
    return {
      paymentMethod: 'upi',
      cashPaidAmount: 0,
      upiPaidAmount: safePaid,
    };
  }
  return {
    paymentMethod: 'cash',
    cashPaidAmount: safePaid,
    upiPaidAmount: 0,
  };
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
      .map(it => {
        const rawCost = it.unitCostPrice != null ? Number(it.unitCostPrice) : NaN;
        const rawUnit = typeof it.unit === 'string' && it.unit.trim() ? it.unit.trim() : undefined;
        return {
          name: String(it.name ?? '').trim(),
          qty: Number(it.qty) > 0 ? Number(it.qty) : 1,
          price: Number.isFinite(Number(it.price)) ? Number(it.price) : 0,
          ...(rawUnit ? { unit: rawUnit } : {}),
          ...(Number.isFinite(rawCost) && rawCost > 0 ? { unitCostPrice: round2(rawCost) } : {}),
        };
      });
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

  const parsedPayment = parseStoredPaymentMethod(row.paymentMethod, paidAmount);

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
    paymentMethod: parsedPayment.paymentMethod,
    cashPaidAmount: parsedPayment.cashPaidAmount,
    upiPaidAmount: parsedPayment.upiPaidAmount,
    pricingTier: normalizePricingTier(row.pricingTier),
    customerPhone: row.customerPhone?.trim() || null,
    walletUsed: round2(Math.max(0, Number(row.walletUsed) || 0)),
    walletCredited: round2(Math.max(0, Number(row.walletCredited) || 0)),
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
  const cleanPhone = input.customerPhone?.trim() || null;
  const normalizedItems: CustomerBillItem[] = input.items.map(it => {
    const rawCost = it.unitCostPrice != null ? Number(it.unitCostPrice) : NaN;
    return {
      name: it.name.trim(),
      qty: it.qty > 0 ? it.qty : 1,
      price: round2(it.price),
      ...(Number.isFinite(rawCost) && rawCost > 0 ? { unitCostPrice: round2(rawCost) } : {}),
    };
  });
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
  const cashPaidAmount =
    paymentMethod === 'split'
      ? round2(Math.min(paidAmount, Math.max(0, input.cashPaidAmount ?? 0)))
      : paymentMethod === 'cash'
        ? paidAmount
        : 0;
  const upiPaidAmount =
    paymentMethod === 'split'
      ? round2(
          input.upiPaidAmount != null
            ? Math.max(0, input.upiPaidAmount)
            : Math.max(0, paidAmount - cashPaidAmount)
        )
      : paymentMethod === 'upi'
        ? paidAmount
        : 0;
  const storedPaymentMethod = encodePaymentMethodColumn(
    paymentMethod,
    cashPaidAmount,
    upiPaidAmount
  );
  const pricingTier = normalizePricingTier(input.pricingTier);
  const walletUsed = round2(Math.max(0, input.walletUsed ?? 0));
  const walletCredited = round2(Math.max(0, input.walletCredited ?? 0));

  const result = await db.runAsync(
    `INSERT INTO customer_bills (
       workspaceId, billCode, customerName, itemsJson, totalAmount, status, createdAt,
       subtotalAmount, discountType, discountValue, discountAmount,
       paymentMode, paidAmount, balanceDue,
       containerType, containerQty, containerDepositPerUnit, containerDepositTotal,
       containerReturnBy, containerReturnedQty, containerRefundedAmount,
       paymentMethod, pricingTier, customerPhone, walletUsed, walletCredited
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    storedPaymentMethod,
    pricingTier,
    cleanPhone,
    walletUsed,
    walletCredited
  );

  notifyDataChanged('bills');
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
    cashPaidAmount,
    upiPaidAmount,
    pricingTier,
    customerPhone: cleanPhone,
    walletUsed,
    walletCredited,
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
  notifyDataChanged('bills');
}

/**
 * Updates a bill's payment method & Cash/UPI split breakdown without schema changes.
 */
export async function updateCustomerBillPaymentBreakdown(
  db: SQLite.SQLiteDatabase,
  billId: number,
  breakdown: {
    paymentMethod: BillPaymentMethod;
    cashPaidAmount: number;
    upiPaidAmount: number;
  },
  workspaceId: string = 'default'
): Promise<void> {
  const encoded = encodePaymentMethodColumn(
    breakdown.paymentMethod,
    breakdown.cashPaidAmount,
    breakdown.upiPaidAmount
  );
  await db.runAsync(
    'UPDATE customer_bills SET paymentMethod = ? WHERE id = ? AND workspaceId = ?',
    encoded,
    billId,
    workspaceId
  );
  notifyDataChanged('bills');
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

  notifyDataChanged('bills');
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
  notifyDataChanged('bills');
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
  /** Produce revenue (net of proportional bill discount) for line items that have a cost price. */
  trackedRevenue: number;
  /** Tracked Cost of Goods Sold (COGS) for billed items that have a unitCostPrice. */
  trackedCostOfGoods: number;
  /** Estimated Net Profit = trackedRevenue - trackedCostOfGoods. */
  estimatedNetProfit: number;
  /** Average Margin (%) across tracked items = (estimatedNetProfit / trackedRevenue) * 100. */
  averageMarginPct: number;
  /** Number of billed line items today that had a cost price tracked. */
  trackedItemsCount: number;
  /** Top profitable item today (if at least 1 billed item had a cost price). */
  topProfitableItemName: string | null;
  topProfitableItemProfit: number;
  topProfitableItemMarginPct: number;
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
    trackedRevenue: 0,
    trackedCostOfGoods: 0,
    estimatedNetProfit: 0,
    averageMarginPct: 0,
    trackedItemsCount: 0,
    topProfitableItemName: null,
    topProfitableItemProfit: 0,
    topProfitableItemMarginPct: 0,
  };

  const profitByItem = new Map<
    string,
    { displayName: string; revenue: number; cost: number; profit: number }
  >();

  for (const bill of bills) {
    if (bill.pricingTier === 'wholesale') summary.wholesaleBillsCount += 1;
    else summary.retailBillsCount += 1;

    summary.grossProduceSales += bill.subtotalAmount;
    summary.discountsGiven += bill.discountAmount;
    summary.netProduceSales += Math.max(0, bill.subtotalAmount - bill.discountAmount);

    const depositCollected = Math.min(bill.paidAmount, bill.containerDepositTotal);
    const produceCollected = Math.max(0, bill.paidAmount - depositCollected);

    if (bill.paidAmount > 0) {
      if (bill.paymentMethod === 'split') {
        const splitCashTotal = round2(Math.min(bill.paidAmount, Math.max(0, bill.cashPaidAmount)));
        const splitUpiTotal = round2(Math.max(0, bill.paidAmount - splitCashTotal));
        const cashDep = Math.min(splitCashTotal, depositCollected);
        const cashProduce = Math.max(0, splitCashTotal - cashDep);
        const upiDep = Math.max(0, depositCollected - cashDep);
        const upiProduce = Math.max(0, splitUpiTotal - upiDep);
        if (splitCashTotal > 0) {
          summary.cashCollected += cashProduce;
          summary.cashDepositsHeld += cashDep;
          summary.cashBillsCount += 1;
        }
        if (splitUpiTotal > 0) {
          summary.upiCollected += upiProduce;
          summary.upiBillsCount += 1;
        }
      } else if (bill.paymentMethod === 'upi') {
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

    // Profit & Margin tracking for line items carrying a unitCostPrice snapshot
    const discountFactor =
      bill.subtotalAmount > 0 && bill.discountAmount > 0
        ? Math.max(0, 1 - bill.discountAmount / bill.subtotalAmount)
        : 1;

    for (const item of bill.items) {
      if (item.unitCostPrice == null || item.unitCostPrice <= 0) continue;
      const qty = item.qty > 0 ? item.qty : 1;
      const lineNetRevenue = item.price * discountFactor;
      const lineCost = qty * item.unitCostPrice;
      const lineProfit = lineNetRevenue - lineCost;

      summary.trackedRevenue += lineNetRevenue;
      summary.trackedCostOfGoods += lineCost;
      summary.trackedItemsCount += 1;

      const displayName = item.name.trim() || 'Item';
      const itemKey = displayName.toLowerCase();
      const existing = profitByItem.get(itemKey);
      if (existing) {
        existing.revenue += lineNetRevenue;
        existing.cost += lineCost;
        existing.profit += lineProfit;
      } else {
        profitByItem.set(itemKey, {
          displayName,
          revenue: lineNetRevenue,
          cost: lineCost,
          profit: lineProfit,
        });
      }
    }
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
  summary.trackedRevenue = round2(summary.trackedRevenue);
  summary.trackedCostOfGoods = round2(summary.trackedCostOfGoods);
  summary.estimatedNetProfit = round2(summary.trackedRevenue - summary.trackedCostOfGoods);
  summary.averageMarginPct =
    summary.trackedRevenue > 0
      ? Math.round((summary.estimatedNetProfit / summary.trackedRevenue) * 1000) / 10
      : 0;

  let topEntry: { displayName: string; revenue: number; cost: number; profit: number } | null = null;
  for (const entry of profitByItem.values()) {
    if (!topEntry || entry.profit > topEntry.profit) {
      topEntry = entry;
    }
  }
  if (topEntry) {
    summary.topProfitableItemName = topEntry.displayName;
    summary.topProfitableItemProfit = round2(topEntry.profit);
    summary.topProfitableItemMarginPct =
      topEntry.revenue > 0
        ? Math.round((topEntry.profit / topEntry.revenue) * 1000) / 10
        : 0;
  }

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


export type CustomerKhataSummary = {
  customerKey: string;
  customerName: string;
  customerPhone: string | null;
  totalBillsCount: number;
  pendingBillsCount: number;
  totalBilled: number;
  totalPaid: number;
  totalBalanceDue: number;
  pendingBagsCount: number;
  pendingDepositHeld: number;
  lastActivityAt: string;
};

export type LumpSumSettlementResult = {
  appliedAmount: number;
  remainingBalance: number;
  settledBillCodes: string[];
};

function normalizeKhataPhoneDigits(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/**
 * Computes the grouping key for a customer bill:
 * 1) Normalized WhatsApp phone digits if present (>= 7 digits)
 * 2) Trimmed lowercase customer name
 * 3) For anonymous walk-in bills that still carry pending balance or unreturned bags,
 *    a per-bill walk-in key so dues are never lost; otherwise null (skipped).
 */
export function computeCustomerKhataKey(
  bill: Pick<
    CustomerBill,
    'id' | 'billCode' | 'customerName' | 'customerPhone' | 'balanceDue' | 'containerQty' | 'containerReturnedQty'
  >
): string | null {
  const phoneDigits = normalizeKhataPhoneDigits(bill.customerPhone);
  if (phoneDigits.length >= 7) {
    return `phone:${phoneDigits}`;
  }
  const cleanName = bill.customerName?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
  if (cleanName) {
    return `name:${cleanName}`;
  }
  const hasPendingBags = Math.max(0, bill.containerQty - bill.containerReturnedQty) > 0;
  if (bill.balanceDue > 0 || hasPendingBags) {
    return `walkin:${bill.billCode || bill.id}`;
  }
  return null;
}

/**
 * Groups all non-cancelled customer_bills in a workspace by normalized customer key
 * and returns Khata summaries sorted by totalBalanceDue DESC, then lastActivityAt DESC.
 */
export async function listCustomerKhataSummaries(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<CustomerKhataSummary[]> {
  const rows = await db.getAllAsync<CustomerBillRow>(
    `SELECT * FROM customer_bills
     WHERE workspaceId = ? AND status != 'cancelled'
     ORDER BY createdAt DESC, id DESC`,
    workspaceId
  );
  const bills = rows.map(hydrateRow);
  const groups = new Map<string, CustomerKhataSummary>();

  for (const bill of bills) {
    const key = computeCustomerKhataKey(bill);
    if (!key) continue;

    const pendingBags = Math.max(0, bill.containerQty - bill.containerReturnedQty);
    const pendingDeposit = Math.max(0, bill.containerDepositTotal - bill.containerRefundedAmount);

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        customerKey: key,
        customerName:
          bill.customerName?.trim() ||
          bill.customerPhone?.trim() ||
          bill.billCode,
        customerPhone: bill.customerPhone?.trim() || null,
        totalBillsCount: 1,
        pendingBillsCount: bill.balanceDue > 0 ? 1 : 0,
        totalBilled: bill.totalAmount,
        totalPaid: bill.paidAmount,
        totalBalanceDue: bill.balanceDue,
        pendingBagsCount: pendingBags,
        pendingDepositHeld: pendingDeposit,
        lastActivityAt: bill.createdAt,
      });
    } else {
      // Rows are iterated newest-first, so prefer first non-empty name/phone seen
      if (
        (!existing.customerName || existing.customerName === existing.customerPhone) &&
        bill.customerName?.trim()
      ) {
        existing.customerName = bill.customerName.trim();
      }
      if (!existing.customerPhone && bill.customerPhone?.trim()) {
        existing.customerPhone = bill.customerPhone.trim();
      }
      existing.totalBillsCount += 1;
      if (bill.balanceDue > 0) existing.pendingBillsCount += 1;
      existing.totalBilled += bill.totalAmount;
      existing.totalPaid += bill.paidAmount;
      existing.totalBalanceDue += bill.balanceDue;
      existing.pendingBagsCount += pendingBags;
      existing.pendingDepositHeld += pendingDeposit;
      if (bill.createdAt > existing.lastActivityAt) {
        existing.lastActivityAt = bill.createdAt;
      }
    }
  }

  const summaries = Array.from(groups.values()).map(item => ({
    ...item,
    totalBilled: round2(item.totalBilled),
    totalPaid: round2(item.totalPaid),
    totalBalanceDue: round2(item.totalBalanceDue),
    pendingDepositHeld: round2(item.pendingDepositHeld),
  }));

  summaries.sort((a, b) => {
    if (b.totalBalanceDue !== a.totalBalanceDue) {
      return b.totalBalanceDue - a.totalBalanceDue;
    }
    return b.lastActivityAt.localeCompare(a.lastActivityAt);
  });

  return summaries;
}

/**
 * Fetches the full non-cancelled bill timeline for a single customer key (newest first).
 */
export async function listBillsForCustomer(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  customerKey: string
): Promise<CustomerBill[]> {
  const rows = await db.getAllAsync<CustomerBillRow>(
    `SELECT * FROM customer_bills
     WHERE workspaceId = ? AND status != 'cancelled'
     ORDER BY createdAt DESC, id DESC`,
    workspaceId
  );
  return rows
    .map(hydrateRow)
    .filter(bill => computeCustomerKhataKey(bill) === customerKey);
}

/**
 * Applies a lump-sum payment across a customer's oldest unpaid/partial bills first (FIFO)
 * inside a single transaction until amountPaid is exhausted.
 */
export async function settleCustomerLumpSum(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  customerKey: string,
  amountPaid: number,
  paymentMethod: BillPaymentMethod = 'cash'
): Promise<LumpSumSettlementResult> {
  const safeMethod = normalizePaymentMethod(paymentMethod);
  const cleanAmount = round2(Math.max(0, Number(amountPaid) || 0));

  const rows = await db.getAllAsync<CustomerBillRow>(
    `SELECT * FROM customer_bills
     WHERE workspaceId = ? AND status != 'cancelled'
     ORDER BY createdAt ASC, id ASC`,
    workspaceId
  );
  const customerBills = rows
    .map(hydrateRow)
    .filter(bill => computeCustomerKhataKey(bill) === customerKey);

  const unpaidBills = customerBills.filter(bill => bill.balanceDue > 0);
  const currentTotalDue = round2(
    unpaidBills.reduce((acc, bill) => acc + bill.balanceDue, 0)
  );

  if (cleanAmount <= 0 || unpaidBills.length === 0) {
    return {
      appliedAmount: 0,
      remainingBalance: currentTotalDue,
      settledBillCodes: [],
    };
  }

  let budget = cleanAmount;
  let appliedTotal = 0;
  const settledBillCodes: string[] = [];

  await db.withTransactionAsync(async () => {
    for (const bill of unpaidBills) {
      if (budget <= 0.009) break;
      const apply = round2(Math.min(budget, bill.balanceDue));
      if (apply <= 0) continue;

      const nextPaid = round2(Math.min(bill.totalAmount, bill.paidAmount + apply));
      const nextBalance = round2(Math.max(0, bill.totalAmount - nextPaid));
      const isSettled = nextBalance <= 0.009;
      const finalBalance = isSettled ? 0 : nextBalance;
      const nextStatus: CustomerBillStatus = isSettled ? 'paid' : 'pending';
      const nextPaymentMode: BillPaymentMode = isSettled
        ? 'paid'
        : nextPaid > 0
          ? 'partial'
          : 'udhaar';

      await db.runAsync(
        `UPDATE customer_bills
         SET paidAmount = ?, balanceDue = ?, paymentMode = ?, status = ?, paymentMethod = ?
         WHERE id = ? AND workspaceId = ?`,
        nextPaid,
        finalBalance,
        nextPaymentMode,
        nextStatus,
        safeMethod,
        bill.id,
        workspaceId
      );

      budget = round2(Math.max(0, budget - apply));
      appliedTotal = round2(appliedTotal + apply);
      settledBillCodes.push(bill.billCode);
    }
  });

  const remainingBalance = round2(Math.max(0, currentTotalDue - appliedTotal));
  return {
    appliedAmount: appliedTotal,
    remainingBalance,
    settledBillCodes,
  };
}
