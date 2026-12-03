import * as SQLite from 'expo-sqlite';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type WalletTransactionType = 'credit' | 'redeem';

export type CustomerWallet = {
  phone: string;
  workspaceId: string;
  customerName: string | null;
  balance: number;
  updatedAt: string;
};

export type WalletTransaction = {
  id: string;
  workspaceId: string;
  phone: string;
  type: WalletTransactionType;
  amount: number;
  billId: number | null;
  note: string | null;
  createdAt: string;
};

type CustomerWalletRow = {
  phone: string;
  workspaceId: string;
  customerName: string | null;
  balance: number | null;
  updatedAt: string | null;
};

type WalletTransactionRow = {
  id: string;
  workspaceId: string;
  phone: string;
  type: string;
  amount: number | null;
  billId: number | null;
  note: string | null;
  createdAt: string | null;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Normalizes a customer phone number into a consistent digit key (matches Customer Khata grouping).
 * Returns '' if fewer than 7 digits are present.
 */
export function normalizeWalletPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return '';
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function hydrateWallet(row: CustomerWalletRow): CustomerWallet {
  const rawBal = Number(row.balance);
  return {
    phone: row.phone,
    workspaceId: row.workspaceId || 'default',
    customerName: row.customerName?.trim() || null,
    balance: Number.isFinite(rawBal) && rawBal > 0 ? round2(rawBal) : 0,
    updatedAt: row.updatedAt ?? '',
  };
}

function hydrateTransaction(row: WalletTransactionRow): WalletTransaction {
  const rawAmt = Number(row.amount);
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    phone: row.phone,
    type: row.type === 'redeem' ? 'redeem' : 'credit',
    amount: Number.isFinite(rawAmt) && rawAmt > 0 ? round2(rawAmt) : 0,
    billId: row.billId != null ? Number(row.billId) : null,
    note: row.note?.trim() || null,
    createdAt: row.createdAt ?? '',
  };
}

export async function getCustomerWallet(
  db: SQLite.SQLiteDatabase,
  rawPhone: string | null | undefined,
  workspaceId: string = 'default'
): Promise<CustomerWallet | null> {
  const phone = normalizeWalletPhone(rawPhone);
  if (!phone) return null;
  const row = await db.getFirstAsync<CustomerWalletRow>(
    'SELECT * FROM customer_wallets WHERE workspaceId = ? AND phone = ?',
    workspaceId,
    phone
  );
  return row ? hydrateWallet(row) : null;
}

