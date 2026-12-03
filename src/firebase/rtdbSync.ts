import type { Database } from 'firebase/database';
import * as SQLite from 'expo-sqlite';

export type RtdbSyncResult = {
  success: boolean;
  activitiesCount: number;
  cropSchedulesCount: number;
  vaultItemsCount: number;
  timestamp: string;
  error?: string;
};

/**
 * Disabled by design: BS Vaani stores user farm, diary, khata, billing, finance,
 * and rate book data strictly in local SQLite and backs up/restores ONLY to the
 * user's own Google Drive account. Firebase is used strictly for Authentication.
 */
export async function syncToRealtimeDatabase(
  _db: SQLite.SQLiteDatabase,
  _rtdb: Database | null,
  _ownerId: string
): Promise<RtdbSyncResult> {
  return {
    success: false,
    activitiesCount: 0,
    cropSchedulesCount: 0,
    vaultItemsCount: 0,
    timestamp: new Date().toISOString(),
    error: 'Firebase RTDB data sync is disabled; backups go exclusively to your own Google Drive.',
  };
}

export async function pullFromRealtimeDatabase(
  _db: SQLite.SQLiteDatabase,
  _rtdb: Database | null,
  _ownerId: string
): Promise<boolean> {
  return false;
}
