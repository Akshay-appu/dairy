import * as SQLite from 'expo-sqlite';
import {
  DEFAULT_ALARM_RINGTONE_ID,
  normalizeAlarmRingtoneId,
  type AlarmRingtoneId,
} from '../services/alarmRingtoneService';
import { uuidv4 } from '../utils/uuid';
import { notifyDataChanged } from './dataChangeBus';

export type SmartAlarmRoleScope =
  | 'farmer'
  | 'retailer'
  | 'wholesaler'
  | 'marketer'
  | 'customer'
  | 'all';

export type SmartAlarmCategory =
  | 'galla_close'
  | 'khata_followup'
  | 'po_gatecheck'
  | 'order_dispatch'
  | 'restock'
  | 'spoilage_clearance'
  | 'milk_pour'
  | 'cow_care'
  | 'phi_harvest'
  | 'mandi_auction'
  | 'crate_return'
  | 'kitchen_cook'
  | 'milkman_log'
  | 'custom';

export interface SmartAlarmRecord {
  id: string;
  ownerId: string | null;
  workspaceId: string;
  roleScope: SmartAlarmRoleScope;
  category: SmartAlarmCategory;
  title: string;
  voiceMessage: string;
  triggerTimeHhmm: string;
  triggerDate: string | null;
  repeatDaily: boolean;
  enabled: boolean;
  ringtoneId: AlarmRingtoneId;
  notificationId: string | null;
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdAt: string;
  updatedAt: string;
}

const VALID_ROLES: Set<string> = new Set([
  'farmer',
  'retailer',
  'wholesaler',
  'marketer',
  'customer',
  'all',
]);

const VALID_CATEGORIES: Set<string> = new Set([
  'galla_close',
  'khata_followup',
  'po_gatecheck',
  'order_dispatch',
  'restock',
  'spoilage_clearance',
  'milk_pour',
  'cow_care',
  'phi_harvest',
  'mandi_auction',
  'crate_return',
  'kitchen_cook',
  'milkman_log',
  'custom',
]);

export function normalizeSmartAlarmRole(raw: unknown): SmartAlarmRoleScope {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'retail') return 'retailer';
  if (s === 'market') return 'marketer';
  return VALID_ROLES.has(s) ? (s as SmartAlarmRoleScope) : 'all';
}

export function normalizeSmartAlarmCategory(raw: unknown): SmartAlarmCategory {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_CATEGORIES.has(s) ? (s as SmartAlarmCategory) : 'custom';
}

