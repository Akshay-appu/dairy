import * as SQLite from 'expo-sqlite';
import { notifyDataChanged } from './dataChangeBus';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

// ==================== 1. CROP BREAK-EVEN LEDGER ====================

export type CropBatchAreaUnit = 'acre' | 'gunta';
export type CropBatchStatus = 'active' | 'harvested';
export type CropBatchEntryType = 'expense' | 'harvest_sale';

export type CropBatch = {
  id: string;
  workspaceId: string;
  cropName: string;
  season: string;
  areaValue: number;
  areaUnit: CropBatchAreaUnit;
  expectedYieldKg: number;
  status: CropBatchStatus;
  createdAt: string;
};

export type CropBatchEntry = {
  id: string;
  batchId: string;
  type: CropBatchEntryType;
  category: string;
  amount: number;
  quantityKg: number | null;
  date: string;
  note: string | null;
  createdAt: string;
};

export type CropBatchSummary = {
  totalInvestment: number;
  totalRevenue: number;
  netProfit: number;
  harvestedKg: number;
  basisYieldKg: number;
  usingExpectedYield: boolean;
  costPerKg: number;
  breakEvenRatePerKg: number;
  avgSellingRatePerKg: number;
};

type CropBatchRow = {
  id: string;
  workspaceId: string | null;
  cropName: string | null;
  season: string | null;
  areaValue: number | null;
  areaUnit: string | null;
  expectedYieldKg: number | null;
  status: string | null;
  createdAt: string | null;
};

type CropBatchEntryRow = {
  id: string;
  batchId: string;
  type: string;
  category: string | null;
  amount: number | null;
  quantityKg: number | null;
  date: string | null;
  note: string | null;
  createdAt: string | null;
};

function hydrateCropBatch(row: CropBatchRow): CropBatch {
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    cropName: row.cropName?.trim() || '',
    season: row.season?.trim() || '',
    areaValue: Number.isFinite(Number(row.areaValue)) && Number(row.areaValue) > 0 ? round2(Number(row.areaValue)) : 0,
    areaUnit: row.areaUnit === 'gunta' ? 'gunta' : 'acre',
    expectedYieldKg:
      Number.isFinite(Number(row.expectedYieldKg)) && Number(row.expectedYieldKg) > 0
        ? round2(Number(row.expectedYieldKg))
        : 0,
    status: row.status === 'harvested' ? 'harvested' : 'active',
    createdAt: row.createdAt || '',
  };
}

