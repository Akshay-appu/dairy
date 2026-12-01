import * as SQLite from 'expo-sqlite';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export type MandiUnit = 'kg' | 'crates' | 'bags';
export type MandiPattiStatus = 'pending' | 'partial' | 'settled';
export type HarvestGrade = 'A' | 'B' | 'Mix';

export function normalizeMandiUnit(raw: string | null | undefined): MandiUnit {
  if (raw === 'crates' || raw === 'bags') return raw;
  return 'kg';
}

export function normalizeHarvestGrade(raw: string | null | undefined): HarvestGrade {
  if (raw === 'B' || raw === 'Mix') return raw;
  return 'A';
}

// ==================== 1. MANDI PATTI SETTLEMENT TRACKER ====================

export type MandiPatti = {
  id: string;
  workspaceId: string;
  agentName: string;
  agentPhone: string | null;
  mandiName: string | null;
  cropName: string;
  date: string;
  quantity: number;
  unit: MandiUnit;
  ratePerUnit: number;
  grossAmount: number;
  commissionPct: number;
  commissionAmount: number;
  hamali: number;
  weighing: number;
  transport: number;
  otherDeductions: number;
  netReceivable: number;
  amountReceived: number;
  status: MandiPattiStatus;
  pattiImageUri: string | null;
  driveFileId: string | null;
  note: string | null;
  createdAt: string;
};

export type MandiPattiCalc = {
  grossAmount: number;
  commissionAmount: number;
  totalDeductions: number;
  deductionPct: number;
  isHighDeduction: boolean;
  netReceivable: number;
  pendingBalance: number;
  status: MandiPattiStatus;
};

export type MandiAgentSummary = {
  key: string;
  agentName: string;
  agentPhone: string | null;
  mandiName: string | null;
  totalPattis: number;
  pendingPattis: number;
  totalGross: number;
  totalNetReceivable: number;
  totalReceived: number;
  totalPending: number;
};

type MandiPattiRow = {
  id: string;
  workspaceId: string | null;
  agentName: string | null;
  agentPhone: string | null;
  mandiName: string | null;
  cropName: string | null;
  date: string | null;
  quantity: number | null;
  unit: string | null;
  ratePerUnit: number | null;
  grossAmount: number | null;
  commissionPct: number | null;
  commissionAmount: number | null;
  hamali: number | null;
  weighing: number | null;
  transport: number | null;
  otherDeductions: number | null;
  netReceivable: number | null;
  amountReceived: number | null;
  status: string | null;
  pattiImageUri: string | null;
  driveFileId: string | null;
  note: string | null;
  createdAt: string | null;
};

export function calculateMandiPattiTotals(input: {
  quantity: number;
  ratePerUnit: number;
  commissionPct: number;
  hamali: number;
  weighing: number;
  transport: number;
  otherDeductions: number;
  amountReceived?: number;
}): MandiPattiCalc {
  const qty = Math.max(0, Number(input.quantity) || 0);
  const rate = Math.max(0, Number(input.ratePerUnit) || 0);
  const commPct = Math.max(0, Math.min(100, Number(input.commissionPct) || 0));
  const hamali = Math.max(0, Number(input.hamali) || 0);
  const weighing = Math.max(0, Number(input.weighing) || 0);
  const transport = Math.max(0, Number(input.transport) || 0);
  const other = Math.max(0, Number(input.otherDeductions) || 0);
  const received = Math.max(0, Number(input.amountReceived) || 0);

  const grossAmount = round2(qty * rate);
  const commissionAmount = round2((grossAmount * commPct) / 100);
  const totalDeductions = round2(commissionAmount + hamali + weighing + transport + other);
  const deductionPct = grossAmount > 0 ? round2((totalDeductions / grossAmount) * 100) : 0;
  const isHighDeduction = grossAmount > 0 && deductionPct > 12;
  const netReceivable = round2(Math.max(0, grossAmount - totalDeductions));
  const pendingBalance = round2(Math.max(0, netReceivable - received));

  let status: MandiPattiStatus = 'pending';
  if (netReceivable > 0 && pendingBalance <= 0) {
    status = 'settled';
  } else if (received > 0) {
    status = 'partial';
  }

  return {
    grossAmount,
    commissionAmount,
    totalDeductions,
    deductionPct,
    isHighDeduction,
    netReceivable,
    pendingBalance,
    status,
  };
}

