import * as SQLite from 'expo-sqlite';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type WholesaleSupplierType = 'company' | 'farmer_fpo' | 'mandi_agent' | 'transport';
export type PurchaseOrderStatus = 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';
export type RelayOrderDirection = 'incoming' | 'outgoing';
export type RelayOrderChannelType = 'customer_order' | 'retail_restock' | 'farmer_harvest';
export type RelayCounterpartyRole = 'customer' | 'farmer' | 'retailer' | 'wholesaler';
export type RelayOrderStatus =
  | 'new'
  | 'accepted'
  | 'packed'
  | 'dispatched'
  | 'completed'
  | 'cancelled';

export interface WholesaleSupplier {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  contactName: string;
  companyName: string | null;
  phone: string;
  supplierType: WholesaleSupplierType;
  itemsSupplied: string | null;
  upiId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItem {
  name: string;
  orderedQty: number;
  unit: string;
  expectedRate: number;
  receivedQty?: number | null;
  actualRate?: number | null;
  damagedQty?: number | null;
}

export interface WholesalePurchaseOrder {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  poCode: string;
  supplierId: string | null;
  contactName: string;
  companyName: string | null;
  phone: string;
  items: PurchaseOrderItem[];
  expectedTotal: number;
  actualTotal: number | null;
  paidAmount: number;
  status: PurchaseOrderStatus;
  notes: string | null;
  orderedAt: string;
  receivedAt: string | null;
  updatedAt: string;
}

export interface PoDeliveryAuditSummary {
  totalOrderedQty: number;
  totalReceivedQty: number;
  totalShortageQty: number;
  totalDamagedQty: number;
  expectedTotal: number;
  actualTotal: number;
  rateVariance: number;
  shortageValue: number;
  netPayable: number;
  balanceDue: number;
}

export interface TradeRelayItem {
  name: string;
  qty: number;
  unit: string;
  rate?: number | null;
}

export interface TradeRelayOrder {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  relayCode: string;
  direction: RelayOrderDirection;
  channelType: RelayOrderChannelType;
  counterpartyRole: RelayCounterpartyRole;
  counterpartyName: string;
  counterpartyCompany: string | null;
  counterpartyPhone: string | null;
  items: TradeRelayItem[];
  estimatedTotal: number;
  phiSafeBadge: boolean;
  status: RelayOrderStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AggregatedDemandItem {
  key: string;
  name: string;
  unit: string;
  totalQty: number;
  sourceOrderCount: number;
  estimatedRate: number;
}

export interface SupplierPayableRow {
  supplierId: string | null;
  contactName: string;
  companyName: string | null;
  phone: string;
  orderCount: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeNonNeg(n: unknown): number {
  const num = Number(n);
  return Number.isFinite(num) && num >= 0 ? round2(num) : 0;
}

export function normalizeSupplierType(raw: unknown): WholesaleSupplierType {
  if (raw === 'farmer_fpo' || raw === 'mandi_agent' || raw === 'transport') {
    return raw;
  }
  return 'company';
}

export function normalizePurchaseOrderStatus(raw: unknown): PurchaseOrderStatus {
  if (raw === 'sent' || raw === 'partial' || raw === 'received' || raw === 'cancelled') {
    return raw;
  }
  return 'draft';
}

export function normalizeRelayDirection(raw: unknown): RelayOrderDirection {
  return raw === 'outgoing' ? 'outgoing' : 'incoming';
}

export function normalizeRelayChannelType(raw: unknown): RelayOrderChannelType {
  if (raw === 'retail_restock' || raw === 'farmer_harvest') {
    return raw;
  }
  return 'customer_order';
}

export function normalizeRelayCounterpartyRole(raw: unknown): RelayCounterpartyRole {
  if (raw === 'farmer' || raw === 'retailer' || raw === 'wholesaler') {
    return raw;
  }
  return 'customer';
}

export function normalizeRelayOrderStatus(raw: unknown): RelayOrderStatus {
  if (
    raw === 'accepted' ||
    raw === 'packed' ||
    raw === 'dispatched' ||
    raw === 'completed' ||
    raw === 'cancelled'
  ) {
    return raw;
  }
  return 'new';
}

export function cleanIndianPhone(raw: string | null | undefined): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 12);
}

export function generatePoCode(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate()
  ).padStart(2, '0')}`;
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `PO-${ymd}-${suffix}`;
}

export function generateRelayCode(channelType: RelayOrderChannelType): string {
  const prefix =
    channelType === 'retail_restock'
      ? 'RST'
      : channelType === 'farmer_harvest'
        ? 'HRV'
        : 'ORD';
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${suffix}`;
}

