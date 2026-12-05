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
  avgDailyLitres: number | null;
  calvingDate: string | null;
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
  avgDailyLitres?: number | null;
  calvingDate?: string | null;
  notes?: string;
}

export type DungScore = 1 | 2 | 3 | 4 | 5;
export type DungCheckSource = 'gemini_vision' | 'manual_visual';
export type ChillSessionStatus = 'active' | 'poured' | 'expired';

export interface DairyWeightLogRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  cowId: string | null;
  cowName: string;
  animalType: DairySpecies;
  girthIn: number;
  lengthIn: number;
  estimatedKg: number;
  dailyDmKg: number;
  heiferAiReady: boolean;
  measuredDate: string;
  createdAt: string;
}

export interface DairyWeightLogInput {
  cowId?: string | null;
  cowName: string;
  animalType?: DairySpecies;
  girthIn: number;
  lengthIn: number;
  estimatedKg: number;
  dailyDmKg: number;
  heiferAiReady: boolean;
  measuredDate?: string;
}

export interface DairyDungCheckRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  cowId: string | null;
  cowName: string;
  score: DungScore;
  undigestedGrain: boolean;
  source: DungCheckSource;
  advisoryText: string;
  checkedAt: string;
}

export interface DairyDungCheckInput {
  cowId?: string | null;
  cowName?: string;
  score: DungScore;
  undigestedGrain?: boolean;
  source?: DungCheckSource;
  advisoryText?: string;
  checkedAt?: string;
}

export interface DairyChillSessionRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  shift: MilkShift;
  milkingDoneAt: string;
  ambientTempC: number;
  humidityPct: number;
  safeMinutes: number;
  waterBathApplied: boolean;
  status: ChillSessionStatus;
  createdAt: string;
}

export interface DairyChillSessionInput {
  shift?: MilkShift;
  milkingDoneAt?: string;
  ambientTempC: number;
  humidityPct: number;
  safeMinutes: number;
  waterBathApplied?: boolean;
  status?: ChillSessionStatus;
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
  avg_daily_litres: number | null;
  calving_date: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type DairyWeightLogRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  cow_id: string | null;
  cow_name: string | null;
  animal_type: string | null;
  girth_in: number | null;
  length_in: number | null;
  estimated_kg: number | null;
  daily_dm_kg: number | null;
  heifer_ai_ready: number | null;
  measured_date: string | null;
  created_at: string | null;
};

type DairyDungCheckRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  cow_id: string | null;
  cow_name: string | null;
  score: number | null;
  undigested_grain: number | null;
  source: string | null;
  advisory_text: string | null;
  checked_at: string | null;
};