function hydrateCropBatchEntry(row: CropBatchEntryRow): CropBatchEntry {
  const qty = row.quantityKg != null && Number.isFinite(Number(row.quantityKg)) && Number(row.quantityKg) > 0
    ? round2(Number(row.quantityKg))
    : null;
  return {
    id: row.id,
    batchId: row.batchId,
    type: row.type === 'harvest_sale' ? 'harvest_sale' : 'expense',
    category: row.category?.trim() || '',
    amount: Number.isFinite(Number(row.amount)) && Number(row.amount) > 0 ? round2(Number(row.amount)) : 0,
    quantityKg: qty,
    date: row.date || todayDateString(),
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export function computeCropBatchSummary(
  batch: Pick<CropBatch, 'expectedYieldKg'>,
  entries: CropBatchEntry[]
): CropBatchSummary {
  let totalInvestment = 0;
  let totalRevenue = 0;
  let harvestedKg = 0;

  for (const e of entries) {
    if (e.type === 'harvest_sale') {
      totalRevenue += e.amount;
      if (e.quantityKg != null && e.quantityKg > 0) {
        harvestedKg += e.quantityKg;
      }
    } else {
      totalInvestment += e.amount;
    }
  }

  totalInvestment = round2(totalInvestment);
  totalRevenue = round2(totalRevenue);
  harvestedKg = round2(harvestedKg);
  const netProfit = round2(totalRevenue - totalInvestment);
  const usingExpectedYield = harvestedKg <= 0 && batch.expectedYieldKg > 0;
  const basisYieldKg = harvestedKg > 0 ? harvestedKg : batch.expectedYieldKg;
  const costPerKg = basisYieldKg > 0 ? round2(totalInvestment / basisYieldKg) : 0;
  const avgSellingRatePerKg = harvestedKg > 0 ? round2(totalRevenue / harvestedKg) : 0;

  return {
    totalInvestment,
    totalRevenue,
    netProfit,
    harvestedKg,
    basisYieldKg,
    usingExpectedYield,
    costPerKg,
    breakEvenRatePerKg: costPerKg,
    avgSellingRatePerKg,
  };
}

export async function listCropBatches(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<CropBatch[]> {
  const rows = await db.getAllAsync<CropBatchRow>(
    'SELECT * FROM crop_batches WHERE workspaceId = ? ORDER BY createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateCropBatch);
}

export async function createCropBatch(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    season?: string;
    areaValue?: number;
    areaUnit?: CropBatchAreaUnit;
    expectedYieldKg?: number;
    status?: CropBatchStatus;
  },
  workspaceId: string = 'default'
): Promise<CropBatch> {
  const cropName = input.cropName.trim();
  if (!cropName) throw new Error('Crop name is required.');
  const id = uuidv4();
  const season = input.season?.trim() || '';
  const areaValue = round2(Math.max(0, Number(input.areaValue) || 0));
  const areaUnit: CropBatchAreaUnit = input.areaUnit === 'gunta' ? 'gunta' : 'acre';
  const expectedYieldKg = round2(Math.max(0, Number(input.expectedYieldKg) || 0));
  const status: CropBatchStatus = input.status === 'harvested' ? 'harvested' : 'active';
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO crop_batches (id, workspaceId, cropName, season, areaValue, areaUnit, expectedYieldKg, status, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    cropName,
    season,
    areaValue,
    areaUnit,
    expectedYieldKg,
    status,
    createdAt
  );

  return {
    id,
    workspaceId,
    cropName,
    season,
    areaValue,
    areaUnit,
    expectedYieldKg,
    status,
    createdAt,
  };
}

export async function updateCropBatchStatus(
  db: SQLite.SQLiteDatabase,
  batchId: string,
  status: CropBatchStatus
): Promise<void> {
  await db.runAsync('UPDATE crop_batches SET status = ? WHERE id = ?', status, batchId);
}

export async function deleteCropBatch(
  db: SQLite.SQLiteDatabase,
  batchId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM crop_batch_entries WHERE batchId = ?', batchId);
    await db.runAsync('DELETE FROM crop_batches WHERE id = ? AND workspaceId = ?', batchId, workspaceId);
  });
}

export async function listCropBatchEntries(
  db: SQLite.SQLiteDatabase,
  batchId: string
): Promise<CropBatchEntry[]> {
  const rows = await db.getAllAsync<CropBatchEntryRow>(
    'SELECT * FROM crop_batch_entries WHERE batchId = ? ORDER BY date DESC, createdAt DESC',
    batchId
  );
  return rows.map(hydrateCropBatchEntry);
}

export async function listAllWorkspaceBatchEntries(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<CropBatchEntry[]> {
  const rows = await db.getAllAsync<CropBatchEntryRow>(
    `SELECT e.* FROM crop_batch_entries e
     INNER JOIN crop_batches b ON b.id = e.batchId
     WHERE b.workspaceId = ?
     ORDER BY e.date DESC, e.createdAt DESC`,
    workspaceId
  );
  return rows.map(hydrateCropBatchEntry);
}

export async function addCropBatchEntry(
  db: SQLite.SQLiteDatabase,
  input: {
    batchId: string;
    type: CropBatchEntryType;
    category: string;
    amount: number;
    quantityKg?: number | null;
    date?: string;
    note?: string | null;
  }
): Promise<CropBatchEntry> {
  const id = uuidv4();
  const type: CropBatchEntryType = input.type === 'harvest_sale' ? 'harvest_sale' : 'expense';
  const category = input.category.trim() || (type === 'harvest_sale' ? 'Harvest Sale' : 'Input');
  const amount = round2(Math.max(0, Number(input.amount) || 0));
  const quantityKg =
    input.quantityKg != null && Number.isFinite(Number(input.quantityKg)) && Number(input.quantityKg) > 0
      ? round2(Number(input.quantityKg))
      : null;
  const date = input.date?.trim() || todayDateString();
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO crop_batch_entries (id, batchId, type, category, amount, quantityKg, date, note, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.batchId,
    type,
    category,
    amount,
    quantityKg,
    date,
    note,
    createdAt
  );

  return {
    id,
    batchId: input.batchId,
    type,
    category,
    amount,
    quantityKg,
    date,
    note,
    createdAt,
  };
}

export async function deleteCropBatchEntry(
  db: SQLite.SQLiteDatabase,
  entryId: string
): Promise<void> {
  await db.runAsync('DELETE FROM crop_batch_entries WHERE id = ?', entryId);
}

// ==================== 2. FARM LABOUR ATTENDANCE & WAGE REGISTER ====================

export type AttendanceStatus = 'full' | 'half' | 'absent';

export type FarmWorker = {
  id: string;
  workspaceId: string;
  name: string;
  phone: string | null;
  dailyWage: number;
  active: boolean;
  createdAt: string;
};

export type WorkerAttendance = {
  id: string;
  workerId: string;
  date: string;
  status: AttendanceStatus;
  advancePaid: number;
  settled: boolean;
  note: string | null;
  createdAt: string;
};

export type WorkerWageSummary = {
  fullDays: number;
  halfDays: number;
  absentDays: number;
  earnedWages: number;
  totalAdvances: number;
  netPayable: number;
  unsettledCount: number;
};

type FarmWorkerRow = {
  id: string;
  workspaceId: string | null;
  name: string | null;
  phone: string | null;
  dailyWage: number | null;
  active: number | null;
  createdAt: string | null;
};

type WorkerAttendanceRow = {
  id: string;
  workerId: string;
  date: string | null;
  status: string | null;
  advancePaid: number | null;
  settled: number | null;
  note: string | null;
  createdAt: string | null;
};

function hydrateFarmWorker(row: FarmWorkerRow): FarmWorker {
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    name: row.name?.trim() || '',
    phone: row.phone?.trim() || null,
    dailyWage: Number.isFinite(Number(row.dailyWage)) && Number(row.dailyWage) > 0 ? round2(Number(row.dailyWage)) : 0,
    active: row.active !== 0,
    createdAt: row.createdAt || '',
  };
}

function hydrateWorkerAttendance(row: WorkerAttendanceRow): WorkerAttendance {
  const status: AttendanceStatus =
    row.status === 'half' || row.status === 'absent' ? row.status : 'full';
  return {
    id: row.id,
    workerId: row.workerId,
    date: row.date || todayDateString(),
    status,
    advancePaid:
      Number.isFinite(Number(row.advancePaid)) && Number(row.advancePaid) > 0
        ? round2(Number(row.advancePaid))
        : 0,
    settled: Boolean(row.settled),
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export function computeWorkerWageSummary(
  worker: Pick<FarmWorker, 'dailyWage'>,
  records: WorkerAttendance[]
): WorkerWageSummary {
  let fullDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let totalAdvances = 0;
  let unsettledCount = 0;

  for (const r of records) {
    if (r.settled) continue;
    unsettledCount += 1;
    if (r.status === 'full') fullDays += 1;
    else if (r.status === 'half') halfDays += 1;
    else absentDays += 1;
    totalAdvances += r.advancePaid;
  }

  const earnedWages = round2((fullDays + halfDays * 0.5) * worker.dailyWage);
  totalAdvances = round2(totalAdvances);
  const netPayable = round2(earnedWages - totalAdvances);

  return {
    fullDays,
    halfDays,
    absentDays,
    earnedWages,
    totalAdvances,
    netPayable,
    unsettledCount,
  };
}

export async function listFarmWorkers(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<FarmWorker[]> {
  const rows = await db.getAllAsync<FarmWorkerRow>(
    'SELECT * FROM farm_workers WHERE workspaceId = ? ORDER BY active DESC, name COLLATE NOCASE ASC',
    workspaceId
  );
  return rows.map(hydrateFarmWorker);
}

export async function createFarmWorker(
  db: SQLite.SQLiteDatabase,
  input: { name: string; phone?: string | null; dailyWage: number },
  workspaceId: string = 'default'
): Promise<FarmWorker> {
  const name = input.name.trim();
  if (!name) throw new Error('Worker name is required.');
  const id = uuidv4();
  const phone = input.phone?.trim() || null;
  const dailyWage = round2(Math.max(0, Number(input.dailyWage) || 0));
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO farm_workers (id, workspaceId, name, phone, dailyWage, active, createdAt)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    id,
    workspaceId,
    name,
    phone,
    dailyWage,
    createdAt
  );

  return {
    id,
    workspaceId,
    name,
    phone,
    dailyWage,
    active: true,
    createdAt,
  };
}

export async function deleteFarmWorker(
  db: SQLite.SQLiteDatabase,
  workerId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM worker_attendance WHERE workerId = ?', workerId);
    await db.runAsync('DELETE FROM farm_workers WHERE id = ? AND workspaceId = ?', workerId, workspaceId);
  });
}

export async function listAllWorkspaceAttendance(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<WorkerAttendance[]> {
  const rows = await db.getAllAsync<WorkerAttendanceRow>(
    `SELECT a.* FROM worker_attendance a
     INNER JOIN farm_workers w ON w.id = a.workerId
     WHERE w.workspaceId = ?
     ORDER BY a.date DESC, a.createdAt DESC`,
    workspaceId
  );
  return rows.map(hydrateWorkerAttendance);
}

export async function upsertWorkerAttendanceForDate(
  db: SQLite.SQLiteDatabase,
  input: {
    workerId: string;
    date: string;
    status: AttendanceStatus;
    advancePaid?: number;
    note?: string | null;
  }
): Promise<WorkerAttendance> {
  const date = input.date.trim() || todayDateString();
  const status: AttendanceStatus =
    input.status === 'half' || input.status === 'absent' ? input.status : 'full';
  const advancePaid = round2(Math.max(0, Number(input.advancePaid) || 0));
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  const existing = await db.getFirstAsync<WorkerAttendanceRow>(
    'SELECT * FROM worker_attendance WHERE workerId = ? AND date = ? AND settled = 0',
    input.workerId,
    date
  );

  if (existing) {
    await db.runAsync(
      `UPDATE worker_attendance
       SET status = ?, advancePaid = ?, note = ?
       WHERE id = ?`,
      status,
      advancePaid,
      note,
      existing.id
    );
    return hydrateWorkerAttendance({ ...existing, status, advancePaid, note });
  }

  const id = uuidv4();
  await db.runAsync(
    `INSERT INTO worker_attendance (id, workerId, date, status, advancePaid, settled, note, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    id,
    input.workerId,
    date,
    status,
    advancePaid,
    note,
    createdAt
  );

  return {
    id,
    workerId: input.workerId,
    date,
    status,
    advancePaid,
    settled: false,
    note,
    createdAt,
  };
}

export async function settleWorkerWages(
  db: SQLite.SQLiteDatabase,
  workerId: string
): Promise<void> {
  await db.runAsync(
    'UPDATE worker_attendance SET settled = 1 WHERE workerId = ? AND settled = 0',
    workerId
  );
}

// ==================== 3. SPRAY & HARVEST SAFETY (PHI) ====================

export type SprayLog = {
  id: string;
  workspaceId: string;
  cropName: string;
  plotName: string | null;
  chemicalName: string;
  sprayDate: string;
  phiDays: number;
  safeHarvestDate: string;
  reminderScheduled: boolean;
  note: string | null;
  createdAt: string;
};

type SprayLogRow = {
  id: string;
  workspaceId: string | null;
  cropName: string | null;
  plotName: string | null;
  chemicalName: string | null;
  sprayDate: string | null;
  phiDays: number | null;
  safeHarvestDate: string | null;
  reminderScheduled: number | null;
  note: string | null;
  createdAt: string | null;
};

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

export function computeSafeHarvestDate(sprayDateYmd: string, phiDays: number): string {
  const base = parseYmdLocal(sprayDateYmd);
  const safeDays = Math.max(0, Math.round(Number(phiDays) || 0));
  base.setDate(base.getDate() + safeDays);
  return formatYmdLocal(base);
}

export function daysRemainingUntilSafeHarvest(
  safeHarvestDateYmd: string,
  todayYmd: string = todayDateString()
): number {
  const target = parseYmdLocal(safeHarvestDateYmd);
  const today = parseYmdLocal(todayYmd);
  const diffMs = target.getTime() - today.getTime();
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

function hydrateSprayLog(row: SprayLogRow): SprayLog {
  const sprayDate = row.sprayDate?.trim() || todayDateString();
  const phiDays = Math.max(0, Math.round(Number(row.phiDays) || 0));
  const safeHarvestDate = row.safeHarvestDate?.trim() || computeSafeHarvestDate(sprayDate, phiDays);
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    cropName: row.cropName?.trim() || '',
    plotName: row.plotName?.trim() || null,
    chemicalName: row.chemicalName?.trim() || '',
    sprayDate,
    phiDays,
    safeHarvestDate,
    reminderScheduled: Boolean(row.reminderScheduled),
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export async function listSprayLogs(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<SprayLog[]> {
  const rows = await db.getAllAsync<SprayLogRow>(
    'SELECT * FROM spray_logs WHERE workspaceId = ? ORDER BY safeHarvestDate DESC, createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateSprayLog);
}

export async function createSprayLog(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    plotName?: string | null;
    chemicalName: string;
    sprayDate?: string;
    phiDays: number;
    reminderScheduled?: boolean;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<SprayLog> {
  const cropName = input.cropName.trim();
  const chemicalName = input.chemicalName.trim();
  if (!cropName || !chemicalName) {
    throw new Error('Crop name and chemical name are required.');
  }
  const id = uuidv4();
  const plotName = input.plotName?.trim() || null;
  const sprayDate = input.sprayDate?.trim() || todayDateString();
  const phiDays = Math.max(0, Math.round(Number(input.phiDays) || 0));
  const safeHarvestDate = computeSafeHarvestDate(sprayDate, phiDays);
  const reminderScheduled = Boolean(input.reminderScheduled);
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO spray_logs (
       id, workspaceId, cropName, plotName, chemicalName, sprayDate, phiDays,
       safeHarvestDate, reminderScheduled, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    cropName,
    plotName,
    chemicalName,
    sprayDate,
    phiDays,
    safeHarvestDate,
    reminderScheduled ? 1 : 0,
    note,
    createdAt
  );

  notifyDataChanged('phi');

  return {
    id,
    workspaceId,
    cropName,
    plotName,
    chemicalName,
    sprayDate,
    phiDays,
    safeHarvestDate,
    reminderScheduled,
    note,
    createdAt,
  };
}

export async function setSprayReminderScheduled(
  db: SQLite.SQLiteDatabase,
  logId: string,
  scheduled: boolean
): Promise<void> {
  await db.runAsync(
    'UPDATE spray_logs SET reminderScheduled = ? WHERE id = ?',
    scheduled ? 1 : 0,
    logId
  );
}

export async function deleteSprayLog(
  db: SQLite.SQLiteDatabase,
  logId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync('DELETE FROM spray_logs WHERE id = ? AND workspaceId = ?', logId, workspaceId);
  notifyDataChanged('phi');
}
