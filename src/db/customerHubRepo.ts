import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type KitchenStorageMode = 'room' | 'fridge';
export type KitchenItemStatus = 'fresh' | 'use_soon' | 'used';

export interface CustomerMilkEntry {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  entryDate: string; // YYYY-MM-DD
  morningLitres: number;
  eveningLitres: number;
  ratePerLitre: number;
  skipped: boolean;
  vendorName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerKitchenItem {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  cropName: string;
  qtyText: string;
  boughtDate: string; // YYYY-MM-DD
  storageMode: KitchenStorageMode;
  shelfDays: number;
  status: KitchenItemStatus;
  createdAt: string;
}

export interface CustomerMilkPrefs {
  defaultRatePerLitre: number;
  defaultMorningLitres: number;
  defaultEveningLitres: number;
  vendorName: string;
}

export interface MonthlyMilkmanSummary {
  yearMonth: string; // YYYY-MM
  totalMorningLitres: number;
  totalEveningLitres: number;
  totalLitres: number;
  deliveredDays: number;
  skippedDays: number;
  totalPayableInr: number;
  avgRatePerLitre: number;
  vendorName: string;
  entries: CustomerMilkEntry[];
}

const CUSTOMER_MILK_PREFS_KEY = '@bs_customer_milk_prefs_v1';
export const DEFAULT_CUSTOMER_MILK_RATE = 56;

type MilkRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  entry_date: string | null;
  morning_litres: number | null;
  evening_litres: number | null;
  rate_per_litre: number | null;
  skipped: number | null;
  vendor_name: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type KitchenRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  crop_name: string | null;
  qty_text: string | null;
  bought_date: string | null;
  storage_mode: string | null;
  shelf_days: number | null;
  status: string | null;
  created_at: string | null;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeNonNeg(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

export function normalizeKitchenStorageMode(raw: unknown): KitchenStorageMode {
  return raw === 'fridge' ? 'fridge' : 'room';
}

export function normalizeKitchenItemStatus(raw: unknown): KitchenItemStatus {
  if (raw === 'use_soon') return 'use_soon';
  if (raw === 'used') return 'used';
  return 'fresh';
}

const ensuredDbs = new WeakSet<SQLite.SQLiteDatabase>();

export async function ensureCustomerHubTables(db: SQLite.SQLiteDatabase): Promise<void> {
  if (ensuredDbs.has(db)) return;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS customer_milk_passbook (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      entry_date TEXT NOT NULL,
      morning_litres REAL NOT NULL DEFAULT 0,
      evening_litres REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 56,
      skipped INTEGER NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_milk_passbook_ws_date
      ON customer_milk_passbook(workspace_id, entry_date DESC);

    CREATE TABLE IF NOT EXISTS customer_kitchen_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop_name TEXT NOT NULL,
      qty_text TEXT NOT NULL DEFAULT '',
      bought_date TEXT NOT NULL,
      storage_mode TEXT NOT NULL DEFAULT 'room' CHECK (storage_mode IN ('room', 'fridge')),
      shelf_days INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'fresh' CHECK (status IN ('fresh', 'use_soon', 'used')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_kitchen_items_ws_date
      ON customer_kitchen_items(workspace_id, bought_date DESC, created_at DESC);
  `);
  ensuredDbs.add(db);
}

export async function loadCustomerMilkPrefs(): Promise<CustomerMilkPrefs> {
  const defaults: CustomerMilkPrefs = {
    defaultRatePerLitre: DEFAULT_CUSTOMER_MILK_RATE,
    defaultMorningLitres: 1,
    defaultEveningLitres: 0.5,
    vendorName: '',
  };
  try {
    const raw = await AsyncStorage.getItem(CUSTOMER_MILK_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CustomerMilkPrefs>;
    return {
      defaultRatePerLitre:
        typeof parsed.defaultRatePerLitre === 'number' && parsed.defaultRatePerLitre > 0
          ? round2(parsed.defaultRatePerLitre)
          : defaults.defaultRatePerLitre,
      defaultMorningLitres:
        typeof parsed.defaultMorningLitres === 'number' && parsed.defaultMorningLitres >= 0
          ? round2(parsed.defaultMorningLitres)
          : defaults.defaultMorningLitres,
      defaultEveningLitres:
        typeof parsed.defaultEveningLitres === 'number' && parsed.defaultEveningLitres >= 0
          ? round2(parsed.defaultEveningLitres)
          : defaults.defaultEveningLitres,
      vendorName: typeof parsed.vendorName === 'string' ? parsed.vendorName.trim().slice(0, 60) : '',
    };
  } catch {
    return defaults;
  }
}

export async function saveCustomerMilkPrefs(
  patch: Partial<CustomerMilkPrefs>
): Promise<CustomerMilkPrefs> {
  const current = await loadCustomerMilkPrefs();
  const next: CustomerMilkPrefs = {
    defaultRatePerLitre:
      typeof patch.defaultRatePerLitre === 'number' && patch.defaultRatePerLitre > 0
        ? round2(patch.defaultRatePerLitre)
        : current.defaultRatePerLitre,
    defaultMorningLitres:
      typeof patch.defaultMorningLitres === 'number' && patch.defaultMorningLitres >= 0
        ? round2(patch.defaultMorningLitres)
        : current.defaultMorningLitres,
    defaultEveningLitres:
      typeof patch.defaultEveningLitres === 'number' && patch.defaultEveningLitres >= 0
        ? round2(patch.defaultEveningLitres)
        : current.defaultEveningLitres,
    vendorName:
      typeof patch.vendorName === 'string'
        ? patch.vendorName.trim().slice(0, 60)
        : current.vendorName,
  };
  try {
    await AsyncStorage.setItem(CUSTOMER_MILK_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal
  }
  return next;
}

function hydrateMilkRow(row: MilkRow): CustomerMilkEntry {
  const now = new Date().toISOString();
  const skipped = Number(row.skipped) === 1;
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    entryDate: (row.entry_date || '').trim() || todayDateString(),
    morningLitres: skipped ? 0 : safeNonNeg(row.morning_litres),
    eveningLitres: skipped ? 0 : safeNonNeg(row.evening_litres),
    ratePerLitre: safeNonNeg(row.rate_per_litre) || DEFAULT_CUSTOMER_MILK_RATE,
    skipped,
    vendorName: (row.vendor_name || '').trim(),
    notes: (row.notes || '').trim(),
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || row.created_at || now,
  };
}

function hydrateKitchenRow(row: KitchenRow): CustomerKitchenItem {
  const now = new Date().toISOString();
  const rawShelf = Number(row.shelf_days);
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    cropName: (row.crop_name || '').trim(),
    qtyText: (row.qty_text || '').trim(),
    boughtDate: (row.bought_date || '').trim() || todayDateString(),
    storageMode: normalizeKitchenStorageMode(row.storage_mode),
    shelfDays: Number.isFinite(rawShelf) && rawShelf > 0 ? Math.max(1, Math.round(rawShelf)) : 4,
    status: normalizeKitchenItemStatus(row.status),
    createdAt: row.created_at || now,
  };
}

// --- Household Daily Milkman Passbook CRUD ---

export async function listCustomerMilkEntries(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default',
  limit: number = 120
): Promise<CustomerMilkEntry[]> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<MilkRow>(
    `SELECT * FROM customer_milk_passbook
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY entry_date DESC, updated_at DESC
     LIMIT ?`,
    safeWs,
    ownerId,
    Math.max(1, Math.min(500, limit))
  );
  return rows.map(hydrateMilkRow);
}

export async function upsertCustomerMilkEntry(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    entryDate?: string;
    morningLitres: number;
    eveningLitres: number;
    ratePerLitre: number;
    skipped?: boolean;
    vendorName?: string;
    notes?: string;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<CustomerMilkEntry> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const entryDate = (input.entryDate || '').trim() || todayDateString();
  const now = new Date().toISOString();
  const skipped = Boolean(input.skipped);
  const morningLitres = skipped ? 0 : safeNonNeg(input.morningLitres);
  const eveningLitres = skipped ? 0 : safeNonNeg(input.eveningLitres);
  const ratePerLitre = safeNonNeg(input.ratePerLitre) || DEFAULT_CUSTOMER_MILK_RATE;
  const vendorName = (input.vendorName || '').trim().slice(0, 60);
  const notes = (input.notes || '').trim().slice(0, 140);

  let existing: MilkRow | null = null;
  if (input.id) {
    existing = await db.getFirstAsync<MilkRow>(
      'SELECT * FROM customer_milk_passbook WHERE id = ? AND workspace_id = ?',
      input.id,
      safeWs
    );
  }
  if (!existing) {
    existing = await db.getFirstAsync<MilkRow>(
      `SELECT * FROM customer_milk_passbook
       WHERE workspace_id = ? AND entry_date = ? AND (owner_id IS ? OR owner_id IS NULL)
       LIMIT 1`,
      safeWs,
      entryDate,
      ownerId
    );
  }

  const id = existing?.id || input.id || uuidv4();
  const createdAt = existing?.created_at || now;

  if (existing) {
    await db.runAsync(
      `UPDATE customer_milk_passbook
       SET morning_litres = ?, evening_litres = ?, rate_per_litre = ?,
           skipped = ?, vendor_name = ?, notes = ?, updated_at = ?
       WHERE id = ? AND workspace_id = ?`,
      morningLitres,
      eveningLitres,
      ratePerLitre,
      skipped ? 1 : 0,
      vendorName,
      notes,
      now,
      id,
      safeWs
    );
  } else {
    await db.runAsync(
      `INSERT INTO customer_milk_passbook (
         id, owner_id, workspace_id, entry_date, morning_litres, evening_litres,
         rate_per_litre, skipped, vendor_name, notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      ownerId,
      safeWs,
      entryDate,
      morningLitres,
      eveningLitres,
      ratePerLitre,
      skipped ? 1 : 0,
      vendorName,
      notes,
      createdAt,
      now
    );
  }

  notifyDataChanged('customer');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    entryDate,
    morningLitres,
    eveningLitres,
    ratePerLitre,
    skipped,
    vendorName,
    notes,
    createdAt,
    updatedAt: now,
  };
}

export async function deleteCustomerMilkEntry(
  db: SQLite.SQLiteDatabase,
  entryId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureCustomerHubTables(db);
  await db.runAsync(
    'DELETE FROM customer_milk_passbook WHERE id = ? AND workspace_id = ?',
    entryId,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('customer');
}

export function computeMonthlyMilkmanSummary(
  allEntries: CustomerMilkEntry[],
  yearMonth: string,
  fallbackVendorName: string = ''
): MonthlyMilkmanSummary {
  const ym = (yearMonth || todayDateString().slice(0, 7)).slice(0, 7);
  const entries = allEntries
    .filter((e) => e.entryDate.startsWith(ym))
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate));

  let totalMorningLitres = 0;
  let totalEveningLitres = 0;
  let deliveredDays = 0;
  let skippedDays = 0;
  let totalPayableInr = 0;
  let vendorName = fallbackVendorName.trim();

  for (const e of entries) {
    if (!vendorName && e.vendorName) vendorName = e.vendorName;
    if (e.skipped) {
      skippedDays += 1;
      continue;
    }
    const dayLitres = e.morningLitres + e.eveningLitres;
    if (dayLitres > 0) {
      deliveredDays += 1;
      totalMorningLitres += e.morningLitres;
      totalEveningLitres += e.eveningLitres;
      totalPayableInr += dayLitres * e.ratePerLitre;
    }
  }

  const totalLitres = round2(totalMorningLitres + totalEveningLitres);
  const roundedPayable = round2(totalPayableInr);
  const avgRatePerLitre = totalLitres > 0 ? round2(roundedPayable / totalLitres) : 0;

  return {
    yearMonth: ym,
    totalMorningLitres: round2(totalMorningLitres),
    totalEveningLitres: round2(totalEveningLitres),
    totalLitres,
    deliveredDays,
    skippedDays,
    totalPayableInr: roundedPayable,
    avgRatePerLitre,
    vendorName,
    entries,
  };
}

// --- Kitchen Guard Freshness Items CRUD ---

export async function listCustomerKitchenItems(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default',
  limit: number = 120
): Promise<CustomerKitchenItem[]> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<KitchenRow>(
    `SELECT * FROM customer_kitchen_items
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY CASE WHEN status = 'used' THEN 1 ELSE 0 END ASC, bought_date DESC, created_at DESC
     LIMIT ?`,
    safeWs,
    ownerId,
    Math.max(1, Math.min(500, limit))
  );
  return rows.map(hydrateKitchenRow);
}

