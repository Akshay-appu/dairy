import * as SQLite from 'expo-sqlite';
import { notifyDataChanged } from './dataChangeBus';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

export type HarvestIntentSource = 'self' | 'village_code';

export interface HarvestIntentRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  crop: string;
  cratesQty: number;
  targetDate: string;
  targetMarket: string;
  villageArea: string;
  source: HarvestIntentSource;
  createdAt: string;
}

type HarvestIntentRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  crop: string | null;
  crates_qty: number | null;
  target_date: string | null;
  target_market: string | null;
  village_area: string | null;
  source: string | null;
  created_at: string | null;
};

export function normalizeHarvestIntentSource(raw?: string | null): HarvestIntentSource {
  return (raw || '').trim().toLowerCase() === 'village_code' ? 'village_code' : 'self';
}

const ensuredGlutDbs = new WeakSet<SQLite.SQLiteDatabase>();

export async function ensureHarvestIntentsTable(db: SQLite.SQLiteDatabase): Promise<void> {
  if (ensuredGlutDbs.has(db)) return;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS harvest_intents (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop TEXT NOT NULL,
      crates_qty INTEGER NOT NULL DEFAULT 0,
      target_date TEXT NOT NULL,
      target_market TEXT NOT NULL,
      village_area TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'self',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_intents_ws_date_crop
      ON harvest_intents(workspace_id, target_date, crop);
  `);
  ensuredGlutDbs.add(db);
}

function hydrateRow(row: HarvestIntentRow): HarvestIntentRecord {
  const now = new Date().toISOString();
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    crop: (row.crop || '').trim(),
    cratesQty: Math.max(0, Math.round(Number(row.crates_qty) || 0)),
    targetDate: (row.target_date || '').trim() || todayDateString(),
    targetMarket: (row.target_market || '').trim(),
    villageArea: (row.village_area || '').trim(),
    source: normalizeHarvestIntentSource(row.source),
    createdAt: row.created_at || now,
  };
}

export async function listHarvestIntents(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<HarvestIntentRecord[]> {
  await ensureHarvestIntentsTable(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<HarvestIntentRow>(
    `SELECT * FROM harvest_intents
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY target_date DESC, created_at DESC`,
    safeWs,
    ownerId
  );
  return rows.map(hydrateRow);
}

export async function addHarvestIntent(
  db: SQLite.SQLiteDatabase,
  input: {
    crop: string;
    cratesQty: number;
    targetDate: string;
    targetMarket: string;
    villageArea?: string;
    source?: HarvestIntentSource;
  },
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<HarvestIntentRecord> {
  await ensureHarvestIntentsTable(db);
  const safeWs = workspaceId?.trim() || 'default';
  const crop = input.crop.trim();
  const targetMarket = input.targetMarket.trim();
  if (!crop) throw new Error('Crop is required.');
  const cratesQty = Math.max(1, Math.round(Number(input.cratesQty) || 0));
  const targetDate = input.targetDate.trim() || todayDateString();
  const villageArea = (input.villageArea || '').trim();
  const source = normalizeHarvestIntentSource(input.source);
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO harvest_intents (
       id, owner_id, workspace_id, crop, crates_qty, target_date,
       target_market, village_area, source, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    crop,
    cratesQty,
    targetDate,
    targetMarket,
    villageArea,
    source,
    createdAt
  );

  notifyDataChanged('glut');

  return {
    id,
    ownerId,
    workspaceId: safeWs,
    crop,
    cratesQty,
    targetDate,
    targetMarket,
    villageArea,
    source,
    createdAt,
  };
}

export async function deleteHarvestIntent(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureHarvestIntentsTable(db);
  await db.runAsync(
    'DELETE FROM harvest_intents WHERE id = ? AND workspace_id = ?',
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('glut');
}

export async function getHarvestIntentsForMarketDate(
  db: SQLite.SQLiteDatabase,
  params: {
    crop: string;
    targetDate: string;
    targetMarket?: string | null;
    ownerId?: string | null;
    workspaceId?: string;
  }
): Promise<{
  totalCrates: number;
  selfCrates: number;
  peerCrates: number;
  entriesCount: number;
  records: HarvestIntentRecord[];
}> {
  const all = await listHarvestIntents(db, params.ownerId ?? null, params.workspaceId ?? 'default');
  const cropNeedle = params.crop.trim().toLowerCase();
  const marketNeedle = (params.targetMarket || '').trim().toLowerCase();

  const matching = all.filter((r) => {
    if (r.targetDate !== params.targetDate) return false;
    const cropOk =
      !cropNeedle ||
      r.crop.toLowerCase() === cropNeedle ||
      r.crop.toLowerCase().includes(cropNeedle) ||
      cropNeedle.includes(r.crop.toLowerCase());
    if (!cropOk) return false;
    if (marketNeedle) {
      const m = r.targetMarket.toLowerCase();
      if (m && !m.includes(marketNeedle) && !marketNeedle.includes(m)) {
        return false;
      }
    }
    return true;
  });

  let selfCrates = 0;
  let peerCrates = 0;
  for (const rec of matching) {
    if (rec.source === 'village_code') peerCrates += rec.cratesQty;
    else selfCrates += rec.cratesQty;
  }

  return {
    totalCrates: selfCrates + peerCrates,
    selfCrates,
    peerCrates,
    entriesCount: matching.length,
    records: matching,
  };
}
