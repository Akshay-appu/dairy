import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { uuidv4 } from '../utils/uuid';
export * from './cropSchedulesRepo';
export * from './vaultRepo';
export * from './marketRecordsRepo';
export * from './customerBillsRepo';
export * from './customerWalletsRepo';
export * from './farmOpsRepo';
export * from './farmUtilityRepo';
export * from './mandiPrebookRepo';
export * from './passportRepo';
export * from './rateBookRepo';
export * from './crateCustodyRepo';
export * from './glutRadarRepo';
export * from './dairyShieldRepo';
export * from './customerHubRepo';
export * from './wholesaleOrdersRepo';
export * from './smartAlarmsRepo';
export * from './farmDiaryProRepo';

// Sync bookkeeping columns shared by every syncable table:
//   uuid         - stable cross-device identity; also the Firestore doc id
//   userId       - which signed-in account locally owns this row (null = unclaimed/guest)
//   deletedAt    - soft-delete tombstone so deletes can propagate instead of just disappearing
//   lastSyncedAt - local-only bookkeeping: last time this row's current updatedAt was pushed/pulled
type SyncColumns = {
  uuid: string;
  userId: string | null;
  deletedAt: string | null;
  lastSyncedAt: string | null;
};

export type Entry = {
  id: number;
  title: string;
  category: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  plotId: number | null;
  cropId: number | null;
} & SyncColumns;

export type FarmProfile = {
  id: number;
  farmName: string;
  farmerName: string;
  village: string;
  taluk: string;
  district: string;
  state: string;
  totalArea: number | null;
  areaUnit: string;
  upiId?: string | null;
  paymentScanner1Uri?: string | null;
  paymentScanner2Uri?: string | null;
  paymentScanner3Uri?: string | null;
  shopName?: string | null;
  ownerName?: string | null;
  shopPhone?: string | null;
  updatedAt: string;
  userId: string | null;
  lastSyncedAt: string | null;
  workspaceId?: string;
};

export type Plot = {
  id: number;
  name: string;
  area: number | null;
  areaUnit: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
} & SyncColumns;

export type Crop = {
  id: number;
  cropName: string;
  season: string;
  plotId: number | null;
  sowingDate: string;
  expectedHarvestDate: string | null;
  createdAt: string;
  updatedAt: string;
} & SyncColumns;

export type FinanceType = 'expense' | 'income';

export type FinanceEntry = {
  id: number;
  type: FinanceType;
  amount: number;
  category: string;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
} & SyncColumns;

export type Harvest = {
  id: number;
  cropId: number | null;
  plotId: number | null;
  harvestDate: string;
  quantity: number;
  quantityUnit: string;
  sellingPrice: number | null;
  buyer: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
} & SyncColumns;

const SCHEMA_VERSION = 28;

// Every syncable table except farm_profile (singleton, no uuid/tombstone needed).
const SYNCABLE_TABLES = ['plots', 'crops', 'diary_entries', 'finance_entries', 'harvests'] as const;
const ALL_TABLES_WITH_WORKSPACE = [...SYNCABLE_TABLES, 'farm_profile'] as const;

async function tableExists(db: SQLite.SQLiteDatabase, table: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    table
  );
  return Boolean(row?.name);
}

async function columnExists(db: SQLite.SQLiteDatabase, table: string, column: string): Promise<boolean> {
  if (!(await tableExists(db, table))) {
    return false;
  }
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  const target = column.toLowerCase();
  return rows.some(row => row.name?.toLowerCase() === target);
}

async function addColumnIfMissing(db: SQLite.SQLiteDatabase, table: string, column: string, ddl: string): Promise<void> {
  if (await columnExists(db, table, column)) {
    return;
  }
  try {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${ddl};`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/duplicate column name/i.test(msg)) {
      return;
    }
    throw err;
  }
}

async function ensureFarmProfileTable(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS farm_profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmName TEXT NOT NULL DEFAULT '',
      farmerName TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      taluk TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      totalArea REAL,
      areaUnit TEXT NOT NULL DEFAULT 'acres',
      upiId TEXT,
      paymentScanner1Uri TEXT,
      paymentScanner2Uri TEXT,
      paymentScanner3Uri TEXT,
      shopName TEXT,
      ownerName TEXT,
      shopPhone TEXT,
      updatedAt TEXT NOT NULL,
      userId TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT NOT NULL DEFAULT 'default'
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_farm_profile_ws_owner
      ON farm_profile (workspaceId, COALESCE(userId, ''));
  `);
}

async function ensureCustomerBillsTable(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS customer_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      billCode TEXT NOT NULL,
      customerName TEXT,
      itemsJson TEXT NOT NULL DEFAULT '[]',
      totalAmount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_bills_workspace_created
      ON customer_bills(workspaceId, createdAt DESC);
  `);
}

async function migrateToV2(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS farm_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      farmName TEXT NOT NULL DEFAULT '',
      farmerName TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      totalArea REAL,
      areaUnit TEXT NOT NULL DEFAULT 'acres',
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      area REAL,
      areaUnit TEXT NOT NULL DEFAULT 'acres',
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cropName TEXT NOT NULL,
      season TEXT NOT NULL,
      plotId INTEGER,
      sowingDate TEXT NOT NULL,
      expectedHarvestDate TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('expense','income')),
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS harvests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cropId INTEGER,
      plotId INTEGER,
      harvestDate TEXT NOT NULL,
      quantity REAL NOT NULL,
      quantityUnit TEXT NOT NULL DEFAULT 'kg',
      sellingPrice REAL,
      buyer TEXT,
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
  `);

  // Nullable, additive columns on the existing table — existing rows get
  // NULL for both, so old activities keep working unlinked.
  await addColumnIfMissing(db, 'diary_entries', 'plotId', 'plotId INTEGER');
  await addColumnIfMissing(db, 'diary_entries', 'cropId', 'cropId INTEGER');
}

