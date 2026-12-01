import * as SQLite from 'expo-sqlite';
import {
  daysRemainingUntilSafeHarvest,
  listSprayLogs,
  type SprayLog,
} from './farmOpsRepo';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

export type PassportGrade = 'A' | 'B' | 'Natural';
export type PassportUnit = 'kg' | 'crates' | 'bags';
export type PassportPhiStatus = 'passed' | 'no_spray' | 'active_wait';

export type SafeHarvestPassport = {
  id: string;
  workspaceId: string;
  passportCode: string;
  cropName: string;
  grade: PassportGrade;
  quantity: number;
  unit: PassportUnit;
  harvestDate: string;
  farmerName: string;
  villageLocation: string;
  contactPhone: string | null;
  lastSprayChemical: string | null;
  lastSprayDate: string | null;
  phiDays: number | null;
  phiStatus: PassportPhiStatus;
  note: string | null;
  createdAt: string;
};

export type CropPhiCheckResult = {
  phiStatus: PassportPhiStatus;
  latestLog: SprayLog | null;
  lastSprayChemical: string | null;
  lastSprayDate: string | null;
  phiDays: number | null;
  safeHarvestDate: string | null;
  daysRemaining: number;
  daysElapsedSinceSpray: number | null;
};

type SafeHarvestPassportRow = {
  id: string;
  workspaceId: string | null;
  passportCode: string | null;
  cropName: string | null;
  grade: string | null;
  quantity: number | null;
  unit: string | null;
  harvestDate: string | null;
  farmerName: string | null;
  villageLocation: string | null;
  contactPhone: string | null;
  lastSprayChemical: string | null;
  lastSprayDate: string | null;
  phiDays: number | null;
  phiStatus: string | null;
  note: string | null;
  createdAt: string | null;
};

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizePassportGrade(raw?: string | null): PassportGrade {
  const v = (raw || '').trim();
  if (v === 'B' || v.toLowerCase() === 'b') return 'B';
  if (v === 'Natural' || v.toLowerCase() === 'natural') return 'Natural';
  return 'A';
}

export function normalizePassportUnit(raw?: string | null): PassportUnit {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'crates' || v === 'crate') return 'crates';
  if (v === 'bags' || v === 'bag') return 'bags';
  return 'kg';
}