export async function ensureWholesaleOrderTables(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS wholesale_suppliers (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      contact_name TEXT NOT NULL,
      company_name TEXT,
      phone TEXT NOT NULL,
      supplier_type TEXT NOT NULL DEFAULT 'company',
      items_supplied TEXT,
      upi_id TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wholesale_suppliers_ws_name
      ON wholesale_suppliers(workspace_id, contact_name);

    CREATE TABLE IF NOT EXISTS wholesale_purchase_orders (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      po_code TEXT NOT NULL,
      supplier_id TEXT,
      contact_name TEXT NOT NULL,
      company_name TEXT,
      phone TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      expected_total REAL NOT NULL DEFAULT 0,
      actual_total REAL,
      paid_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft',
      notes TEXT,
      ordered_at TEXT NOT NULL,
      received_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wholesale_po_ws_ordered
      ON wholesale_purchase_orders(workspace_id, ordered_at DESC);

    CREATE TABLE IF NOT EXISTS trade_relay_orders (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      relay_code TEXT NOT NULL,
      direction TEXT NOT NULL DEFAULT 'incoming',
      channel_type TEXT NOT NULL DEFAULT 'customer_order',
      counterparty_role TEXT NOT NULL DEFAULT 'customer',
      counterparty_name TEXT NOT NULL,
      counterparty_company TEXT,
      counterparty_phone TEXT,
      items_json TEXT NOT NULL DEFAULT '[]',
      estimated_total REAL NOT NULL DEFAULT 0,
      phi_safe_badge INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'new',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_trade_relay_orders_ws_created
      ON trade_relay_orders(workspace_id, created_at DESC);
  `);
}

// ============================================================================
// 1. WHOLESALE SUPPLIERS CRUD & VOICE FUZZY SEARCH
// ============================================================================

interface SupplierRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  contact_name: string;
  company_name: string | null;
  phone: string;
  supplier_type: string;
  items_supplied: string | null;
  upi_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateSupplier(row: SupplierRow): WholesaleSupplier {
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    contactName: String(row.contact_name ?? '').trim(),
    companyName: row.company_name ? String(row.company_name).trim() || null : null,
    phone: cleanIndianPhone(row.phone),
    supplierType: normalizeSupplierType(row.supplier_type),
    itemsSupplied: row.items_supplied ? String(row.items_supplied).trim() || null : null,
    upiId: row.upi_id ? String(row.upi_id).trim() || null : null,
    notes: row.notes ? String(row.notes).trim() || null : null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

export async function listSuppliers(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<WholesaleSupplier[]> {
  await ensureWholesaleOrderTables(db);
  const rows = await db.getAllAsync<SupplierRow>(
    `SELECT * FROM wholesale_suppliers
     WHERE workspace_id = ?
     ORDER BY updated_at DESC, contact_name ASC`,
    workspaceId
  );
  return rows.map(hydrateSupplier);
}

export async function saveSupplier(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    contactName: string;
    companyName?: string | null;
    phone: string;
    supplierType?: WholesaleSupplierType;
    itemsSupplied?: string | null;
    upiId?: string | null;
    notes?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<WholesaleSupplier> {
  await ensureWholesaleOrderTables(db);
  const contactName = input.contactName.trim();
  const phone = cleanIndianPhone(input.phone);
  if (!contactName) {
    throw new Error('Contact name is required.');
  }
  if (phone.length < 10) {
    throw new Error('Valid 10-digit phone number is required.');
  }
  const now = new Date().toISOString();
  const id = input.id?.trim() || uuidv4();
  const companyName = input.companyName?.trim() || null;
  const supplierType = normalizeSupplierType(input.supplierType);
  const itemsSupplied = input.itemsSupplied?.trim() || null;
  const upiId = input.upiId?.trim() || null;
  const notes = input.notes?.trim() || null;

  const existing = await db.getFirstAsync<{ created_at: string }>(
    `SELECT created_at FROM wholesale_suppliers WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId
  );
  const createdAt = existing?.created_at || now;

  await db.runAsync(
    `INSERT OR REPLACE INTO wholesale_suppliers (
       id, owner_id, workspace_id, contact_name, company_name, phone,
       supplier_type, items_supplied, upi_id, notes, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    contactName,
    companyName,
    phone,
    supplierType,
    itemsSupplied,
    upiId,
    notes,
    createdAt,
    now
  );

  notifyDataChanged('orders');
  return {
    id,
    ownerId,
    workspaceId,
    contactName,
    companyName,
    phone,
    supplierType,
    itemsSupplied,
    upiId,
    notes,
    createdAt,
    updatedAt: now,
  };
}

export async function deleteSupplier(
  db: SQLite.SQLiteDatabase,
  id: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureWholesaleOrderTables(db);
  await db.runAsync(
    `DELETE FROM wholesale_suppliers WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId
  );
  notifyDataChanged('orders');
}

export function matchSupplierInList(
  suppliers: WholesaleSupplier[],
  rawQuery: string
): WholesaleSupplier | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q || suppliers.length === 0) return null;

  let best: WholesaleSupplier | null = null;
  let bestScore = 0;

  for (const sup of suppliers) {
    const contactLower = sup.contactName.toLowerCase();
    const companyLower = (sup.companyName || '').toLowerCase();
    const phoneDigits = cleanIndianPhone(sup.phone);
    let score = 0;

    if (contactLower && q.includes(contactLower)) {
      score = Math.max(score, 100 + contactLower.length);
    }
    if (companyLower && companyLower.length >= 3 && q.includes(companyLower)) {
      score = Math.max(score, 95 + companyLower.length);
    }
    if (phoneDigits.length >= 10 && q.replace(/\D+/g, '').includes(phoneDigits)) {
      score = Math.max(score, 120);
    }

    // Token prefix matching (e.g. "Suresh" matches "Suresh Gowda")
    const contactTokens = contactLower.split(/\s+/).filter((t) => t.length >= 3);
    for (const tok of contactTokens) {
      if (q.includes(tok)) {
        score = Math.max(score, 70 + tok.length);
      }
    }
    const companyTokens = companyLower.split(/\s+/).filter((t) => t.length >= 3);
    for (const tok of companyTokens) {
      if (q.includes(tok)) {
        score = Math.max(score, 60 + tok.length);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = sup;
    }
  }

  return best;
}

export async function findSupplierByVoiceQuery(
  db: SQLite.SQLiteDatabase,
  query: string,
  workspaceId: string = 'default'
): Promise<WholesaleSupplier | null> {
  const all = await listSuppliers(db, workspaceId);
  return matchSupplierInList(all, query);
}

// ============================================================================
// 2. WHOLESALE PURCHASE ORDERS (POs) & 5 AM GATE-CHECK AUDIT
// ============================================================================

interface PoRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  po_code: string;
  supplier_id: string | null;
  contact_name: string;
  company_name: string | null;
  phone: string;
  items_json: string;
  expected_total: number;
  actual_total: number | null;
  paid_amount: number;
  status: string;
  notes: string | null;
  ordered_at: string;
  received_at: string | null;
  updated_at: string;
}

