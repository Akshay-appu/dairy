import * as SQLite from 'expo-sqlite';
import type { FarmProfile } from './schema';

export type ProfileInput = {
  farmName: string;
  farmerName: string;
  village: string;
  taluk: string;
  district: string;
  state: string;
  totalArea: number | null;
  areaUnit: string;
};

export type PaymentSettingsInput = {
  upiId: string | null;
  paymentScanner1Uri: string | null;
  paymentScanner2Uri: string | null;
  paymentScanner3Uri: string | null;
  shopName?: string | null;
  ownerName?: string | null;
  shopPhone?: string | null;
};

// farm_profile holds one row per (workspaceId, COALESCE(userId, '')) pair.
export async function getProfile(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<FarmProfile | null> {
  return db.getFirstAsync<FarmProfile>(
    "SELECT * FROM farm_profile WHERE workspaceId = ? AND COALESCE(userId, '') = COALESCE(?, '')",
    workspaceId,
    ownerId
  );
}

export async function saveProfile(
  db: SQLite.SQLiteDatabase,
  input: ProfileInput,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  const now = new Date().toISOString();
  const taluk = input.taluk ?? '';
  const result = await db.runAsync(
    `UPDATE farm_profile
     SET farmName = ?, farmerName = ?, village = ?, taluk = ?, district = ?, state = ?,
         totalArea = ?, areaUnit = ?, updatedAt = ?, userId = ?
     WHERE workspaceId = ? AND COALESCE(userId, '') = COALESCE(?, '')`,
    input.farmName, input.farmerName, input.village, taluk, input.district, input.state,
    input.totalArea, input.areaUnit, now, ownerId, workspaceId, ownerId
  );
  if (result.changes === 0) {
    await db.runAsync(
      `INSERT INTO farm_profile (farmName, farmerName, village, taluk, district, state, totalArea, areaUnit, updatedAt, userId, workspaceId)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.farmName, input.farmerName, input.village, taluk, input.district, input.state,
      input.totalArea, input.areaUnit, now, ownerId, workspaceId
    );
  }
}

export async function savePaymentSettings(
  db: SQLite.SQLiteDatabase,
  input: PaymentSettingsInput,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  const now = new Date().toISOString();
  const cleanUpi = input.upiId?.trim() || null;
  const s1 = input.paymentScanner1Uri?.trim() || null;
  const s2 = input.paymentScanner2Uri?.trim() || null;
  const s3 = input.paymentScanner3Uri?.trim() || null;
  const cleanShopName = input.shopName?.trim() || null;
  const cleanOwnerName = input.ownerName?.trim() || null;
  const cleanShopPhone = input.shopPhone?.trim() || null;

  const result = await db.runAsync(
    `UPDATE farm_profile
     SET upiId = ?, paymentScanner1Uri = ?, paymentScanner2Uri = ?, paymentScanner3Uri = ?,
         shopName = ?, ownerName = ?, shopPhone = ?,
         updatedAt = ?, userId = ?
     WHERE workspaceId = ? AND COALESCE(userId, '') = COALESCE(?, '')`,
    cleanUpi, s1, s2, s3, cleanShopName, cleanOwnerName, cleanShopPhone,
    now, ownerId, workspaceId, ownerId
  );

  if (result.changes === 0) {
    await db.runAsync(
      `INSERT INTO farm_profile (
         farmName, farmerName, village, taluk, district, state,
         totalArea, areaUnit, upiId, paymentScanner1Uri, paymentScanner2Uri, paymentScanner3Uri,
         shopName, ownerName, shopPhone,
         updatedAt, userId, workspaceId
       ) VALUES ('', '', '', '', '', '', NULL, 'acres', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      cleanUpi, s1, s2, s3, cleanShopName, cleanOwnerName, cleanShopPhone,
      now, ownerId, workspaceId
    );
  }
}