export async function addCustomerKitchenItem(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    qtyText?: string;
    boughtDate?: string;
    storageMode?: KitchenStorageMode;
    shelfDays?: number;
    status?: KitchenItemStatus;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<CustomerKitchenItem> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const cropName = input.cropName.trim();
  if (!cropName) throw new Error('Item name is required.');

  const id = uuidv4();
  const boughtDate = (input.boughtDate || '').trim() || todayDateString();
  const storageMode = normalizeKitchenStorageMode(input.storageMode);
  const shelfDays = Math.max(1, Math.round(Number(input.shelfDays) || 4));
  const status = normalizeKitchenItemStatus(input.status);
  const qtyText = (input.qtyText || '').trim().slice(0, 40);
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO customer_kitchen_items (
       id, owner_id, workspace_id, crop_name, qty_text,
       bought_date, storage_mode, shelf_days, status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    cropName,
    qtyText,
    boughtDate,
    storageMode,
    shelfDays,
    status,
    createdAt
  );

  notifyDataChanged('customer');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    cropName,
    qtyText,
    boughtDate,
    storageMode,
    shelfDays,
    status,
    createdAt,
  };
}

export async function addCustomerKitchenItemsBulk(
  db: SQLite.SQLiteDatabase,
  items: {
    cropName: string;
    qtyText?: string;
    boughtDate?: string;
    storageMode?: KitchenStorageMode;
    shelfDays?: number;
  }[],
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<CustomerKitchenItem[]> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const now = new Date().toISOString();
  const created: CustomerKitchenItem[] = [];

  await db.withTransactionAsync(async () => {
    for (const item of items) {
      const cropName = item.cropName.trim();
      if (!cropName) continue;
      const id = uuidv4();
      const boughtDate = (item.boughtDate || '').trim() || todayDateString();
      const storageMode = normalizeKitchenStorageMode(item.storageMode);
      const shelfDays = Math.max(1, Math.round(Number(item.shelfDays) || 4));
      const qtyText = (item.qtyText || '').trim().slice(0, 40);
      await db.runAsync(
        `INSERT INTO customer_kitchen_items (
           id, owner_id, workspace_id, crop_name, qty_text,
           bought_date, storage_mode, shelf_days, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'fresh', ?)`,
        id,
        ownerId,
        safeWs,
        cropName,
        qtyText,
        boughtDate,
        storageMode,
        shelfDays,
        now
      );
      created.push({
        id,
        ownerId,
        workspaceId: safeWs,
        cropName,
        qtyText,
        boughtDate,
        storageMode,
        shelfDays,
        status: 'fresh',
        createdAt: now,
      });
    }
  });

  if (created.length > 0) {
    notifyDataChanged('customer');
  }
  return created;
}

