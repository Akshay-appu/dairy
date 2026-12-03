import * as SQLite from 'expo-sqlite';
import { notifyDataChanged } from './dataChangeBus';
import { uuidv4 } from '../utils/uuid';

export type CrateContainerType = 'crate' | 'gunny_bag' | 'tray';

export interface CrateCustodyRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  partyName: string;
  containerType: CrateContainerType;
  cropNote: string;
  qtyOut: number;
  qtyReturned: number;
  depositPerUnit: number;
  updatedAt: string;
  createdAt: string;
}

export interface PartyCrateBalance {
  partyName: string;
  containerType: CrateContainerType;
  totalOut: number;
  totalReturned: number;
  pendingCount: number;
  depositPerUnit: number;
  depositAtRisk: number;
  lastCropNote: string;
  lastUpdatedAt: string;
}

export interface CrateCustodySummary {
  totalPendingCount: number;
  totalDepositAtRisk: number;
  pendingPartiesCount: number;
  parties: PartyCrateBalance[];
}

type CrateCustodyRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  party_name: string | null;
  container_type: string | null;
  crop_note: string | null;
  qty_out: number | null;
  qty_returned: number | null;
  deposit_per_unit: number | null;
  updated_at: string | null;
  created_at: string | null;
};

export function normalizeCrateContainerType(raw?: string | null): CrateContainerType {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'gunny_bag' || v === 'gunny' || v === 'bag' || v === 'bags' || v === 'bardana') {
    return 'gunny_bag';
  }
  if (v === 'tray' || v === 'trays') {
    return 'tray';
  }
  return 'crate';
}

export function defaultDepositForContainer(containerType: CrateContainerType): number {
  if (containerType === 'gunny_bag') return 50;
  if (containerType === 'tray') return 120;
  return 200;
}

const ensuredCrateDbs = new WeakSet<SQLite.SQLiteDatabase>();