export function getMandiPattiMetrics(patti: MandiPatti): {
  totalDeductions: number;
  deductionPct: number;
  isHighDeduction: boolean;
  pendingBalance: number;
} {
  const totalDeductions = round2(
    patti.commissionAmount +
      patti.hamali +
      patti.weighing +
      patti.transport +
      patti.otherDeductions
  );
  const deductionPct =
    patti.grossAmount > 0 ? round2((totalDeductions / patti.grossAmount) * 100) : 0;
  const isHighDeduction = patti.grossAmount > 0 && deductionPct > 12;
  const pendingBalance = round2(Math.max(0, patti.netReceivable - patti.amountReceived));
  return {
    totalDeductions,
    deductionPct,
    isHighDeduction,
    pendingBalance,
  };
}

function hydrateMandiPatti(row: MandiPattiRow): MandiPatti {
  const quantity = Math.max(0, Number(row.quantity) || 0);
  const ratePerUnit = Math.max(0, Number(row.ratePerUnit) || 0);
  const grossAmount =
    row.grossAmount != null && Number.isFinite(Number(row.grossAmount))
      ? round2(Math.max(0, Number(row.grossAmount)))
      : round2(quantity * ratePerUnit);
  const commissionPct = Math.max(0, Number(row.commissionPct) || 0);
  const commissionAmount =
    row.commissionAmount != null && Number.isFinite(Number(row.commissionAmount))
      ? round2(Math.max(0, Number(row.commissionAmount)))
      : round2((grossAmount * commissionPct) / 100);
  const hamali = round2(Math.max(0, Number(row.hamali) || 0));
  const weighing = round2(Math.max(0, Number(row.weighing) || 0));
  const transport = round2(Math.max(0, Number(row.transport) || 0));
  const otherDeductions = round2(Math.max(0, Number(row.otherDeductions) || 0));
  const computedNet = round2(
    Math.max(0, grossAmount - (commissionAmount + hamali + weighing + transport + otherDeductions))
  );
  const netReceivable =
    row.netReceivable != null && Number.isFinite(Number(row.netReceivable))
      ? round2(Math.max(0, Number(row.netReceivable)))
      : computedNet;
  const amountReceived = round2(Math.max(0, Number(row.amountReceived) || 0));
  const status: MandiPattiStatus =
    row.status === 'settled' || row.status === 'partial' || row.status === 'pending'
      ? row.status
      : amountReceived >= netReceivable && netReceivable > 0
        ? 'settled'
        : amountReceived > 0
          ? 'partial'
          : 'pending';

  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    agentName: row.agentName?.trim() || '',
    agentPhone: row.agentPhone?.trim() || null,
    mandiName: row.mandiName?.trim() || null,
    cropName: row.cropName?.trim() || '',
    date: row.date?.trim() || todayDateString(),
    quantity: round2(quantity),
    unit: normalizeMandiUnit(row.unit),
    ratePerUnit: round2(ratePerUnit),
    grossAmount,
    commissionPct: round2(commissionPct),
    commissionAmount,
    hamali,
    weighing,
    transport,
    otherDeductions,
    netReceivable,
    amountReceived,
    status,
    pattiImageUri: row.pattiImageUri?.trim() || null,
    driveFileId: row.driveFileId?.trim() || null,
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export function summarizeMandiPattisByAgent(pattis: MandiPatti[]): MandiAgentSummary[] {
  const byKey = new Map<string, MandiAgentSummary>();
  for (const p of pattis) {
    const cleanName = p.agentName.trim() || 'Unknown Agent';
    const key = cleanName.toLowerCase();
    const pending = round2(Math.max(0, p.netReceivable - p.amountReceived));
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        key,
        agentName: cleanName,
        agentPhone: p.agentPhone,
        mandiName: p.mandiName,
        totalPattis: 1,
        pendingPattis: pending > 0 ? 1 : 0,
        totalGross: p.grossAmount,
        totalNetReceivable: p.netReceivable,
        totalReceived: p.amountReceived,
        totalPending: pending,
      });
    } else {
      existing.totalPattis += 1;
      if (pending > 0) existing.pendingPattis += 1;
      existing.totalGross = round2(existing.totalGross + p.grossAmount);
      existing.totalNetReceivable = round2(existing.totalNetReceivable + p.netReceivable);
      existing.totalReceived = round2(existing.totalReceived + p.amountReceived);
      existing.totalPending = round2(existing.totalPending + pending);
      if (!existing.agentPhone && p.agentPhone) existing.agentPhone = p.agentPhone;
      if (!existing.mandiName && p.mandiName) existing.mandiName = p.mandiName;
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    if (b.totalPending !== a.totalPending) return b.totalPending - a.totalPending;
    return a.agentName.localeCompare(b.agentName);
  });
}