export function sanitizePoItems(rawItems: unknown): PurchaseOrderItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: PurchaseOrderItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const name = String(obj.name ?? '').trim();
    if (!name) continue;
    const orderedQty = safeNonNeg(obj.orderedQty);
    if (orderedQty <= 0) continue;
    const unit = String(obj.unit ?? 'kg').trim() || 'kg';
    const expectedRate = safeNonNeg(obj.expectedRate);
    const receivedQty =
      obj.receivedQty !== undefined && obj.receivedQty !== null
        ? safeNonNeg(obj.receivedQty)
        : undefined;
    const actualRate =
      obj.actualRate !== undefined && obj.actualRate !== null
        ? safeNonNeg(obj.actualRate)
        : undefined;
    const damagedQty =
      obj.damagedQty !== undefined && obj.damagedQty !== null
        ? safeNonNeg(obj.damagedQty)
        : undefined;
    out.push({
      name,
      orderedQty,
      unit,
      expectedRate,
      ...(receivedQty !== undefined ? { receivedQty } : {}),
      ...(actualRate !== undefined ? { actualRate } : {}),
      ...(damagedQty !== undefined ? { damagedQty } : {}),
    });
  }
  return out;
}

export function computePoExpectedTotal(items: PurchaseOrderItem[]): number {
  return round2(items.reduce((sum, it) => sum + it.orderedQty * it.expectedRate, 0));
}