export async function listCustomerWallets(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<CustomerWallet[]> {
  const rows = await db.getAllAsync<CustomerWalletRow>(
    'SELECT * FROM customer_wallets WHERE workspaceId = ? ORDER BY updatedAt DESC',
    workspaceId
  );
  return rows.map(hydrateWallet);
}

export async function listWalletTransactions(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  rawPhone?: string | null,
  limit?: number
): Promise<WalletTransaction[]> {
  const phone = rawPhone ? normalizeWalletPhone(rawPhone) : '';
  if (rawPhone && !phone) return [];

  if (phone) {
    const sql =
      typeof limit === 'number' && limit > 0
        ? 'SELECT * FROM wallet_transactions WHERE workspaceId = ? AND phone = ? ORDER BY createdAt DESC LIMIT ?'
        : 'SELECT * FROM wallet_transactions WHERE workspaceId = ? AND phone = ? ORDER BY createdAt DESC';
    const rows =
      typeof limit === 'number' && limit > 0
        ? await db.getAllAsync<WalletTransactionRow>(sql, workspaceId, phone, limit)
        : await db.getAllAsync<WalletTransactionRow>(sql, workspaceId, phone);
    return rows.map(hydrateTransaction);
  }

  const sql =
    typeof limit === 'number' && limit > 0
      ? 'SELECT * FROM wallet_transactions WHERE workspaceId = ? ORDER BY createdAt DESC LIMIT ?'
      : 'SELECT * FROM wallet_transactions WHERE workspaceId = ? ORDER BY createdAt DESC';
  const rows =
    typeof limit === 'number' && limit > 0
      ? await db.getAllAsync<WalletTransactionRow>(sql, workspaceId, limit)
      : await db.getAllAsync<WalletTransactionRow>(sql, workspaceId);
  return rows.map(hydrateTransaction);
}

export async function creditCustomerWallet(
  db: SQLite.SQLiteDatabase,
  params: {
    phone: string;
    customerName?: string | null;
    amount: number;
    billId?: number | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<CustomerWallet | null> {
  const phone = normalizeWalletPhone(params.phone);
  const amount = round2(Math.max(0, Number(params.amount) || 0));
  if (!phone || amount <= 0) return null;

  const now = new Date().toISOString();
  const cleanName = params.customerName?.trim() || null;
  let updatedWallet: CustomerWallet | null = null;

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<CustomerWalletRow>(
      'SELECT * FROM customer_wallets WHERE workspaceId = ? AND phone = ?',
      workspaceId,
      phone
    );
    const prevBalance =
      existing && Number.isFinite(Number(existing.balance)) && Number(existing.balance) > 0
        ? round2(Number(existing.balance))
        : 0;
    const nextBalance = round2(Math.max(0, prevBalance + amount));
    const nextName = cleanName || existing?.customerName?.trim() || null;

    await db.runAsync(
      `INSERT OR REPLACE INTO customer_wallets (phone, workspaceId, customerName, balance, updatedAt)
       VALUES (?, ?, ?, ?, ?)`,
      phone,
      workspaceId,
      nextName,
      nextBalance,
      now
    );

    await db.runAsync(
      `INSERT INTO wallet_transactions (id, workspaceId, phone, type, amount, billId, note, createdAt)
       VALUES (?, ?, ?, 'credit', ?, ?, ?, ?)`,
      uuidv4(),
      workspaceId,
      phone,
      amount,
      params.billId ?? null,
      params.note?.trim() || null,
      now
    );

    updatedWallet = {
      phone,
      workspaceId,
      customerName: nextName,
      balance: nextBalance,
      updatedAt: now,
    };
  });

  notifyDataChanged('khata');
  return updatedWallet;
}

export async function redeemCustomerWallet(
  db: SQLite.SQLiteDatabase,
  params: {
    phone: string;
    customerName?: string | null;
    amount: number;
    billId?: number | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<{ wallet: CustomerWallet | null; redeemedAmount: number }> {
  const phone = normalizeWalletPhone(params.phone);
  const requested = round2(Math.max(0, Number(params.amount) || 0));
  if (!phone || requested <= 0) return { wallet: null, redeemedAmount: 0 };

  const now = new Date().toISOString();
  const cleanName = params.customerName?.trim() || null;
  let updatedWallet: CustomerWallet | null = null;
  let redeemedAmount = 0;

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<CustomerWalletRow>(
      'SELECT * FROM customer_wallets WHERE workspaceId = ? AND phone = ?',
      workspaceId,
      phone
    );
    const prevBalance =
      existing && Number.isFinite(Number(existing.balance)) && Number(existing.balance) > 0
        ? round2(Number(existing.balance))
        : 0;

    redeemedAmount = round2(Math.min(prevBalance, requested));
    if (redeemedAmount <= 0) {
      updatedWallet = existing ? hydrateWallet(existing) : null;
      return;
    }

    const nextBalance = round2(Math.max(0, prevBalance - redeemedAmount));
    const nextName = cleanName || existing?.customerName?.trim() || null;

    await db.runAsync(
      `INSERT OR REPLACE INTO customer_wallets (phone, workspaceId, customerName, balance, updatedAt)
       VALUES (?, ?, ?, ?, ?)`,
      phone,
      workspaceId,
      nextName,
      nextBalance,
      now
    );

    await db.runAsync(
      `INSERT INTO wallet_transactions (id, workspaceId, phone, type, amount, billId, note, createdAt)
       VALUES (?, ?, ?, 'redeem', ?, ?, ?, ?)`,
      uuidv4(),
      workspaceId,
      phone,
      redeemedAmount,
      params.billId ?? null,
      params.note?.trim() || null,
      now
    );

    updatedWallet = {
      phone,
      workspaceId,
      customerName: nextName,
      balance: nextBalance,
      updatedAt: now,
    };
  });

  if (redeemedAmount > 0) {
    notifyDataChanged('khata');
  }
  return { wallet: updatedWallet, redeemedAmount };
}

export async function applyBillWalletChanges(
  db: SQLite.SQLiteDatabase,
  params: {
    phone: string | null | undefined;
    customerName?: string | null;
    walletUsed: number;
    walletCredited: number;
    billId?: number | null;
    billCode?: string | null;
  },
  workspaceId: string = 'default'
): Promise<CustomerWallet | null> {
  const phone = normalizeWalletPhone(params.phone);
  if (!phone) return null;

  let latest: CustomerWallet | null = null;
  if (params.walletUsed > 0) {
    const res = await redeemCustomerWallet(
      db,
      {
        phone,
        customerName: params.customerName,
        amount: params.walletUsed,
        billId: params.billId,
        note: params.billCode || null,
      },
      workspaceId
    );
    latest = res.wallet;
  }
  if (params.walletCredited > 0) {
    latest = await creditCustomerWallet(
      db,
      {
        phone,
        customerName: params.customerName,
        amount: params.walletCredited,
        billId: params.billId,
        note: params.billCode || null,
      },
      workspaceId
    );
  }
  return latest;
}