type DairyChillSessionRow = {
  id: string;
  owner_id: string | null;
  workspace_id: string | null;
  shift: string | null;
  milking_done_at: string | null;
  ambient_temp_c: number | null;
  humidity_pct: number | null;
  safe_minutes: number | null;
  water_bath_applied: number | null;
  status: string | null;
  created_at: string | null;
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
      avg_daily_litres REAL,
      calving_date TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dairy_cows_ws_name
      ON dairy_cows(workspace_id, name COLLATE NOCASE ASC);

    CREATE TABLE IF NOT EXISTS dairy_weight_logs (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      cow_id TEXT,
      cow_name TEXT NOT NULL,
      animal_type TEXT NOT NULL DEFAULT 'cow',
      girth_in REAL NOT NULL DEFAULT 0,
      length_in REAL NOT NULL DEFAULT 0,
      estimated_kg REAL NOT NULL DEFAULT 0,
      daily_dm_kg REAL NOT NULL DEFAULT 0,
      heifer_ai_ready INTEGER NOT NULL DEFAULT 0,
      measured_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dairy_weight_logs_ws_date
      ON dairy_weight_logs(workspace_id, measured_date DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS dairy_dung_checks (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      cow_id TEXT,
      cow_name TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL DEFAULT 3,
      undigested_grain INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'manual_visual',
      advisory_text TEXT NOT NULL DEFAULT '',
      checked_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dairy_dung_checks_ws_checked
      ON dairy_dung_checks(workspace_id, checked_at DESC);

    CREATE TABLE IF NOT EXISTS dairy_chill_sessions (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      shift TEXT NOT NULL DEFAULT 'morning',
      milking_done_at TEXT NOT NULL,
      ambient_temp_c REAL NOT NULL DEFAULT 28,
      humidity_pct REAL NOT NULL DEFAULT 60,
      safe_minutes INTEGER NOT NULL DEFAULT 165,
      water_bath_applied INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dairy_chill_sessions_ws_created
      ON dairy_chill_sessions(workspace_id, created_at DESC);
  `);

  // Idempotently add V23 columns on pre-existing dairy_cows tables
  try {
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(dairy_cows)');
    const names = new Set(cols.map((c) => (c.name || '').toLowerCase()));
    if (!names.has('avg_daily_litres')) {
      await db.execAsync('ALTER TABLE dairy_cows ADD COLUMN avg_daily_litres REAL;').catch(() => {});
    }
    if (!names.has('calving_date')) {
      await db.execAsync('ALTER TABLE dairy_cows ADD COLUMN calving_date TEXT;').catch(() => {});
    }
  } catch {
    // Non-fatal
  }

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
  const avgL = Number(row.avg_daily_litres);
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
    avgDailyLitres: Number.isFinite(avgL) && avgL > 0 ? round2(avgL) : null,
    calvingDate: row.calving_date?.trim() || null,
    notes: (row.notes || '').trim(),
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || row.created_at || now,
  };
}

export function normalizeDungScore(raw: unknown): DungScore {
  const n = Math.round(Number(raw));
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 4) return 4;
  if (n >= 5) return 5;
  return 3;
}

export function normalizeDungSource(raw?: string | null): DungCheckSource {
  return (raw || '').trim().toLowerCase() === 'gemini_vision' ? 'gemini_vision' : 'manual_visual';
}

export function normalizeChillStatus(raw?: string | null): ChillSessionStatus {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'poured') return 'poured';
  if (v === 'expired') return 'expired';
  return 'active';
}

function hydrateWeightLog(row: DairyWeightLogRow): DairyWeightLogRecord {
  const now = new Date().toISOString();
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    cowId: row.cow_id?.trim() || null,
    cowName: (row.cow_name || '').trim(),
    animalType: row.animal_type === 'buffalo' ? 'buffalo' : 'cow',
    girthIn: safeNonNeg(row.girth_in),
    lengthIn: safeNonNeg(row.length_in),
    estimatedKg: safeNonNeg(row.estimated_kg),
    dailyDmKg: safeNonNeg(row.daily_dm_kg),
    heiferAiReady: Number(row.heifer_ai_ready) === 1,
    measuredDate: (row.measured_date || '').trim() || todayDateString(),
    createdAt: row.created_at || now,
  };
}

function hydrateDungCheck(row: DairyDungCheckRow): DairyDungCheckRecord {
  const now = new Date().toISOString();
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    cowId: row.cow_id?.trim() || null,
    cowName: (row.cow_name || '').trim(),
    score: normalizeDungScore(row.score),
    undigestedGrain: Number(row.undigested_grain) === 1,
    source: normalizeDungSource(row.source),
    advisoryText: (row.advisory_text || '').trim(),
    checkedAt: row.checked_at || now,
  };
}

function hydrateChillSession(row: DairyChillSessionRow): DairyChillSessionRecord {
  const now = new Date().toISOString();
  const tempRaw = Number(row.ambient_temp_c);
  const humRaw = Number(row.humidity_pct);
  const safeMinsRaw = Math.round(Number(row.safe_minutes));
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    shift: row.shift === 'evening' ? 'evening' : 'morning',
    milkingDoneAt: row.milking_done_at || now,
    ambientTempC: Number.isFinite(tempRaw) ? round2(tempRaw) : 28,
    humidityPct: Number.isFinite(humRaw) ? Math.max(0, Math.min(100, round2(humRaw))) : 60,
    safeMinutes: Number.isFinite(safeMinsRaw) && safeMinsRaw > 0 ? safeMinsRaw : 165,
    waterBathApplied: Number(row.water_bath_applied) === 1,
    status: normalizeChillStatus(row.status),
    createdAt: row.created_at || now,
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
  const existingAvgL = Number(existing?.avg_daily_litres);
  const avgDailyLitres =
    input.avgDailyLitres !== undefined
      ? input.avgDailyLitres !== null &&
        Number.isFinite(Number(input.avgDailyLitres)) &&
        Number(input.avgDailyLitres) > 0
        ? round2(Number(input.avgDailyLitres))
        : null
      : Number.isFinite(existingAvgL) && existingAvgL > 0
        ? round2(existingAvgL)
        : null;
  const calvingDate =
    input.calvingDate !== undefined
      ? (input.calvingDate?.trim() || null)
      : (existing?.calving_date || null);
  const notes = input.notes !== undefined ? input.notes.trim() : (existing?.notes || '');

  if (existing) {
    await db.runAsync(
      `UPDATE dairy_cows
       SET name = ?, species = ?, breed = ?, tag_no = ?,
           last_ai_date = ?, last_heat_date = ?,
           withdrawal_until_date = ?, withdrawal_medicine = ?,
           avg_daily_litres = ?, calving_date = ?,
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
      avgDailyLitres,
      calvingDate,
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
      avgDailyLitres,
      calvingDate,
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
      avg_daily_litres, calving_date, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    avgDailyLitres,
    calvingDate,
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
    avgDailyLitres,
    calvingDate,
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

// --- V23: Zero-Scale Body Weight Logs (`dairy_weight_logs`) ---

export async function listDairyWeightLogs(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default',
  limit?: number
): Promise<DairyWeightLogRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows =
    typeof limit === 'number' && Number.isFinite(limit) && limit > 0
      ? await db.getAllAsync<DairyWeightLogRow>(
          `SELECT * FROM dairy_weight_logs
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY measured_date DESC, created_at DESC
           LIMIT ?`,
          safeWs,
          ownerId,
          Math.max(1, Math.min(2000, Math.round(limit)))
        )
      : await db.getAllAsync<DairyWeightLogRow>(
          `SELECT * FROM dairy_weight_logs
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY measured_date DESC, created_at DESC`,
          safeWs,
          ownerId
        );
  return rows.map(hydrateWeightLog);
}

export async function addDairyWeightLog(
  db: SQLite.SQLiteDatabase,
  input: DairyWeightLogInput,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyWeightLogRecord> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const cowName = input.cowName.trim() || 'Cow';
  const animalType: DairySpecies = input.animalType === 'buffalo' ? 'buffalo' : 'cow';
  const girthIn = safeNonNeg(input.girthIn);
  const lengthIn = safeNonNeg(input.lengthIn);
  const estimatedKg = safeNonNeg(input.estimatedKg);
  const dailyDmKg = safeNonNeg(input.dailyDmKg);
  if (girthIn <= 0 || lengthIn <= 0 || estimatedKg <= 0) {
    throw new Error('Girth and body length must be greater than 0.');
  }

  const id = uuidv4();
  const now = new Date().toISOString();
  const measuredDate = input.measuredDate?.trim() || todayDateString();
  const cowId = input.cowId?.trim() || null;
  const heiferAiReady = input.heiferAiReady ? 1 : 0;

  await db.runAsync(
    `INSERT INTO dairy_weight_logs (
      id, owner_id, workspace_id, cow_id, cow_name, animal_type,
      girth_in, length_in, estimated_kg, daily_dm_kg, heifer_ai_ready,
      measured_date, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    cowId,
    cowName,
    animalType,
    girthIn,
    lengthIn,
    estimatedKg,
    dailyDmKg,
    heiferAiReady,
    measuredDate,
    now
  );

  notifyDataChanged('dairy');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    cowId,
    cowName,
    animalType,
    girthIn,
    lengthIn,
    estimatedKg,
    dailyDmKg,
    heiferAiReady: heiferAiReady === 1,
    measuredDate,
    createdAt: now,
  };
}

export async function deleteDairyWeightLog(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `DELETE FROM dairy_weight_logs WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}

// --- V23: Gobar-Score Dung Checks (`dairy_dung_checks`) ---

export async function listDairyDungChecks(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default',
  limit?: number
): Promise<DairyDungCheckRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows =
    typeof limit === 'number' && Number.isFinite(limit) && limit > 0
      ? await db.getAllAsync<DairyDungCheckRow>(
          `SELECT * FROM dairy_dung_checks
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY checked_at DESC
           LIMIT ?`,
          safeWs,
          ownerId,
          Math.max(1, Math.min(2000, Math.round(limit)))
        )
      : await db.getAllAsync<DairyDungCheckRow>(
          `SELECT * FROM dairy_dung_checks
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY checked_at DESC`,
          safeWs,
          ownerId
        );
  return rows.map(hydrateDungCheck);
}

export async function addDairyDungCheck(
  db: SQLite.SQLiteDatabase,
  input: DairyDungCheckInput,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyDungCheckRecord> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const id = uuidv4();
  const checkedAt = input.checkedAt?.trim() || new Date().toISOString();
  const cowId = input.cowId?.trim() || null;
  const cowName = (input.cowName || '').trim();
  const score = normalizeDungScore(input.score);
  const undigestedGrain = input.undigestedGrain ? 1 : 0;
  const source = normalizeDungSource(input.source);
  const advisoryText = (input.advisoryText || '').trim();

  await db.runAsync(
    `INSERT INTO dairy_dung_checks (
      id, owner_id, workspace_id, cow_id, cow_name,
      score, undigested_grain, source, advisory_text, checked_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    cowId,
    cowName,
    score,
    undigestedGrain,
    source,
    advisoryText,
    checkedAt
  );

  notifyDataChanged('dairy');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    cowId,
    cowName,
    score,
    undigestedGrain: undigestedGrain === 1,
    source,
    advisoryText,
    checkedAt,
  };
}

export async function deleteDairyDungCheck(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `DELETE FROM dairy_dung_checks WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}

// --- V23: Chill-Clock Milk Souring Sessions (`dairy_chill_sessions`) ---

export async function listDairyChillSessions(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default',
  limit?: number
): Promise<DairyChillSessionRecord[]> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const rows =
    typeof limit === 'number' && Number.isFinite(limit) && limit > 0
      ? await db.getAllAsync<DairyChillSessionRow>(
          `SELECT * FROM dairy_chill_sessions
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY created_at DESC
           LIMIT ?`,
          safeWs,
          ownerId,
          Math.max(1, Math.min(2000, Math.round(limit)))
        )
      : await db.getAllAsync<DairyChillSessionRow>(
          `SELECT * FROM dairy_chill_sessions
           WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL)
           ORDER BY created_at DESC`,
          safeWs,
          ownerId
        );
  return rows.map(hydrateChillSession);
}

export async function getActiveChillSession(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyChillSessionRecord | null> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const row = await db.getFirstAsync<DairyChillSessionRow>(
    `SELECT * FROM dairy_chill_sessions
     WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL) AND status = 'active'
     ORDER BY created_at DESC
     LIMIT 1`,
    safeWs,
    ownerId
  );
  return row ? hydrateChillSession(row) : null;
}

export async function startDairyChillSession(
  db: SQLite.SQLiteDatabase,
  input: DairyChillSessionInput,
  ownerId: string | null = null,
  workspaceId: string = 'default'
): Promise<DairyChillSessionRecord> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const id = uuidv4();
  const now = new Date().toISOString();
  const shift: MilkShift =
    input.shift === 'evening'
      ? 'evening'
      : input.shift === 'morning'
        ? 'morning'
        : new Date().getHours() >= 14
          ? 'evening'
          : 'morning';
  const milkingDoneAt = input.milkingDoneAt?.trim() || now;
  const ambientTempC = Number.isFinite(input.ambientTempC) ? round2(input.ambientTempC) : 28;
  const humidityPct = Number.isFinite(input.humidityPct)
    ? Math.max(0, Math.min(100, round2(input.humidityPct)))
    : 60;
  const safeMinutes = Math.max(15, Math.round(Number(input.safeMinutes) || 165));
  const waterBathApplied = input.waterBathApplied ? 1 : 0;
  const status = normalizeChillStatus(input.status || 'active');

  // Close any previous active sessions in this workspace so only one live timer is active
  if (status === 'active') {
    await db.runAsync(
      `UPDATE dairy_chill_sessions
       SET status = 'poured'
       WHERE workspace_id = ? AND (owner_id IS ? OR owner_id IS NULL) AND status = 'active'`,
      safeWs,
      ownerId
    );
  }

  await db.runAsync(
    `INSERT INTO dairy_chill_sessions (
      id, owner_id, workspace_id, shift, milking_done_at,
      ambient_temp_c, humidity_pct, safe_minutes, water_bath_applied,
      status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    safeWs,
    shift,
    milkingDoneAt,
    ambientTempC,
    humidityPct,
    safeMinutes,
    waterBathApplied,
    status,
    now
  );

  notifyDataChanged('dairy');
  return {
    id,
    ownerId,
    workspaceId: safeWs,
    shift,
    milkingDoneAt,
    ambientTempC,
    humidityPct,
    safeMinutes,
    waterBathApplied: waterBathApplied === 1,
    status,
    createdAt: now,
  };
}

export async function updateDairyChillSession(
  db: SQLite.SQLiteDatabase,
  id: string,
  patch: {
    waterBathApplied?: boolean;
    safeMinutes?: number;
    status?: ChillSessionStatus;
  },
  workspaceId: string = 'default'
): Promise<DairyChillSessionRecord | null> {
  await ensureDairyShieldTables(db);
  const safeWs = workspaceId?.trim() || 'default';
  const existing = await db.getFirstAsync<DairyChillSessionRow>(
    `SELECT * FROM dairy_chill_sessions WHERE id = ? AND workspace_id = ?`,
    id,
    safeWs
  );
  if (!existing) return null;

  const waterBathApplied =
    patch.waterBathApplied !== undefined
      ? patch.waterBathApplied
        ? 1
        : 0
      : Number(existing.water_bath_applied) === 1
        ? 1
        : 0;
  const safeMinutes =
    patch.safeMinutes !== undefined && Number.isFinite(patch.safeMinutes) && patch.safeMinutes > 0
      ? Math.max(15, Math.round(patch.safeMinutes))
      : Math.max(15, Math.round(Number(existing.safe_minutes) || 165));
  const status =
    patch.status !== undefined
      ? normalizeChillStatus(patch.status)
      : normalizeChillStatus(existing.status);

  await db.runAsync(
    `UPDATE dairy_chill_sessions
     SET water_bath_applied = ?, safe_minutes = ?, status = ?
     WHERE id = ? AND workspace_id = ?`,
    waterBathApplied,
    safeMinutes,
    status,
    id,
    safeWs
  );

  notifyDataChanged('dairy');
  return hydrateChillSession({
    ...existing,
    water_bath_applied: waterBathApplied,
    safe_minutes: safeMinutes,
    status,
  });
}

export async function deleteDairyChillSession(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureDairyShieldTables(db);
  await db.runAsync(
    `DELETE FROM dairy_chill_sessions WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId?.trim() || 'default'
  );
  notifyDataChanged('dairy');
}
