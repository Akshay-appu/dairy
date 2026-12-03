import * as SQLite from 'expo-sqlite';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type RateBookUnit = 'kg' | 'box' | 'crate' | 'bundle' | 'pcs';
export type PricingTier = 'retail' | 'wholesale';

export const RATE_BOOK_UNITS: RateBookUnit[] = ['kg', 'box', 'crate', 'bundle', 'pcs'];

export type RateBookItem = {
  id: string;
  workspaceId: string;
  name: string;
  unit: RateBookUnit;
  retailPrice: number;
  wholesalePrice: number;
  costPrice?: number;
  createdAt: string;
  updatedAt: string;
};

export type RateBookItemInput = {
  id?: string | null;
  name: string;
  unit?: RateBookUnit | string | null;
  retailPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
};

type RateBookRow = {
  id: string;
  workspaceId: string;
  name: string;
  unit: string | null;
  retailPrice: number | null;
  wholesalePrice: number | null;
  costPrice?: number | null;
  createdAt: string | null;
  updatedAt: string | null;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizeRateBookUnit(raw: string | null | undefined): RateBookUnit {
  return RATE_BOOK_UNITS.includes(raw as RateBookUnit) ? (raw as RateBookUnit) : 'kg';
}

function safePrice(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

function safeOptionalPrice(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? round2(n) : undefined;
}

function hydrate(row: RateBookRow): RateBookItem {
  const costPrice = safeOptionalPrice(row.costPrice);
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name ?? '',
    unit: normalizeRateBookUnit(row.unit),
    retailPrice: safePrice(row.retailPrice),
    wholesalePrice: safePrice(row.wholesalePrice),
    ...(costPrice !== undefined ? { costPrice } : {}),
    createdAt: row.createdAt ?? '',
    updatedAt: row.updatedAt ?? row.createdAt ?? '',
  };
}

/** Rate for the active pricing tier, falling back to the other tier when one is unset. */
export function rateForTier(item: Pick<RateBookItem, 'retailPrice' | 'wholesalePrice'>, tier: PricingTier): number {
  if (tier === 'wholesale') {
    return item.wholesalePrice > 0 ? item.wholesalePrice : item.retailPrice;
  }
  return item.retailPrice > 0 ? item.retailPrice : item.wholesalePrice;
}

export async function listRateBookItems(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<RateBookItem[]> {
  const rows = await db.getAllAsync<RateBookRow>(
    'SELECT * FROM rate_book_items WHERE workspaceId = ? ORDER BY name COLLATE NOCASE ASC',
    workspaceId
  );
  return rows.map(hydrate);
}

export async function upsertRateBookItem(
  db: SQLite.SQLiteDatabase,
  input: RateBookItemInput,
  workspaceId: string = 'default'
): Promise<RateBookItem> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Rate book item name is required.');
  }
  const unit = normalizeRateBookUnit(input.unit ?? 'kg');
  const retailPrice = safePrice(input.retailPrice);
  const wholesalePrice = safePrice(input.wholesalePrice);
  const costPrice = safeOptionalPrice(input.costPrice);
  const costPriceDb = costPrice ?? null;
  const now = new Date().toISOString();

  const existing = input.id
    ? await db.getFirstAsync<RateBookRow>(
        'SELECT * FROM rate_book_items WHERE id = ? AND workspaceId = ?',
        input.id,
        workspaceId
      )
    : null;

  if (existing) {
    await db.runAsync(
      `UPDATE rate_book_items
       SET name = ?, unit = ?, retailPrice = ?, wholesalePrice = ?, costPrice = ?, updatedAt = ?
       WHERE id = ? AND workspaceId = ?`,
      name,
      unit,
      retailPrice,
      wholesalePrice,
      costPriceDb,
      now,
      existing.id,
      workspaceId
    );
    notifyDataChanged('ratebook');
    return hydrate({
      ...existing,
      name,
      unit,
      retailPrice,
      wholesalePrice,
      costPrice: costPriceDb,
      updatedAt: now,
    });
  }

  const id = input.id || uuidv4();
  await db.runAsync(
    `INSERT INTO rate_book_items (id, workspaceId, name, unit, retailPrice, wholesalePrice, costPrice, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    name,
    unit,
    retailPrice,
    wholesalePrice,
    costPriceDb,
    now,
    now
  );
  notifyDataChanged('ratebook');
  return {
    id,
    workspaceId,
    name,
    unit,
    retailPrice,
    wholesalePrice,
    ...(costPrice !== undefined ? { costPrice } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteRateBookItem(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync('DELETE FROM rate_book_items WHERE id = ? AND workspaceId = ?', id, workspaceId);
  notifyDataChanged('ratebook');
}