export async function listMandiPattis(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<MandiPatti[]> {
  const rows = await db.getAllAsync<MandiPattiRow>(
    'SELECT * FROM mandi_pattis WHERE workspaceId = ? ORDER BY date DESC, createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateMandiPatti);
}

export async function createMandiPatti(
  db: SQLite.SQLiteDatabase,
  input: {
    agentName: string;
    agentPhone?: string | null;
    mandiName?: string | null;
    cropName: string;
    date?: string;
    quantity: number;
    unit: MandiUnit;
    ratePerUnit: number;
    commissionPct?: number;
    hamali?: number;
    weighing?: number;
    transport?: number;
    otherDeductions?: number;
    amountReceived?: number;
    pattiImageUri?: string | null;
    driveFileId?: string | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<MandiPatti> {
  const agentName = input.agentName.trim();
  const cropName = input.cropName.trim();
  if (!agentName || !cropName) {
    throw new Error('Agent name and crop name are required.');
  }
  const id = uuidv4();
  const unit = normalizeMandiUnit(input.unit);
  const date = input.date?.trim() || todayDateString();
  const quantity = round2(Math.max(0, Number(input.quantity) || 0));
  const ratePerUnit = round2(Math.max(0, Number(input.ratePerUnit) || 0));
  const commissionPct = round2(Math.max(0, Math.min(100, Number(input.commissionPct) || 0)));
  const hamali = round2(Math.max(0, Number(input.hamali) || 0));
  const weighing = round2(Math.max(0, Number(input.weighing) || 0));
  const transport = round2(Math.max(0, Number(input.transport) || 0));
  const otherDeductions = round2(Math.max(0, Number(input.otherDeductions) || 0));
  const amountReceived = round2(Math.max(0, Number(input.amountReceived) || 0));

  const calc = calculateMandiPattiTotals({
    quantity,
    ratePerUnit,
    commissionPct,
    hamali,
    weighing,
    transport,
    otherDeductions,
    amountReceived,
  });

  const agentPhone = input.agentPhone?.trim() || null;
  const mandiName = input.mandiName?.trim() || null;
  const pattiImageUri = input.pattiImageUri?.trim() || null;
  const driveFileId = input.driveFileId?.trim() || null;
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO mandi_pattis (
       id, workspaceId, agentName, agentPhone, mandiName, cropName, date,
       quantity, unit, ratePerUnit, grossAmount, commissionPct, commissionAmount,
       hamali, weighing, transport, otherDeductions, netReceivable, amountReceived,
       status, pattiImageUri, driveFileId, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    agentName,
    agentPhone,
    mandiName,
    cropName,
    date,
    quantity,
    unit,
    ratePerUnit,
    calc.grossAmount,
    commissionPct,
    calc.commissionAmount,
    hamali,
    weighing,
    transport,
    otherDeductions,
    calc.netReceivable,
    amountReceived,
    calc.status,
    pattiImageUri,
    driveFileId,
    note,
    createdAt
  );

  return {
    id,
    workspaceId,
    agentName,
    agentPhone,
    mandiName,
    cropName,
    date,
    quantity,
    unit,
    ratePerUnit,
    grossAmount: calc.grossAmount,
    commissionPct,
    commissionAmount: calc.commissionAmount,
    hamali,
    weighing,
    transport,
    otherDeductions,
    netReceivable: calc.netReceivable,
    amountReceived,
    status: calc.status,
    pattiImageUri,
    driveFileId,
    note,
    createdAt,
  };
}

export async function recordMandiPattiPayment(
  db: SQLite.SQLiteDatabase,
  pattiId: string,
  addPaymentAmount: number
): Promise<MandiPatti | null> {
  const row = await db.getFirstAsync<MandiPattiRow>(
    'SELECT * FROM mandi_pattis WHERE id = ?',
    pattiId
  );
  if (!row) return null;
  const current = hydrateMandiPatti(row);
  const delta = round2(Math.max(0, Number(addPaymentAmount) || 0));
  const nextReceived = round2(Math.min(current.netReceivable, current.amountReceived + delta));
  const pending = round2(Math.max(0, current.netReceivable - nextReceived));
  const nextStatus: MandiPattiStatus =
    pending <= 0 && current.netReceivable > 0
      ? 'settled'
      : nextReceived > 0
        ? 'partial'
        : 'pending';

  await db.runAsync(
    'UPDATE mandi_pattis SET amountReceived = ?, status = ? WHERE id = ?',
    nextReceived,
    nextStatus,
    pattiId
  );

  return {
    ...current,
    amountReceived: nextReceived,
    status: nextStatus,
  };
}

export async function updateMandiPattiDriveFile(
  db: SQLite.SQLiteDatabase,
  pattiId: string,
  driveFileId: string
): Promise<void> {
  await db.runAsync(
    'UPDATE mandi_pattis SET driveFileId = ? WHERE id = ?',
    driveFileId,
    pattiId
  );
}

export async function deleteMandiPatti(
  db: SQLite.SQLiteDatabase,
  pattiId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'DELETE FROM mandi_pattis WHERE id = ? AND workspaceId = ?',
    pattiId,
    workspaceId
  );
}

// ==================== 2. DIRECT FARM-TO-SHOP HARVEST PRE-BOOK ====================

export type HarvestPrebook = {
  id: string;
  workspaceId: string;
  cropName: string;
  grade: HarvestGrade;
  quantity: number;
  unit: MandiUnit;
  farmGateRate: number;
  harvestDate: string;
  pickupWindow: string;
  farmLocation: string | null;
  contactPhone: string | null;
  note: string | null;
  createdAt: string;
};

type HarvestPrebookRow = {
  id: string;
  workspaceId: string | null;
  cropName: string | null;
  grade: string | null;
  quantity: number | null;
  unit: string | null;
  farmGateRate: number | null;
  harvestDate: string | null;
  pickupWindow: string | null;
  farmLocation: string | null;
  contactPhone: string | null;
  note: string | null;
  createdAt: string | null;
};

function hydrateHarvestPrebook(row: HarvestPrebookRow): HarvestPrebook {
  return {
    id: row.id,
    workspaceId: row.workspaceId || 'default',
    cropName: row.cropName?.trim() || '',
    grade: normalizeHarvestGrade(row.grade),
    quantity: round2(Math.max(0, Number(row.quantity) || 0)),
    unit: normalizeMandiUnit(row.unit),
    farmGateRate: round2(Math.max(0, Number(row.farmGateRate) || 0)),
    harvestDate: row.harvestDate?.trim() || todayDateString(),
    pickupWindow: row.pickupWindow?.trim() || '6:00 AM - 9:00 AM',
    farmLocation: row.farmLocation?.trim() || null,
    contactPhone: row.contactPhone?.trim() || null,
    note: row.note?.trim() || null,
    createdAt: row.createdAt || '',
  };
}

export async function listHarvestPrebooks(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<HarvestPrebook[]> {
  const rows = await db.getAllAsync<HarvestPrebookRow>(
    'SELECT * FROM harvest_prebooks WHERE workspaceId = ? ORDER BY harvestDate DESC, createdAt DESC',
    workspaceId
  );
  return rows.map(hydrateHarvestPrebook);
}

export async function createHarvestPrebook(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    grade?: HarvestGrade;
    quantity: number;
    unit?: MandiUnit;
    farmGateRate: number;
    harvestDate: string;
    pickupWindow: string;
    farmLocation?: string | null;
    contactPhone?: string | null;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<HarvestPrebook> {
  const cropName = input.cropName.trim();
  if (!cropName) {
    throw new Error('Crop name is required.');
  }
  const id = uuidv4();
  const grade = normalizeHarvestGrade(input.grade);
  const quantity = round2(Math.max(0, Number(input.quantity) || 0));
  const unit = normalizeMandiUnit(input.unit);
  const farmGateRate = round2(Math.max(0, Number(input.farmGateRate) || 0));
  const harvestDate = input.harvestDate.trim() || todayDateString();
  const pickupWindow = input.pickupWindow.trim() || '6:00 AM - 9:00 AM';
  const farmLocation = input.farmLocation?.trim() || null;
  const contactPhone = input.contactPhone?.trim() || null;
  const note = input.note?.trim() || null;
  const createdAt = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO harvest_prebooks (
       id, workspaceId, cropName, grade, quantity, unit, farmGateRate,
       harvestDate, pickupWindow, farmLocation, contactPhone, note, createdAt
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    workspaceId,
    cropName,
    grade,
    quantity,
    unit,
    farmGateRate,
    harvestDate,
    pickupWindow,
    farmLocation,
    contactPhone,
    note,
    createdAt
  );

  return {
    id,
    workspaceId,
    cropName,
    grade,
    quantity,
    unit,
    farmGateRate,
    harvestDate,
    pickupWindow,
    farmLocation,
    contactPhone,
    note,
    createdAt,
  };
}

export async function deleteHarvestPrebook(
  db: SQLite.SQLiteDatabase,
  prebookId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await db.runAsync(
    'DELETE FROM harvest_prebooks WHERE id = ? AND workspaceId = ?',
    prebookId,
    workspaceId
  );
}