export function normalizeHhmm(raw: unknown): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw ?? '').trim());
  if (!m) return '08:00';
  const hh = Math.max(0, Math.min(23, Number(m[1])));
  const mm = Math.max(0, Math.min(59, Number(m[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export async function ensureSmartAlarmsTable(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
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
  // Idempotent guard if table was created prior to V27 (ringtone_id column)
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(smart_alarms)`).catch(() => []);
  if (cols.length > 0 && !cols.some((c) => c.name === 'ringtone_id')) {
    await db
      .execAsync(
        `ALTER TABLE smart_alarms ADD COLUMN ringtone_id TEXT NOT NULL DEFAULT 'temple_bell'`
      )
      .catch(() => {});
  }
}

interface SmartAlarmRow {
  id: string;
  owner_id: string | null;
  workspace_id: string;
  role_scope: string;
  category: string;
  title: string;
  voice_message: string;
  trigger_time_hhmm: string;
  trigger_date: string | null;
  repeat_daily: number;
  enabled: number;
  ringtone_id?: string | null;
  notification_id: string | null;
  linked_entity_type: string | null;
  linked_entity_id: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateAlarm(row: SmartAlarmRow): SmartAlarmRecord {
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    workspaceId: row.workspace_id || 'default',
    roleScope: normalizeSmartAlarmRole(row.role_scope),
    category: normalizeSmartAlarmCategory(row.category),
    title: String(row.title ?? '').trim(),
    voiceMessage: String(row.voice_message ?? '').trim(),
    triggerTimeHhmm: normalizeHhmm(row.trigger_time_hhmm),
    triggerDate: row.trigger_date ? String(row.trigger_date).trim() || null : null,
    repeatDaily: Boolean(row.repeat_daily),
    enabled: Boolean(row.enabled),
    ringtoneId: normalizeAlarmRingtoneId(row.ringtone_id ?? DEFAULT_ALARM_RINGTONE_ID),
    notificationId: row.notification_id ? String(row.notification_id).trim() || null : null,
    linkedEntityType: row.linked_entity_type ? String(row.linked_entity_type).trim() || null : null,
    linkedEntityId: row.linked_entity_id ? String(row.linked_entity_id).trim() || null : null,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

export async function listSmartAlarms(
  db: SQLite.SQLiteDatabase,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord[]> {
  await ensureSmartAlarmsTable(db);
  const rows = await db.getAllAsync<SmartAlarmRow>(
    `SELECT * FROM smart_alarms
     WHERE workspace_id = ?
     ORDER BY trigger_time_hhmm ASC, created_at DESC`,
    workspaceId
  );
  return rows.map(hydrateAlarm);
}

export async function listAlarmsByRole(
  db: SQLite.SQLiteDatabase,
  roleScope: SmartAlarmRoleScope,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord[]> {
  const all = await listSmartAlarms(db, workspaceId);
  if (roleScope === 'all') return all;
  return all.filter((a) => a.roleScope === roleScope || a.roleScope === 'all');
}

export async function saveSmartAlarm(
  db: SQLite.SQLiteDatabase,
  input: {
    id?: string;
    roleScope: SmartAlarmRoleScope;
    category: SmartAlarmCategory;
    title: string;
    voiceMessage?: string;
    triggerTimeHhmm: string;
    triggerDate?: string | null;
    repeatDaily?: boolean;
    enabled?: boolean;
    ringtoneId?: AlarmRingtoneId;
    notificationId?: string | null;
    linkedEntityType?: string | null;
    linkedEntityId?: string | null;
  },
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord> {
  await ensureSmartAlarmsTable(db);
  const title = input.title.trim();
  if (!title) {
    throw new Error('Alarm title is required.');
  }
  const id = input.id?.trim() || uuidv4();
  const now = new Date().toISOString();
  const existing = await db.getFirstAsync<{ created_at: string }>(
    `SELECT created_at FROM smart_alarms WHERE id = ? AND workspace_id = ?`,
    id,
    workspaceId
  );
  const createdAt = existing?.created_at || now;
  const roleScope = normalizeSmartAlarmRole(input.roleScope);
  const category = normalizeSmartAlarmCategory(input.category);
  const voiceMessage = (input.voiceMessage ?? title).trim() || title;
  const triggerTimeHhmm = normalizeHhmm(input.triggerTimeHhmm);
  const triggerDate = input.triggerDate?.trim() || null;
  const repeatDaily = input.repeatDaily ?? !triggerDate;
  const enabled = input.enabled ?? true;
  const ringtoneId = normalizeAlarmRingtoneId(input.ringtoneId ?? DEFAULT_ALARM_RINGTONE_ID);
  const notificationId = input.notificationId?.trim() || null;
  const linkedEntityType = input.linkedEntityType?.trim() || null;
  const linkedEntityId = input.linkedEntityId?.trim() || null;

  await db.runAsync(
    `INSERT OR REPLACE INTO smart_alarms (
       id, owner_id, workspace_id, role_scope, category, title, voice_message,
       trigger_time_hhmm, trigger_date, repeat_daily, enabled, ringtone_id, notification_id,
       linked_entity_type, linked_entity_id, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    workspaceId,
    roleScope,
    category,
    title,
    voiceMessage,
    triggerTimeHhmm,
    triggerDate,
    repeatDaily ? 1 : 0,
    enabled ? 1 : 0,
    ringtoneId,
    notificationId,
    linkedEntityType,
    linkedEntityId,
    createdAt,
    now
  );

  notifyDataChanged('alarms');
  return {
    id,
    ownerId,
    workspaceId,
    roleScope,
    category,
    title,
    voiceMessage,
    triggerTimeHhmm,
    triggerDate,
    repeatDaily,
    enabled,
    ringtoneId,
    notificationId,
    linkedEntityType,
    linkedEntityId,
    createdAt,
    updatedAt: now,
  };
}

export async function toggleSmartAlarm(
  db: SQLite.SQLiteDatabase,
  alarmId: string,
  enabled: boolean,
  notificationId: string | null,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord | null> {
  await ensureSmartAlarmsTable(db);
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE smart_alarms
     SET enabled = ?, notification_id = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    enabled ? 1 : 0,
    notificationId,
    now,
    alarmId,
    workspaceId
  );
  notifyDataChanged('alarms');
  const row = await db.getFirstAsync<SmartAlarmRow>(
    `SELECT * FROM smart_alarms WHERE id = ? AND workspace_id = ?`,
    alarmId,
    workspaceId
  );
  return row ? hydrateAlarm(row) : null;
}

export async function updateSmartAlarmRingtone(
  db: SQLite.SQLiteDatabase,
  alarmId: string,
  ringtoneId: AlarmRingtoneId,
  notificationId: string | null,
  workspaceId: string = 'default'
): Promise<SmartAlarmRecord | null> {
  await ensureSmartAlarmsTable(db);
  const safeTone = normalizeAlarmRingtoneId(ringtoneId);
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE smart_alarms
     SET ringtone_id = ?, notification_id = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    safeTone,
    notificationId,
    now,
    alarmId,
    workspaceId
  );
  notifyDataChanged('alarms');
  const row = await db.getFirstAsync<SmartAlarmRow>(
    `SELECT * FROM smart_alarms WHERE id = ? AND workspace_id = ?`,
    alarmId,
    workspaceId
  );
  return row ? hydrateAlarm(row) : null;
}

export async function deleteSmartAlarm(
  db: SQLite.SQLiteDatabase,
  alarmId: string,
  workspaceId: string = 'default'
): Promise<void> {
  await ensureSmartAlarmsTable(db);
  await db.runAsync(
    `DELETE FROM smart_alarms WHERE id = ? AND workspace_id = ?`,
    alarmId,
    workspaceId
  );
  notifyDataChanged('alarms');
}
