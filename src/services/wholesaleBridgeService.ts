import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { get as rtdbGet, ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { doc as fsDoc, getDoc as fsGetDoc, setDoc as fsSetDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { cleanIndianPhone, savePurchaseOrder } from '../db/wholesaleOrdersRepo';
import { db as firestoreDb, isFirebaseConfigured, rtdb } from '../firebase/config';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import type { VaaniLang } from '../vaani/types';
import { getWholesaleBridgeStrings, type WholesaleRateUnitKey } from '../vaani/wholesaleBridgeI18n';

export type WholesaleRateUnit = WholesaleRateUnitKey;

export const WHOLESALE_RATE_UNITS: readonly WholesaleRateUnit[] = [
  'kg',
  'crate',
  'bag',
  'quintal',
  'L',
  'pcs',
] as const;

export interface WholesaleRateItem {
  id: string;
  name: string;
  unit: WholesaleRateUnit;
  todayWholesalePrice: number;
  previousWholesalePrice: number | null;
  updatedAtIso: string;
  wholesalerShopName: string;
  wholesalerCode: string;
  lastPriceDateYmd: string;
}

export interface VerifiedRetailerEntry {
  id: string;
  retailerName: string;
  shopName: string;
  phone: string;
  accessPin: string;
  pinHash: string;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  revokedAtIso: string | null;
  accountEmail: string | null;
  accountUid: string | null;
}

export interface WholesalerBridgeSheet {
  wholesalerCode: string;
  wholesalerShopName: string;
  wholesalerPhone: string;
  ownerUid: string | null;
  workspaceId: string;
  items: WholesaleRateItem[];
  updatedAtIso: string;
}

export interface WholesalerBridgeBundle {
  sheet: WholesalerBridgeSheet;
  allowlist: VerifiedRetailerEntry[];
  syncSource: 'cloud' | 'local';
  lastSyncedAtIso: string | null;
}

export interface RetailerBridgeSession {
  token: string;
  wholesalerCode: string;
  wholesalerShopName: string;
  wholesalerPhone: string;
  retailerId: string;
  retailerName: string;
  retailerShopName: string;
  retailerPhone: string;
  authMethod: 'pin' | 'account';
  authenticatedAtIso: string;
  expiresAtIso: string;
}

export interface WholesaleMorningOrderItem {
  itemId: string;
  name: string;
  unit: WholesaleRateUnit;
  qty: number;
  wholesalePrice: number;
}

export interface WholesaleMorningOrderDraft {
  id: string;
  wholesalerCode: string;
  wholesalerShopName: string;
  wholesalerPhone: string;
  retailerName: string;
  retailerShopName: string;
  retailerPhone: string;
  items: WholesaleMorningOrderItem[];
  estimatedTotal: number;
  createdAtIso: string;
}

export type RateDeltaDirection = 'up' | 'down' | 'same' | 'new';

export interface RateDeltaInfo {
  direction: RateDeltaDirection;
  diff: number;
  badgeText: string;
}

export type RetailerUnlockErrorCode =
  | 'invalid_fields'
  | 'not_found'
  | 'invalid_pin'
  | 'revoked'
  | 'account_mismatch';

export type RetailerUnlockResult =
  | {
      ok: true;
      session: RetailerBridgeSession;
      sheet: WholesalerBridgeSheet;
      syncSource: 'cloud' | 'local';
    }
  | {
      ok: false;
      errorCode: RetailerUnlockErrorCode;
    };

// Cloud-safe public allowlist record (never stores plaintext PINs in shared cloud paths)
interface CloudAllowlistRecord {
  id: string;
  retailerName: string;
  shopName: string;
  phone: string;
  pinHash: string;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  revokedAtIso: string | null;
  accountEmail: string | null;
  accountUid: string | null;
}

interface CloudBridgePayload {
  sheet: WholesalerBridgeSheet;
  allowlist: CloudAllowlistRecord[];
  updatedAtIso: string;
}

interface LocalDirectoryRecord {
  sheet: WholesalerBridgeSheet;
  allowlist: VerifiedRetailerEntry[];
  updatedAtIso: string;
}

const SHEET_STORAGE_PREFIX = '@bs_wholesale_bridge_bundle_v1:';
const DIRECTORY_STORAGE_KEY = '@bs_wholesale_bridge_directory_v1';
const SESSION_STORAGE_KEY = 'bs_wholesale_bridge_session_v1';
const DRAFTS_STORAGE_PREFIX = '@bs_wholesale_bridge_drafts_v1:';
const CLOUD_TIMEOUT_MS = 4000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const PIN_HASH_PEPPER = 'BhoomiShakti::WholesaleBridge::v1';

// In-memory cache of the active unlocked retailer session token (cleared immediately on Lock)
let memoryRetailerSession: RetailerBridgeSession | null = null;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safePositivePrice(raw: unknown): number {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? round2(num) : 0;
}

export function normalizeWholesaleRateUnit(raw: unknown): WholesaleRateUnit {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (s === 'crate' || s === 'crates' || s === 'crt' || s === 'ಕ್ರೇಟ್' || s === 'క్రేట్' || s === 'கிரேட்' || s === 'ക്രേറ്റ്' || s === 'क्रेट') {
    return 'crate';
  }
  if (s === 'bag' || s === 'bags' || s === 'sack' || s === 'sacks' || s === 'bori' || s === 'ಚೀಲ' || s === 'బస్తా' || s === 'மூட்டை' || s === 'ചാക്ക്' || s === 'बोरी') {
    return 'bag';
  }
  if (s === 'quintal' || s === 'quintals' || s === 'qtl' || s === 'q' || s === 'ಕ್ವಿಂಟಾಲ್' || s === 'క్వింటాల్' || s === 'குவிண்டால்' || s === 'ക്വിന്റൽ' || s === 'क्विंटल') {
    return 'quintal';
  }
  if (s === 'l' || s === 'ltr' || s === 'liter' || s === 'litre' || s === 'litres' || s === 'liters' || s === 'ಲೀಟರ್' || s === 'లీటర్' || s === 'லிட்டர்' || s === 'ലിറ്റർ' || s === 'लीटर') {
    return 'L';
  }
  if (s === 'pcs' || s === 'pc' || s === 'piece' || s === 'pieces' || s === 'nos' || s === 'ನಗ' || s === 'నగ' || s === 'எண்' || s === 'എണ്ണം' || s === 'पीस') {
    return 'pcs';
  }
  return 'kg';
}

export function normalizeWholesalerCode(raw: string | null | undefined): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function generateFourDigitPin(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

export function generateWholesalerCode(shopName?: string | null): string {
  const letters = String(shopName ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
  const prefix = letters.length >= 2 ? letters : 'BSW';
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${digits}`;
}

function deterministicHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  for (let round = 0; round < 24; round += 1) {
    h1 = Math.imul(h1 ^ (h1 >>> 16), 0x7feb352d) >>> 0;
    h2 = Math.imul(h2 ^ (h2 >>> 15), 0x846ca68b) >>> 0;
    const mix = (h1 ^ h2 ^ (round * 0x27d4eb2d)) >>> 0;
    h1 = ((h1 << 7) | (h1 >>> 25)) ^ mix;
    h2 = ((h2 << 11) | (h2 >>> 21)) ^ h1;
  }
  return `wb1_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function hashRetailerAccessPin(
  wholesalerCode: string,
  retailerPhone: string,
  pin: string
): string {
  const code = normalizeWholesalerCode(wholesalerCode);
  const phone = cleanIndianPhone(retailerPhone);
  const cleanPin = pin.trim();
  return deterministicHashHex(`${PIN_HASH_PEPPER}:${code}:${phone}:${cleanPin}`);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number = CLOUD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('cloud_timeout'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function readSessionSecret(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      const available = await SecureStore.isAvailableAsync();
      if (available) {
        const val = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
        if (val) return val;
      }
    } catch {
      // fall back to AsyncStorage
    }
  }
  return AsyncStorage.getItem(SESSION_STORAGE_KEY);
}

async function writeSessionSecret(value: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      const available = await SecureStore.isAvailableAsync();
      if (available) {
        await SecureStore.setItemAsync(SESSION_STORAGE_KEY, value);
        await AsyncStorage.removeItem(SESSION_STORAGE_KEY).catch(() => {});
        return;
      }
    } catch {
      // fall back to AsyncStorage
    }
  }
  await AsyncStorage.setItem(SESSION_STORAGE_KEY, value);
}

async function deleteSessionSecret(): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      const available = await SecureStore.isAvailableAsync();
      if (available) {
        await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }
  await AsyncStorage.removeItem(SESSION_STORAGE_KEY).catch(() => {});
}

// ============================================================================
// LOCAL DIRECTORY & OPTIONAL FIREBASE RTDB / FIRESTORE SYNC
// ============================================================================

async function readLocalDirectory(): Promise<Record<string, LocalDirectoryRecord>> {
  try {
    const raw = await AsyncStorage.getItem(DIRECTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalDirectoryRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeLocalDirectoryRecord(
  sheet: WholesalerBridgeSheet,
  allowlist: VerifiedRetailerEntry[]
): Promise<void> {
  const code = normalizeWholesalerCode(sheet.wholesalerCode);
  if (!code) return;
  const dir = await readLocalDirectory();
  dir[code] = {
    sheet,
    allowlist,
    updatedAtIso: new Date().toISOString(),
  };
  await AsyncStorage.setItem(DIRECTORY_STORAGE_KEY, JSON.stringify(dir));
}

function toCloudPayload(
  sheet: WholesalerBridgeSheet,
  allowlist: VerifiedRetailerEntry[]
): CloudBridgePayload {
  const cloudAllowlist: CloudAllowlistRecord[] = allowlist.map((entry) => ({
    id: entry.id,
    retailerName: entry.retailerName,
    shopName: entry.shopName,
    phone: entry.phone,
    pinHash: entry.pinHash || hashRetailerAccessPin(sheet.wholesalerCode, entry.phone, entry.accessPin),
    active: Boolean(entry.active),
    createdAtIso: entry.createdAtIso,
    updatedAtIso: entry.updatedAtIso,
    revokedAtIso: entry.revokedAtIso ?? null,
    accountEmail: entry.accountEmail ? entry.accountEmail.trim().toLowerCase() : null,
    accountUid: entry.accountUid ?? null,
  }));
  return {
    sheet,
    allowlist: cloudAllowlist,
    updatedAtIso: sheet.updatedAtIso || new Date().toISOString(),
  };
}

async function pushBridgeToCloudBestEffort(
  sheet: WholesalerBridgeSheet,
  allowlist: VerifiedRetailerEntry[]
): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const code = normalizeWholesalerCode(sheet.wholesalerCode);
  if (!code) return false;
  const payload = toCloudPayload(sheet, allowlist);

  // Try Firebase Realtime Database first
  if (rtdb) {
    try {
      await withTimeout(rtdbSet(rtdbRef(rtdb, `wholesaleBridge/${code}`), payload));
      return true;
    } catch {
      // Fall through to Firestore or offline local fallback
    }
  }

  // Optional Firestore fallback
  if (firestoreDb) {
    try {
      await withTimeout(fsSetDoc(fsDoc(firestoreDb, 'wholesaleBridge', code), payload, { merge: true }));
      return true;
    } catch {
      // Offline or rules-protected: local persistence remains authoritative
    }
  }

  return false;
}

async function pullBridgeFromCloudBestEffort(
  wholesalerCode: string
): Promise<CloudBridgePayload | null> {
  if (!isFirebaseConfigured) return null;
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return null;

  if (rtdb) {
    try {
      const snap = await withTimeout(rtdbGet(rtdbRef(rtdb, `wholesaleBridge/${code}`)));
      if (snap.exists()) {
        const val = snap.val() as CloudBridgePayload;
        if (val && val.sheet && val.sheet.wholesalerCode) {
          return {
            sheet: sanitizeSheet(val.sheet),
            allowlist: Array.isArray(val.allowlist) ? val.allowlist : [],
            updatedAtIso: val.updatedAtIso || val.sheet.updatedAtIso || new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fall through to Firestore
    }
  }

  if (firestoreDb) {
    try {
      const snap = await withTimeout(fsGetDoc(fsDoc(firestoreDb, 'wholesaleBridge', code)));
      if (snap.exists()) {
        const val = snap.data() as CloudBridgePayload;
        if (val && val.sheet && val.sheet.wholesalerCode) {
          return {
            sheet: sanitizeSheet(val.sheet),
            allowlist: Array.isArray(val.allowlist) ? val.allowlist : [],
            updatedAtIso: val.updatedAtIso || val.sheet.updatedAtIso || new Date().toISOString(),
          };
        }
      }
    } catch {
      // Graceful offline fallback
    }
  }

  return null;
}

function sanitizeRateItem(
  raw: Partial<WholesaleRateItem>,
  fallbackShopName: string,
  fallbackCode: string
): WholesaleRateItem | null {
  const name = String(raw.name ?? '').trim();
  const price = safePositivePrice(raw.todayWholesalePrice);
  if (!name || price <= 0) return null;
  const prevRaw = raw.previousWholesalePrice;
  const previousWholesalePrice =
    prevRaw !== null && prevRaw !== undefined && Number.isFinite(Number(prevRaw)) && Number(prevRaw) > 0
      ? round2(Number(prevRaw))
      : null;
  return {
    id: String(raw.id ?? '').trim() || uuidv4(),
    name,
    unit: normalizeWholesaleRateUnit(raw.unit),
    todayWholesalePrice: price,
    previousWholesalePrice,
    updatedAtIso: String(raw.updatedAtIso ?? '').trim() || new Date().toISOString(),
    wholesalerShopName: String(raw.wholesalerShopName ?? '').trim() || fallbackShopName,
    wholesalerCode: normalizeWholesalerCode(raw.wholesalerCode) || fallbackCode,
    lastPriceDateYmd: String(raw.lastPriceDateYmd ?? '').trim() || todayDateString(),
  };
}

function sanitizeSheet(raw: Partial<WholesalerBridgeSheet>): WholesalerBridgeSheet {
  const code = normalizeWholesalerCode(raw.wholesalerCode) || generateWholesalerCode(raw.wholesalerShopName);
  const shopName = String(raw.wholesalerShopName ?? '').trim() || 'Wholesale Mandi';
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: WholesaleRateItem[] = [];
  for (const item of rawItems) {
    const clean = sanitizeRateItem(item, shopName, code);
    if (clean) items.push(clean);
  }
  return {
    wholesalerCode: code,
    wholesalerShopName: shopName,
    wholesalerPhone: cleanIndianPhone(raw.wholesalerPhone),
    ownerUid: raw.ownerUid ?? null,
    workspaceId: String(raw.workspaceId ?? '').trim() || 'default',
    items,
    updatedAtIso: String(raw.updatedAtIso ?? '').trim() || new Date().toISOString(),
  };
}

function sanitizeAllowlist(
  rawList: unknown,
  wholesalerCode: string
): VerifiedRetailerEntry[] {
  if (!Array.isArray(rawList)) return [];
  const out: VerifiedRetailerEntry[] = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Partial<VerifiedRetailerEntry>;
    const retailerName = String(obj.retailerName ?? '').trim();
    const shopName = String(obj.shopName ?? '').trim();
    const phone = cleanIndianPhone(obj.phone);
    if (!retailerName || phone.length < 10) continue;
    const accessPin = isValidFourDigitPin(String(obj.accessPin ?? ''))
      ? String(obj.accessPin).trim()
      : '';
    const pinHash =
      String(obj.pinHash ?? '').trim() ||
      (accessPin ? hashRetailerAccessPin(wholesalerCode, phone, accessPin) : '');
    if (!pinHash) continue;
    out.push({
      id: String(obj.id ?? '').trim() || uuidv4(),
      retailerName,
      shopName: shopName || retailerName,
      phone,
      accessPin,
      pinHash,
      active: obj.active !== false,
      createdAtIso: String(obj.createdAtIso ?? '').trim() || new Date().toISOString(),
      updatedAtIso: String(obj.updatedAtIso ?? '').trim() || new Date().toISOString(),
      revokedAtIso: obj.revokedAtIso ?? null,
      accountEmail: obj.accountEmail ? String(obj.accountEmail).trim().toLowerCase() || null : null,
      accountUid: obj.accountUid ? String(obj.accountUid).trim() || null : null,
    });
  }
  return out;
}

// ============================================================================
// WHOLESALER PUBLISHER OPERATIONS
// ============================================================================

export async function loadWholesalerBridgeBundle(params: {
  workspaceId: string;
  shopName: string;
  shopPhone?: string | null;
  ownerUid?: string | null;
}): Promise<WholesalerBridgeBundle> {
  const wsId = params.workspaceId || 'default';
  const storageKey = `${SHEET_STORAGE_PREFIX}${wsId}`;
  const fallbackShop = params.shopName.trim() || 'Wholesale Mandi';
  const fallbackPhone = cleanIndianPhone(params.shopPhone);

  let bundle: WholesalerBridgeBundle | null = null;
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WholesalerBridgeBundle>;
      if (parsed && parsed.sheet) {
        const sheet = sanitizeSheet({
          ...parsed.sheet,
          workspaceId: wsId,
          wholesalerShopName: parsed.sheet.wholesalerShopName || fallbackShop,
          wholesalerPhone: parsed.sheet.wholesalerPhone || fallbackPhone,
          ownerUid: parsed.sheet.ownerUid ?? params.ownerUid ?? null,
        });
        const allowlist = sanitizeAllowlist(parsed.allowlist, sheet.wholesalerCode);
        bundle = {
          sheet,
          allowlist,
          syncSource: parsed.syncSource === 'cloud' ? 'cloud' : 'local',
          lastSyncedAtIso: parsed.lastSyncedAtIso ?? null,
        };
      }
    }
  } catch {
    bundle = null;
  }

  if (!bundle) {
    const code = generateWholesalerCode(fallbackShop);
    const now = new Date().toISOString();
    bundle = {
      sheet: {
        wholesalerCode: code,
        wholesalerShopName: fallbackShop,
        wholesalerPhone: fallbackPhone,
        ownerUid: params.ownerUid ?? null,
        workspaceId: wsId,
        items: [],
        updatedAtIso: now,
      },
      allowlist: [],
      syncSource: 'local',
      lastSyncedAtIso: null,
    };
    await persistWholesalerBundle(bundle, false);
  } else {
    // Ensure directory stays synced for same-device / offline verification
    await writeLocalDirectoryRecord(bundle.sheet, bundle.allowlist).catch(() => {});
  }

  return bundle;
}

async function persistWholesalerBundle(
  bundle: WholesalerBridgeBundle,
  tryCloudSync: boolean = true
): Promise<WholesalerBridgeBundle> {
  const wsId = bundle.sheet.workspaceId || 'default';
  const storageKey = `${SHEET_STORAGE_PREFIX}${wsId}`;
  let syncSource: 'cloud' | 'local' = 'local';
  let lastSyncedAtIso = bundle.lastSyncedAtIso;

  if (tryCloudSync) {
    const cloudOk = await pushBridgeToCloudBestEffort(bundle.sheet, bundle.allowlist);
    if (cloudOk) {
      syncSource = 'cloud';
      lastSyncedAtIso = new Date().toISOString();
    }
  }

  const nextBundle: WholesalerBridgeBundle = {
    ...bundle,
    syncSource,
    lastSyncedAtIso,
  };

  await AsyncStorage.setItem(storageKey, JSON.stringify(nextBundle));
  await writeLocalDirectoryRecord(nextBundle.sheet, nextBundle.allowlist);
  return nextBundle;
}

export async function syncWholesalerBundleNow(
  bundle: WholesalerBridgeBundle
): Promise<WholesalerBridgeBundle> {
  return persistWholesalerBundle(bundle, true);
}

export async function updateWholesalerMeta(
  bundle: WholesalerBridgeBundle,
  meta: { wholesalerShopName?: string; wholesalerPhone?: string }
): Promise<WholesalerBridgeBundle> {
  const now = new Date().toISOString();
  const nextShopName = meta.wholesalerShopName?.trim() || bundle.sheet.wholesalerShopName;
  const nextPhone =
    meta.wholesalerPhone !== undefined
      ? cleanIndianPhone(meta.wholesalerPhone)
      : bundle.sheet.wholesalerPhone;

  const updatedItems = bundle.sheet.items.map((it) => ({
    ...it,
    wholesalerShopName: nextShopName,
  }));

  const next: WholesalerBridgeBundle = {
    ...bundle,
    sheet: {
      ...bundle.sheet,
      wholesalerShopName: nextShopName,
      wholesalerPhone: nextPhone,
      items: updatedItems,
      updatedAtIso: now,
    },
  };
  return persistWholesalerBundle(next, true);
}

export async function upsertWholesalerRateItem(
  bundle: WholesalerBridgeBundle,
  input: {
    id?: string;
    name: string;
    unit: WholesaleRateUnit;
    todayWholesalePrice: number;
  }
): Promise<WholesalerBridgeBundle> {
  const cleanName = input.name.trim();
  const price = safePositivePrice(input.todayWholesalePrice);
  if (!cleanName || price <= 0) {
    throw new Error('Invalid item name or wholesale price.');
  }
  const now = new Date().toISOString();
  const todayYmd = todayDateString();
  const normalizedUnit = normalizeWholesaleRateUnit(input.unit);
  const nameKey = cleanName.toLowerCase();

  const existingIdx = bundle.sheet.items.findIndex((it) =>
    input.id ? it.id === input.id : it.name.trim().toLowerCase() === nameKey
  );

  const nextItems = [...bundle.sheet.items];
  if (existingIdx >= 0) {
    const existing = nextItems[existingIdx];
    let nextPrev = existing.previousWholesalePrice;
    if (existing.lastPriceDateYmd !== todayYmd) {
      // New calendar day: yesterday's published price automatically rolls over to previousWholesalePrice
      nextPrev = existing.todayWholesalePrice;
    } else if (existing.todayWholesalePrice !== price && existing.previousWholesalePrice == null) {
      // Same day change on a newly created item: capture prior price so delta badge reflects change
      nextPrev = existing.todayWholesalePrice;
    }
    nextItems[existingIdx] = {
      ...existing,
      name: cleanName,
      unit: normalizedUnit,
      todayWholesalePrice: price,
      previousWholesalePrice: nextPrev,
      updatedAtIso: now,
      wholesalerShopName: bundle.sheet.wholesalerShopName,
      wholesalerCode: bundle.sheet.wholesalerCode,
      lastPriceDateYmd: todayYmd,
    };
  } else {
    nextItems.unshift({
      id: uuidv4(),
      name: cleanName,
      unit: normalizedUnit,
      todayWholesalePrice: price,
      previousWholesalePrice: null,
      updatedAtIso: now,
      wholesalerShopName: bundle.sheet.wholesalerShopName,
      wholesalerCode: bundle.sheet.wholesalerCode,
      lastPriceDateYmd: todayYmd,
    });
  }

  const next: WholesalerBridgeBundle = {
    ...bundle,
    sheet: {
      ...bundle.sheet,
      items: nextItems,
      updatedAtIso: now,
    },
  };
  return persistWholesalerBundle(next, true);
}

export async function deleteWholesalerRateItem(
  bundle: WholesalerBridgeBundle,
  itemId: string
): Promise<WholesalerBridgeBundle> {
  const now = new Date().toISOString();
  const next: WholesalerBridgeBundle = {
    ...bundle,
    sheet: {
      ...bundle.sheet,
      items: bundle.sheet.items.filter((it) => it.id !== itemId),
      updatedAtIso: now,
    },
  };
  return persistWholesalerBundle(next, true);
}

// ============================================================================
// VOICE RATE UPDATE PARSER (7 LANGUAGES + UNITS)
// ============================================================================

const INDIC_DIGIT_MAP: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4', '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4', '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9',
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
  '൦': '0', '൧': '1', '൨': '2', '൩': '3', '൪': '4', '൫': '5', '൬': '6', '൭': '7', '൮': '8', '൯': '9',
};

function normalizeIndicNumerals(text: string): string {
  return text.replace(/[०-९೦-೯౦-౯௦-௯൦-൯]/g, (ch) => INDIC_DIGIT_MAP[ch] ?? ch);
}

function titleCaseItemName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word) => (word && /^[a-z]/.test(word) ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export interface ParsedWholesaleVoiceItem {
  name: string;
  price: number;
  unit?: WholesaleRateUnit;
}

const UNIT_TOKEN_PATTERN =
  '(?:kg|kgs|kilo|kilos|crate|crates|crt|bag|bags|sack|sacks|bori|quintal|quintals|qtl|ltr|litre|litres|liter|liters|l|pcs|pc|piece|pieces|nos|ಕೆಜಿ|ಕ್ರೇಟ್|ಚೀಲ|ಕ್ವಿಂಟಾಲ್|ಲೀಟರ್|ನಗ|కిలో|క్రేట్|బస్తా|క్వింటాల్|లీటర్|నగ|கிலோ|கிரேட்|மூட்டை|குவிண்டால்|லிட்டர்|எண்|കിലോ|ക്രേറ്റ്|ചാക്ക്|ക്വിന്റൽ|ലിറ്റർ|എണ്ണം|किलो|क्रेट|बोरी|क्विंटल|लीटर|पीस)';

/**
 * Parses spoken/typed wholesale price updates such as:
 * "Tomato 28, Onion 32"
 * "Tomato 28 kg, Banana 450 crate, Potato 26 bag"
 * "ಟೊಮೆಟೊ 28, ಈರುಳ್ಳಿ 32"
 */
export function parseSpokenWholesaleRates(rawInput: string): ParsedWholesaleVoiceItem[] {
  const normalized = normalizeIndicNumerals(rawInput)
    .replace(/₹|rs\.?|rupees?|ರೂಪಾಯಿ|ರೂ|రూపాయలు|ரூபாய்|രൂപ|रुपये|रुपए/gi, ' ')
    .replace(/[;|\n]+/g, ',')
    .trim();
  if (!normalized) return [];

  const results: ParsedWholesaleVoiceItem[] = [];
  const regex = new RegExp(
    `([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,28}?)\\s*(?:@|:|-|is|=|rate|price|भाव|ದರ|ధర|விலை|വില)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:(?:per|for|प्रति|ಪ್ರತಿ|కు|ஒரு|ഒരു)\\s*)?(?:(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F]))?`,
    'gi'
  );

  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    const cleanedName = match[1]
      .replace(/^(?:and|or|then|also|update|set|rate|rates|wholesale|today|todays|today's|ಮತ್ತು|और|మరియు|மற்றும்|ഒപ്പം|[,.\s])+/i, '')
      .replace(/\s+(?:per|for|at|rate|price|wholesale|kg|crate|bag|quintal|ltr|pcs)$/i, '')
      .trim();
    const price = safePositivePrice(match[2]);
    const rawUnit = match[3]?.trim();
    if (cleanedName.length >= 2 && price > 0) {
      results.push({
        name: titleCaseItemName(cleanedName),
        price,
        ...(rawUnit ? { unit: normalizeWholesaleRateUnit(rawUnit) } : {}),
      });
    }
  }
  return results;
}

export async function applyVoiceWholesaleRateUpdates(
  bundle: WholesalerBridgeBundle,
  rawTranscript: string
): Promise<{ bundle: WholesalerBridgeBundle; updatedCount: number; parsedItems: ParsedWholesaleVoiceItem[] }> {
  const parsed = parseSpokenWholesaleRates(rawTranscript);
  if (parsed.length === 0) {
    return { bundle, updatedCount: 0, parsedItems: [] };
  }

  const now = new Date().toISOString();
  const todayYmd = todayDateString();
  const nextItems = [...bundle.sheet.items];

  for (const entry of parsed) {
    const key = entry.name.toLowerCase();
    const idx = nextItems.findIndex((it) => it.name.trim().toLowerCase() === key);
    if (idx >= 0) {
      const existing = nextItems[idx];
      let nextPrev = existing.previousWholesalePrice;
      if (existing.lastPriceDateYmd !== todayYmd) {
        nextPrev = existing.todayWholesalePrice;
      } else if (existing.todayWholesalePrice !== entry.price && existing.previousWholesalePrice == null) {
        nextPrev = existing.todayWholesalePrice;
      }
      nextItems[idx] = {
        ...existing,
        todayWholesalePrice: entry.price,
        previousWholesalePrice: nextPrev,
        unit: entry.unit ?? existing.unit,
        updatedAtIso: now,
        wholesalerShopName: bundle.sheet.wholesalerShopName,
        wholesalerCode: bundle.sheet.wholesalerCode,
        lastPriceDateYmd: todayYmd,
      };
    } else {
      nextItems.unshift({
        id: uuidv4(),
        name: entry.name,
        unit: entry.unit ?? 'kg',
        todayWholesalePrice: entry.price,
        previousWholesalePrice: null,
        updatedAtIso: now,
        wholesalerShopName: bundle.sheet.wholesalerShopName,
        wholesalerCode: bundle.sheet.wholesalerCode,
        lastPriceDateYmd: todayYmd,
      });
    }
  }

  const saved = await persistWholesalerBundle(
    {
      ...bundle,
      sheet: {
        ...bundle.sheet,
        items: nextItems,
        updatedAtIso: now,
      },
    },
    true
  );

  return {
    bundle: saved,
    updatedCount: parsed.length,
    parsedItems: parsed,
  };
}

// ============================================================================
// VERIFIED RETAILER ALLOWLIST & PIN MANAGEMENT
// ============================================================================

export async function upsertVerifiedRetailer(
  bundle: WholesalerBridgeBundle,
  input: {
    id?: string;
    retailerName: string;
    shopName: string;
    phone: string;
    accessPin: string;
    accountEmail?: string | null;
    accountUid?: string | null;
  }
): Promise<{ bundle: WholesalerBridgeBundle; retailer: VerifiedRetailerEntry }> {
  const retailerName = input.retailerName.trim();
  const shopName = input.shopName.trim();
  const phone = cleanIndianPhone(input.phone);
  const accessPin = input.accessPin.trim();
  if (!retailerName || !shopName || phone.length < 10 || !isValidFourDigitPin(accessPin)) {
    throw new Error('Invalid retailer pass fields.');
  }

  const now = new Date().toISOString();
  const code = bundle.sheet.wholesalerCode;
  const pinHash = hashRetailerAccessPin(code, phone, accessPin);
  const accountEmail = input.accountEmail?.trim().toLowerCase() || null;
  const accountUid = input.accountUid?.trim() || null;

  const existingIdx = bundle.allowlist.findIndex((r) =>
    input.id ? r.id === input.id : r.phone === phone
  );

  const nextAllowlist = [...bundle.allowlist];
  let savedEntry: VerifiedRetailerEntry;

  if (existingIdx >= 0) {
    const existing = nextAllowlist[existingIdx];
    savedEntry = {
      ...existing,
      retailerName,
      shopName,
      phone,
      accessPin,
      pinHash,
      active: true,
      updatedAtIso: now,
      revokedAtIso: null,
      accountEmail,
      accountUid: accountUid ?? existing.accountUid,
    };
    nextAllowlist[existingIdx] = savedEntry;
  } else {
    savedEntry = {
      id: uuidv4(),
      retailerName,
      shopName,
      phone,
      accessPin,
      pinHash,
      active: true,
      createdAtIso: now,
      updatedAtIso: now,
      revokedAtIso: null,
      accountEmail,
      accountUid,
    };
    nextAllowlist.unshift(savedEntry);
  }

  const savedBundle = await persistWholesalerBundle(
    {
      ...bundle,
      allowlist: nextAllowlist,
      sheet: {
        ...bundle.sheet,
        updatedAtIso: now,
      },
    },
    true
  );

  return { bundle: savedBundle, retailer: savedEntry };
}

export async function setVerifiedRetailerActive(
  bundle: WholesalerBridgeBundle,
  retailerId: string,
  active: boolean
): Promise<WholesalerBridgeBundle> {
  const now = new Date().toISOString();
  const nextAllowlist = bundle.allowlist.map((entry) =>
    entry.id === retailerId
      ? {
          ...entry,
          active,
          updatedAtIso: now,
          revokedAtIso: active ? null : now,
        }
      : entry
  );
  const saved = await persistWholesalerBundle(
    {
      ...bundle,
      allowlist: nextAllowlist,
      sheet: {
        ...bundle.sheet,
        updatedAtIso: now,
      },
    },
    true
  );

  // If this phone currently holds an active unlocked retailer session for the revoked retailer, lock immediately
  if (!active && memoryRetailerSession && memoryRetailerSession.retailerId === retailerId) {
    await lockRetailerSession();
  }
  return saved;
}

export async function deleteVerifiedRetailer(
  bundle: WholesalerBridgeBundle,
  retailerId: string
): Promise<WholesalerBridgeBundle> {
  const now = new Date().toISOString();
  const nextAllowlist = bundle.allowlist.filter((entry) => entry.id !== retailerId);
  const saved = await persistWholesalerBundle(
    {
      ...bundle,
      allowlist: nextAllowlist,
      sheet: {
        ...bundle.sheet,
        updatedAtIso: now,
      },
    },
    true
  );

  if (memoryRetailerSession && memoryRetailerSession.retailerId === retailerId) {
    await lockRetailerSession();
  }
  return saved;
}

// ============================================================================
// RETAILER SESSION VERIFICATION & AUTH GATE
// ============================================================================

async function resolveSheetAndAllowlistForCode(wholesalerCode: string): Promise<{
  sheet: WholesalerBridgeSheet;
  allowlist: CloudAllowlistRecord[];
  syncSource: 'cloud' | 'local';
} | null> {
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return null;

  const cloud = await pullBridgeFromCloudBestEffort(code);
  if (cloud) {
    return {
      sheet: cloud.sheet,
      allowlist: cloud.allowlist,
      syncSource: 'cloud',
    };
  }

  const localDir = await readLocalDirectory();
  const localRec = localDir[code];
  if (localRec && localRec.sheet) {
    return {
      sheet: sanitizeSheet(localRec.sheet),
      allowlist: toCloudPayload(localRec.sheet, localRec.allowlist).allowlist,
      syncSource: 'local',
    };
  }

  return null;
}

export async function verifyRetailerAndUnlockBridge(params: {
  wholesalerCode: string;
  retailerPhone?: string;
  accessPin?: string;
  authenticatedAccountEmail?: string | null;
  authenticatedAccountUid?: string | null;
  preferAccountAuth?: boolean;
}): Promise<RetailerUnlockResult> {
  const code = normalizeWholesalerCode(params.wholesalerCode);
  const phone = cleanIndianPhone(params.retailerPhone);
  const pin = String(params.accessPin ?? '').trim();
  const acctEmail = params.authenticatedAccountEmail?.trim().toLowerCase() || null;
  const acctUid = params.authenticatedAccountUid?.trim() || null;

  if (!code) {
    return { ok: false, errorCode: 'invalid_fields' };
  }
  if (!params.preferAccountAuth && (phone.length < 10 || !isValidFourDigitPin(pin))) {
    return { ok: false, errorCode: 'invalid_fields' };
  }

  const resolved = await resolveSheetAndAllowlistForCode(code);
  if (!resolved) {
    return { ok: false, errorCode: 'not_found' };
  }

  let matched: CloudAllowlistRecord | undefined;
  let authMethod: 'pin' | 'account' = 'pin';

  if (params.preferAccountAuth && (acctEmail || acctUid)) {
    matched = resolved.allowlist.find(
      (r) =>
        (acctUid && r.accountUid && r.accountUid === acctUid) ||
        (acctEmail && r.accountEmail && r.accountEmail.toLowerCase() === acctEmail)
    );
    if (!matched) {
      return { ok: false, errorCode: 'account_mismatch' };
    }
    if (!matched.active) {
      return { ok: false, errorCode: 'revoked' };
    }
    authMethod = 'account';
  } else {
    const byPhone = resolved.allowlist.find((r) => cleanIndianPhone(r.phone) === phone);
    if (!byPhone) {
      return { ok: false, errorCode: 'invalid_pin' };
    }
    if (!byPhone.active) {
      return { ok: false, errorCode: 'revoked' };
    }
    const expectedHash = hashRetailerAccessPin(code, phone, pin);
    if (!constantTimeEqual(byPhone.pinHash, expectedHash)) {
      return { ok: false, errorCode: 'invalid_pin' };
    }
    matched = byPhone;
    authMethod = 'pin';
  }

  const nowMs = Date.now();
  const session: RetailerBridgeSession = {
    token: `wsb_${uuidv4().replace(/-/g, '')}_${nowMs.toString(36)}`,
    wholesalerCode: resolved.sheet.wholesalerCode,
    wholesalerShopName: resolved.sheet.wholesalerShopName,
    wholesalerPhone: resolved.sheet.wholesalerPhone,
    retailerId: matched.id,
    retailerName: matched.retailerName,
    retailerShopName: matched.shopName,
    retailerPhone: matched.phone,
    authMethod,
    authenticatedAtIso: new Date(nowMs).toISOString(),
    expiresAtIso: new Date(nowMs + SESSION_TTL_MS).toISOString(),
  };

  // Persist ONLY the authenticated session token locally (never raw PINs or prices)
  memoryRetailerSession = session;
  await writeSessionSecret(JSON.stringify(session));

  return {
    ok: true,
    session,
    sheet: resolved.sheet,
    syncSource: resolved.syncSource,
  };
}

export async function getActiveRetailerSession(): Promise<RetailerBridgeSession | null> {
  if (memoryRetailerSession) {
    if (Date.parse(memoryRetailerSession.expiresAtIso) > Date.now()) {
      return memoryRetailerSession;
    }
    await lockRetailerSession();
    return null;
  }

  try {
    const raw = await readSessionSecret();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RetailerBridgeSession>;
    if (
      !parsed ||
      !parsed.token ||
      !parsed.wholesalerCode ||
      !parsed.retailerId ||
      !parsed.expiresAtIso ||
      Date.parse(parsed.expiresAtIso) <= Date.now()
    ) {
      await lockRetailerSession();
      return null;
    }
    memoryRetailerSession = parsed as RetailerBridgeSession;
    return memoryRetailerSession;
  } catch {
    return null;
  }
}

export async function refreshUnlockedRetailerFeed(
  session: RetailerBridgeSession
): Promise<
  | { ok: true; sheet: WholesalerBridgeSheet; syncSource: 'cloud' | 'local' }
  | { ok: false; errorCode: 'revoked' | 'not_found' }
> {
  const resolved = await resolveSheetAndAllowlistForCode(session.wholesalerCode);
  if (!resolved) {
    return { ok: false, errorCode: 'not_found' };
  }
  const allowEntry = resolved.allowlist.find(
    (r) => r.id === session.retailerId || cleanIndianPhone(r.phone) === cleanIndianPhone(session.retailerPhone)
  );
  if (!allowEntry || !allowEntry.active) {
    await lockRetailerSession();
    return { ok: false, errorCode: 'revoked' };
  }
  return {
    ok: true,
    sheet: resolved.sheet,
    syncSource: resolved.syncSource,
  };
}

export async function lockRetailerSession(): Promise<void> {
  memoryRetailerSession = null;
  await deleteSessionSecret();
}

// ============================================================================
// PRICE DELTAS, MORNING ORDER DRAFTS, WHATSAPP & SPEECH FORMATTERS
// ============================================================================

export function computeRateDelta(item: WholesaleRateItem): RateDeltaInfo {
  const prev = item.previousWholesalePrice;
  if (prev == null || !Number.isFinite(prev) || prev <= 0) {
    return { direction: 'new', diff: 0, badgeText: 'NEW' };
  }
  const diff = round2(item.todayWholesalePrice - prev);
  if (diff > 0) {
    return { direction: 'up', diff, badgeText: `▲ ₹${diff}` };
  }
  if (diff < 0) {
    const abs = round2(Math.abs(diff));
    return { direction: 'down', diff: abs, badgeText: `▼ ₹${abs}` };
  }
  return { direction: 'same', diff: 0, badgeText: '=' };
}

export async function saveMorningOrderDraft(params: {
  draft: Omit<WholesaleMorningOrderDraft, 'id' | 'createdAtIso' | 'estimatedTotal'>;
  workspaceId: string;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
}): Promise<WholesaleMorningOrderDraft> {
  const cleanItems = params.draft.items.filter((it) => it.qty > 0 && it.wholesalePrice > 0);
  if (cleanItems.length === 0) {
    throw new Error('Select at least one item for the morning order.');
  }
  const estimatedTotal = round2(
    cleanItems.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0)
  );
  const fullDraft: WholesaleMorningOrderDraft = {
    ...params.draft,
    id: uuidv4(),
    items: cleanItems,
    estimatedTotal,
    createdAtIso: new Date().toISOString(),
  };

  // Persist local AsyncStorage draft history (never alters SQLite v28 columns)
  const key = `${DRAFTS_STORAGE_PREFIX}${params.workspaceId || 'default'}`;
  const existing = await listMorningOrderDrafts(params.workspaceId);
  const nextList = [fullDraft, ...existing].slice(0, 20);
  await AsyncStorage.setItem(key, JSON.stringify(nextList));

  // Also save cleanly into existing wholesale_purchase_orders table as a draft if db is mounted
  if (params.db) {
    try {
      await savePurchaseOrder(
        params.db,
        {
          contactName: fullDraft.wholesalerShopName || fullDraft.wholesalerCode,
          companyName: fullDraft.wholesalerShopName || null,
          phone: fullDraft.wholesalerPhone || '0000000000',
          items: fullDraft.items.map((it) => ({
            name: it.name,
            orderedQty: it.qty,
            unit: it.unit,
            expectedRate: it.wholesalePrice,
          })),
          status: 'draft',
          notes: `B2B Rate Bridge (${fullDraft.wholesalerCode})`,
        },
        params.ownerId ?? null,
        params.workspaceId || 'default'
      );
    } catch {
      // Non-fatal: local AsyncStorage draft is already saved
    }
  }

  return fullDraft;
}

export async function listMorningOrderDrafts(
  workspaceId: string = 'default'
): Promise<WholesaleMorningOrderDraft[]> {
  try {
    const raw = await AsyncStorage.getItem(`${DRAFTS_STORAGE_PREFIX}${workspaceId || 'default'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WholesaleMorningOrderDraft[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Builds a privacy-safe WhatsApp invite for an approved retailer.
 * STRICT CUSTOMER ISOLATION: NEVER includes raw wholesale prices in the message!
 */
export function buildRetailerPassInviteText(params: {
  wholesalerShopName: string;
  wholesalerCode: string;
  retailerName: string;
  retailerPhone: string;
  lang: VaaniLang;
}): string {
  const s = getWholesaleBridgeStrings(params.lang);
  return [
    s.waInviteHeading,
    s.waInviteBodyLine.replace('{shop}', params.wholesalerShopName),
    '',
    s.waInviteCodeLine.replace('{code}', params.wholesalerCode),
    s.waInvitePhoneLine.replace('{phone}', params.retailerPhone),
    '',
    s.waInviteStepsLine,
    s.waInviteNoPricesFooter,
  ].join('\n');
}

export function buildMorningOrderWhatsAppText(params: {
  wholesalerShopName: string;
  wholesalerCode: string;
  retailerName: string;
  retailerShopName: string;
  retailerPhone: string;
  items: WholesaleMorningOrderItem[];
  lang: VaaniLang;
}): string {
  const s = getWholesaleBridgeStrings(params.lang);
  const total = round2(params.items.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0));
  const lines = params.items.map(
    (it, idx) =>
      `${idx + 1}. ${it.name} - ${it.qty} ${s.unitLabels[it.unit]} x ₹${it.wholesalePrice} = ₹${round2(
        it.qty * it.wholesalePrice
      )}`
  );
  return [
    `${s.waOrderHeading} (${params.wholesalerShopName})`,
    s.waOrderFromLine
      .replace('{retailer}', params.retailerName)
      .replace('{shop}', params.retailerShopName)
      .replace('{phone}', params.retailerPhone),
    s.waOrderCodeLine.replace('{code}', params.wholesalerCode),
    '',
    ...lines,
    '',
    s.waOrderTotalLine.replace('{total}', String(total)),
  ].join('\n');
}

export function buildWholesaleRatesSpeechText(
  sheet: WholesalerBridgeSheet,
  lang: VaaniLang
): string {
  const s = getWholesaleBridgeStrings(lang);
  if (!sheet.items || sheet.items.length === 0) {
    return s.speechNoRates;
  }
  const intro = s.speechIntroPrefix.replace('{shop}', sheet.wholesalerShopName);
  const itemSentences = sheet.items.slice(0, 18).map((item) => {
    const unitWord = s.unitLabels[item.unit] || item.unit;
    const base = s.speechItemPhrase
      .replace('{name}', item.name)
      .replace('{price}', String(item.todayWholesalePrice))
      .replace('{unit}', unitWord);
    const delta = computeRateDelta(item);
    if (delta.direction === 'up') {
      return `${base}, ${s.speechUpPhrase.replace('{diff}', String(delta.diff))}.`;
    }
    if (delta.direction === 'down') {
      return `${base}, ${s.speechDownPhrase.replace('{diff}', String(delta.diff))}.`;
    }
    if (delta.direction === 'same') {
      return `${base}, ${s.speechSamePhrase}.`;
    }
    return `${base}.`;
  });
  return `${intro} ${itemSentences.join(' ')}`;
}