async function migrateToV3(db: SQLite.SQLiteDatabase): Promise<void> {
  // updatedAt was missing on these three tables (plots/crops/farm_profile
  // already had it). Backfill existing rows from createdAt so last-write-wins
  // sync has a sane starting point instead of NULL.
  await addColumnIfMissing(db, 'diary_entries', 'updatedAt', 'updatedAt TEXT');
  await addColumnIfMissing(db, 'finance_entries', 'updatedAt', 'updatedAt TEXT');
  await addColumnIfMissing(db, 'harvests', 'updatedAt', 'updatedAt TEXT');
  await db.execAsync(`
    UPDATE diary_entries SET updatedAt = createdAt WHERE updatedAt IS NULL;
    UPDATE finance_entries SET updatedAt = createdAt WHERE updatedAt IS NULL;
    UPDATE harvests SET updatedAt = createdAt WHERE updatedAt IS NULL;
  `);

  await addColumnIfMissing(db, 'farm_profile', 'userId', 'userId TEXT');
  await addColumnIfMissing(db, 'farm_profile', 'lastSyncedAt', 'lastSyncedAt TEXT');

  for (const table of SYNCABLE_TABLES) {
    await addColumnIfMissing(db, table, 'uuid', 'uuid TEXT');
    await addColumnIfMissing(db, table, 'userId', 'userId TEXT');
    await addColumnIfMissing(db, table, 'deletedAt', 'deletedAt TEXT');
    await addColumnIfMissing(db, table, 'lastSyncedAt', 'lastSyncedAt TEXT');

    // Backfill a unique uuid per existing row — can't be a column DEFAULT
    // since every row needs a *different* value.
    const rows = await db.getAllAsync<{ id: number }>(`SELECT id FROM ${table} WHERE uuid IS NULL`);
    for (const row of rows) {
      await db.runAsync(`UPDATE ${table} SET uuid = ? WHERE id = ?`, uuidv4(), row.id);
    }
  }
}