export function computePoDeliveryAudit(
  items: PurchaseOrderItem[],
  paidAmount: number = 0
): PoDeliveryAuditSummary {
  let totalOrderedQty = 0;
  let totalReceivedQty = 0;
  let totalShortageQty = 0;
  let totalDamagedQty = 0;
  let expectedTotal = 0;
  let actualTotal = 0;
  let rateVariance = 0;
  let shortageValue = 0;

  for (const it of items) {
    const ordered = safeNonNeg(it.orderedQty);
    const received = it.receivedQty != null ? safeNonNeg(it.receivedQty) : ordered;
    const damaged = it.damagedQty != null ? Math.min(received, safeNonNeg(it.damagedQty)) : 0;
    const goodQty = Math.max(0, round2(received - damaged));
    const shortage = Math.max(0, round2(ordered - received));
    const expRate = safeNonNeg(it.expectedRate);
    const actRate = it.actualRate != null && it.actualRate >= 0 ? safeNonNeg(it.actualRate) : expRate;

    totalOrderedQty += ordered;
    totalReceivedQty += received;
    totalShortageQty += shortage;
    totalDamagedQty += damaged;
    expectedTotal += ordered * expRate;
    actualTotal += goodQty * actRate;
    rateVariance += goodQty * (actRate - expRate);
    shortageValue += (shortage + damaged) * expRate;
  }

  const netPayable = round2(actualTotal);
  const balanceDue = Math.max(0, round2(netPayable - safeNonNeg(paidAmount)));

  return {
    totalOrderedQty: round2(totalOrderedQty),
    totalReceivedQty: round2(totalReceivedQty),
    totalShortageQty: round2(totalShortageQty),
    totalDamagedQty: round2(totalDamagedQty),
    expectedTotal: round2(expectedTotal),
    actualTotal: netPayable,
    rateVariance: round2(rateVariance),
    shortageValue: round2(shortageValue),
    netPayable,
    balanceDue,
  };
}

function hydratePo(row: PoRow): WholesalePurchaseOrder {
  let parsedItems: PurchaseOrderItem[] = [];
  try {
    parsedItems = sanitizePoItems(JSON.parse(row.items_json || '[]'));
  } catch {
    parsedItems = [];
  }
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    poCode: row.po_code || generatePoCode(),
    supplierId: row.supplier_id ?? null,
    contactName: String(row.contact_name ?? '').trim(),
    companyName: row.company_name ? String(row.company_name).trim() || null : null,
    phone: cleanIndianPhone(row.phone),
    items: parsedItems,
    expectedTotal: safeNonNeg(row.expected_total),
    actualTotal: row.actual_total != null ? safeNonNeg(row.actual_total) : null,
    paidAmount: safeNonNeg(row.paid_amount),
    status: normalizePurchaseOrderStatus(row.status),
    notes: row.notes ? String(row.notes).trim() || null : null,
    orderedAt: row.ordered_at || new Date().toISOString(),
    receivedAt: row.received_at ?? null,
    updatedAt: row.updated_at || row.ordered_at || new Date().toISOString(),
  };
}

export async function listPurchaseOrders(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  limit: number = 150
): Promise<WholesalePurchaseOrder[]> {
  await ensureWholesaleOrderTables(db);
  const rows = await db.getAllAsync<PoRow>(
    `SELECT * FROM wholesale_purchase_orders
     WHERE workspace_id = ?
     ORDER BY ordered_at DESC, updated_at DESC
     LIMIT ?`,
    workspaceId,
    limit
  );
  return rows.map(hydratePo);
}

