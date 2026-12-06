import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import { listEntries } from './activitiesRepo';
import { notifyDataChanged } from './dataChangeBus';
import { listFinanceEntries } from './financeRepo';

export type MusterEntryType = 'labour' | 'tractor';

export interface FarmBreakEvenTarget {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  cropName: string;
  plotName: string | null;
  areaAcres: number;
  expectedYieldKg: number;
  manualExtraCost: number;
  updatedAt: string;
}

export interface FarmMusterEntry {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  entryType: MusterEntryType;
  workerOrOwnerName: string;
  phone: string | null;
  upiId: string | null;
  cropName: string | null;
  workDate: string;
  taskLabel: string | null;
  units: number;
  unitRate: number;
  advancePaid: number;
  totalAmount: number;
  netPayable: number;
  settled: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BorewellPumpLog {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  plotName: string;
  cropName: string | null;
  powerSlotLabel: string | null;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  stoppedDueToDryRun: boolean;
  notes: string | null;
  createdAt: string;
}

export interface CropBreakEvenSummary {
  target: FarmBreakEvenTarget;
  financeCost: number;
  musterCost: number;
  manualExtraCost: number;
  totalCost: number;
  expectedYieldKg: number;
  costPerKg: number;
  matchedActivitiesCount: number;
}

export interface PersonMusterSummary {
  key: string;
  entryType: MusterEntryType;
  workerOrOwnerName: string;
  phone: string | null;
  upiId: string | null;
  totalUnits: number;
  avgRate: number;
  grossEarned: number;
  totalAdvances: number;
  unpaidGross: number;
  unpaidAdvances: number;
  netPayable: number;
  unpaidEntryIds: string[];
  entriesCount: number;
  unpaidCount: number;
  latestDate: string;
}

export interface BorewellDropoffAnalysis {
  hasDropoff: boolean;
  dropPct: number;
  recentAvgMin: number;
  previousAvgMin: number;
  dryRunCountRecent: number;
  sampleCount: number;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function normalizeMusterEntryType(raw: unknown): MusterEntryType {
  return String(raw ?? '').trim().toLowerCase() === 'tractor' ? 'tractor' : 'labour';
}

export async function ensureFarmDiaryProTables(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS farm_break_even_targets (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop_name TEXT NOT NULL,
      plot_name TEXT,
      area_acres REAL NOT NULL DEFAULT 1,
      expected_yield_kg REAL NOT NULL DEFAULT 1000,
      manual_extra_cost REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_farm_be_ws_owner
      ON farm_break_even_targets(workspace_id, owner_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS farm_muster_entries (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      entry_type TEXT NOT NULL DEFAULT 'labour',
      worker_or_owner_name TEXT NOT NULL,
      phone TEXT,
      upi_id TEXT,
      crop_name TEXT,
      work_date TEXT NOT NULL,
      task_label TEXT,
      units REAL NOT NULL DEFAULT 1,
      unit_rate REAL NOT NULL DEFAULT 0,
      advance_paid REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      net_payable REAL NOT NULL DEFAULT 0,
      settled INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_farm_muster_ws_owner_date
      ON farm_muster_entries(workspace_id, owner_id, work_date DESC);

    CREATE TABLE IF NOT EXISTS borewell_pump_logs (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      plot_name TEXT NOT NULL,
      crop_name TEXT,
      power_slot_label TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      stopped_due_to_dry_run INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_borewell_pump_ws_owner_start
      ON borewell_pump_logs(workspace_id, owner_id, started_at DESC);
  `);
}

// ============================================================================
// 1. BREAK-EVEN TARGETS & COST/KG ANALYTICS
// ============================================================================

interface BreakEvenRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  crop_name: string;
  plot_name: string | null;
  area_acres: number;
  expected_yield_kg: number;
  manual_extra_cost: number;
  updated_at: string;
}

function hydrateBreakEven(r: BreakEvenRow): FarmBreakEvenTarget {
  return {
    id: r.id,
    ownerId: r.owner_id ?? null,
    workspaceId: r.workspace_id || 'default',
    cropName: String(r.crop_name ?? '').trim(),
    plotName: r.plot_name ? String(r.plot_name).trim() || null : null,
    areaAcres: Math.max(0.1, Number(r.area_acres) || 1),
    expectedYieldKg: Math.max(1, Number(r.expected_yield_kg) || 1000),
    manualExtraCost: Math.max(0, Number(r.manual_extra_cost) || 0),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

export async function listBreakEvenTargets(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<FarmBreakEvenTarget[]> {
  await ensureFarmDiaryProTables(db);
  const rows = await db.getAllAsync<BreakEvenRow>(
    `SELECT * FROM farm_break_even_targets
     WHERE (owner_id IS ?) AND workspace_id = ?
     ORDER BY updated_at DESC`,
    ownerId,
    workspaceId
  );
  return rows.map(hydrateBreakEven);
}

export async function upsertBreakEvenTarget(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    cropName: string;
    plotName?: string | null;
    areaAcres?: number;
    expectedYieldKg: number;
    manualExtraCost?: number;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<FarmBreakEvenTarget> {
  await ensureFarmDiaryProTables(db);
  const cropName = input.cropName.trim();
  if (!cropName) {
    throw new Error('Crop name is required.');
  }
  const now = new Date().toISOString();
  const existing = input.id
    ? await db.getFirstAsync<BreakEvenRow>(
        `SELECT * FROM farm_break_even_targets WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
        input.id,
        ownerId,
        workspaceId
      )
    : await db.getFirstAsync<BreakEvenRow>(
        `SELECT * FROM farm_break_even_targets WHERE LOWER(crop_name) = LOWER(?) AND (owner_id IS ?) AND workspace_id = ?`,
        cropName,
        ownerId,
        workspaceId
      );

  const id = existing?.id || input.id?.trim() || uuidv4();
  const plotName = input.plotName?.trim() || null;
  const areaAcres = Math.max(0.1, round2(Number(input.areaAcres) || 1));
  const expectedYieldKg = Math.max(1, round2(Number(input.expectedYieldKg) || 1000));
  const manualExtraCost = Math.max(0, round2(Number(input.manualExtraCost) || 0));

  await db.runAsync(
    `INSERT OR REPLACE INTO farm_break_even_targets (
       id, owner_id, workspace_id, crop_name, plot_name, area_acres,
       expected_yield_kg, manual_extra_cost, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    cropName,
    plotName,
    areaAcres,
    expectedYieldKg,
    manualExtraCost,
    now
  );

  notifyDataChanged('activities');
  return {
    id,
    ownerId,
    workspaceId,
    cropName,
    plotName,
    areaAcres,
    expectedYieldKg,
    manualExtraCost,
    updatedAt: now,
  };
}

export async function deleteBreakEvenTarget(
  db: SQLite.SQLiteDatabase,
  id: string,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureFarmDiaryProTables(db);
  await db.runAsync(
    `DELETE FROM farm_break_even_targets WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    id,
    ownerId,
    workspaceId
  );
  notifyDataChanged('activities');
}

function textMatchesCrop(haystack: string, cropName: string): boolean {
  const h = haystack.toLowerCase();
  const c = cropName.trim().toLowerCase();
  if (!c) return false;
  return h.includes(c);
}

export async function computeCropBreakEvenSummary(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<CropBreakEvenSummary[]> {
  await ensureFarmDiaryProTables(db);
  const [targets, financeEntries, musterEntries, activities] = await Promise.all([
    listBreakEvenTargets(db, ownerId, workspaceId),
    listFinanceEntries(db, ownerId, workspaceId).catch(() => []),
    listMusterEntries(db, ownerId, workspaceId, 300).catch(() => []),
    listEntries(db, ownerId, workspaceId).catch(() => []),
  ]);

  if (targets.length === 0) return [];

  const allExpenses = financeEntries.filter((e) => e.type === 'expense');

  return targets.map((target) => {
    const cropLower = target.cropName.toLowerCase();
    // Match crop-specific expenses first; if single target and no tagged expenses exist, share overall farm expenses
    const matchedFinance = allExpenses.filter((e) =>
      textMatchesCrop(`${e.category} ${e.notes ?? ''}`, cropLower)
    );
    const financeCost = round2(
      (matchedFinance.length > 0 || targets.length > 1 ? matchedFinance : allExpenses).reduce(
        (sum, e) => sum + (Number(e.amount) || 0),
        0
      )
    );

    const matchedMuster = musterEntries.filter(
      (m) =>
        (m.cropName && textMatchesCrop(m.cropName, cropLower)) ||
        (m.taskLabel && textMatchesCrop(m.taskLabel, cropLower)) ||
        (m.notes && textMatchesCrop(m.notes, cropLower))
    );
    const musterPool =
      matchedMuster.length > 0 || targets.length > 1 ? matchedMuster : musterEntries;
    const musterCost = round2(musterPool.reduce((sum, m) => sum + (Number(m.totalAmount) || 0), 0));

    const matchedActivitiesCount = activities.filter((a) =>
      textMatchesCrop(`${a.title} ${a.category} ${a.note}`, cropLower)
    ).length;

    const totalCost = round2(financeCost + musterCost + target.manualExtraCost);
    const costPerKg = round2(totalCost / Math.max(1, target.expectedYieldKg));

    return {
      target,
      financeCost,
      musterCost,
      manualExtraCost: target.manualExtraCost,
      totalCost,
      expectedYieldKg: target.expectedYieldKg,
      costPerKg,
      matchedActivitiesCount,
    };
  });
}

// ============================================================================
// 2. CREW (COOLIE) & TRACTOR-HOUR MUSTER SHEET
// ============================================================================

interface MusterRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  entry_type: string;
  worker_or_owner_name: string;
  phone: string | null;
  upi_id: string | null;
  crop_name: string | null;
  work_date: string;
  task_label: string | null;
  units: number;
  unit_rate: number;
  advance_paid: number;
  total_amount: number;
  net_payable: number;
  settled: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateMuster(r: MusterRow): FarmMusterEntry {
  const units = Math.max(0.1, Number(r.units) || 1);
  const unitRate = Math.max(0, Number(r.unit_rate) || 0);
  const advancePaid = Math.max(0, Number(r.advance_paid) || 0);
  const totalAmount = round2(Number(r.total_amount) || units * unitRate);
  const netPayable = round2(
    Number.isFinite(Number(r.net_payable))
      ? Number(r.net_payable)
      : Math.max(0, totalAmount - advancePaid)
  );
  return {
    id: r.id,
    ownerId: r.owner_id ?? null,
    workspaceId: r.workspace_id || 'default',
    entryType: normalizeMusterEntryType(r.entry_type),
    workerOrOwnerName: String(r.worker_or_owner_name ?? '').trim(),
    phone: r.phone ? String(r.phone).trim() || null : null,
    upiId: r.upi_id ? String(r.upi_id).trim() || null : null,
    cropName: r.crop_name ? String(r.crop_name).trim() || null : null,
    workDate: String(r.work_date || todayDateString()).trim(),
    taskLabel: r.task_label ? String(r.task_label).trim() || null : null,
    units,
    unitRate,
    advancePaid,
    totalAmount,
    netPayable,
    settled: Boolean(r.settled),
    notes: r.notes ? String(r.notes).trim() || null : null,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
  };
}

export async function listMusterEntries(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default',
  limit: number = 200
): Promise<FarmMusterEntry[]> {
  await ensureFarmDiaryProTables(db);
  const rows = await db.getAllAsync<MusterRow>(
    `SELECT * FROM farm_muster_entries
     WHERE (owner_id IS ?) AND workspace_id = ?
     ORDER BY settled ASC, work_date DESC, created_at DESC
     LIMIT ?`,
    ownerId,
    workspaceId,
    Math.max(1, limit)
  );
  return rows.map(hydrateMuster);
}

export async function saveMusterEntry(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    entryType: MusterEntryType;
    workerOrOwnerName: string;
    phone?: string | null;
    upiId?: string | null;
    cropName?: string | null;
    workDate?: string;
    taskLabel?: string | null;
    units: number;
    unitRate: number;
    advancePaid?: number;
    settled?: boolean;
    notes?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<FarmMusterEntry> {
  await ensureFarmDiaryProTables(db);
  const name = input.workerOrOwnerName.trim();
  if (!name) {
    throw new Error('Worker or tractor owner name is required.');
  }
  const id = input.id?.trim() || uuidv4();
  const now = new Date().toISOString();
  const entryType = normalizeMusterEntryType(input.entryType);
  const units = Math.max(0.1, round2(Number(input.units) || 1));
  const unitRate = Math.max(0, round2(Number(input.unitRate) || 0));
  const advancePaid = Math.max(0, round2(Number(input.advancePaid) || 0));
  const totalAmount = round2(units * unitRate);
  const netPayable = round2(Math.max(0, totalAmount - advancePaid));
  const workDate = (input.workDate || todayDateString()).trim();
  const settled = Boolean(input.settled);

  const existing = await db.getFirstAsync<{ created_at: string }>(
    `SELECT created_at FROM farm_muster_entries WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    id,
    ownerId,
    workspaceId
  );
  const createdAt = existing?.created_at || now;

  await db.runAsync(
    `INSERT OR REPLACE INTO farm_muster_entries (
       id, owner_id, workspace_id, entry_type, worker_or_owner_name, phone, upi_id,
       crop_name, work_date, task_label, units, unit_rate, advance_paid,
       total_amount, net_payable, settled, notes, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    entryType,
    name,
    input.phone?.trim() || null,
    input.upiId?.trim() || null,
    input.cropName?.trim() || null,
    workDate,
    input.taskLabel?.trim() || null,
    units,
    unitRate,
    advancePaid,
    totalAmount,
    netPayable,
    settled ? 1 : 0,
    input.notes?.trim() || null,
    createdAt,
    now
  );

  notifyDataChanged('activities');
  notifyDataChanged('finance');
  return {
    id,
    ownerId,
    workspaceId,
    entryType,
    workerOrOwnerName: name,
    phone: input.phone?.trim() || null,
    upiId: input.upiId?.trim() || null,
    cropName: input.cropName?.trim() || null,
    workDate,
    taskLabel: input.taskLabel?.trim() || null,
    units,
    unitRate,
    advancePaid,
    totalAmount,
    netPayable,
    settled,
    notes: input.notes?.trim() || null,
    createdAt,
    updatedAt: now,
  };
}

export async function markMusterSettled(
  db: SQLite.SQLiteDatabase,
  id: string,
  settled: boolean,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureFarmDiaryProTables(db);
  await db.runAsync(
    `UPDATE farm_muster_entries
     SET settled = ?, updated_at = ?
     WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    settled ? 1 : 0,
    new Date().toISOString(),
    id,
    ownerId,
    workspaceId
  );
  notifyDataChanged('activities');
  notifyDataChanged('finance');
}

export async function markPersonMusterSettled(
  db: SQLite.SQLiteDatabase,
  workerOrOwnerName: string,
  entryType: MusterEntryType,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureFarmDiaryProTables(db);
  await db.runAsync(
    `UPDATE farm_muster_entries
     SET settled = 1, updated_at = ?
     WHERE LOWER(TRIM(worker_or_owner_name)) = LOWER(TRIM(?))
       AND entry_type = ?
       AND (owner_id IS ?)
       AND workspace_id = ?
       AND settled = 0`,
    new Date().toISOString(),
    workerOrOwnerName,
    entryType,
    ownerId,
    workspaceId
  );
  notifyDataChanged('activities');
  notifyDataChanged('finance');
}

export async function deleteMusterEntry(
  db: SQLite.SQLiteDatabase,
  id: string,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureFarmDiaryProTables(db);
  await db.runAsync(
    `DELETE FROM farm_muster_entries WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    id,
    ownerId,
    workspaceId
  );
  notifyDataChanged('activities');
  notifyDataChanged('finance');
}

export function getMusterSummaryByPerson(entries: FarmMusterEntry[]): PersonMusterSummary[] {
  const map = new Map<string, PersonMusterSummary>();

  for (const e of entries) {
    const key = `${e.entryType}::${e.workerOrOwnerName.trim().toLowerCase()}`;
    let acc = map.get(key);
    if (!acc) {
      acc = {
        key,
        entryType: e.entryType,
        workerOrOwnerName: e.workerOrOwnerName,
        phone: e.phone,
        upiId: e.upiId,
        totalUnits: 0,
        avgRate: e.unitRate,
        grossEarned: 0,
        totalAdvances: 0,
        unpaidGross: 0,
        unpaidAdvances: 0,
        netPayable: 0,
        unpaidEntryIds: [],
        entriesCount: 0,
        unpaidCount: 0,
        latestDate: e.workDate,
      };
      map.set(key, acc);
    }
    if (!acc.phone && e.phone) acc.phone = e.phone;
    if (!acc.upiId && e.upiId) acc.upiId = e.upiId;
    if (e.workDate > acc.latestDate) acc.latestDate = e.workDate;

    acc.entriesCount += 1;
    acc.totalUnits = round2(acc.totalUnits + e.units);
    acc.grossEarned = round2(acc.grossEarned + e.totalAmount);
    acc.totalAdvances = round2(acc.totalAdvances + e.advancePaid);

    if (!e.settled) {
      acc.unpaidCount += 1;
      acc.unpaidGross = round2(acc.unpaidGross + e.totalAmount);
      acc.unpaidAdvances = round2(acc.unpaidAdvances + e.advancePaid);
      acc.netPayable = round2(acc.netPayable + e.netPayable);
      acc.unpaidEntryIds.push(e.id);
    }
  }

  const list = Array.from(map.values()).map((p) => ({
    ...p,
    avgRate: p.totalUnits > 0 ? round2(p.grossEarned / p.totalUnits) : p.avgRate,
  }));

  return list.sort((a, b) => b.netPayable - a.netPayable || b.latestDate.localeCompare(a.latestDate));
}

// ============================================================================
// 3. BOREWELL & 3-PHASE PUMP IRRIGATION TIMER
// ============================================================================

interface PumpLogRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  plot_name: string;
  crop_name: string | null;
  power_slot_label: string | null;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  stopped_due_to_dry_run: number;
  notes: string | null;
  created_at: string;
}

function hydratePumpLog(r: PumpLogRow): BorewellPumpLog {
  return {
    id: r.id,
    ownerId: r.owner_id ?? null,
    workspaceId: r.workspace_id || 'default',
    plotName: String(r.plot_name ?? '').trim() || 'Plot 1',
    cropName: r.crop_name ? String(r.crop_name).trim() || null : null,
    powerSlotLabel: r.power_slot_label ? String(r.power_slot_label).trim() || null : null,
    startedAt: r.started_at || new Date().toISOString(),
    endedAt: r.ended_at ? String(r.ended_at).trim() || null : null,
    durationMinutes: Math.max(0, Math.round(Number(r.duration_minutes) || 0)),
    stoppedDueToDryRun: Boolean(r.stopped_due_to_dry_run),
    notes: r.notes ? String(r.notes).trim() || null : null,
    createdAt: r.created_at || r.started_at || new Date().toISOString(),
  };
}

export async function getActivePumpSession(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<BorewellPumpLog | null> {
  await ensureFarmDiaryProTables(db);
  const row = await db.getFirstAsync<PumpLogRow>(
    `SELECT * FROM borewell_pump_logs
     WHERE (owner_id IS ?) AND workspace_id = ? AND ended_at IS NULL
     ORDER BY started_at DESC
     LIMIT 1`,
    ownerId,
    workspaceId
  );
  return row ? hydratePumpLog(row) : null;
}

export async function startPumpSession(
  db: SQLite.SQLiteDatabase,
  input: {
    plotName: string;
    cropName?: string | null;
    powerSlotLabel?: string | null;
    notes?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<BorewellPumpLog> {
  await ensureFarmDiaryProTables(db);
  const active = await getActivePumpSession(db, ownerId, workspaceId);
  if (active) {
    await stopPumpSession(db, active.id, { stoppedDueToDryRun: false }, ownerId, workspaceId);
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  const plotName = input.plotName.trim() || 'Plot 1';
  const cropName = input.cropName?.trim() || null;
  const powerSlotLabel = input.powerSlotLabel?.trim() || null;
  const notes = input.notes?.trim() || null;

  await db.runAsync(
    `INSERT INTO borewell_pump_logs (
       id, owner_id, workspace_id, plot_name, crop_name, power_slot_label,
       started_at, ended_at, duration_minutes, stopped_due_to_dry_run, notes, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    plotName,
    cropName,
    powerSlotLabel,
    now,
    notes,
    now
  );

  notifyDataChanged('activities');
  return {
    id,
    ownerId,
    workspaceId,
    plotName,
    cropName,
    powerSlotLabel,
    startedAt: now,
    endedAt: null,
    durationMinutes: 0,
    stoppedDueToDryRun: false,
    notes,
    createdAt: now,
  };
}

export async function stopPumpSession(
  db: SQLite.SQLiteDatabase,
  id: string,
  options: { stoppedDueToDryRun?: boolean; notes?: string | null },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<BorewellPumpLog | null> {
  await ensureFarmDiaryProTables(db);
  const existing = await db.getFirstAsync<PumpLogRow>(
    `SELECT * FROM borewell_pump_logs WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    id,
    ownerId,
    workspaceId
  );
  if (!existing) return null;

  const endIso = new Date().toISOString();
  const startMs = Date.parse(existing.started_at);
  const endMs = Date.parse(endIso);
  const durationMinutes =
    Number.isFinite(startMs) && endMs > startMs
      ? Math.max(1, Math.round((endMs - startMs) / 60000))
      : Math.max(1, Number(existing.duration_minutes) || 1);
  const dryRun = Boolean(options.stoppedDueToDryRun);
  const finalNotes = options.notes !== undefined ? options.notes?.trim() || null : existing.notes;

  await db.runAsync(
    `UPDATE borewell_pump_logs
     SET ended_at = ?, duration_minutes = ?, stopped_due_to_dry_run = ?, notes = ?
     WHERE id = ? AND (owner_id IS ?) AND workspace_id = ?`,
    endIso,
    durationMinutes,
    dryRun ? 1 : 0,
    finalNotes,
    id,
    ownerId,
    workspaceId
  );

  notifyDataChanged('activities');
  return {
    ...hydratePumpLog(existing),
    endedAt: endIso,
    durationMinutes,
    stoppedDueToDryRun: dryRun,
    notes: finalNotes,
  };
}

export async function listRecentPumpLogs(
  db: SQLite.SQLiteDatabase,
  ownerId: string | null,
  workspaceId: string = 'default',
  limit: number = 30
): Promise<BorewellPumpLog[]> {
  await ensureFarmDiaryProTables(db);
  const rows = await db.getAllAsync<PumpLogRow>(
    `SELECT * FROM borewell_pump_logs
     WHERE (owner_id IS ?) AND workspace_id = ?
     ORDER BY started_at DESC
     LIMIT ?`,
    ownerId,
    workspaceId,
    Math.max(1, limit)
  );
  return rows.map(hydratePumpLog);
}

export function detectBorewellDropoff(
  logs: BorewellPumpLog[],
  plotName?: string | null
): BorewellDropoffAnalysis {
  const completedAll = logs.filter((l) => Boolean(l.endedAt) && l.durationMinutes > 0);
  const scoped =
    plotName && plotName.trim()
      ? completedAll.filter((l) => l.plotName.toLowerCase() === plotName.trim().toLowerCase())
      : completedAll;

  const pool = scoped.length >= 6 ? scoped : completedAll;
  if (pool.length < 6) {
    const recent3 = pool.slice(0, 3);
    const recentAvg =
      recent3.length > 0
        ? Math.round(recent3.reduce((s, r) => s + r.durationMinutes, 0) / recent3.length)
        : 0;
    return {
      hasDropoff: false,
      dropPct: 0,
      recentAvgMin: recentAvg,
      previousAvgMin: recentAvg,
      dryRunCountRecent: recent3.filter((r) => r.stoppedDueToDryRun).length,
      sampleCount: pool.length,
    };
  }

  const recent3 = pool.slice(0, 3);
  const prev3 = pool.slice(3, 6);
  const recentAvgMin = Math.round(
    recent3.reduce((s, r) => s + r.durationMinutes, 0) / recent3.length
  );
  const previousAvgMin = Math.round(prev3.reduce((s, r) => s + r.durationMinutes, 0) / prev3.length);
  const dryRunCountRecent = recent3.filter((r) => r.stoppedDueToDryRun).length;
  const dropPct =
    previousAvgMin > 0
      ? Math.round(((previousAvgMin - recentAvgMin) / previousAvgMin) * 100)
      : 0;

  return {
    hasDropoff: dropPct >= 20,
    dropPct: Math.max(0, dropPct),
    recentAvgMin,
    previousAvgMin,
    dryRunCountRecent,
    sampleCount: pool.length,
  };
}