async function migrateToV4(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      isDefault INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      userId TEXT,
      uuid TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT
    );
  `);

  const existingDefault = await db.getFirstAsync<{ id: string }>('SELECT id FROM workspaces WHERE id = ?', 'default');
  if (!existingDefault) {
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO workspaces (id, name, isDefault, createdAt, updatedAt, uuid) VALUES (?, ?, 1, ?, ?, ?)`,
      'default', 'Default Workspace', now, now, uuidv4()
    );
  }

  for (const table of ALL_TABLES_WITH_WORKSPACE) {
    await addColumnIfMissing(db, table, 'workspaceId', 'workspaceId TEXT');
    await db.execAsync(`UPDATE ${table} SET workspaceId = 'default' WHERE workspaceId IS NULL;`);
  }
}

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function createFreshV8Schema(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS diary_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      note TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      plotId INTEGER,
      cropId INTEGER,
      updatedAt TEXT,
      uuid TEXT,
      userId TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS farm_profile (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmName TEXT NOT NULL DEFAULT '',
      farmerName TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      taluk TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      totalArea REAL,
      areaUnit TEXT NOT NULL DEFAULT 'acres',
      upiId TEXT,
      paymentScanner1Uri TEXT,
      paymentScanner2Uri TEXT,
      paymentScanner3Uri TEXT,
      shopName TEXT,
      ownerName TEXT,
      shopPhone TEXT,
      updatedAt TEXT NOT NULL,
      userId TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT NOT NULL DEFAULT 'default'
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_farm_profile_ws_owner
      ON farm_profile (workspaceId, COALESCE(userId, ''));

    CREATE TABLE IF NOT EXISTS plots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      area REAL,
      areaUnit TEXT NOT NULL DEFAULT 'acres',
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      uuid TEXT,
      userId TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cropName TEXT NOT NULL,
      season TEXT NOT NULL,
      plotId INTEGER,
      sowingDate TEXT NOT NULL,
      expectedHarvestDate TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      uuid TEXT,
      userId TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('expense','income')),
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT,
      uuid TEXT,
      userId TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS harvests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cropId INTEGER,
      plotId INTEGER,
      harvestDate TEXT NOT NULL,
      quantity REAL NOT NULL,
      quantityUnit TEXT NOT NULL DEFAULT 'kg',
      sellingPrice REAL,
      buyer TEXT,
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT,
      uuid TEXT,
      userId TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT,
      workspaceId TEXT DEFAULT 'default'
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      isDefault INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      userId TEXT,
      uuid TEXT,
      deletedAt TEXT,
      lastSyncedAt TEXT
    );

    CREATE TABLE IF NOT EXISTS crop_schedules (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      cropName TEXT NOT NULL,
      sowingDate TEXT NOT NULL,
      totalDays INTEGER,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_schedules_workspace ON crop_schedules(workspaceId);

    CREATE TABLE IF NOT EXISTS vault_documents (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      localUri TEXT NOT NULL,
      capturedAt TEXT NOT NULL,
      warrantyExpiryDate TEXT,
      warrantyItemName TEXT,
      warrantyAlertDaysBefore INTEGER DEFAULT 7
    );
    CREATE INDEX IF NOT EXISTS idx_vault_documents_workspace ON vault_documents(workspaceId);

    CREATE TABLE IF NOT EXISTS market_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL,
      userId TEXT,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      marketDate TEXT NOT NULL,
      marketOpenTime TEXT NOT NULL DEFAULT '03:30',
      state TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      taluk TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      marketName TEXT NOT NULL DEFAULT '',
      grossIncome REAL NOT NULL DEFAULT 0,
      totalExpense REAL NOT NULL DEFAULT 0,
      netProfit REAL NOT NULL DEFAULT 0,
      paymentStatus TEXT NOT NULL DEFAULT 'cash',
      pendingAmount REAL NOT NULL DEFAULT 0,
      agentName TEXT NOT NULL DEFAULT '',
      cratesSent INTEGER NOT NULL DEFAULT 0,
      cratesReturned INTEGER NOT NULL DEFAULT 0,
      pattiPhotoUri TEXT,
      notes TEXT NOT NULL DEFAULT '',
      customItemsNote TEXT,
      buyerIncome REAL DEFAULT 0,
      buyerExpense REAL DEFAULT 0,
      settledAmount REAL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      deletedAt TEXT,
      lastSyncedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_market_records_workspace_date
      ON market_records(workspaceId, marketDate);

    CREATE TABLE IF NOT EXISTS market_vegetable_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recordId INTEGER NOT NULL,
      vegetableName TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'box',
      quantity REAL NOT NULL DEFAULT 0,
      weightPerUnitKg REAL,
      ratePerUnit REAL NOT NULL DEFAULT 0,
      totalAmount REAL NOT NULL DEFAULT 0,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_market_vegetable_items_record
      ON market_vegetable_items(recordId);

    CREATE TABLE IF NOT EXISTS market_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recordId INTEGER NOT NULL,
      label TEXT NOT NULL,
      isPercentage INTEGER NOT NULL DEFAULT 0,
      percentageValue REAL,
      amount REAL NOT NULL DEFAULT 0,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_market_expenses_record
      ON market_expenses(recordId);

    CREATE TABLE IF NOT EXISTS customer_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      billCode TEXT NOT NULL,
      customerName TEXT,
      itemsJson TEXT NOT NULL DEFAULT '[]',
      totalAmount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
      createdAt TEXT NOT NULL,
      subtotalAmount REAL DEFAULT 0,
      discountType TEXT DEFAULT 'none',
      discountValue REAL DEFAULT 0,
      discountAmount REAL DEFAULT 0,
      paymentMode TEXT DEFAULT 'paid',
      paidAmount REAL DEFAULT 0,
      balanceDue REAL DEFAULT 0,
      containerType TEXT DEFAULT 'gunny_bag',
      containerQty INTEGER DEFAULT 0,
      containerDepositPerUnit REAL DEFAULT 0,
      containerDepositTotal REAL DEFAULT 0,
      containerReturnBy TEXT,
      containerReturnedQty INTEGER DEFAULT 0,
      containerRefundedAmount REAL DEFAULT 0,
      paymentMethod TEXT DEFAULT 'cash',
      pricingTier TEXT DEFAULT 'retail',
      customerPhone TEXT,
      walletUsed REAL DEFAULT 0,
      walletCredited REAL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_customer_bills_workspace_created
      ON customer_bills(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS customer_wallets (
      phone TEXT NOT NULL,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      customerName TEXT,
      balance REAL NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL,
      PRIMARY KEY (workspaceId, phone)
    );
    CREATE INDEX IF NOT EXISTS idx_customer_wallets_workspace
      ON customer_wallets(workspaceId, updatedAt DESC);

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      phone TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('credit', 'redeem')),
      amount REAL NOT NULL DEFAULT 0,
      billId INTEGER,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_transactions_workspace_phone
      ON wallet_transactions(workspaceId, phone, createdAt DESC);

    CREATE TABLE IF NOT EXISTS rate_book_items (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT DEFAULT 'kg',
      retailPrice REAL DEFAULT 0,
      wholesalePrice REAL DEFAULT 0,
      costPrice REAL,
      createdAt TEXT,
      updatedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rate_book_items_workspace ON rate_book_items(workspaceId);

    CREATE TABLE IF NOT EXISTS crop_batches (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      season TEXT NOT NULL DEFAULT '',
      areaValue REAL NOT NULL DEFAULT 0,
      areaUnit TEXT NOT NULL DEFAULT 'acre' CHECK (areaUnit IN ('acre', 'gunta')),
      expectedYieldKg REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'harvested')),
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_batches_workspace ON crop_batches(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS crop_batch_entries (
      id TEXT PRIMARY KEY,
      batchId TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('expense', 'harvest_sale')),
      category TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      quantityKg REAL,
      date TEXT NOT NULL,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_batch_entries_batch ON crop_batch_entries(batchId, date DESC);

    CREATE TABLE IF NOT EXISTS farm_workers (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      phone TEXT,
      dailyWage REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_farm_workers_workspace ON farm_workers(workspaceId, name COLLATE NOCASE ASC);

    CREATE TABLE IF NOT EXISTS worker_attendance (
      id TEXT PRIMARY KEY,
      workerId TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('full', 'half', 'absent')),
      advancePaid REAL NOT NULL DEFAULT 0,
      settled INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_worker_attendance_worker_date ON worker_attendance(workerId, date DESC);

    CREATE TABLE IF NOT EXISTS spray_logs (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      plotName TEXT,
      chemicalName TEXT NOT NULL,
      sprayDate TEXT NOT NULL,
      phiDays INTEGER NOT NULL DEFAULT 0,
      safeHarvestDate TEXT NOT NULL,
      reminderScheduled INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_spray_logs_workspace ON spray_logs(workspaceId, safeHarvestDate DESC);

    CREATE TABLE IF NOT EXISTS mandi_pattis (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      agentName TEXT NOT NULL,
      agentPhone TEXT,
      mandiName TEXT,
      cropName TEXT NOT NULL,
      date TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'crates', 'bags')),
      ratePerUnit REAL NOT NULL DEFAULT 0,
      grossAmount REAL NOT NULL DEFAULT 0,
      commissionPct REAL NOT NULL DEFAULT 0,
      commissionAmount REAL NOT NULL DEFAULT 0,
      hamali REAL NOT NULL DEFAULT 0,
      weighing REAL NOT NULL DEFAULT 0,
      transport REAL NOT NULL DEFAULT 0,
      otherDeductions REAL NOT NULL DEFAULT 0,
      netReceivable REAL NOT NULL DEFAULT 0,
      amountReceived REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'settled')),
      pattiImageUri TEXT,
      driveFileId TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mandi_pattis_workspace ON mandi_pattis(workspaceId, date DESC);

    CREATE TABLE IF NOT EXISTS harvest_prebooks (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT 'A' CHECK (grade IN ('A', 'B', 'Mix')),
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'crates' CHECK (unit IN ('kg', 'crates', 'bags')),
      farmGateRate REAL NOT NULL DEFAULT 0,
      harvestDate TEXT NOT NULL,
      pickupWindow TEXT NOT NULL DEFAULT '6:00 AM - 9:00 AM',
      farmLocation TEXT,
      contactPhone TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_prebooks_workspace ON harvest_prebooks(workspaceId, harvestDate DESC);

    CREATE TABLE IF NOT EXISTS livestock_animals (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      nameOrTag TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'cow' CHECK (species IN ('cow', 'buffalo', 'goat', 'sheep', 'other')),
      breed TEXT,
      aiDate TEXT,
      expectedCalvingDate TEXT,
      lastVaccinationName TEXT,
      lastVaccinationDate TEXT,
      nextVaccinationDate TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_livestock_animals_workspace ON livestock_animals(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS cold_storage_lots (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      godownName TEXT NOT NULL,
      cropName TEXT NOT NULL,
      lotNumber TEXT,
      totalBags INTEGER NOT NULL DEFAULT 0,
      remainingBags INTEGER NOT NULL DEFAULT 0,
      bagWeightKg REAL,
      entryDate TEXT NOT NULL,
      monthlyRentPerBag REAL NOT NULL DEFAULT 0,
      purchaseOrCostPerKg REAL,
      status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'partial', 'cleared')),
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cold_storage_lots_workspace ON cold_storage_lots(workspaceId, entryDate DESC);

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
    CREATE INDEX IF NOT EXISTS idx_safe_harvest_passports_workspace ON safe_harvest_passports(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS crate_custody (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      party_name TEXT NOT NULL,
      container_type TEXT NOT NULL DEFAULT 'crate' CHECK (container_type IN ('crate', 'gunny_bag', 'tray')),
      crop_note TEXT NOT NULL DEFAULT '',
      qty_out INTEGER NOT NULL DEFAULT 0,
      qty_returned INTEGER NOT NULL DEFAULT 0,
      deposit_per_unit REAL NOT NULL DEFAULT 200,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crate_custody_ws_party ON crate_custody(workspace_id, party_name, updated_at DESC);

    CREATE TABLE IF NOT EXISTS harvest_intents (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop TEXT NOT NULL,
      crates_qty INTEGER NOT NULL DEFAULT 0,
      target_date TEXT NOT NULL,
      target_market TEXT NOT NULL,
      village_area TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'self',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_intents_ws_date_crop ON harvest_intents(workspace_id, target_date, crop);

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
    CREATE INDEX IF NOT EXISTS idx_milk_pours_ws_date ON milk_pours(workspace_id, pour_date DESC, created_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_cows_ws_name ON dairy_cows(workspace_id, name COLLATE NOCASE ASC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_weight_logs_ws_date ON dairy_weight_logs(workspace_id, measured_date DESC, created_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_dung_checks_ws_checked ON dairy_dung_checks(workspace_id, checked_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_chill_sessions_ws_created ON dairy_chill_sessions(workspace_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS customer_milk_passbook (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      entry_date TEXT NOT NULL,
      morning_litres REAL NOT NULL DEFAULT 0,
      evening_litres REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 56,
      skipped INTEGER NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_milk_passbook_ws_date ON customer_milk_passbook(workspace_id, entry_date DESC);

    CREATE TABLE IF NOT EXISTS customer_kitchen_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop_name TEXT NOT NULL,
      qty_text TEXT NOT NULL DEFAULT '',
      bought_date TEXT NOT NULL,
      storage_mode TEXT NOT NULL DEFAULT 'room' CHECK (storage_mode IN ('room', 'fridge')),
      shelf_days INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'fresh' CHECK (status IN ('fresh', 'use_soon', 'used')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_kitchen_items_ws_date ON customer_kitchen_items(workspace_id, bought_date DESC, created_at DESC);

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

    CREATE TABLE IF NOT EXISTS smart_alarms (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      role_scope TEXT NOT NULL DEFAULT 'all',
      category TEXT NOT NULL DEFAULT 'custom',
      title TEXT NOT NULL,
      voice_message TEXT NOT NULL DEFAULT '',
      trigger_time_hhmm TEXT NOT NULL DEFAULT '08:00',
      trigger_date TEXT,
      repeat_daily INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      ringtone_id TEXT NOT NULL DEFAULT 'temple_bell',
      notification_id TEXT,
      linked_entity_type TEXT,
      linked_entity_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_smart_alarms_ws_role
      ON smart_alarms(workspace_id, role_scope, trigger_time_hhmm);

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

  const now = new Date().toISOString();
  await database.runAsync(
    `INSERT OR IGNORE INTO workspaces (id, name, isDefault, createdAt, updatedAt, uuid) VALUES (?, ?, 1, ?, ?, ?)`,
    'default', 'Default Workspace', now, now, 'default'
  );
  await database.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

async function migrateToV5(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS crop_schedules (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      cropName TEXT NOT NULL,
      sowingDate TEXT NOT NULL,
      totalDays INTEGER,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_schedules_workspace ON crop_schedules(workspaceId);

    CREATE TABLE IF NOT EXISTS vault_documents (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      localUri TEXT NOT NULL,
      capturedAt TEXT NOT NULL,
      warrantyExpiryDate TEXT,
      warrantyItemName TEXT,
      warrantyAlertDaysBefore INTEGER DEFAULT 7
    );
    CREATE INDEX IF NOT EXISTS idx_vault_documents_workspace ON vault_documents(workspaceId);
  `);

  await addColumnIfMissing(database, 'crop_schedules', 'workspaceId', "workspaceId TEXT NOT NULL DEFAULT 'default'");
  await addColumnIfMissing(database, 'crop_schedules', 'cropName', "cropName TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(database, 'crop_schedules', 'sowingDate', "sowingDate TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(database, 'crop_schedules', 'totalDays', 'totalDays INTEGER');
  await addColumnIfMissing(database, 'crop_schedules', 'createdAt', "createdAt TEXT NOT NULL DEFAULT ''");

  await addColumnIfMissing(database, 'vault_documents', 'workspaceId', "workspaceId TEXT NOT NULL DEFAULT 'default'");
  await addColumnIfMissing(database, 'vault_documents', 'title', "title TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(database, 'vault_documents', 'category', "category TEXT NOT NULL DEFAULT 'Other'");
  await addColumnIfMissing(database, 'vault_documents', 'localUri', "localUri TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(database, 'vault_documents', 'capturedAt', "capturedAt TEXT NOT NULL DEFAULT ''");
}

async function migrateToV6(database: SQLite.SQLiteDatabase): Promise<void> {
  // 1. Normalize any existing workspaces where uuid != id (or uuid IS NULL) so uuid = id
  await database.execAsync(`
    UPDATE workspaces SET uuid = id WHERE uuid IS NULL OR uuid != id;
  `);

  // 2. Migrate farm_profile to remove CHECK (id = 1) so each workspace/account can hold its
  //    own profile row keyed by (workspaceId, COALESCE(userId, '')), and add taluk column.
  if (await tableExists(database, 'farm_profile')) {
    const hasTaluk = await columnExists(database, 'farm_profile', 'taluk');
    const hasWorkspaceId = await columnExists(database, 'farm_profile', 'workspaceId');
    const talukSelect = hasTaluk ? "COALESCE(taluk, '')" : "''";
    const workspaceSelect = hasWorkspaceId ? "COALESCE(workspaceId, 'default')" : "'default'";

    await database.withTransactionAsync(async () => {
      await database.execAsync(`
        DROP TABLE IF EXISTS farm_profile_v6;
        CREATE TABLE farm_profile_v6 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          farmName TEXT NOT NULL DEFAULT '',
          farmerName TEXT NOT NULL DEFAULT '',
          village TEXT NOT NULL DEFAULT '',
          taluk TEXT NOT NULL DEFAULT '',
          district TEXT NOT NULL DEFAULT '',
          state TEXT NOT NULL DEFAULT '',
          totalArea REAL,
          areaUnit TEXT NOT NULL DEFAULT 'acres',
          updatedAt TEXT NOT NULL,
          userId TEXT,
          lastSyncedAt TEXT,
          workspaceId TEXT NOT NULL DEFAULT 'default'
        );

        INSERT INTO farm_profile_v6 (
          farmName, farmerName, village, taluk, district, state,
          totalArea, areaUnit, updatedAt, userId, lastSyncedAt, workspaceId
        )
        SELECT
          COALESCE(farmName, ''),
          COALESCE(farmerName, ''),
          COALESCE(village, ''),
          ${talukSelect},
          COALESCE(district, ''),
          COALESCE(state, ''),
          totalArea,
          COALESCE(areaUnit, 'acres'),
          COALESCE(updatedAt, ''),
          userId,
          lastSyncedAt,
          ${workspaceSelect}
        FROM farm_profile;

        DROP TABLE IF EXISTS farm_profile;
        ALTER TABLE farm_profile_v6 RENAME TO farm_profile;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_farm_profile_ws_owner
          ON farm_profile (workspaceId, COALESCE(userId, ''));
      `);
    });
  } else {
    await ensureFarmProfileTable(database);
  }

  // 3. Create Daily Market Records tables + indexes
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS market_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL,
      userId TEXT,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      marketDate TEXT NOT NULL,
      marketOpenTime TEXT NOT NULL DEFAULT '03:30',
      state TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      taluk TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      marketName TEXT NOT NULL DEFAULT '',
      grossIncome REAL NOT NULL DEFAULT 0,
      totalExpense REAL NOT NULL DEFAULT 0,
      netProfit REAL NOT NULL DEFAULT 0,
      paymentStatus TEXT NOT NULL DEFAULT 'cash',
      pendingAmount REAL NOT NULL DEFAULT 0,
      agentName TEXT NOT NULL DEFAULT '',
      cratesSent INTEGER NOT NULL DEFAULT 0,
      cratesReturned INTEGER NOT NULL DEFAULT 0,
      pattiPhotoUri TEXT,
      notes TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      deletedAt TEXT,
      lastSyncedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_market_records_workspace_date
      ON market_records(workspaceId, marketDate);

    CREATE TABLE IF NOT EXISTS market_vegetable_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recordId INTEGER NOT NULL,
      vegetableName TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'box',
      quantity REAL NOT NULL DEFAULT 0,
      weightPerUnitKg REAL,
      ratePerUnit REAL NOT NULL DEFAULT 0,
      totalAmount REAL NOT NULL DEFAULT 0,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_market_vegetable_items_record
      ON market_vegetable_items(recordId);

    CREATE TABLE IF NOT EXISTS market_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recordId INTEGER NOT NULL,
      label TEXT NOT NULL,
      isPercentage INTEGER NOT NULL DEFAULT 0,
      percentageValue REAL,
      amount REAL NOT NULL DEFAULT 0,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_market_expenses_record
      ON market_expenses(recordId);

    CREATE TABLE IF NOT EXISTS customer_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      billCode TEXT NOT NULL,
      customerName TEXT,
      itemsJson TEXT NOT NULL DEFAULT '[]',
      totalAmount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_bills_workspace_created
      ON customer_bills(workspaceId, createdAt DESC);
  `);
}

async function migrateToV7(database: SQLite.SQLiteDatabase): Promise<void> {
  await addColumnIfMissing(database, 'vault_documents', 'warrantyExpiryDate', 'warrantyExpiryDate TEXT');
  await addColumnIfMissing(database, 'vault_documents', 'warrantyItemName', 'warrantyItemName TEXT');
  await addColumnIfMissing(database, 'vault_documents', 'warrantyAlertDaysBefore', 'warrantyAlertDaysBefore INTEGER DEFAULT 7');
}

async function migrateToV8(database: SQLite.SQLiteDatabase): Promise<void> {
  await addColumnIfMissing(database, 'market_records', 'customItemsNote', 'customItemsNote TEXT');
  await addColumnIfMissing(database, 'market_records', 'buyerIncome', 'buyerIncome REAL DEFAULT 0');
  await addColumnIfMissing(database, 'market_records', 'buyerExpense', 'buyerExpense REAL DEFAULT 0');
  await addColumnIfMissing(database, 'market_records', 'settledAmount', 'settledAmount REAL DEFAULT 0');
}

async function migrateToV9(database: SQLite.SQLiteDatabase): Promise<void> {
  await ensureFarmProfileTable(database);
  await addColumnIfMissing(database, 'farm_profile', 'upiId', 'upiId TEXT');
  await addColumnIfMissing(database, 'farm_profile', 'paymentScanner1Uri', 'paymentScanner1Uri TEXT');
  await addColumnIfMissing(database, 'farm_profile', 'paymentScanner2Uri', 'paymentScanner2Uri TEXT');
  await addColumnIfMissing(database, 'farm_profile', 'paymentScanner3Uri', 'paymentScanner3Uri TEXT');
  await ensureCustomerBillsTable(database);
}

async function migrateToV10(database: SQLite.SQLiteDatabase): Promise<void> {
  await ensureCustomerBillsTable(database);
  await addColumnIfMissing(database, 'customer_bills', 'subtotalAmount', 'subtotalAmount REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'discountType', "discountType TEXT DEFAULT 'none'");
  await addColumnIfMissing(database, 'customer_bills', 'discountValue', 'discountValue REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'discountAmount', 'discountAmount REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'paymentMode', "paymentMode TEXT DEFAULT 'paid'");
  await addColumnIfMissing(database, 'customer_bills', 'paidAmount', 'paidAmount REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'balanceDue', 'balanceDue REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'containerType', "containerType TEXT DEFAULT 'gunny_bag'");
  await addColumnIfMissing(database, 'customer_bills', 'containerQty', 'containerQty INTEGER DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'containerDepositPerUnit', 'containerDepositPerUnit REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'containerDepositTotal', 'containerDepositTotal REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'containerReturnBy', 'containerReturnBy TEXT');
  await addColumnIfMissing(database, 'customer_bills', 'containerReturnedQty', 'containerReturnedQty INTEGER DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'containerRefundedAmount', 'containerRefundedAmount REAL DEFAULT 0');

  // Backfill subtotalAmount and paidAmount for existing V9 bills cleanly
  await database.execAsync(`
    UPDATE customer_bills
    SET subtotalAmount = totalAmount
    WHERE COALESCE(subtotalAmount, 0) = 0 AND totalAmount > 0;
    UPDATE customer_bills
    SET paidAmount = totalAmount, balanceDue = 0, paymentMode = 'paid'
    WHERE status = 'paid' AND COALESCE(paidAmount, 0) = 0 AND totalAmount > 0;
  `);
}

async function migrateToV11(database: SQLite.SQLiteDatabase): Promise<void> {
  await ensureFarmProfileTable(database);
  await addColumnIfMissing(database, 'farm_profile', 'shopName', 'shopName TEXT');
  await addColumnIfMissing(database, 'farm_profile', 'ownerName', 'ownerName TEXT');
  await addColumnIfMissing(database, 'farm_profile', 'shopPhone', 'shopPhone TEXT');
}

// V12: Saved Rate Book (retail / wholesale price list) + Cash/UPI payment method and
// pricing tier on customer bills. Purely additive and idempotent (safe to re-run on web).
async function migrateToV12(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS rate_book_items (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT DEFAULT 'kg',
      retailPrice REAL DEFAULT 0,
      wholesalePrice REAL DEFAULT 0,
      costPrice REAL,
      createdAt TEXT,
      updatedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rate_book_items_workspace ON rate_book_items(workspaceId);
  `);
  await ensureCustomerBillsTable(database);
  await addColumnIfMissing(database, 'customer_bills', 'paymentMethod', "paymentMethod TEXT DEFAULT 'cash'");
  await addColumnIfMissing(database, 'customer_bills', 'pricingTier', "pricingTier TEXT DEFAULT 'retail'");
}

// V13: Persist optional customer WhatsApp phone number on customer_bills for Customer Khata grouping & reminders.
async function migrateToV13(database: SQLite.SQLiteDatabase): Promise<void> {
  await ensureCustomerBillsTable(database);
  await addColumnIfMissing(database, 'customer_bills', 'customerPhone', 'customerPhone TEXT');
}

// V14: Optional Owner-only Buy / Cost Price on rate_book_items for real-time profit & margin tracking.
async function migrateToV14(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS rate_book_items (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT DEFAULT 'kg',
      retailPrice REAL DEFAULT 0,
      wholesalePrice REAL DEFAULT 0,
      costPrice REAL,
      createdAt TEXT,
      updatedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rate_book_items_workspace ON rate_book_items(workspaceId);
  `);
  await addColumnIfMissing(database, 'rate_book_items', 'costPrice', 'costPrice REAL');
}

// V15: Loose-Change ("Chillar") & Repeat-Customer Wallet tables + bill wallet columns.
async function migrateToV15(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS customer_wallets (
      phone TEXT NOT NULL,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      customerName TEXT,
      balance REAL NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL,
      PRIMARY KEY (workspaceId, phone)
    );
    CREATE INDEX IF NOT EXISTS idx_customer_wallets_workspace
      ON customer_wallets(workspaceId, updatedAt DESC);

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      phone TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('credit', 'redeem')),
      amount REAL NOT NULL DEFAULT 0,
      billId INTEGER,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_transactions_workspace_phone
      ON wallet_transactions(workspaceId, phone, createdAt DESC);
  `);
  await ensureCustomerBillsTable(database);
  await addColumnIfMissing(database, 'customer_bills', 'walletUsed', 'walletUsed REAL DEFAULT 0');
  await addColumnIfMissing(database, 'customer_bills', 'walletCredited', 'walletCredited REAL DEFAULT 0');
}

// V16: Farmer Operations Pack — Crop Break-Even Ledger, Labour Attendance & Wage Register, and Spray PHI Safety Logs.
async function migrateToV16(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS crop_batches (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      season TEXT NOT NULL DEFAULT '',
      areaValue REAL NOT NULL DEFAULT 0,
      areaUnit TEXT NOT NULL DEFAULT 'acre' CHECK (areaUnit IN ('acre', 'gunta')),
      expectedYieldKg REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'harvested')),
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_batches_workspace ON crop_batches(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS crop_batch_entries (
      id TEXT PRIMARY KEY,
      batchId TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('expense', 'harvest_sale')),
      category TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      quantityKg REAL,
      date TEXT NOT NULL,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crop_batch_entries_batch ON crop_batch_entries(batchId, date DESC);

    CREATE TABLE IF NOT EXISTS farm_workers (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      phone TEXT,
      dailyWage REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_farm_workers_workspace ON farm_workers(workspaceId, name COLLATE NOCASE ASC);

    CREATE TABLE IF NOT EXISTS worker_attendance (
      id TEXT PRIMARY KEY,
      workerId TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('full', 'half', 'absent')),
      advancePaid REAL NOT NULL DEFAULT 0,
      settled INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_worker_attendance_worker_date ON worker_attendance(workerId, date DESC);

    CREATE TABLE IF NOT EXISTS spray_logs (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      plotName TEXT,
      chemicalName TEXT NOT NULL,
      sprayDate TEXT NOT NULL,
      phiDays INTEGER NOT NULL DEFAULT 0,
      safeHarvestDate TEXT NOT NULL,
      reminderScheduled INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_spray_logs_workspace ON spray_logs(workspaceId, safeHarvestDate DESC);
  `);
}

// V17: Mandi Patti Settlement Tracker & Direct Farm-to-Shop Harvest Tomorrow Pre-Book Cards.
async function migrateToV17(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS mandi_pattis (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      agentName TEXT NOT NULL,
      agentPhone TEXT,
      mandiName TEXT,
      cropName TEXT NOT NULL,
      date TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'crates', 'bags')),
      ratePerUnit REAL NOT NULL DEFAULT 0,
      grossAmount REAL NOT NULL DEFAULT 0,
      commissionPct REAL NOT NULL DEFAULT 0,
      commissionAmount REAL NOT NULL DEFAULT 0,
      hamali REAL NOT NULL DEFAULT 0,
      weighing REAL NOT NULL DEFAULT 0,
      transport REAL NOT NULL DEFAULT 0,
      otherDeductions REAL NOT NULL DEFAULT 0,
      netReceivable REAL NOT NULL DEFAULT 0,
      amountReceived REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'settled')),
      pattiImageUri TEXT,
      driveFileId TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mandi_pattis_workspace ON mandi_pattis(workspaceId, date DESC);

    CREATE TABLE IF NOT EXISTS harvest_prebooks (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      cropName TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT 'A' CHECK (grade IN ('A', 'B', 'Mix')),
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'crates' CHECK (unit IN ('kg', 'crates', 'bags')),
      farmGateRate REAL NOT NULL DEFAULT 0,
      harvestDate TEXT NOT NULL,
      pickupWindow TEXT NOT NULL DEFAULT '6:00 AM - 9:00 AM',
      farmLocation TEXT,
      contactPhone TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_prebooks_workspace ON harvest_prebooks(workspaceId, harvestDate DESC);
  `);
}

// V18: Livestock Breeding & Vaccination Calendar + Cold Storage / Godown Stock Tracker.
async function migrateToV18(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS livestock_animals (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      nameOrTag TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'cow' CHECK (species IN ('cow', 'buffalo', 'goat', 'sheep', 'other')),
      breed TEXT,
      aiDate TEXT,
      expectedCalvingDate TEXT,
      lastVaccinationName TEXT,
      lastVaccinationDate TEXT,
      nextVaccinationDate TEXT,
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_livestock_animals_workspace ON livestock_animals(workspaceId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS cold_storage_lots (
      id TEXT PRIMARY KEY,
      workspaceId TEXT NOT NULL DEFAULT 'default',
      godownName TEXT NOT NULL,
      cropName TEXT NOT NULL,
      lotNumber TEXT,
      totalBags INTEGER NOT NULL DEFAULT 0,
      remainingBags INTEGER NOT NULL DEFAULT 0,
      bagWeightKg REAL,
      entryDate TEXT NOT NULL,
      monthlyRentPerBag REAL NOT NULL DEFAULT 0,
      purchaseOrCostPerKg REAL,
      status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'partial', 'cleared')),
      note TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cold_storage_lots_workspace ON cold_storage_lots(workspaceId, entryDate DESC);
  `);
}

async function migrateToV19(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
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
    CREATE INDEX IF NOT EXISTS idx_safe_harvest_passports_workspace ON safe_harvest_passports(workspaceId, createdAt DESC);
  `);
}

async function migrateToV20(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS crate_custody (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      party_name TEXT NOT NULL,
      container_type TEXT NOT NULL DEFAULT 'crate' CHECK (container_type IN ('crate', 'gunny_bag', 'tray')),
      crop_note TEXT NOT NULL DEFAULT '',
      qty_out INTEGER NOT NULL DEFAULT 0,
      qty_returned INTEGER NOT NULL DEFAULT 0,
      deposit_per_unit REAL NOT NULL DEFAULT 200,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crate_custody_ws_party ON crate_custody(workspace_id, party_name, updated_at DESC);
  `);
}

async function migrateToV21(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS harvest_intents (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop TEXT NOT NULL,
      crates_qty INTEGER NOT NULL DEFAULT 0,
      target_date TEXT NOT NULL,
      target_market TEXT NOT NULL,
      village_area TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'self',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_intents_ws_date_crop ON harvest_intents(workspace_id, target_date, crop);
  `);
}

async function migrateToV22(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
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
    CREATE INDEX IF NOT EXISTS idx_milk_pours_ws_date ON milk_pours(workspace_id, pour_date DESC, created_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_cows_ws_name ON dairy_cows(workspace_id, name COLLATE NOCASE ASC);
  `);
}

async function migrateToV23(database: SQLite.SQLiteDatabase): Promise<void> {
  await addColumnIfMissing(database, 'dairy_cows', 'avg_daily_litres', 'avg_daily_litres REAL');
  await addColumnIfMissing(database, 'dairy_cows', 'calving_date', 'calving_date TEXT');

  await database.execAsync(`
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
    CREATE INDEX IF NOT EXISTS idx_dairy_weight_logs_ws_date ON dairy_weight_logs(workspace_id, measured_date DESC, created_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_dung_checks_ws_checked ON dairy_dung_checks(workspace_id, checked_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_dairy_chill_sessions_ws_created ON dairy_chill_sessions(workspace_id, created_at DESC);
  `);
}

async function migrateToV24(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS customer_milk_passbook (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      entry_date TEXT NOT NULL,
      morning_litres REAL NOT NULL DEFAULT 0,
      evening_litres REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 56,
      skipped INTEGER NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_milk_passbook_ws_date ON customer_milk_passbook(workspace_id, entry_date DESC);

    CREATE TABLE IF NOT EXISTS customer_kitchen_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      crop_name TEXT NOT NULL,
      qty_text TEXT NOT NULL DEFAULT '',
      bought_date TEXT NOT NULL,
      storage_mode TEXT NOT NULL DEFAULT 'room' CHECK (storage_mode IN ('room', 'fridge')),
      shelf_days INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'fresh' CHECK (status IN ('fresh', 'use_soon', 'used')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_kitchen_items_ws_date ON customer_kitchen_items(workspace_id, bought_date DESC, created_at DESC);
  `);
}

async function migrateToV25(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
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

async function migrateToV26(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS smart_alarms (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      workspace_id TEXT NOT NULL DEFAULT 'default',
      role_scope TEXT NOT NULL DEFAULT 'all',
      category TEXT NOT NULL DEFAULT 'custom',
      title TEXT NOT NULL,
      voice_message TEXT NOT NULL DEFAULT '',
      trigger_time_hhmm TEXT NOT NULL DEFAULT '08:00',
      trigger_date TEXT,
      repeat_daily INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      ringtone_id TEXT NOT NULL DEFAULT 'temple_bell',
      notification_id TEXT,
      linked_entity_type TEXT,
      linked_entity_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_smart_alarms_ws_role
      ON smart_alarms(workspace_id, role_scope, trigger_time_hhmm);
  `);
}

async function migrateToV27(database: SQLite.SQLiteDatabase): Promise<void> {
  const hasTable = await tableExists(database, 'smart_alarms');
  if (!hasTable) {
    await migrateToV26(database);
    return;
  }
  const hasRingtone = await columnExists(database, 'smart_alarms', 'ringtone_id');
  if (!hasRingtone) {
    await database.execAsync(
      `ALTER TABLE smart_alarms ADD COLUMN ringtone_id TEXT NOT NULL DEFAULT 'temple_bell'`
    );
  }
}

async function migrateToV28(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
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

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function openAndMigrateDatabase(dbName: string): Promise<SQLite.SQLiteDatabase> {
  const database = await SQLite.openDatabaseAsync(dbName);

  // WAL is great on native mobile SQLite, but web OPFS/Memory VFS does not need it
  // and attempting WAL mode on web VFS can fail on some desktop browsers.
  if (Platform.OS !== 'web') {
    try {
      await database.execAsync('PRAGMA journal_mode = WAL;');
    } catch (walErr) {
      console.warn('[DB Init] WAL pragma skipped:', walErr);
    }
  }

  const row = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;

  // Fast path: schema already at current version
  if (version >= SCHEMA_VERSION) {
    // On web, guard against stale/partially migrated browser caches by verifying key V9-V12 pieces idempotently
    if (Platform.OS === 'web') {
      const hasShopName = await columnExists(database, 'farm_profile', 'shopName');
      const hasBills = await tableExists(database, 'customer_bills');
      if (!hasShopName || !hasBills) {
        await migrateToV9(database);
        await migrateToV10(database);
        await migrateToV11(database);
      }
      const hasRateBook = await tableExists(database, 'rate_book_items');
      const hasPaymentMethod = await columnExists(database, 'customer_bills', 'paymentMethod');
      const hasPricingTier = await columnExists(database, 'customer_bills', 'pricingTier');
      if (!hasRateBook || !hasPaymentMethod || !hasPricingTier) {
        await migrateToV12(database);
      }
      const hasCustomerPhone = await columnExists(database, 'customer_bills', 'customerPhone');
      if (!hasCustomerPhone) {
        await migrateToV13(database);
      }
      const hasCostPrice = await columnExists(database, 'rate_book_items', 'costPrice');
      if (!hasCostPrice) {
        await migrateToV14(database);
      }
      const hasWallets = await tableExists(database, 'customer_wallets');
      const hasWalletTxns = await tableExists(database, 'wallet_transactions');
      const hasWalletUsed = await columnExists(database, 'customer_bills', 'walletUsed');
      if (!hasWallets || !hasWalletTxns || !hasWalletUsed) {
        await migrateToV15(database);
      }
      const hasCropBatches = await tableExists(database, 'crop_batches');
      const hasFarmWorkers = await tableExists(database, 'farm_workers');
      const hasSprayLogs = await tableExists(database, 'spray_logs');
      if (!hasCropBatches || !hasFarmWorkers || !hasSprayLogs) {
        await migrateToV16(database);
      }
      const hasMandiPattis = await tableExists(database, 'mandi_pattis');
      const hasHarvestPrebooks = await tableExists(database, 'harvest_prebooks');
      if (!hasMandiPattis || !hasHarvestPrebooks) {
        await migrateToV17(database);
      }
      const hasLivestock = await tableExists(database, 'livestock_animals');
      const hasColdStorage = await tableExists(database, 'cold_storage_lots');
      if (!hasLivestock || !hasColdStorage) {
        await migrateToV18(database);
      }
      const hasPassports = await tableExists(database, 'safe_harvest_passports');
      if (!hasPassports) {
        await migrateToV19(database);
      }
      const hasCrateCustody = await tableExists(database, 'crate_custody');
      if (!hasCrateCustody) {
        await migrateToV20(database);
      }
      const hasHarvestIntents = await tableExists(database, 'harvest_intents');
      if (!hasHarvestIntents) {
        await migrateToV21(database);
      }
      const hasMilkPours = await tableExists(database, 'milk_pours');
      const hasDairyCows = await tableExists(database, 'dairy_cows');
      if (!hasMilkPours || !hasDairyCows) {
        await migrateToV22(database);
      }
      const hasWeightLogs = await tableExists(database, 'dairy_weight_logs');
      const hasDungChecks = await tableExists(database, 'dairy_dung_checks');
      const hasChillSessions = await tableExists(database, 'dairy_chill_sessions');
      const hasAvgDailyLitres = await columnExists(database, 'dairy_cows', 'avg_daily_litres');
      const hasCalvingDate = await columnExists(database, 'dairy_cows', 'calving_date');
      if (
        !hasWeightLogs ||
        !hasDungChecks ||
        !hasChillSessions ||
        !hasAvgDailyLitres ||
        !hasCalvingDate
      ) {
        await migrateToV23(database);
      }
      const hasCustomerMilk = await tableExists(database, 'customer_milk_passbook');
      const hasCustomerKitchen = await tableExists(database, 'customer_kitchen_items');
      if (!hasCustomerMilk || !hasCustomerKitchen) {
        await migrateToV24(database);
      }
      const hasWholesaleSuppliers = await tableExists(database, 'wholesale_suppliers');
      const hasWholesalePos = await tableExists(database, 'wholesale_purchase_orders');
      const hasTradeRelayOrders = await tableExists(database, 'trade_relay_orders');
      if (!hasWholesaleSuppliers || !hasWholesalePos || !hasTradeRelayOrders) {
        await migrateToV25(database);
      }
      const hasSmartAlarms = await tableExists(database, 'smart_alarms');
      if (!hasSmartAlarms) {
        await migrateToV26(database);
      } else {
        const hasAlarmRingtone = await columnExists(database, 'smart_alarms', 'ringtone_id');
        if (!hasAlarmRingtone) {
          await migrateToV27(database);
        }
      }
      const hasBreakEvenTargets = await tableExists(database, 'farm_break_even_targets');
      const hasFarmMuster = await tableExists(database, 'farm_muster_entries');
      const hasBorewellLogs = await tableExists(database, 'borewell_pump_logs');
      if (!hasBreakEvenTargets || !hasFarmMuster || !hasBorewellLogs) {
        await migrateToV28(database);
      }
    }
    return database;
  }

  // Fast path: brand-new fresh install creates all tables in one batched SQL exec
  if (version === 0) {
    const existingLegacy = await database.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'diary_entries'"
    );
    if (!existingLegacy) {
      await createFreshV8Schema(database);
      return database;
    }
  }

  // Incremental migration path for pre-existing installations
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS diary_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      note TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
  `);

  if (version < 1) {
    version = 1;
  }
  if (version < 2) {
    await migrateToV2(database);
    version = 2;
  }
  if (version < 3) {
    await migrateToV3(database);
    version = 3;
  }
  if (version < 4) {
    await migrateToV4(database);
    version = 4;
  }
  if (version < 5) {
    await migrateToV5(database);
    version = 5;
  }
  if (version < 6) {
    await migrateToV6(database);
    version = 6;
  }
  if (version < 7) {
    await migrateToV7(database);
    version = 7;
  }
  if (version < 8) {
    await migrateToV8(database);
    version = 8;
  }
  if (version < 9) {
    await migrateToV9(database);
    version = 9;
  }
  if (version < 10) {
    await migrateToV10(database);
    version = 10;
  }
  if (version < 11) {
    await migrateToV11(database);
    version = 11;
  }
  if (version < 12) {
    await migrateToV12(database);
    version = 12;
  }
  if (version < 13) {
    await migrateToV13(database);
    version = 13;
  }
  if (version < 14) {
    await migrateToV14(database);
    version = 14;
  }
  if (version < 15) {
    await migrateToV15(database);
    version = 15;
  }
  if (version < 16) {
    await migrateToV16(database);
    version = 16;
  }
  if (version < 17) {
    await migrateToV17(database);
    version = 17;
  }
  if (version < 18) {
    await migrateToV18(database);
    version = 18;
  }
  if (version < 19) {
    await migrateToV19(database);
    version = 19;
  }
  if (version < 20) {
    await migrateToV20(database);
    version = 20;
  }
  if (version < 21) {
    await migrateToV21(database);
    version = 21;
  }
  if (version < 22) {
    await migrateToV22(database);
    version = 22;
  }
  if (version < 23) {
    await migrateToV23(database);
    version = 23;
  }
  if (version < 24) {
    await migrateToV24(database);
    version = 24;
  }
  if (version < 25) {
    await migrateToV25(database);
    version = 25;
  }
  if (version < 26) {
    await migrateToV26(database);
  }
  if (version < 27) {
    await migrateToV27(database);
  }
  if (version < 28) {
    await migrateToV28(database);
  }

  await database.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);

  return database;
}

const DB_NAME = 'bhoomishakti-diary.db';

async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (Platform.OS !== 'web') {
    try {
      return await openAndMigrateDatabase(DB_NAME);
    } catch (err) {
      console.error('[DB Init]', err);
      throw err;
    }
  }

  // Desktop / mobile web resilient initialization with automatic recovery
  try {
    return await openAndMigrateDatabase(DB_NAME);
  } catch (err) {
    console.error('[DB Init]', err);
  }

  // Retry once after a short delay in case another closing tab/popup held the OPFS handle
  try {
    await sleep(300);
    return await openAndMigrateDatabase(DB_NAME);
  } catch (retryErr) {
    console.error('[DB Init] Web retry failed:', retryErr);
  }

  // Recover from a stale or corrupted browser OPFS database file
  try {
    await SQLite.deleteDatabaseAsync(DB_NAME).catch(() => {});
    return await openAndMigrateDatabase(DB_NAME);
  } catch (resetErr) {
    console.error('[DB Init] Web clean reset failed, falling back to in-memory DB:', resetErr);
  }

  // Final web fallback: in-memory SQLite database so the app remains usable in restricted/multi-tab sessions
  try {
    return await openAndMigrateDatabase(':memory:');
  } catch (memErr) {
    console.error('[DB Init] Web in-memory fallback failed:', memErr);
    throw memErr;
  }
}

export function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = initDatabase().catch((err) => {
      databasePromise = null;
      throw err;
    });
  }
  return databasePromise;
}
