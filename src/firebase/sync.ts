import type { Firestore } from 'firebase/firestore';
import * as SQLite from 'expo-sqlite';
import { enqueueSyncMutation, processSyncQueue } from './syncQueue';

export { processSyncQueue, enqueueSyncMutation };

export type RefColumn = { localColumn: string; refTable: string };

export type EntitySyncConfig = {
  table: string;
  collection: string;
  columns: string[];
  refColumns?: RefColumn[];
};

export const PLOTS_SYNC: EntitySyncConfig = {
  table: 'plots', collection: 'plots', columns: ['name', 'area', 'areaUnit', 'notes'],
};
export const CROPS_SYNC: EntitySyncConfig = {
  table: 'crops', collection: 'crops',
  columns: ['cropName', 'season', 'sowingDate', 'expectedHarvestDate'],
  refColumns: [{ localColumn: 'plotId', refTable: 'plots' }],
};
export const ACTIVITIES_SYNC: EntitySyncConfig = {
  table: 'diary_entries', collection: 'activities', columns: ['title', 'category', 'note'],
  refColumns: [{ localColumn: 'plotId', refTable: 'plots' }, { localColumn: 'cropId', refTable: 'crops' }],
};
export const FINANCE_SYNC: EntitySyncConfig = {
  table: 'finance_entries', collection: 'financeEntries', columns: ['type', 'amount', 'category', 'date', 'notes'],
};
export const HARVESTS_SYNC: EntitySyncConfig = {
  table: 'harvests', collection: 'harvests',
  columns: ['harvestDate', 'quantity', 'quantityUnit', 'sellingPrice', 'buyer', 'notes'],
  refColumns: [{ localColumn: 'plotId', refTable: 'plots' }, { localColumn: 'cropId', refTable: 'crops' }],
};

export const ALL_ENTITY_SYNC_CONFIGS: EntitySyncConfig[] = [
  PLOTS_SYNC, CROPS_SYNC, ACTIVITIES_SYNC, FINANCE_SYNC, HARVESTS_SYNC,
];

/**
 * Disabled by design: BS Vaani never pushes farm, khata, billing, or finance records
 * to Firebase Firestore. All personal data stays in local SQLite and backs up/restores
 * strictly to the user's own Google Drive account (drive.appdata / drive.file).
 */
export async function pushEntity(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string,
  _workspaceId: string,
  _config: EntitySyncConfig
): Promise<number> {
  return 0;
}

export async function pullEntity(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string,
  _workspaceId: string,
  _config: EntitySyncConfig
): Promise<number> {
  return 0;
}

export async function pushWorkspaces(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string
): Promise<number> {
  return 0;
}

export async function pullWorkspaces(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string
): Promise<number> {
  return 0;
}

export async function pushProfile(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string,
  _workspaceId: string
): Promise<boolean> {
  return false;
}

export async function pullProfile(
  _db: SQLite.SQLiteDatabase,
  _firestore: Firestore,
  _ownerId: string,
  _workspaceId: string
): Promise<boolean> {
  return false;
}