export async function savePurchaseOrder(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    poCode?: string;
    supplierId?: string | null;
    contactName: string;
    companyName?: string | null;
    phone: string;
    items: PurchaseOrderItem[];
    paidAmount?: number;
    status?: PurchaseOrderStatus;
    notes?: string | null;
    orderedAt?: string;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<WholesalePurchaseOrder> {
  await ensureWholesaleOrderTables(db);
  const items = sanitizePoItems(input.items);
  const contactName = input.contactName.trim();
  const phone = cleanIndianPhone(input.phone);
  if (!contactName) {
    throw new Error('Supplier contact name is required.');
  }
  if (items.length === 0) {
    throw new Error('At least one item is required for a purchase order.');
  }

  const now = new Date().toISOString();
  const id = input.id?.trim() || uuidv4();
  const poCode = input.poCode?.trim() || generatePoCode();
  const companyName = input.companyName?.trim() || null;
  const expectedTotal = computePoExpectedTotal(items);
  const paidAmount = safeNonNeg(input.paidAmount ?? 0);
  const status = normalizePurchaseOrderStatus(input.status ?? 'sent');
  const orderedAt = input.orderedAt || now;
  const notes = input.notes?.trim() || null;

  await db.runAsync(
    `INSERT OR REPLACE INTO wholesale_purchase_orders (
       id, owner_id, workspace_id, po_code, supplier_id, contact_name, company_name, phone,
       items_json, expected_total, actual_total, paid_amount, status, notes, ordered_at, received_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    poCode,
    input.supplierId ?? null,
    contactName,
    companyName,
    phone,
    JSON.stringify(items),
    expectedTotal,
    null,
    paidAmount,
    status,
    notes,
    orderedAt,
    null,
    now
  );

  notifyDataChanged('orders');
  return {
    id,
    ownerId,
    workspaceId,
    poCode,
    supplierId: input.supplierId ?? null,
    contactName,
    companyName,
    phone,
    items,
    expectedTotal,
    actualTotal: null,
    paidAmount,
    status,
    notes,
    orderedAt,
    receivedAt: null,
    updatedAt: now,
  };
}

export async function updatePoDeliveryAudit(
  db: SQLite.SQLiteDatabase,
  poId: string,
  auditedItems: PurchaseOrderItem[],
  workspaceId: string = 'default',
  notes?: string | null
): Promise<{ po: WholesalePurchaseOrder; audit: PoDeliveryAuditSummary } | null> {
  await ensureWholesaleOrderTables(db);
  const row = await db.getFirstAsync<PoRow>(
    `SELECT * FROM wholesale_purchase_orders WHERE id = ? AND workspace_id = ?`,
    poId,
    workspaceId
  );
  if (!row) return null;

  const existing = hydratePo(row);
  const cleanItems = sanitizePoItems(auditedItems);
  const audit = computePoDeliveryAudit(cleanItems, existing.paidAmount);
  const nextStatus: PurchaseOrderStatus =
    audit.totalShortageQty > 0 || audit.totalDamagedQty > 0 ? 'partial' : 'received';
  const now = new Date().toISOString();
  const nextNotes = notes !== undefined ? notes?.trim() || null : existing.notes;

  await db.runAsync(
    `UPDATE wholesale_purchase_orders
     SET items_json = ?, expected_total = ?, actual_total = ?, status = ?, notes = ?, received_at = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    JSON.stringify(cleanItems),
    audit.expectedTotal,
    audit.actualTotal,
    nextStatus,
    nextNotes,
    now,
    now,
    poId,
    workspaceId
  );

  notifyDataChanged('orders');
  const updated: WholesalePurchaseOrder = {
    ...existing,
    items: cleanItems,
    expectedTotal: audit.expectedTotal,
    actualTotal: audit.actualTotal,
    status: nextStatus,
    notes: nextNotes,
    receivedAt: now,
    updatedAt: now,
  };
  return { po: updated, audit };
}

export async function recordPoPayment(
  db: SQLite.SQLiteDatabase,
  poId: string,
  paymentDelta: number,
  workspaceId: string = 'default'
): Promise<WholesalePurchaseOrder | null> {
  await ensureWholesaleOrderTables(db);
  const row = await db.getFirstAsync<PoRow>(
    `SELECT * FROM wholesale_purchase_orders WHERE id = ? AND workspace_id = ?`,
    poId,
    workspaceId
  );
  if (!row) return null;

  const existing = hydratePo(row);
  const nextPaid = round2(existing.paidAmount + Math.max(0, safeNonNeg(paymentDelta)));
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE wholesale_purchase_orders
     SET paid_amount = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    nextPaid,
    now,
    poId,
    workspaceId
  );

  notifyDataChanged('orders');
  return {
    ...existing,
    paidAmount: nextPaid,
    updatedAt: now,
  };
}

export async function deletePurchaseOrder(
  db: SQLite.SQLiteDatabase,
  poId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureWholesaleOrderTables(db);
  await db.runAsync(
    `DELETE FROM wholesale_purchase_orders WHERE id = ? AND workspace_id = ?`,
    poId,
    workspaceId
  );
  notifyDataChanged('orders');
}

