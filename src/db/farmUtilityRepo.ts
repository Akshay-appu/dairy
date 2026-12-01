import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function parseYmdLocal(ymd: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
}

function formatYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToYmd(baseYmd: string, days: number): string {
  const d = parseYmdLocal(baseYmd);
  d.setDate(d.getDate() + Math.round(days));
  return formatYmdLocal(d);
}

export function daysUntilYmd(targetYmd: string, todayYmd: string = todayDateString()): number {
  const target = parseYmdLocal(targetYmd);
  const today = parseYmdLocal(todayYmd);
  return Math.ceil((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

// ==================== 1. LIVESTOCK BREEDING & VACCINATION ====================

export type LivestockSpecies = 'cow' | 'buffalo' | 'goat' | 'sheep' | 'other';

export function normalizeLivestockSpecies(raw: string | null | undefined): LivestockSpecies {
  if (raw === 'buffalo' || raw === 'goat' || raw === 'sheep' || raw === 'other') return raw;
  return 'cow';
}

export function getGestationDays(species: LivestockSpecies): number {
  switch (species) {
    case 'buffalo':
      return 310;
    case 'goat':
    case 'sheep':
      return 150;
    case 'cow':
    case 'other':
    default:
      return 280;
  }
}

export function computeExpectedCalvingDate(
  aiDateYmd: string,
  species: LivestockSpecies
): string {
  return addDaysToYmd(aiDateYmd, getGestationDays(species));
}

export type LivestockAnimal = {
  id: string;
  workspaceId: string;
  nameOrTag: string;
  species: LivestockSpecies;
  breed: string | null;
  aiDate: string | null;
  expectedCalvingDate: string | null;
  lastVaccinationName: string | null;
  lastVaccinationDate: string | null;
  nextVaccinationDate: string | null;
  note: string | null;
  createdAt: string;
};

type LivestockAnimalRow = {
  id: string;
  workspaceId: string | null;
  nameOrTag: string | null;
  species: string | null;
  breed: string | null;
  aiDate: string | null;
  expectedCalvingDate: string | null;
  lastVaccinationName: string | null;
  lastVaccinationDate: string | null;
  nextVaccinationDate: string | null;
  note: string | null;
  createdAt: string | null;
};

function hydrateLivestockAnimal(row: LivestockAnimalRow): LivestockAnimal {
  const species = normalizeLivestockSpecies(row.species);
  const aiDate = row.aiDate?.trim() || null;
  const expectedCalvingDate =
    row.expectedCalvingDate?.trim() ||
    (aiDate ? computeExpectedCalvingDate(aiDate, species) : null);

  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    nameOrTag: row.nameOrTag?.trim() || '',
    species,
    breed: row.breed?.trim() || null,
    aiDate,
    expectedCalvingDate,
    lastVaccinationName: row.lastVaccinationName?.trim() || null,
    lastVaccinationDate: row.lastVaccinationDate?.trim() || null,
    nextVaccinationDate: row.nextVaccinationDate?.trim() || null,
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export async function listLivestockAnimals(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<LivestockAnimal[]> {
  const rows = await db.getAllAsync<LivestockAnimalRow>(
    'SELECT * FROM livestock_animals WHERE workspaceId = ? ORDER BY createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateLivestockAnimal);
}

export async function createLivestockAnimal(
  db: SQLite.SQLiteDatabase,
  input: {
    nameOrTag: string;
    species: LivestockSpecies;
    breed?: string | null;
    aiDate?: string | null;
    expectedCalvingDate?: string | null;
    lastVaccinationName?: string | null;
    lastVaccinationDate?: string | null;
    nextVaccinationDate?: string | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<LivestockAnimal> {
  const nameOrTag = input.nameOrTag.trim();
  if (!nameOrTag) {
    throw new Error('Animal name or tag is required.');
  }
  const id = uuidv4();
  const species = normalizeLivestockSpecies(input.species);
  const breed = input.breed?.trim() || null;
  const aiDate = input.aiDate?.trim() || null;
  const expectedCalvingDate =
    input.expectedCalvingDate?.trim() ||
    (aiDate ? computeExpectedCalvingDate(aiDate, species) : null);
  const lastVaccinationName = input.lastVaccinationName?.trim() || null;
  const lastVaccinationDate = input.lastVaccinationDate?.trim() || null;
  const nextVaccinationDate = input.nextVaccinationDate?.trim() || null;
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO livestock_animals (
       id, workspaceId, nameOrTag, species, breed, aiDate, expectedCalvingDate,
       lastVaccinationName, lastVaccinationDate, nextVaccinationDate, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    nameOrTag,
    species,
    breed,
    aiDate,
    expectedCalvingDate,
    lastVaccinationName,
    lastVaccinationDate,
    nextVaccinationDate,
    note,
    createdAt
  );

  return {
    id,
    workspaceId,
    nameOrTag,
    species,
    breed,
    aiDate,
    expectedCalvingDate,
    lastVaccinationName,
    lastVaccinationDate,
    nextVaccinationDate,
    note,
    createdAt,
  };
}

export async function updateLivestockVaccination(
  db: SQLite.SQLiteDatabase,
  animalId: string,
  input: {
    lastVaccinationName: string;
    lastVaccinationDate: string;
    nextVaccinationDate: string | null;
  }
): Promise<LivestockAnimal | null> {
  const row = await db.getFirstAsync<LivestockAnimalRow>(
    'SELECT * FROM livestock_animals WHERE id = ?',
    animalId
  );
  if (!row) return null;

  const vName = input.lastVaccinationName.trim() || null;
  const vDate = input.lastVaccinationDate.trim() || null;
  const vNext = input.nextVaccinationDate?.trim() || null;

  await db.runAsync(
    `UPDATE livestock_animals
     SET lastVaccinationName = ?, lastVaccinationDate = ?, nextVaccinationDate = ?
     WHERE id = ?`,
    vName,
    vDate,
    vNext,
    animalId
  );

  return hydrateLivestockAnimal({
    ...row,
    lastVaccinationName: vName,
    lastVaccinationDate: vDate,
    nextVaccinationDate: vNext,
  });
}

export async function deleteLivestockAnimal(
  db: SQLite.SQLiteDatabase,
  animalId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'DELETE FROM livestock_animals WHERE id = ? AND workspaceId = ?',
    animalId,
    workspaceId
  );
}

// ==================== 2. COLD STORAGE / GODOWN STOCK TRACKER ====================

export type ColdStorageStatus = 'stored' | 'partial' | 'cleared';

export type ColdStorageLot = {
  id: string;
  workspaceId: string;
  godownName: string;
  cropName: string;
  lotNumber: string | null;
  totalBags: number;
  remainingBags: number;
  bagWeightKg: number | null;
  entryDate: string;
  monthlyRentPerBag: number;
  purchaseOrCostPerKg: number | null;
  status: ColdStorageStatus;
  note: string | null;
  createdAt: string;
};

export type ColdStorageMetrics = {
  daysStored: number;
  monthsElapsed: number;
  rentPerBagAccumulated: number;
  accumulatedRentTotal: number;
  effectiveBagWeightKg: number;
  storageCostPerKg: number;
  breakEvenPerKg: number | null;
  breakEvenPerBag: number | null;
};

type ColdStorageLotRow = {
  id: string;
  workspaceId: string | null;
  godownName: string | null;
  cropName: string | null;
  lotNumber: string | null;
  totalBags: number | null;
  remainingBags: number | null;
  bagWeightKg: number | null;
  entryDate: string | null;
  monthlyRentPerBag: number | null;
  purchaseOrCostPerKg: number | null;
  status: string | null;
  note: string | null;
  createdAt: string | null;
};

function hydrateColdStorageLot(row: ColdStorageLotRow): ColdStorageLot {
  const totalBags = Math.max(0, Math.round(Number(row.totalBags) || 0));
  const remainingBags = Math.max(
    0,
    Math.min(totalBags, Math.round(Number(row.remainingBags ?? totalBags) || 0))
  );
  const bagWeightKg =
    row.bagWeightKg != null && Number.isFinite(Number(row.bagWeightKg)) && Number(row.bagWeightKg) > 0
      ? round2(Number(row.bagWeightKg))
      : null;
  const purchaseOrCostPerKg =
    row.purchaseOrCostPerKg != null &&
    Number.isFinite(Number(row.purchaseOrCostPerKg)) &&
    Number(row.purchaseOrCostPerKg) > 0
      ? round2(Number(row.purchaseOrCostPerKg))
      : null;
  const status: ColdStorageStatus =
    row.status === 'cleared' || row.status === 'partial' || row.status === 'stored'
      ? row.status
      : remainingBags <= 0
        ? 'cleared'
        : remainingBags < totalBags
          ? 'partial'
          : 'stored';

  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    godownName: row.godownName?.trim() || '',
    cropName: row.cropName?.trim() || '',
    lotNumber: row.lotNumber?.trim() || null,
    totalBags,
    remainingBags,
    bagWeightKg,
    entryDate: row.entryDate?.trim() || todayDateString(),
    monthlyRentPerBag: round2(Math.max(0, Number(row.monthlyRentPerBag) || 0)),
    purchaseOrCostPerKg,
    status,
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export function computeColdStorageMetrics(
  lot: Pick<
    ColdStorageLot,
    'entryDate' | 'totalBags' | 'remainingBags' | 'monthlyRentPerBag' | 'bagWeightKg' | 'purchaseOrCostPerKg'
  >,
  todayYmd: string = todayDateString()
): ColdStorageMetrics {
  const entry = parseYmdLocal(lot.entryDate);
  const today = parseYmdLocal(todayYmd);
  const daysStored = Math.max(
    0,
    Math.floor((today.getTime() - entry.getTime()) / (24 * 60 * 60 * 1000))
  );
  const monthsElapsed = round2(daysStored / 30);
  const rentPerBagAccumulated = round2((daysStored / 30) * lot.monthlyRentPerBag);
  const basisBags = lot.remainingBags > 0 ? lot.remainingBags : lot.totalBags;
  const accumulatedRentTotal = round2(rentPerBagAccumulated * basisBags);
  const effectiveBagWeightKg = lot.bagWeightKg && lot.bagWeightKg > 0 ? lot.bagWeightKg : 50;
  const storageCostPerKg =
    effectiveBagWeightKg > 0 ? round2(rentPerBagAccumulated / effectiveBagWeightKg) : 0;

  const breakEvenPerKg =
    lot.purchaseOrCostPerKg != null && lot.purchaseOrCostPerKg > 0
      ? round2(lot.purchaseOrCostPerKg + storageCostPerKg)
      : null;
  const breakEvenPerBag =
    breakEvenPerKg != null ? round2(breakEvenPerKg * effectiveBagWeightKg) : null;

  return {
    daysStored,
    monthsElapsed,
    rentPerBagAccumulated,
    accumulatedRentTotal,
    effectiveBagWeightKg,
    storageCostPerKg,
    breakEvenPerKg,
    breakEvenPerBag,
  };
}

export async function listColdStorageLots(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<ColdStorageLot[]> {
  const rows = await db.getAllAsync<ColdStorageLotRow>(
    'SELECT * FROM cold_storage_lots WHERE workspaceId = ? ORDER BY entryDate DESC, createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateColdStorageLot);
}

export async function createColdStorageLot(
  db: SQLite.SQLiteDatabase,
  input: {
    godownName: string;
    cropName: string;
    lotNumber?: string | null;
    totalBags: number;
    bagWeightKg?: number | null;
    entryDate?: string;
    monthlyRentPerBag: number;
    purchaseOrCostPerKg?: number | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<ColdStorageLot> {
  const godownName = input.godownName.trim();
  const cropName = input.cropName.trim();
  if (!godownName || !cropName) {
    throw new Error('Godown name and crop name are required.');
  }
  const id = uuidv4();
  const totalBags = Math.max(1, Math.round(Number(input.totalBags) || 0));
  const remainingBags = totalBags;
  const bagWeightKg =
    input.bagWeightKg != null && Number.isFinite(Number(input.bagWeightKg)) && Number(input.bagWeightKg) > 0
      ? round2(Number(input.bagWeightKg))
      : null;
  const entryDate = input.entryDate?.trim() || todayDateString();
  const monthlyRentPerBag = round2(Math.max(0, Number(input.monthlyRentPerBag) || 0));
  const purchaseOrCostPerKg =
    input.purchaseOrCostPerKg != null &&
    Number.isFinite(Number(input.purchaseOrCostPerKg)) &&
    Number(input.purchaseOrCostPerKg) > 0
      ? round2(Number(input.purchaseOrCostPerKg))
      : null;
  const lotNumber = input.lotNumber?.trim() || null;
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO cold_storage_lots (
       id, workspaceId, godownName, cropName, lotNumber, totalBags, remainingBags,
       bagWeightKg, entryDate, monthlyRentPerBag, purchaseOrCostPerKg, status, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'stored', ?, ?)`,
    id,
    workspaceId,
    godownName,
    cropName,
    lotNumber,
    totalBags,
    remainingBags,
    bagWeightKg,
    entryDate,
    monthlyRentPerBag,
    purchaseOrCostPerKg,
    note,
    createdAt
  );

  return {
    id,
    workspaceId,
    godownName,
    cropName,
    lotNumber,
    totalBags,
    remainingBags,
    bagWeightKg,
    entryDate,
    monthlyRentPerBag,
    purchaseOrCostPerKg,
    status: 'stored',
    note,
    createdAt,
  };
}

export async function withdrawColdStorageBags(
  db: SQLite.SQLiteDatabase,
  lotId: string,
  withdrawCount: number
): Promise<ColdStorageLot | null> {
  const row = await db.getFirstAsync<ColdStorageLotRow>(
    'SELECT * FROM cold_storage_lots WHERE id = ?',
    lotId
  );
  if (!row) return null;
  const current = hydrateColdStorageLot(row);
  const qty = Math.max(0, Math.round(Number(withdrawCount) || 0));
  const nextRemaining = Math.max(0, current.remainingBags - qty);
  const nextStatus: ColdStorageStatus =
    nextRemaining <= 0
      ? 'cleared'
      : nextRemaining < current.totalBags
        ? 'partial'
        : 'stored';

  await db.runAsync(
    'UPDATE cold_storage_lots SET remainingBags = ?, status = ? WHERE id = ?',
    nextRemaining,
    nextStatus,
    lotId
  );

  return {
    ...current,
    remainingBags: nextRemaining,
    status: nextStatus,
  };
}

export async function deleteColdStorageLot(
  db: SQLite.SQLiteDatabase,
  lotId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'DELETE FROM cold_storage_lots WHERE id = ? AND workspaceId = ?',
    lotId,
    workspaceId
  );
}