export async function ensureCrateCustodyTable(db: SQLite.SQLiteDatabase): Promise<void> {
  if (ensuredCrateDbs.has(db)) return;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS crate_custody (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      party_name TEXT NOT NULL,
      container_type TEXT NOT NULL DEFAULT 'crate' CHECK (container_type IN ('crate', 'gunny_bag', 'tray')),
      crop_note TEXT NOT NULL DEFAULT '',
      qty_out INTEGER NOT NULL DEFAULT 0,
      qty_returned INTEGER NOT NULL DEFAULT 0,
      deposit_per_unit REAL NOT NULL DEFAULT 200,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crate_custody_ws_party
      ON crate_custody(workspace_id, party_name, updated_at DESC);
  `);
  ensuredCrateDbs.add(db);
}

function hydrateCrateRow(row: CrateCustodyRow): CrateCustodyRecord {
  const containerType = normalizeCrateContainerType(row.container_type);
  const qtyOut = Math.max(0, Math.round(Number(row.qty_out) || 0));
  const qtyReturned = Math.max(0, Math.round(Number(row.qty_returned) || 0));
  const dep = Number(row.deposit_per_unit);
  const depositPerUnit =
    Number.isFinite(dep) && dep > 0 ? Math.round(dep * 100) / 100 : defaultDepositForContainer(containerType);
  const now = new Date().toISOString();
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    partyName: (row.party_name || '').trim(),
    containerType,
    cropNote: (row.crop_note || '').trim(),
    qtyOut,
    qtyReturned,
    depositPerUnit,
    updatedAt: row.updated_at || now,
    createdAt: row.created_at || now,
  };
}

export async function listCrateCustody(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<CrateCustodyRecord[]> {
  await ensureCrateCustodyTable(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<CrateCustodyRow>(
    `SELECT * FROM crate_custody
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY updated_at DESC, created_at DESC`,
    safeWs,
    ownerId
  );
  return rows.map(hydrateCrateRow);
}

export async function recordCrateMovement(
  db: SQLite.SQLiteDatabase,
  input: {
    partyName: string;
    containerType?: CrateContainerType;
    cropNote?: string;
    qtyOut?: number;
    qtyReturned?: number;
    depositPerUnit?: number;
  },
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<CrateCustodyRecord> {
  await ensureCrateCustodyTable(db);
  const safeWs = workspaceId?.trim() || 'default';
  const partyName = input.partyName.trim();
  if (!partyName) {
    throw new Error('Party name is required.');
  }

  const containerType = normalizeCrateContainerType(input.containerType);
  const cropNote = (input.cropNote || '').trim();
  const qtyOut = Math.max(0, Math.round(Number(input.qtyOut) || 0));
  const qtyReturned = Math.max(0, Math.round(Number(input.qtyReturned) || 0));
  const dep = Number(input.depositPerUnit);
  const depositPerUnit =
    Number.isFinite(dep) && dep > 0 ? Math.round(dep * 100) / 100 : defaultDepositForContainer(containerType);
  const id = uuidv4();
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO crate_custody (
       id, owner_id, workspace_id, party_name, container_type, crop_note,
       qty_out, qty_returned, deposit_per_unit, updated_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    partyName,
    containerType,
    cropNote,
    qtyOut,
    qtyReturned,
    depositPerUnit,
    now,
    now
  );

  notifyDataChanged('crates');

  return {
    id,
    ownerId,
    workspaceId: safeWs,
    partyName,
    containerType,
    cropNote,
    qtyOut,
    qtyReturned,
    depositPerUnit,
    updatedAt: now,
    createdAt: now,
  };
}

export async function deleteCrateCustodyRecord(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureCrateCustodyTable(db);
  await db.runAsync(
    'DELETE FROM crate_custody WHERE id = ? AND workspace_id = ?',
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('crates');
}

export function aggregateCrateSummary(records: CrateCustodyRecord[]): CrateCustodySummary {
  const map = new Map<string, PartyCrateBalance>();

  for (const r of records) {
    const key = `${r.partyName.toLowerCase()}::${r.containerType}`;
    const existing = map.get(key);
    if (!existing) {
      const pending = Math.max(0, r.qtyOut - r.qtyReturned);
      map.set(key, {
        partyName: r.partyName,
        containerType: r.containerType,
        totalOut: r.qtyOut,
        totalReturned: r.qtyReturned,
        pendingCount: pending,
        depositPerUnit: r.depositPerUnit,
        depositAtRisk: Math.round(pending * r.depositPerUnit * 100) / 100,
        lastCropNote: r.cropNote,
        lastUpdatedAt: r.updatedAt,
      });
    } else {
      existing.totalOut += r.qtyOut;
      existing.totalReturned += r.qtyReturned;
      existing.pendingCount = Math.max(0, existing.totalOut - existing.totalReturned);
      if (r.updatedAt > existing.lastUpdatedAt) {
        existing.lastUpdatedAt = r.updatedAt;
        if (r.cropNote) existing.lastCropNote = r.cropNote;
        existing.depositPerUnit = r.depositPerUnit;
      }
      existing.depositAtRisk = Math.round(existing.pendingCount * existing.depositPerUnit * 100) / 100;
    }
  }

  const parties = Array.from(map.values()).sort(
    (a, b) => b.pendingCount - a.pendingCount || b.depositAtRisk - a.depositAtRisk
  );
  const pendingParties = parties.filter((p) => p.pendingCount > 0);
  const totalPendingCount = pendingParties.reduce((sum, p) => sum + p.pendingCount, 0);
  const totalDepositAtRisk = Math.round(
    pendingParties.reduce((sum, p) => sum + p.depositAtRisk, 0) * 100
  ) / 100;

  return {
    totalPendingCount,
    totalDepositAtRisk,
    pendingPartiesCount: pendingParties.length,
    parties,
  };
}

export async function getCrateSummary(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<CrateCustodySummary> {
  const records = await listCrateCustody(db, ownerId, workspaceId);
  return aggregateCrateSummary(records);
}

export async function getPartyCrateBalance(
  db: SQLite.SQLiteDatabase,
  partyNameQuery: string,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<PartyCrateBalance[]> {
  const summary = await getCrateSummary(db, ownerId, workspaceId);
  const needle = partyNameQuery.trim().toLowerCase();
  if (!needle) return summary.parties.filter((p) => p.pendingCount > 0);
  return summary.parties.filter(
    (p) =>
      p.partyName.toLowerCase() === needle ||
      p.partyName.toLowerCase().includes(needle) ||
      needle.includes(p.partyName.toLowerCase())
  );
}