export function computeSupplierPayablesSummary(
  orders: WholesalePurchaseOrder[]
): SupplierPayableRow[] {
  const byKey = new Map<string, SupplierPayableRow>();
  for (const po of orders) {
    if (po.status === 'cancelled') continue;
    const key = po.supplierId || `${po.contactName.toLowerCase()}::${po.phone}`;
    const billed = po.actualTotal != null ? po.actualTotal : po.expectedTotal;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        supplierId: po.supplierId,
        contactName: po.contactName,
        companyName: po.companyName,
        phone: po.phone,
        orderCount: 1,
        totalBilled: round2(billed),
        totalPaid: round2(po.paidAmount),
        balanceDue: Math.max(0, round2(billed - po.paidAmount)),
      });
    } else {
      prev.orderCount += 1;
      prev.totalBilled = round2(prev.totalBilled + billed);
      prev.totalPaid = round2(prev.totalPaid + po.paidAmount);
      prev.balanceDue = Math.max(0, round2(prev.totalBilled - prev.totalPaid));
    }
  }
  return Array.from(byKey.values()).sort((a, b) => b.balanceDue - a.balanceDue);
}

export async function getSupplierPayablesSummary(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<SupplierPayableRow[]> {
  const orders = await listPurchaseOrders(db, workspaceId, 300);
  return computeSupplierPayablesSummary(orders);
}

// ============================================================================
// 3. CONNECTED TRADE RELAY ORDERS (4-ROLE ORDER RELAY)
// ============================================================================

interface RelayOrderRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  relay_code: string;
  direction: string;
  channel_type: string;
  counterparty_role: string;
  counterparty_name: string;
  counterparty_company: string | null;
  counterparty_phone: string | null;
  items_json: string;
  estimated_total: number;
  phi_safe_badge: number;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export function sanitizeRelayItems(rawItems: unknown): TradeRelayItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: TradeRelayItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const name = String(obj.name ?? '').trim();
    if (!name) continue;
    const qty = safeNonNeg(obj.qty);
    if (qty <= 0) continue;
    const unit = String(obj.unit ?? 'kg').trim() || 'kg';
    const rate =
      obj.rate !== undefined && obj.rate !== null ? safeNonNeg(obj.rate) : undefined;
    out.push({
      name,
      qty,
      unit,
      ...(rate !== undefined ? { rate } : {}),
    });
  }
  return out;
}