export async function updateCustomerKitchenItem(
  db: SQLite.SQLiteDatabase,
  itemId: string,
  patch: {
    status?: KitchenItemStatus;
    storageMode?: KitchenStorageMode;
    shelfDays?: number;
  },
  workspaceId: string = 'default'
): Promise<void> {
  await ensureCustomerHubTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const sets: string[] = [];
  const params: (string | number)[] = [];
  if (patch.status !== undefined) {
    sets.push('status = ?');
    params.push(normalizeKitchenItemStatus(patch.status));
  }
  if (patch.storageMode !== undefined) {
    sets.push('storage_mode = ?');
    params.push(normalizeKitchenStorageMode(patch.storageMode));
  }
  if (patch.shelfDays !== undefined && Number.isFinite(patch.shelfDays)) {
    sets.push('shelf_days = ?');
    params.push(Math.max(1, Math.round(patch.shelfDays)));
  }
  if (sets.length === 0) return;
  params.push(itemId, safeWs);
  await db.runAsync(
    `UPDATE customer_kitchen_items SET ${sets.join(', ')} WHERE id = ? AND workspace_id = ?`,
    ...params
  );
  notifyDataChanged('customer');
}

export async function deleteCustomerKitchenItem(
  db: SQLite.SQLiteDatabase,
  itemId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureCustomerHubTables(db);
  await db.runAsync(
    'DELETE FROM customer_kitchen_items WHERE id = ? AND workspace_id = ?',
    itemId,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('customer');
}
