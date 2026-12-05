import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type MilkShift = 'morning' | 'evening';
export type DairySpecies = 'cow' | 'buffalo';

export interface MilkPourRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  pourDate: string;
  shift: MilkShift;
  animalType: DairySpecies;
  litres: number;
  fat: number;
  snf: number;
  clr: number;
  ratePerLitre: number;
  totalAmount: number;
  amcsSynced: boolean;
  subsidyPaid: boolean;
  societyName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MilkPourInput {
  pourDate?: string;
  shift?: MilkShift;
  animalType?: DairySpecies;
  litres: number;
  fat?: number;
  snf?: number;
  clr?: number;
  ratePerLitre?: number;
  totalAmount?: number;
  amcsSynced?: boolean;
  subsidyPaid?: boolean;
  societyName?: string;
  notes?: string;
}

export interface DairyCowRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  name: string;
  species: DairySpecies;
  breed: string;
  tagNo: string;
  lastAiDate: string | null;
  lastHeatDate: string | null;
  withdrawalUntilDate: string | null;
  withdrawalMedicine: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DairyCowInput {
  id?: string;
  name: string;
  species?: DairySpecies;
  breed?: string;
  tagNo?: string;
  lastAiDate?: string | null;
  lastHeatDate?: string | null;
  withdrawalUntilDate?: string | null;
  withdrawalMedicine?: string;
  notes?: string;
}

export interface DairyPrefs {
  subsidyPerLitre: number;
  societyName: string;
  paidIncentiveMonths: Record<string, boolean>;
}

const DAIRY_PREFS_KEY = '@bhoomi_dairy_shield_prefs_v1';
export const DEFAULT_GOVT_SUBSIDY_PER_LITRE = 5;

type MilkPourRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  pour_date: string | null;
  shift: string | null;
  animal_type: string | null;
  litres: number | null;
  fat: number | null;
  snf: number | null;
  clr: number | null;
  rate_per_litre: number | null;
  total_amount: number | null;
  amcs_synced: number | null;
  subsidy_paid: number | null;
  society_name: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type DairyCowRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  name: string | null;
  species: string | null;
  breed: string | null;
  tag_no: string | null;
  last_ai_date: string | null;
  last_heat_date: string | null;
  withdrawal_until_date: string | null;
  withdrawal_medicine: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeNonNeg(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

const ensuredDairyDbs = new WeakSet<SQLite.SQLiteDatabase>();

export async function ensureDairyShieldTables(db: SQLite.SQLiteDatabase): Promise<void> {
  if (ensuredDairyDbs.has(db)) return;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS milk_pours (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      pour_date TEXT NOT NULL,
      shift TEXT NOT NULL DEFAULT 'morning',
      animal_type TEXT NOT NULL DEFAULT 'cow',
      litres REAL NOT NULL DEFAULT 0,
      fat REAL NOT NULL DEFAULT 0,
      snf REAL NOT NULL DEFAULT 0,
      clr REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      amcs_synced INTEGER NOT NULL DEFAULT 0,
      subsidy_paid INTEGER NOT NULL DEFAULT 0,
      society_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_milk_pours_ws_date
      ON milk_pours(workspace_id, pour_date DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS dairy_cows (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'cow',
      breed TEXT NOT NULL DEFAULT '',
      tag_no TEXT NOT NULL DEFAULT '',
      last_ai_date TEXT,
      last_heat_date TEXT,
      withdrawal_until_date TEXT,
      withdrawal_medicine TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dairy_cows_ws_name
      ON dairy_cows(workspace_id, name COLLATE NOCASE ASC);
  `);
  ensuredDairyDbs.add(db);
}

function hydratePour(row: MilkPourRow): MilkPourRecord {
  const now = new Date().toISOString();
  const litres = safeNonNeg(row.litres);
  const rate = safeNonNeg(row.rate_per_litre);
  const storedTotal = safeNonNeg(row.total_amount);
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    pourDate: (row.pour_date || '').trim() || todayDateString(),
    shift: row.shift === 'evening' ? 'evening' : 'morning',
    animalType: row.animal_type === 'buffalo' ? 'buffalo' : 'cow',
    litres,
    fat: safeNonNeg(row.fat),
    snf: safeNonNeg(row.snf),
    clr: safeNonNeg(row.clr),
    ratePerLitre: rate,
    totalAmount: storedTotal > 0 ? storedTotal : round2(litres * rate),
    amcsSynced: Number(row.amcs_synced) === 1,
    subsidyPaid: Number(row.subsidy_paid) === 1,
    societyName: (row.society_name || '').trim(),
    notes: (row.notes || '').trim(),
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || row.created_at || now,
  };
}

function hydrateCow(row: DairyCowRow): DairyCowRecord {
  const now = new Date().toISOString();
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    name: (row.name || '').trim(),
    species: row.species === 'buffalo' ? 'buffalo' : 'cow',
    breed: (row.breed || '').trim(),
    tagNo: (row.tag_no || '').trim(),
    lastAiDate: row.last_ai_date?.trim() || null,
    lastHeatDate: row.last_heat_date?.trim() || null,
    withdrawalUntilDate: row.withdrawal_until_date?.trim() || null,
    withdrawalMedicine: (row.withdrawal_medicine || '').trim(),
    notes: (row.notes || '').trim(),
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || row.created_at || now,
  };
}

export async function loadDairyPrefs(): Promise<DairyPrefs> {
  try {
    const raw = await AsyncStorage.getItem(DAIRY_PREFS_KEY);
    if (!raw) {
      return {
        subsidyPerLitre: DEFAULT_GOVT_SUBSIDY_PER_LITRE,
        societyName: '',
        paidIncentiveMonths: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<DairyPrefs>;
    const subsidy =
      typeof parsed.subsidyPerLitre === 'number' &&
      Number.isFinite(parsed.subsidyPerLitre) &&
      parsed.subsidyPerLitre >= 0
        ? round2(parsed.subsidyPerLitre)
        : DEFAULT_GOVT_SUBSIDY_PER_LITRE;
    return {
      subsidyPerLitre: subsidy,
      societyName: typeof parsed.societyName === 'string' ? parsed.societyName.trim() : '',
      paidIncentiveMonths:
        parsed.paidIncentiveMonths && typeof parsed.paidIncentiveMonths === 'object'
          ? parsed.paidIncentiveMonths
          : {},
    };
  } catch {
    return {
      subsidyPerLitre: DEFAULT_GOVT_SUBSIDY_PER_LITRE,
      societyName: '',
      paidIncentiveMonths: {},
    };
  }
}

export async function saveDairyPrefs(patch: Partial<DairyPrefs>): Promise<DairyPrefs> {
  const current = await loadDairyPrefs();
  const next: DairyPrefs = {
    subsidyPerLitre:
      typeof patch.subsidyPerLitre === 'number' &&
      Number.isFinite(patch.subsidyPerLitre) &&
      patch.subsidyPerLitre >= 0
        ? round2(patch.subsidyPerLitre)
        : current.subsidyPerLitre,
    societyName:
      typeof patch.societyName === 'string' ? patch.societyName.trim() : current.societyName,
    paidIncentiveMonths: patch.paidIncentiveMonths
      ? { ...current.paidIncentiveMonths, ...patch.paidIncentiveMonths }
      : current.paidIncentiveMonths,
  };
  try {
    await AsyncStorage.setItem(DAIRY_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal
  }
  return next;
}

export async function listMilkPours(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default',
  limit: number = 180
): Promise<MilkPourRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<MilkPourRow>(
    `SELECT * FROM milk_pours
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY pour_date DESC, created_at DESC
     LIMIT ?`,
    safeWs,
    ownerId,
    Math.max(1, Math.min(1000, limit))
  );
  return rows.map(hydratePour);
}

export async function addMilkPour(
  db: SQLite.SQLiteDatabase,
  input: MilkPourInput,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<MilkPourRecord> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const litres = safeNonNeg(input.litres);
  if (litres <= 0) {
    throw new Error('Milk quantity (litres) must be greater than 0.');
  }
  const fat = safeNonNeg(input.fat);
  const clr = safeNonNeg(input.clr);
  const rawSnf = safeNonNeg(input.snf);
  // Auto-calculate Richmond SNF when CLR & FAT are provided without explicit SNF
  const snf = rawSnf > 0 ? rawSnf : clr > 0 && fat > 0 ? round2(clr / 4 + 0.21 * fat + 0.36) : 0;
  const ratePerLitre = safeNonNeg(input.ratePerLitre);
  const rawTotal = safeNonNeg(input.totalAmount);
  const totalAmount = rawTotal > 0 ? rawTotal : round2(litres * ratePerLitre);
  const effectiveRate = ratePerLitre > 0 ? ratePerLitre : litres > 0 && totalAmount > 0 ? round2(totalAmount / litres) : 0;

  const id = uuidv4();
  const now = new Date().toISOString();
  const pourDate = input.pourDate?.trim() || todayDateString();
  const shift: MilkShift = input.shift === 'evening' ? 'evening' : 'morning';
  const animalType: DairySpecies = input.animalType === 'buffalo' ? 'buffalo' : 'cow';
  const amcsSynced = input.amcsSynced ? 1 : 0;
  const subsidyPaid = input.subsidyPaid ? 1 : 0;
  const societyName = (input.societyName || '').trim();
  const notes = (input.notes || '').trim();

  await db.runAsync(
    `INSERT INTO milk_pours (
      id, owner_id, workspace_id, pour_date, shift, animal_type,
      litres, fat, snf, clr, rate_per_litre, total_amount,
      amcs_synced, subsidy_paid, society_name, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    pourDate,
    shift,
    animalType,
    litres,
    fat,
    snf,
    clr,
    effectiveRate,
    totalAmount,
    amcsSynced,
    subsidyPaid,
    societyName,
    notes,
    now,
    now
  );

  notifyDataChanged('dairy');

  return {
    id,
    ownerId,
    workspaceId: safeWs,
    pourDate,
    shift,
    animalType,
    litres,
    fat,
    snf,
    clr,
    ratePerLitre: effectiveRate,
    totalAmount,
    amcsSynced: amcsSynced === 1,
    subsidyPaid: subsidyPaid === 1,
    societyName,
    notes,
    createdAt: now,
    updatedAt: now,
  };
}

export async function toggleMilkPourAmcsSynced(
  db: SQLite.SQLiteDatabase,
  id: string,
  amcsSynced: boolean,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `UPDATE milk_pours SET amcs_synced = ?, updated_at = ? WHERE id = ? AND workspace_id = ?`,
    amcsSynced ? 1 : 0,
    new Date().toISOString(),
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}

export async function deleteMilkPour(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `DELETE FROM milk_pours WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}

export async function listDairyCows(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyCowRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows = await db.getAllAsync<DairyCowRow>(
    `SELECT * FROM dairy_cows
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
     ORDER BY name COLLATE NOCASE ASC`,
    safeWs,
    ownerId
  );
  return rows.map(hydrateCow);
}

export async function upsertDairyCow(
  db: SQLite.SQLiteDatabase,
  input: DairyCowInput,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyCowRecord> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const name = input.name.trim();
  if (!name) {
    throw new Error('Cow or buffalo name is required.');
  }
  const now = new Date().toISOString();

  let existing: DairyCowRow | null = null;
  if (input.id) {
    existing = await db.getFirstAsync<DairyCowRow>(
      `SELECT * FROM dairy_cows WHERE id = ? AND workspace_id = ?`,
      input.id,
      safeWs
    );
  }
  if (!existing) {
    existing = await db.getFirstAsync<DairyCowRow>(
      `SELECT * FROM dairy_cows WHERE LOWER(name) = LOWER(?) AND workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)`,
      name,
      safeWs,
      ownerId
    );
  }

  const species: DairySpecies =
    input.species ?? (existing?.species === 'buffalo' ? 'buffalo' : 'cow');
  const breed = input.breed !== undefined ? input.breed.trim() : (existing?.breed || '');
  const tagNo = input.tagNo !== undefined ? input.tagNo.trim() : (existing?.tag_no || '');
  const lastAiDate =
    input.lastAiDate !== undefined ? (input.lastAiDate?.trim() || null) : (existing?.last_ai_date || null);
  const lastHeatDate =
    input.lastHeatDate !== undefined ? (input.lastHeatDate?.trim() || null) : (existing?.last_heat_date || null);
  const withdrawalUntilDate =
    input.withdrawalUntilDate !== undefined
      ? (input.withdrawalUntilDate?.trim() || null)
      : (existing?.withdrawal_until_date || null);
  const withdrawalMedicine =
    input.withdrawalMedicine !== undefined
      ? input.withdrawalMedicine.trim()
      : (existing?.withdrawal_medicine || '');
  const notes = input.notes !== undefined ? input.notes.trim() : (existing?.notes || '');

  if (existing) {
    await db.runAsync(
      `UPDATE dairy_cows
       SET name = ?, species = ?, breed = ?, tag_no = ?,
           last_ai_date = ?, last_heat_date = ?,
           withdrawal_until_date = ?, withdrawal_medicine = ?,
           notes = ?, updated_at = ?
       WHERE id = ? AND workspace_id = ?`,
      name,
      species,
      breed,
      tagNo,
      lastAiDate,
      lastHeatDate,
      withdrawalUntilDate,
      withdrawalMedicine,
      notes,
      now,
      existing.id,
      safeWs
    );
    notifyDataChanged('dairy');
    return {
      id: existing.id,
      ownerId: existing.owner_id ?? ownerId,
      workspaceId: safeWs,
      name,
      species,
      breed,
      tagNo,
      lastAiDate,
      lastHeatDate,
      withdrawalUntilDate,
      withdrawalMedicine,
      notes,
      createdAt: existing.created_at || now,
      updatedAt: now,
    };
  }

  const id = uuidv4();
  await db.runAsync(
    `INSERT INTO dairy_cows (
      id, owner_id, workspace_id, name, species, breed, tag_no,
      last_ai_date, last_heat_date, withdrawal_until_date, withdrawal_medicine,
      notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    name,
    species,
    breed,
    tagNo,
    lastAiDate,
    lastHeatDate,
    withdrawalUntilDate,
    withdrawalMedicine,
    notes,
    now,
    now
  );
  notifyDataChanged('dairy');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    name,
    species,
    breed,
    tagNo,
    lastAiDate,
    lastHeatDate,
    withdrawalUntilDate,
    withdrawalMedicine,
    notes,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteDairyCow(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `DELETE FROM dairy_cows WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}
