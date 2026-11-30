import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import * as profileRepo from '../db/profileRepo';
import { PaymentSettingsInput, ProfileInput } from '../db/profileRepo';
import { FarmProfile } from '../db/schema';

type StoredPaymentBackup = {
  upiId: string | null;
  paymentScanner1Uri: string | null;
  paymentScanner2Uri: string | null;
  paymentScanner3Uri: string | null;
  shopName: string | null;
  ownerName: string | null;
  shopPhone: string | null;
  savedAt: string;
};

function paymentStorageKey(ownerId: string | null, workspaceId: string): string {
  return `@bhoomi_payment_settings_v1_${ownerId ?? 'local'}_${workspaceId || 'default'}`;
}

async function readStoredPaymentBackup(
  ownerId: string | null,
  workspaceId: string
): Promise<StoredPaymentBackup | null> {
  try {
    const raw = await AsyncStorage.getItem(paymentStorageKey(ownerId, workspaceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPaymentBackup>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      upiId: typeof parsed.upiId === 'string' && parsed.upiId.trim() ? parsed.upiId.trim() : null,
      paymentScanner1Uri:
        typeof parsed.paymentScanner1Uri === 'string' && parsed.paymentScanner1Uri.trim()
          ? parsed.paymentScanner1Uri.trim()
          : null,
      paymentScanner2Uri:
        typeof parsed.paymentScanner2Uri === 'string' && parsed.paymentScanner2Uri.trim()
          ? parsed.paymentScanner2Uri.trim()
          : null,
      paymentScanner3Uri:
        typeof parsed.paymentScanner3Uri === 'string' && parsed.paymentScanner3Uri.trim()
          ? parsed.paymentScanner3Uri.trim()
          : null,
      shopName:
        typeof parsed.shopName === 'string' && parsed.shopName.trim()
          ? parsed.shopName.trim()
          : null,
      ownerName:
        typeof parsed.ownerName === 'string' && parsed.ownerName.trim()
          ? parsed.ownerName.trim()
          : null,
      shopPhone:
        typeof parsed.shopPhone === 'string' && parsed.shopPhone.trim()
          ? parsed.shopPhone.trim()
          : null,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

async function writeStoredPaymentBackup(
  ownerId: string | null,
  workspaceId: string,
  backup: StoredPaymentBackup
): Promise<void> {
  try {
    await AsyncStorage.setItem(paymentStorageKey(ownerId, workspaceId), JSON.stringify(backup));
  } catch (err) {
    console.warn('Could not persist payment settings backup to AsyncStorage:', err);
  }
}

function mergeProfileWithPaymentBackup(
  row: FarmProfile | null,
  stored: StoredPaymentBackup | null,
  ownerId: string | null,
  workspaceId: string
): FarmProfile | null {
  if (!row && !stored) return null;
  if (!row && stored) {
    return {
      id: 0,
      farmName: '',
      farmerName: '',
      village: '',
      taluk: '',
      district: '',
      state: '',
      totalArea: null,
      areaUnit: 'acres',
      upiId: stored.upiId,
      paymentScanner1Uri: stored.paymentScanner1Uri,
      paymentScanner2Uri: stored.paymentScanner2Uri,
      paymentScanner3Uri: stored.paymentScanner3Uri,
      shopName: stored.shopName,
      ownerName: stored.ownerName,
      shopPhone: stored.shopPhone,
      updatedAt: stored.savedAt || new Date().toISOString(),
      userId: ownerId,
      lastSyncedAt: null,
      workspaceId,
    };
  }
  if (row && stored) {
    const rowHasPayment = Boolean(
      row.upiId ||
        row.paymentScanner1Uri ||
        row.paymentScanner2Uri ||
        row.paymentScanner3Uri ||
        row.shopName ||
        row.ownerName ||
        row.shopPhone
    );
    const storedIsNewer = Boolean(stored.savedAt && (!row.updatedAt || stored.savedAt > row.updatedAt));
    if (storedIsNewer || !rowHasPayment) {
      return {
        ...row,
        upiId: stored.upiId ?? row.upiId ?? null,
        paymentScanner1Uri: stored.paymentScanner1Uri ?? row.paymentScanner1Uri ?? null,
        paymentScanner2Uri: stored.paymentScanner2Uri ?? row.paymentScanner2Uri ?? null,
        paymentScanner3Uri: stored.paymentScanner3Uri ?? row.paymentScanner3Uri ?? null,
        shopName: stored.shopName ?? row.shopName ?? null,
        ownerName: stored.ownerName ?? row.ownerName ?? null,
        shopPhone: stored.shopPhone ?? row.shopPhone ?? null,
      };
    }
  }
  return row;
}

export function useFarmProfile(
  db: SQLite.SQLiteDatabase | null,
  ready: boolean,
  ownerId: string | null,
  workspaceId: string = 'default'
) {
  const [profile, setProfile] = useState<FarmProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const loadMergedProfile = useCallback(async (): Promise<FarmProfile | null> => {
    const [dbRow, storedBackup] = await Promise.all([
      db
        ? profileRepo.getProfile(db, ownerId, workspaceId).catch(err => {
            console.warn('Failed to load farm profile from SQLite:', err);
            return null;
          })
        : Promise.resolve(null),
      readStoredPaymentBackup(ownerId, workspaceId),
    ]);
    return mergeProfileWithPaymentBackup(dbRow, storedBackup, ownerId, workspaceId);
  }, [db, ownerId, workspaceId]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    (async () => {
      try {
        const merged = await loadMergedProfile();
        if (alive) {
          setProfile(merged);
          setHydrated(true);
        }
      } catch (err) {
        console.warn('Failed to load farm profile:', err);
        if (alive) setHydrated(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ready, loadMergedProfile]);

  const save = useCallback(
    async (input: ProfileInput) => {
      if (!db) return;
      await profileRepo.saveProfile(db, input, ownerId, workspaceId);
      setProfile(await loadMergedProfile());
    },
    [db, loadMergedProfile, ownerId, workspaceId]
  );

  const savePaymentSettings = useCallback(
    async (input: PaymentSettingsInput) => {
      const now = new Date().toISOString();
      const normalized: StoredPaymentBackup = {
        upiId: input.upiId?.trim() || null,
        paymentScanner1Uri: input.paymentScanner1Uri?.trim() || null,
        paymentScanner2Uri: input.paymentScanner2Uri?.trim() || null,
        paymentScanner3Uri: input.paymentScanner3Uri?.trim() || null,
        shopName: input.shopName?.trim() || null,
        ownerName: input.ownerName?.trim() || null,
        shopPhone: input.shopPhone?.trim() || null,
        savedAt: now,
      };

      // Immediately persist backup in AsyncStorage (localStorage on web) and update
      // shared React state so QuickBillModal & BillQrModal see uploaded scanners right away.
      await writeStoredPaymentBackup(ownerId, workspaceId, normalized);
      setProfile(prev => ({
        id: prev?.id ?? 0,
        farmName: prev?.farmName ?? '',
        farmerName: prev?.farmerName ?? '',
        village: prev?.village ?? '',
        taluk: prev?.taluk ?? '',
        district: prev?.district ?? '',
        state: prev?.state ?? '',
        totalArea: prev?.totalArea ?? null,
        areaUnit: prev?.areaUnit ?? 'acres',
        updatedAt: now,
        userId: prev?.userId ?? ownerId,
        lastSyncedAt: prev?.lastSyncedAt ?? null,
        workspaceId: prev?.workspaceId ?? workspaceId,
        upiId: normalized.upiId,
        paymentScanner1Uri: normalized.paymentScanner1Uri,
        paymentScanner2Uri: normalized.paymentScanner2Uri,
        paymentScanner3Uri: normalized.paymentScanner3Uri,
        shopName: normalized.shopName,
        ownerName: normalized.ownerName,
        shopPhone: normalized.shopPhone,
      }));

      if (db) {
        await profileRepo.savePaymentSettings(db, normalized, ownerId, workspaceId);
        const refreshed = await profileRepo.getProfile(db, ownerId, workspaceId);
        if (refreshed) {
          setProfile(refreshed);
        }
      }
    },
    [db, ownerId, workspaceId]
  );

  const refresh = useCallback(async () => {
    setProfile(await loadMergedProfile());
  }, [loadMergedProfile]);

  return { profile, loading: false, hydrated, save, savePaymentSettings, refresh };
}
