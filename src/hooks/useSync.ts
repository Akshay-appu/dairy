import * as SQLite from 'expo-sqlite';
import {
  useCallback, useRef, useState, type MutableRefObject,
} from 'react';

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';

/**
 * Storage Architecture Policy (BS Vaani):
 * - Firebase is used strictly for Authentication and Email Verification.
 * - All user farm, diary, khata, billing, finance, rate book, and Vaani data stays
 *   in local SQLite on the user's device and backs up/restores exclusively to the
 *   signed-in user's own Google Drive account (via `drive.appdata` & `drive.file`).
 * - Automatic pushing of user records to Firebase Firestore / RTDB is disabled.
 */
export const CLOUD_STORAGE_POLICY = 'google_drive_only' as const;

export function useSync(
  _db: SQLite.SQLiteDatabase | null,
  _ownerId: string | null,
  _onSynced: () => Promise<void>,
  _pausedRef: MutableRefObject<boolean>
) {
  const [status] = useState<SyncStatus>('idle');
  const [lastSyncedAt] = useState<string | null>(null);
  const [errorMessage] = useState('');
  const syncingRef = useRef(false);

  const syncNow = useCallback(async () => {
    // Intentionally disabled: user data is never pushed to Firebase Firestore/RTDB.
    // Use GoogleDriveBackupCard (src/services/googleDriveSync.ts) for per-user Google Drive backup.
  }, []);

  return {
    status,
    lastSyncedAt,
    errorMessage,
    syncNow,
    syncingRef,
    storagePolicy: CLOUD_STORAGE_POLICY,
  };
}
