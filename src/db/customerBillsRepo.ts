import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';

export type CustomerBillStatus = 'pending' | 'paid' | 'cancelled';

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
};

export type CustomerBillInput = {
  customerName?: string | null;
  items: CustomerBillItem[];
  totalAmount: number;
  status?: CustomerBillStatus;
};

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
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    billCode: row.billCode,
    customerName: row.customerName ?? null,
    itemsJson: row.itemsJson || '[]',
    items: parseBillItemsJson(row.itemsJson),
    totalAmount: Number(row.totalAmount) || 0,
    status: safeStatus,
    createdAt: row.createdAt,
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
    price: Math.round(it.price * 100) / 100,
  }));
  const itemsJson = JSON.stringify(normalizedItems);
  const totalAmount = Math.round(input.totalAmount * 100) / 100;

  const result = await db.runAsync(
    `INSERT INTO customer_bills (workspaceId, billCode, customerName, itemsJson, totalAmount, status, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    workspaceId,
    billCode,
    cleanCustomer,
    itemsJson,
    totalAmount,
    status,
    createdAt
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
  };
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