export function normalizePassportPhiStatus(raw?: string | null): PassportPhiStatus {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'passed') return 'passed';
  if (v === 'active_wait') return 'active_wait';
  return 'no_spray';
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePassportCode(dateYmd: string = todayDateString()): string {
  const digits = dateYmd.replace(/[^0-9]/g, '').slice(0, 8);
  const datePart = digits.length === 8 ? digits : todayDateString().replace(/-/g, '');
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `SHP-${datePart}-${suffix}`;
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

export function daysElapsedSinceDate(
  startDateYmd: string,
  referenceDateYmd: string = todayDateString()
): number {
  const start = parseYmdLocal(startDateYmd);
  const ref = parseYmdLocal(referenceDateYmd);
  const diffMs = ref.getTime() - start.getTime();
  return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

export function evaluateCropPhiFromLogs(
  cropName: string,
  sprayLogs: SprayLog[],
  referenceDateYmd: string = todayDateString()
): CropPhiCheckResult {
  const needle = cropName.trim().toLowerCase();
  if (!needle) {
    return {
      phiStatus: 'no_spray',
      latestLog: null,
      lastSprayChemical: null,
      lastSprayDate: null,
      phiDays: null,
      safeHarvestDate: null,
      daysRemaining: 0,
      daysElapsedSinceSpray: null,
    };
  }

  const matching = sprayLogs.filter(
    log => log.cropName.trim().toLowerCase() === needle
  );

  if (matching.length === 0) {
    return {
      phiStatus: 'no_spray',
      latestLog: null,
      lastSprayChemical: null,
      lastSprayDate: null,
      phiDays: null,
      safeHarvestDate: null,
      daysRemaining: 0,
      daysElapsedSinceSpray: null,
    };
  }

  // Pick the most restrictive / latest spray record (latest safeHarvestDate, then latest sprayDate, then createdAt)
  const sorted = [...matching].sort((a, b) => {
    const safeCmp = b.safeHarvestDate.localeCompare(a.safeHarvestDate);
    if (safeCmp !== 0) return safeCmp;
    const sprayCmp = b.sprayDate.localeCompare(a.sprayDate);
    if (sprayCmp !== 0) return sprayCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const latest = sorted[0];
  const daysRemaining = daysRemainingUntilSafeHarvest(latest.safeHarvestDate, referenceDateYmd);
  const daysElapsedSinceSpray = daysElapsedSinceDate(latest.sprayDate, referenceDateYmd);
  const phiStatus: PassportPhiStatus = daysRemaining > 0 ? 'active_wait' : 'passed';

  return {
    phiStatus,
    latestLog: latest,
    lastSprayChemical: latest.chemicalName,
    lastSprayDate: latest.sprayDate,
    phiDays: latest.phiDays,
    safeHarvestDate: latest.safeHarvestDate,
    daysRemaining,
    daysElapsedSinceSpray,
  };
}

const ensuredPassportDbs = new WeakSet<SQLite.SQLiteDatabase>();

export async function ensureSafeHarvestPassportsTable(
  db: SQLite.SQLiteDatabase
): Promise<void> {
  if (ensuredPassportDbs.has(db)) return;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS safe_harvest_passports (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      passportCode TEXT NOT NULL,
      cropName TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT 'A' CHECK (grade IN ('A', 'B', 'Natural')),
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'crates', 'bags')),
      harvestDate TEXT NOT NULL,
      farmerName TEXT NOT NULL,
      villageLocation TEXT NOT NULL,
      contactPhone TEXT,
      lastSprayChemical TEXT,
      lastSprayDate TEXT,
      phiDays INTEGER,
      phiStatus TEXT NOT NULL DEFAULT 'no_spray' CHECK (phiStatus IN ('passed', 'no_spray', 'active_wait')),
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_safe_harvest_passports_workspace
      ON safe_harvest_passports(workspaceId, createdAt DESC);
  `);
  ensuredPassportDbs.add(db);
}

export async function lookupLatestCropPhiStatus(
  db: SQLite.SQLiteDatabase,
  workspaceId: string,
  cropName: string,
  referenceDateYmd: string = todayDateString()
): Promise<CropPhiCheckResult> {
  let logs: SprayLog[] = [];
  try {
    logs = await listSprayLogs(db, workspaceId);
  } catch {
    logs = [];
  }
  return evaluateCropPhiFromLogs(cropName, logs, referenceDateYmd);
}

export function buildPassportQrPayload(passport: SafeHarvestPassport): string {
  const gradeLabel =
    passport.grade === 'Natural' ? 'Natural' : `Grade ${passport.grade}`;
  const phiLabel =
    passport.phiStatus === 'passed'
      ? 'VERIFIED SAFE (PHI Passed)'
      : passport.phiStatus === 'active_wait'
        ? 'WARNING: PHI WAIT ACTIVE'
        : 'ZERO CHEMICAL SPRAY LOGGED';

  const lines: string[] = [
    'BHOOMISHAKTI SAFE-HARVEST PASSPORT',
    `ID: ${passport.passportCode}`,
    `Crop: ${passport.cropName} (${gradeLabel})`,
    `Qty: ${passport.quantity} ${passport.unit}`,
    `Harvest: ${passport.harvestDate}`,
    `Farmer: ${passport.farmerName}`,
    `Location: ${passport.villageLocation}`,
  ];

  if (passport.contactPhone) {
    lines.push(`Phone: ${passport.contactPhone}`);
  }

  lines.push(`PHI Status: ${phiLabel}`);

  if (passport.lastSprayChemical && passport.lastSprayDate) {
    const phiSuffix = passport.phiDays != null ? `, PHI ${passport.phiDays}d` : '';
    lines.push(`Last Spray: ${passport.lastSprayChemical} (${passport.lastSprayDate}${phiSuffix})`);
  }

  if (passport.note) {
    const shortNote = passport.note.trim().slice(0, 120);
    if (shortNote) {
      lines.push(`Note: ${shortNote}`);
    }
  }

  return lines.join('\n');
}

function hydratePassport(row: SafeHarvestPassportRow): SafeHarvestPassport {
  const harvestDate = row.harvestDate?.trim() || todayDateString();
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    passportCode: row.passportCode?.trim() || generatePassportCode(harvestDate),
    cropName: row.cropName?.trim() || '',
    grade: normalizePassportGrade(row.grade),
    quantity:
      Number.isFinite(Number(row.quantity)) && Number(row.quantity) > 0
        ? round2(Number(row.quantity))
        : 0,
    unit: normalizePassportUnit(row.unit),
    harvestDate,
    farmerName: row.farmerName?.trim() || '',
    villageLocation: row.villageLocation?.trim() || '',
    contactPhone: row.contactPhone?.trim() || null,
    lastSprayChemical: row.lastSprayChemical?.trim() || null,
    lastSprayDate: row.lastSprayDate?.trim() || null,
    phiDays:
      row.phiDays != null && Number.isFinite(Number(row.phiDays))
        ? Math.max(0, Math.round(Number(row.phiDays)))
        : null,
    phiStatus: normalizePassportPhiStatus(row.phiStatus),
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export async function listSafeHarvestPassports(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<SafeHarvestPassport[]> {
  await ensureSafeHarvestPassportsTable(db);
  const rows = await db.getAllAsync<SafeHarvestPassportRow>(
    'SELECT * FROM safe_harvest_passports WHERE workspaceId = ? ORDER BY createdAt DESC',
    workspaceId || 'default'
  );
  return rows.map(hydratePassport);
}

export async function createSafeHarvestPassport(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    grade?: PassportGrade;
    quantity: number;
    unit?: PassportUnit;
    harvestDate?: string;
    farmerName: string;
    villageLocation: string;
    contactPhone?: string | null;
    lastSprayChemical?: string | null;
    lastSprayDate?: string | null;
    phiDays?: number | null;
    phiStatus?: PassportPhiStatus;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<SafeHarvestPassport> {
  await ensureSafeHarvestPassportsTable(db);
  const safeWorkspaceId = workspaceId?.trim() || 'default';
  const cropName = input.cropName.trim();
  const farmerName = input.farmerName.trim();
  const villageLocation = input.villageLocation.trim();
  if (!cropName) throw new Error('Crop name is required.');
  if (!farmerName) throw new Error('Farmer name is required.');
  if (!villageLocation) throw new Error('Village / location is required.');

  const id = uuidv4();
  const harvestDate = input.harvestDate?.trim() || todayDateString();
  const passportCode = generatePassportCode(harvestDate);
  const grade = normalizePassportGrade(input.grade);
  const quantity = round2(Math.max(0, Number(input.quantity) || 0));
  const unit = normalizePassportUnit(input.unit);
  const contactPhone = input.contactPhone?.trim() || null;

  let phiStatus: PassportPhiStatus;
  let lastSprayChemical: string | null = input.lastSprayChemical?.trim() || null;
  let lastSprayDate: string | null = input.lastSprayDate?.trim() || null;
  let phiDays: number | null =
    input.phiDays != null && Number.isFinite(Number(input.phiDays))
      ? Math.max(0, Math.round(Number(input.phiDays)))
      : null;

  if (!input.phiStatus) {
    const check = await lookupLatestCropPhiStatus(db, safeWorkspaceId, cropName, harvestDate);
    phiStatus = check.phiStatus;
    lastSprayChemical = check.lastSprayChemical ?? null;
    lastSprayDate = check.lastSprayDate ?? null;
    phiDays = check.phiDays ?? null;
  } else {
    phiStatus = normalizePassportPhiStatus(input.phiStatus);
  }

  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO safe_harvest_passports (
       id, workspaceId, passportCode, cropName, grade, quantity, unit,
       harvestDate, farmerName, villageLocation, contactPhone,
       lastSprayChemical, lastSprayDate, phiDays, phiStatus, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    safeWorkspaceId,
    passportCode,
    cropName,
    grade,
    quantity,
    unit,
    harvestDate,
    farmerName,
    villageLocation,
    contactPhone ?? null,
    lastSprayChemical ?? null,
    lastSprayDate ?? null,
    phiDays ?? null,
    phiStatus,
    note ?? null,
    createdAt
  );

  return {
    id,
    workspaceId: safeWorkspaceId,
    passportCode,
    cropName,
    grade,
    quantity,
    unit,
    harvestDate,
    farmerName,
    villageLocation,
    contactPhone: contactPhone ?? null,
    lastSprayChemical: lastSprayChemical ?? null,
    lastSprayDate: lastSprayDate ?? null,
    phiDays: phiDays ?? null,
    phiStatus,
    note: note ?? null,
    createdAt,
  };
}

export async function deleteSafeHarvestPassport(
  db: SQLite.SQLiteDatabase,
  passportId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureSafeHarvestPassportsTable(db);
  await db.runAsync(
    'DELETE FROM safe_harvest_passports WHERE id = ? AND workspaceId = ?',
    passportId,
    workspaceId || 'default'
  );
}