function hydrateRelayOrder(row: RelayOrderRow): TradeRelayOrder {
  let items: TradeRelayItem[] = [];
  try {
    items = sanitizeRelayItems(JSON.parse(row.items_json || '[]'));
  } catch {
    items = [];
  }
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    relayCode: row.relay_code || 'ORD-0000',
    direction: normalizeRelayDirection(row.direction),
    channelType: normalizeRelayChannelType(row.channel_type),
    counterpartyRole: normalizeRelayCounterpartyRole(row.counterparty_role),
    counterpartyName: String(row.counterparty_name ?? '').trim(),
    counterpartyCompany: row.counterparty_company
      ? String(row.counterparty_company).trim() || null
      : null,
    counterpartyPhone: row.counterparty_phone
      ? cleanIndianPhone(row.counterparty_phone) || null
      : null,
    items,
    estimatedTotal: safeNonNeg(row.estimated_total),
    phiSafeBadge: Boolean(row.phi_safe_badge),
    status: normalizeRelayOrderStatus(row.status),
    notes: row.notes ? String(row.notes).trim() || null : null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

export async function listRelayOrders(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default',
  limit: number = 200
): Promise<TradeRelayOrder[]> {
  await ensureWholesaleOrderTables(db);
  const rows = await db.getAllAsync<RelayOrderRow>(
    `SELECT * FROM trade_relay_orders
     WHERE workspace_id = ?
     ORDER BY created_at DESC, updated_at DESC
     LIMIT ?`,
    workspaceId,
    limit
  );
  return rows.map(hydrateRelayOrder);
}

export async function saveRelayOrder(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    relayCode?: string;
    direction?: RelayOrderDirection;
    channelType: RelayOrderChannelType;
    counterpartyRole: RelayCounterpartyRole;
    counterpartyName: string;
    counterpartyCompany?: string | null;
    counterpartyPhone?: string | null;
    items: TradeRelayItem[];
    estimatedTotal?: number;
    phiSafeBadge?: boolean;
    status?: RelayOrderStatus;
    notes?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<TradeRelayOrder> {
  await ensureWholesaleOrderTables(db);
  const items = sanitizeRelayItems(input.items);
  const now = new Date().toISOString();
  const id = input.id?.trim() || uuidv4();
  const channelType = normalizeRelayChannelType(input.channelType);
  const direction = normalizeRelayDirection(input.direction ?? 'incoming');
  const counterpartyRole = normalizeRelayCounterpartyRole(input.counterpartyRole);
  const relayCode = input.relayCode?.trim() || generateRelayCode(channelType);
  const counterpartyName = input.counterpartyName.trim() || 'Counterparty';
  const counterpartyCompany = input.counterpartyCompany?.trim() || null;
  const counterpartyPhone = input.counterpartyPhone
    ? cleanIndianPhone(input.counterpartyPhone) || null
    : null;
  const computedTotal =
    input.estimatedTotal != null
      ? safeNonNeg(input.estimatedTotal)
      : round2(items.reduce((s, it) => s + it.qty * safeNonNeg(it.rate ?? 0), 0));
  const phiSafeBadge = Boolean(input.phiSafeBadge);
  const status = normalizeRelayOrderStatus(input.status ?? 'new');
  const notes = input.notes?.trim() || null;

  await db.runAsync(
    `INSERT OR REPLACE INTO trade_relay_orders (
       id, owner_id, workspace_id, relay_code, direction, channel_type,
       counterparty_role, counterparty_name, counterparty_company, counterparty_phone,
       items_json, estimated_total, phi_safe_badge, status, notes, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    relayCode,
    direction,
    channelType,
    counterpartyRole,
    counterpartyName,
    counterpartyCompany,
    counterpartyPhone,
    JSON.stringify(items),
    computedTotal,
    phiSafeBadge ? 1 : 0,
    status,
    notes,
    now,
    now
  );

  notifyDataChanged('orders');
  return {
    id,
    ownerId,
    workspaceId,
    relayCode,
    direction,
    channelType,
    counterpartyRole,
    counterpartyName,
    counterpartyCompany,
    counterpartyPhone,
    items,
    estimatedTotal: computedTotal,
    phiSafeBadge,
    status,
    notes,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateRelayOrderStatus(
  db: SQLite.SQLiteDatabase,
  orderId: string,
  status: RelayOrderStatus,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureWholesaleOrderTables(db);
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE trade_relay_orders
     SET status = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    normalizeRelayOrderStatus(status),
    now,
    orderId,
    workspaceId
  );
  notifyDataChanged('orders');
}

export async function deleteRelayOrder(
  db: SQLite.SQLiteDatabase,
  orderId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureWholesaleOrderTables(db);
  await db.runAsync(
    `DELETE FROM trade_relay_orders WHERE id = ? AND workspace_id = ?`,
    orderId,
    workspaceId
  );
  notifyDataChanged('orders');
}

/**
 * Merges all `'new'` and `'accepted'` incoming `customer_order` + `retail_restock` items
 * by normalized crop name & unit into one consolidated procurement list ready for 1-tap Supplier PO.
 */
export function mergePendingDemandOrders(orders: TradeRelayOrder[]): AggregatedDemandItem[] {
  const map = new Map<string, AggregatedDemandItem>();
  for (const ord of orders) {
    if (ord.direction !== 'incoming') continue;
    if (ord.channelType !== 'customer_order' && ord.channelType !== 'retail_restock') continue;
    if (ord.status !== 'new' && ord.status !== 'accepted') continue;

    for (const item of ord.items) {
      const cleanName = item.name.trim();
      const cleanUnit = (item.unit || 'kg').trim().toLowerCase();
      if (!cleanName || item.qty <= 0) continue;
      const key = `${cleanName.toLowerCase()}::${cleanUnit}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          name: cleanName,
          unit: cleanUnit,
          totalQty: round2(item.qty),
          sourceOrderCount: 1,
          estimatedRate: safeNonNeg(item.rate ?? 0),
        });
      } else {
        existing.totalQty = round2(existing.totalQty + item.qty);
        existing.sourceOrderCount += 1;
        if (existing.estimatedRate <= 0 && item.rate && item.rate > 0) {
          existing.estimatedRate = safeNonNeg(item.rate);
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
}

export async function aggregatePendingDemandItems(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<AggregatedDemandItem[]> {
  const orders = await listRelayOrders(db, workspaceId, 300);
  return mergePendingDemandOrders(orders);
}
