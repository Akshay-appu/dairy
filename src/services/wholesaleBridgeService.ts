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
import {
  getWholesaleBridgeStrings,
  type WholesaleRateUnitKey,
  type WholesaleStockStatusKey,
} from '../vaani/wholesaleBridgeI18n';

export type WholesaleRateUnit = WholesaleRateUnitKey;
export type WholesaleStockStatus = WholesaleStockStatusKey;
export type WholesaleSettlementTier = 'spot_cash' | 'credit';

export const WHOLESALE_RATE_UNITS: readonly WholesaleRateUnit[] = [
  'kg',
  'crate',
  'bag',
  'quintal',
  'L',
  'pcs',
] as const;

export const WHOLESALE_STOCK_STATUSES: readonly WholesaleStockStatus[] = [
  'in_stock',
  'low_stock',
  'sold_out',
] as const;

export interface WholesaleRateItem {
  id: string;
  name: string;
  unit: WholesaleRateUnit;
  /** Standard / Credit (Khata) wholesale price (or active clearance price during flash drop) */
  todayWholesalePrice: number;
  previousWholesalePrice: number | null;
  /** Optional discounted instant-pay Spot Cash / UPI rate (< todayWholesalePrice) */
  spotCashPrice?: number | null;
  /** Live stock availability ticker */
  stockStatus: WholesaleStockStatus;
  /** Optional remaining crates/bags/kg available */
  availableQty?: number | null;
  /** Afternoon Perishable Flash Clearance Drop state */
  flashClearanceActive?: boolean;
  flashClearancePrice?: number | null;
  flashClearanceActivatedAtIso?: string | null;
  preClearanceWholesalePrice?: number | null;
  preClearanceSpotCashPrice?: number | null;
  updatedAtIso: string;
  wholesalerShopName: string;
  wholesalerCode: string;
  lastPriceDateYmd: string;
}

export interface EffectiveItemRates {
  creditRate: number;
  spotRate: number;
  hasSpotDiscount: boolean;
  savingsPerUnit: number;
  isFlashClearance: boolean;
  originalCreditRate: number;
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
  spotCashPrice?: number | null;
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
  settlementTier?: WholesaleSettlementTier;
  creditTotal?: number;
  spotCashTotal?: number;
  instantPaySavings?: number;
  estimatedTotal: number;
  createdAtIso: string;
}

export interface ConsolidatedPackingRow {
  key: string;
  name: string;
  unit: WholesaleRateUnit;
  totalQty: number;
  orderCount: number;
  spotValue: number;
  creditValue: number;
}

export interface MorningOrderConsolidationSummary {
  totalOrders: number;
  totalUnits: number;
  totalSpotValue: number;
  totalCreditValue: number;
  rows: ConsolidatedPackingRow[];
}

export type FlashClearanceMarkdownSpec =
  | { kind: 'fixed'; amount: number }
  | { kind: 'percent'; percent: number };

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
const INCOMING_ORDERS_PREFIX = '@bs_wholesale_bridge_orders_v1:';
const PACKED_TALLY_PREFIX = '@bs_wholesale_bridge_packed_v1:';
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

function safeOptionalNonNegQty(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? round2(num) : null;
}

export function normalizeWholesaleStockStatus(raw: unknown): WholesaleStockStatus {
  if (raw === 'low_stock' || raw === 'sold_out') return raw;
  return 'in_stock';
}

export function cycleWholesaleStockStatus(current: WholesaleStockStatus): WholesaleStockStatus {
  if (current === 'in_stock') return 'low_stock';
  if (current === 'low_stock') return 'sold_out';
  return 'in_stock';
}

export function computeEffectiveItemRates(item: WholesaleRateItem): EffectiveItemRates {
  const isFlash = Boolean(item.flashClearanceActive && item.flashClearancePrice && item.flashClearancePrice > 0);
  const creditRate = isFlash ? safePositivePrice(item.flashClearancePrice) : safePositivePrice(item.todayWholesalePrice);
  const originalCreditRate =
    isFlash && item.preClearanceWholesalePrice && item.preClearanceWholesalePrice > 0
      ? safePositivePrice(item.preClearanceWholesalePrice)
      : safePositivePrice(item.todayWholesalePrice);
  const rawSpot = item.spotCashPrice != null ? safePositivePrice(item.spotCashPrice) : 0;
  const hasSpotDiscount = rawSpot > 0 && rawSpot < creditRate;
  const spotRate = hasSpotDiscount ? rawSpot : creditRate;
  const savingsPerUnit = hasSpotDiscount ? round2(creditRate - spotRate) : 0;
  return {
    creditRate,
    spotRate,
    hasSpotDiscount,
    savingsPerUnit,
    isFlashClearance: isFlash,
    originalCreditRate,
  };
}

export function computeDiscountedPrice(
  basePrice: number,
  spec: FlashClearanceMarkdownSpec
): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return 0;
  if (spec.kind === 'percent') {
    const pct = Math.max(0, Math.min(90, spec.percent));
    return Math.max(1, round2(basePrice * (1 - pct / 100)));
  }
  const amt = Math.max(0, spec.amount);
  return Math.max(1, round2(basePrice - amt));
}

export function normalizeWholesaleRateUnit(raw: unknown): WholesaleRateUnit {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (
    s === 'crate' ||
    s === 'crates' ||
    s === 'crt' ||
    s === 'ಕ್ರೇಟ್' ||
    s === 'ಕ್ರೇಟ್‌ಗಳು' ||
    s === 'క్రేట్' ||
    s === 'క్రేట్లు' ||
    s === 'கிரேட்' ||
    s === 'ക്രേറ്റ്' ||
    s === 'क्रेट'
  ) {
    return 'crate';
  }
  if (
    s === 'bag' ||
    s === 'bags' ||
    s === 'sack' ||
    s === 'sacks' ||
    s === 'bori' ||
    s === 'ಚೀಲ' ||
    s === 'ಚೀಲಗಳು' ||
    s === 'బస్తా' ||
    s === 'బస్తాలు' ||
    s === 'மூட்டை' ||
    s === 'ചാക്ക്' ||
    s === 'बोरी' ||
    s === 'बोरियां'
  ) {
    return 'bag';
  }
  if (
    s === 'quintal' ||
    s === 'quintals' ||
    s === 'qtl' ||
    s === 'q' ||
    s === 'ಕ್ವಿಂಟಾಲ್' ||
    s === 'క్వింటాల్' ||
    s === 'குவிண்டால்' ||
    s === 'ക്വിന്റൽ' ||
    s === 'क्विंटल'
  ) {
    return 'quintal';
  }
  if (
    s === 'l' ||
    s === 'ltr' ||
    s === 'liter' ||
    s === 'litre' ||
    s === 'litres' ||
    s === 'liters' ||
    s === 'ಲೀಟರ್' ||
    s === 'లీటర్' ||
    s === 'லிட்டர்' ||
    s === 'ലിറ്റർ' ||
    s === 'लीटर'
  ) {
    return 'L';
  }
  if (
    s === 'pcs' ||
    s === 'pc' ||
    s === 'piece' ||
    s === 'pieces' ||
    s === 'nos' ||
    s === 'ನಗ' ||
    s === 'నగ' ||
    s === 'எண்' ||
    s === 'എണ്ണം' ||
    s === 'पीस'
  ) {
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
    h2 ^= ch + (i + 1) * 31;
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

  if (rtdb) {
    try {
      await withTimeout(rtdbSet(rtdbRef(rtdb, `wholesaleBridge/${code}`), payload));
      return true;
    } catch {
      // Fall through to Firestore or offline local fallback
    }
  }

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
  const rawSpot = raw.spotCashPrice != null ? safePositivePrice(raw.spotCashPrice) : 0;
  const spotCashPrice = rawSpot > 0 && rawSpot < price ? rawSpot : null;
  const stockStatus = normalizeWholesaleStockStatus(raw.stockStatus);
  const availableQty = safeOptionalNonNegQty(raw.availableQty);

  const flashClearanceActive = Boolean(raw.flashClearanceActive);
  const rawFlashPrice = raw.flashClearancePrice != null ? safePositivePrice(raw.flashClearancePrice) : 0;
  const rawPreClearance =
    raw.preClearanceWholesalePrice != null ? safePositivePrice(raw.preClearanceWholesalePrice) : 0;
  const rawPreSpot =
    raw.preClearanceSpotCashPrice != null ? safePositivePrice(raw.preClearanceSpotCashPrice) : 0;

  return {
    id: String(raw.id ?? '').trim() || uuidv4(),
    name,
    unit: normalizeWholesaleRateUnit(raw.unit),
    todayWholesalePrice: price,
    previousWholesalePrice,
    spotCashPrice,
    stockStatus,
    availableQty,
    flashClearanceActive: flashClearanceActive && rawFlashPrice > 0,
    flashClearancePrice: flashClearanceActive && rawFlashPrice > 0 ? rawFlashPrice : null,
    flashClearanceActivatedAtIso:
      flashClearanceActive && raw.flashClearanceActivatedAtIso
        ? String(raw.flashClearanceActivatedAtIso)
        : null,
    preClearanceWholesalePrice:
      flashClearanceActive && rawPreClearance > 0 ? rawPreClearance : null,
    preClearanceSpotCashPrice:
      flashClearanceActive && rawPreSpot > 0 ? rawPreSpot : null,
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
    spotCashPrice?: number | null;
    stockStatus?: WholesaleStockStatus;
    availableQty?: number | null;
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

  const rawSpot = input.spotCashPrice != null ? safePositivePrice(input.spotCashPrice) : 0;
  const cleanSpot = rawSpot > 0 && rawSpot < price ? rawSpot : null;

  const existingIdx = bundle.sheet.items.findIndex((it) =>
    input.id ? it.id === input.id : it.name.trim().toLowerCase() === nameKey
  );

  const nextItems = [...bundle.sheet.items];
  if (existingIdx >= 0) {
    const existing = nextItems[existingIdx];
    let nextPrev = existing.previousWholesalePrice;
    if (existing.lastPriceDateYmd !== todayYmd) {
      nextPrev = existing.todayWholesalePrice;
    } else if (existing.todayWholesalePrice !== price && existing.previousWholesalePrice == null) {
      nextPrev = existing.todayWholesalePrice;
    }
    const nextStockStatus =
      input.stockStatus !== undefined
        ? normalizeWholesaleStockStatus(input.stockStatus)
        : existing.stockStatus;
    const nextAvailableQty =
      input.availableQty !== undefined
        ? safeOptionalNonNegQty(input.availableQty)
        : existing.availableQty ?? null;
    const nextSpot =
      input.spotCashPrice !== undefined
        ? cleanSpot
        : existing.spotCashPrice && existing.spotCashPrice < price
          ? existing.spotCashPrice
          : null;

    nextItems[existingIdx] = {
      ...existing,
      name: cleanName,
      unit: normalizedUnit,
      todayWholesalePrice: price,
      previousWholesalePrice: nextPrev,
      spotCashPrice: nextSpot,
      stockStatus: nextStockStatus,
      availableQty: nextStockStatus === 'sold_out' ? 0 : nextAvailableQty,
      // Manual price edit ends stale flash clearance override on that item cleanly
      flashClearanceActive: false,
      flashClearancePrice: null,
      flashClearanceActivatedAtIso: null,
      preClearanceWholesalePrice: null,
      preClearanceSpotCashPrice: null,
      updatedAtIso: now,
      wholesalerShopName: bundle.sheet.wholesalerShopName,
      wholesalerCode: bundle.sheet.wholesalerCode,
      lastPriceDateYmd: todayYmd,
    };
  } else {
    const nextStockStatus = normalizeWholesaleStockStatus(input.stockStatus);
    const nextQty = safeOptionalNonNegQty(input.availableQty);
    nextItems.unshift({
      id: uuidv4(),
      name: cleanName,
      unit: normalizedUnit,
      todayWholesalePrice: price,
      previousWholesalePrice: null,
      spotCashPrice: cleanSpot,
      stockStatus: nextStockStatus,
      availableQty: nextStockStatus === 'sold_out' ? 0 : nextQty,
      flashClearanceActive: false,
      flashClearancePrice: null,
      flashClearanceActivatedAtIso: null,
      preClearanceWholesalePrice: null,
      preClearanceSpotCashPrice: null,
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

export async function updateWholesalerItemStock(
  bundle: WholesalerBridgeBundle,
  itemId: string,
  stockStatus: WholesaleStockStatus,
  availableQty?: number | null
): Promise<WholesalerBridgeBundle> {
  const now = new Date().toISOString();
  const normalizedStatus = normalizeWholesaleStockStatus(stockStatus);
  const nextItems = bundle.sheet.items.map((item) => {
    if (item.id !== itemId) return item;
    const nextQty =
      normalizedStatus === 'sold_out'
        ? 0
        : availableQty !== undefined
          ? safeOptionalNonNegQty(availableQty)
          : item.availableQty ?? null;
    return {
      ...item,
      stockStatus: normalizedStatus,
      availableQty: nextQty,
      updatedAtIso: now,
    };
  });

  return persistWholesalerBundle(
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
// FEATURE 4: AFTERNOON PERISHABLE FLASH CLEARANCE DROP (PIN-GATED)
// ============================================================================

export async function activateFlashClearanceDrop(
  bundle: WholesalerBridgeBundle,
  itemIds: string[],
  markdown: FlashClearanceMarkdownSpec
): Promise<{ bundle: WholesalerBridgeBundle; affectedCount: number }> {
  const targetSet = new Set(itemIds);
  if (targetSet.size === 0) {
    return { bundle, affectedCount: 0 };
  }

  const now = new Date().toISOString();
  let affectedCount = 0;

  const nextItems = bundle.sheet.items.map((item) => {
    if (!targetSet.has(item.id) || item.stockStatus === 'sold_out') return item;
    // Preserve true regular wholesale price even if clearance markdown is adjusted twice
    const baseRegular =
      item.flashClearanceActive && item.preClearanceWholesalePrice && item.preClearanceWholesalePrice > 0
        ? item.preClearanceWholesalePrice
        : item.todayWholesalePrice;
    const baseRegularSpot =
      item.flashClearanceActive && item.preClearanceSpotCashPrice !== undefined
        ? item.preClearanceSpotCashPrice
        : item.spotCashPrice ?? null;

    const clearancePrice = computeDiscountedPrice(baseRegular, markdown);
    if (clearancePrice <= 0) return item;

    // Keep optional spot cash discount proportionally below clearance rate if it existed
    let nextSpot: number | null = null;
    if (baseRegularSpot && baseRegularSpot > 0 && baseRegularSpot < baseRegular) {
      const ratio = baseRegularSpot / baseRegular;
      const scaledSpot = Math.max(1, round2(clearancePrice * ratio));
      nextSpot = scaledSpot < clearancePrice ? scaledSpot : null;
    }

    affectedCount += 1;
    return {
      ...item,
      todayWholesalePrice: clearancePrice,
      spotCashPrice: nextSpot,
      flashClearanceActive: true,
      flashClearancePrice: clearancePrice,
      flashClearanceActivatedAtIso: now,
      preClearanceWholesalePrice: baseRegular,
      preClearanceSpotCashPrice: baseRegularSpot,
      updatedAtIso: now,
    };
  });

  if (affectedCount === 0) {
    return { bundle, affectedCount: 0 };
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

  return { bundle: saved, affectedCount };
}

export async function endFlashClearanceDrop(
  bundle: WholesalerBridgeBundle
): Promise<{ bundle: WholesalerBridgeBundle; restoredCount: number }> {
  const now = new Date().toISOString();
  let restoredCount = 0;

  const nextItems = bundle.sheet.items.map((item) => {
    if (!item.flashClearanceActive) return item;
    restoredCount += 1;
    const restoredPrice =
      item.preClearanceWholesalePrice && item.preClearanceWholesalePrice > 0
        ? item.preClearanceWholesalePrice
        : item.todayWholesalePrice;
    const restoredSpot =
      item.preClearanceSpotCashPrice &&
      item.preClearanceSpotCashPrice > 0 &&
      item.preClearanceSpotCashPrice < restoredPrice
        ? item.preClearanceSpotCashPrice
        : null;

    return {
      ...item,
      todayWholesalePrice: restoredPrice,
      spotCashPrice: restoredSpot,
      flashClearanceActive: false,
      flashClearancePrice: null,
      flashClearanceActivatedAtIso: null,
      preClearanceWholesalePrice: null,
      preClearanceSpotCashPrice: null,
      updatedAtIso: now,
    };
  });

  if (restoredCount === 0) {
    return { bundle, restoredCount: 0 };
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

  return { bundle: saved, restoredCount };
}

/**
 * PIN-Gated Afternoon Flash Clearance Broadcast.
 * STRICT CUSTOMER ISOLATION: NEVER includes raw wholesale or clearance prices in WhatsApp text!
 */
export function buildFlashClearanceBroadcastText(params: {
  wholesalerShopName: string;
  wholesalerCode: string;
  items: WholesaleRateItem[];
  lang: VaaniLang;
}): string {
  const s = getWholesaleBridgeStrings(params.lang);
  const itemSummary = params.items
    .map((it) => {
      const qtyPart =
        it.availableQty != null && it.availableQty > 0
          ? ` (${it.availableQty} ${s.unitLabels[it.unit]})`
          : '';
      return `${it.name}${qtyPart}`;
    })
    .join(', ');

  return [
    s.waClearanceHeading,
    s.waClearanceBodyLine.replace('{shop}', params.wholesalerShopName),
    '',
    s.waClearanceItemsLine.replace('{items}', itemSummary || '-'),
    '',
    s.waClearanceUnlockSteps.replace('{code}', params.wholesalerCode),
    s.waClearancePrivacyFooter,
  ].join('\n');
}

// ============================================================================
// VOICE RATE & STOCK UPDATE PARSER (7 LANGUAGES + STOCK PHRASES)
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
  price?: number;
  unit?: WholesaleRateUnit;
  stockStatus?: WholesaleStockStatus;
  availableQty?: number | null;
}

const UNIT_TOKEN_PATTERN =
  '(?:kg|kgs|kilo|kilos|crate|crates|crt|bag|bags|sack|sacks|bori|quintal|quintals|qtl|ltr|litre|litres|liter|liters|l|pcs|pc|piece|pieces|nos|ಕೆಜಿ|ಕ್ರೇಟ್‌ಗಳು|ಕ್ರೇಟ್|ಚೀಲಗಳು|ಚೀಲ|ಕ್ವಿಂಟಾಲ್|ಲೀಟರ್|ನಗ|కిలో|క్రేట్లు|క్రేట్|బస్తాలు|బస్తా|క్వింటాల్|లీటర్|నగ|கிலோ|கிரேட்|மூட்டை|குவிண்டால்|லிட்டர்|எண்|കിലോ|ക്രേറ്റ്|ചാക്ക്|ക്വിന്റൽ|ലിറ്റർ|എണ്ണം|किलो|क्रेट|बोरियां|बोरी|क्विंटल|लीटर|पीस)';

const SOLD_OUT_PATTERN =
  /(?:sold\s*out|out\s+of\s+stock|no\s+stock|finished|over|khaali|khali|khatam|ಖಾಲಿಯಾಗಿದೆ|ಖಾಲಿ|ಮುಗಿದಿದೆ|అయిపోయింది|స్టాక్\s*లేదు|விற்றுத்?\s*தீர்ந்தது|தீர்ந்துவிட்டது|തീർന്നു|സ്റ്റോക്ക്\s*ഇല്ല|खत्म|स्टॉक\s*खत्म)/i;

const LOW_STOCK_PATTERN =
  /(?:low\s*stock|limited\s*stock|few\s*left|almost\s*over|kadime|kam\s*stock|ಕಡಿಮೆ\s*ಸ್ಟಾಕ್|తక్కువ\s*స్టాక్|குறைந்த\s*இருப்பு|കുറഞ്ഞ\s*സ്റ്റോക്ക്|कम\s*स्टॉक)/i;

const REMAINING_QTY_PATTERN = new RegExp(
  `(\\d+(?:\\.\\d+)?)\\s*(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F])\\s*(?:left|remaining|available|in\\s*stock|stock|only|ulidide|baki|baaki|ಉಳಿದಿದೆ|ಬಾಕಿ|మిగిలింది|మిగిలాయి|மீதம்|ബാക്കി|बचा|बचे|बची|उपलब्ध)?`,
  'i'
);

const TRAILING_QTY_ONLY_PATTERN = new RegExp(
  `^(?:only\\s+)?(\\d+(?:\\.\\d+)?)\\s*(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F])\\s*(?:left|remaining|available|in\\s*stock|stock|only|ulidide|baki|baaki|ಉಳಿದಿದೆ|ಬಾಕಿ|మిగిలింది|మిగిలాయి|மீதம்|ബാക്കി|बचा|बचे|बची|उपलब्ध)?$`,
  'i'
);

function cleanParsedItemName(raw: string): string {
  return raw
    .replace(SOLD_OUT_PATTERN, ' ')
    .replace(LOW_STOCK_PATTERN, ' ')
    .replace(
      /^(?:and|or|then|also|update|set|rate|rates|wholesale|today|todays|today's|only|stock|ಮತ್ತು|और|మరియు|மற்றும்|ഒപ്പം|[,.\s])+/i,
      ''
    )
    .replace(
      /\s+(?:per|for|at|rate|price|wholesale|stock|left|remaining|available|is|are|kg|crate|crates|bag|bags|quintal|ltr|pcs)$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses spoken/typed wholesale rate & stock updates across all 7 languages:
 * - "Tomato 28, Onion 32"
 * - "Tomato 28, 10 crates left"
 * - "Onion sold out" / "ಈರುಳ್ಳಿ ಖಾಲಿ" / "प्याज खत्म"
 * - "Beans 45 low stock 3 crates"
 */
export function parseSpokenWholesaleRates(rawInput: string): ParsedWholesaleVoiceItem[] {
  const normalized = normalizeIndicNumerals(rawInput)
    .replace(/₹|rs\.?|rupees?|ರೂಪಾಯಿ|ರೂ|రూపాయలు|ரூபாய்|രൂപ|रुपये|रुपए/gi, ' ')
    .replace(/[;|\n]+/g, ',')
    .trim();
  if (!normalized) return [];

  const results: ParsedWholesaleVoiceItem[] = [];
  const segments = normalized
    .split(',')
    .map((seg) => seg.trim())
    .filter(Boolean);

  const pairRegex = new RegExp(
    `([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,28}?)\\s*(?:@|:|-|is|=|rate|price|भाव|ದರ|ధర|விலை|വില)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:(?:per|for|प्रति|ಪ್ರತಿ|కు|ஒரு|ഒരു)\\s*)?(?:(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F]))?`,
    'gi'
  );

  for (const segment of segments) {
    // Case 1: Continuation segment like ", 10 crates left" attached to previous item
    const qtyOnlyMatch = TRAILING_QTY_ONLY_PATTERN.exec(segment);
    if (qtyOnlyMatch && results.length > 0) {
      const prev = results[results.length - 1];
      const qty = safeOptionalNonNegQty(qtyOnlyMatch[1]);
      const unit = normalizeWholesaleRateUnit(qtyOnlyMatch[2]);
      if (qty !== null) {
        prev.availableQty = qty;
        prev.unit = unit;
        prev.stockStatus = qty === 0 ? 'sold_out' : qty <= 5 ? 'low_stock' : 'in_stock';
      }
      continue;
    }

    // Case 2: Stock-only segment with no price, e.g. "Onion sold out" or "Beans low stock"
    const hasSoldOut = SOLD_OUT_PATTERN.test(segment);
    const hasLowStock = LOW_STOCK_PATTERN.test(segment);
    const hasDigits = /\d/.test(segment);

    if ((hasSoldOut || hasLowStock) && !hasDigits) {
      const nameOnly = cleanParsedItemName(segment);
      if (nameOnly.length >= 2) {
        results.push({
          name: titleCaseItemName(nameOnly),
          stockStatus: hasSoldOut ? 'sold_out' : 'low_stock',
          ...(hasSoldOut ? { availableQty: 0 } : {}),
        });
      }
      continue;
    }

    // Case 3: Check for inline remaining stock suffix within the same segment (e.g. "Tomato 28 10 crates left")
    let workingSegment = segment;
    let extractedQty: number | null = null;
    let extractedQtyUnit: WholesaleRateUnit | undefined;

    if (
      /(?:left|remaining|available|stock|ulidide|baki|baaki|ಉಳಿದಿದೆ|ಬಾಕಿ|మిగిలింది|మిగిలాయి|மீதம்|ബാക്കി|बचा|बचे|बची|उपलब्ध)/i.test(
        workingSegment
      )
    ) {
      const remMatch = REMAINING_QTY_PATTERN.exec(workingSegment);
      if (remMatch) {
        extractedQty = safeOptionalNonNegQty(remMatch[1]);
        extractedQtyUnit = normalizeWholesaleRateUnit(remMatch[2]);
        workingSegment = workingSegment.replace(remMatch[0], ' ').trim();
      }
    }

    // If workingSegment no longer has a price number (e.g. "Tomato 10 crates left"), emit stock-only update
    if (!/\d/.test(workingSegment) && extractedQty !== null) {
      const nameOnly = cleanParsedItemName(workingSegment);
      if (nameOnly.length >= 2) {
        results.push({
          name: titleCaseItemName(nameOnly),
          unit: extractedQtyUnit,
          availableQty: extractedQty,
          stockStatus: hasSoldOut
            ? 'sold_out'
            : hasLowStock || extractedQty <= 5
              ? 'low_stock'
              : 'in_stock',
        });
      }
      continue;
    }

    // Case 4: Standard item-price pairs (supports multiple pairs in a single segment, e.g. "Tomato 28 Onion 32")
    pairRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    const segmentItems: ParsedWholesaleVoiceItem[] = [];
    while ((match = pairRegex.exec(workingSegment)) !== null) {
      const cleanedName = cleanParsedItemName(match[1]);
      const price = safePositivePrice(match[2]);
      const rawUnit = match[3]?.trim();
      if (cleanedName.length >= 2 && price > 0) {
        segmentItems.push({
          name: titleCaseItemName(cleanedName),
          price,
          ...(rawUnit ? { unit: normalizeWholesaleRateUnit(rawUnit) } : {}),
        });
      }
    }

    if (segmentItems.length > 0) {
      const lastInSeg = segmentItems[segmentItems.length - 1];
      if (extractedQty !== null) {
        lastInSeg.availableQty = extractedQty;
        if (extractedQtyUnit) lastInSeg.unit = extractedQtyUnit;
        lastInSeg.stockStatus =
          extractedQty === 0 ? 'sold_out' : hasLowStock || extractedQty <= 5 ? 'low_stock' : 'in_stock';
      } else if (hasSoldOut) {
        lastInSeg.stockStatus = 'sold_out';
        lastInSeg.availableQty = 0;
      } else if (hasLowStock) {
        lastInSeg.stockStatus = 'low_stock';
      }
      results.push(...segmentItems);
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
  let appliedCount = 0;

  for (const entry of parsed) {
    const key = entry.name.toLowerCase();
    const idx = nextItems.findIndex((it) => it.name.trim().toLowerCase() === key);
    if (idx >= 0) {
      const existing = nextItems[idx];
      const nextPrice = entry.price && entry.price > 0 ? entry.price : existing.todayWholesalePrice;
      let nextPrev = existing.previousWholesalePrice;
      if (entry.price && entry.price > 0) {
        if (existing.lastPriceDateYmd !== todayYmd) {
          nextPrev = existing.todayWholesalePrice;
        } else if (existing.todayWholesalePrice !== nextPrice && existing.previousWholesalePrice == null) {
          nextPrev = existing.todayWholesalePrice;
        }
      }
      const nextStockStatus = entry.stockStatus ?? existing.stockStatus;
      const nextQty =
        nextStockStatus === 'sold_out'
          ? 0
          : entry.availableQty !== undefined
            ? entry.availableQty
            : existing.availableQty ?? null;

      nextItems[idx] = {
        ...existing,
        todayWholesalePrice: nextPrice,
        previousWholesalePrice: nextPrev,
        unit: entry.unit ?? existing.unit,
        stockStatus: nextStockStatus,
        availableQty: nextQty,
        updatedAtIso: now,
        wholesalerShopName: bundle.sheet.wholesalerShopName,
        wholesalerCode: bundle.sheet.wholesalerCode,
        lastPriceDateYmd: todayYmd,
      };
      appliedCount += 1;
    } else if (entry.price && entry.price > 0) {
      const nextStockStatus = entry.stockStatus ?? 'in_stock';
      nextItems.unshift({
        id: uuidv4(),
        name: entry.name,
        unit: entry.unit ?? 'kg',
        todayWholesalePrice: entry.price,
        previousWholesalePrice: null,
        spotCashPrice: null,
        stockStatus: nextStockStatus,
        availableQty: nextStockStatus === 'sold_out' ? 0 : entry.availableQty ?? null,
        flashClearanceActive: false,
        flashClearancePrice: null,
        flashClearanceActivatedAtIso: null,
        preClearanceWholesalePrice: null,
        preClearanceSpotCashPrice: null,
        updatedAtIso: now,
        wholesalerShopName: bundle.sheet.wholesalerShopName,
        wholesalerCode: bundle.sheet.wholesalerCode,
        lastPriceDateYmd: todayYmd,
      });
      appliedCount += 1;
    }
  }

  if (appliedCount === 0) {
    return { bundle, updatedCount: 0, parsedItems: parsed };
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
    updatedCount: appliedCount,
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
    (r) =>
      r.id === session.retailerId ||
      cleanIndianPhone(r.phone) === cleanIndianPhone(session.retailerPhone)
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
// FEATURE 3: MORNING ORDER CONSOLIDATION & LOADER PACKING TALLY
// ============================================================================

async function pushIncomingOrdersToCloudBestEffort(
  wholesalerCode: string,
  orders: WholesaleMorningOrderDraft[]
): Promise<void> {
  if (!isFirebaseConfigured) return;
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return;
  const payload = {
    orders: orders.slice(0, 60),
    updatedAtIso: new Date().toISOString(),
  };

  if (rtdb) {
    try {
      await withTimeout(rtdbSet(rtdbRef(rtdb, `wholesaleBridgeOrders/${code}`), payload));
      return;
    } catch {
      // fall through
    }
  }
  if (firestoreDb) {
    try {
      await withTimeout(fsSetDoc(fsDoc(firestoreDb, 'wholesaleBridgeOrders', code), payload, { merge: true }));
    } catch {
      // ignore offline
    }
  }
}

async function pullIncomingOrdersFromCloudBestEffort(
  wholesalerCode: string
): Promise<WholesaleMorningOrderDraft[]> {
  if (!isFirebaseConfigured) return [];
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return [];

  if (rtdb) {
    try {
      const snap = await withTimeout(rtdbGet(rtdbRef(rtdb, `wholesaleBridgeOrders/${code}`)));
      if (snap.exists()) {
        const val = snap.val() as { orders?: WholesaleMorningOrderDraft[] };
        if (Array.isArray(val?.orders)) return val.orders;
      }
    } catch {
      // fall through
    }
  }
  if (firestoreDb) {
    try {
      const snap = await withTimeout(fsGetDoc(fsDoc(firestoreDb, 'wholesaleBridgeOrders', code)));
      if (snap.exists()) {
        const val = snap.data() as { orders?: WholesaleMorningOrderDraft[] };
        if (Array.isArray(val?.orders)) return val.orders;
      }
    } catch {
      // ignore offline
    }
  }
  return [];
}

export async function recordIncomingWholesaleOrder(params: {
  wholesalerCode: string;
  order: WholesaleMorningOrderDraft;
}): Promise<WholesaleMorningOrderDraft[]> {
  const code = normalizeWholesalerCode(params.wholesalerCode);
  if (!code) return [];
  const storageKey = `${INCOMING_ORDERS_PREFIX}${code}`;
  let existing: WholesaleMorningOrderDraft[] = [];
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as WholesaleMorningOrderDraft[];
      if (Array.isArray(parsed)) existing = parsed;
    }
  } catch {
    existing = [];
  }
  const deduped = [params.order, ...existing.filter((o) => o.id !== params.order.id)].slice(0, 60);
  await AsyncStorage.setItem(storageKey, JSON.stringify(deduped));
  void pushIncomingOrdersToCloudBestEffort(code, deduped);
  return deduped;
}

export async function listIncomingWholesaleOrders(
  wholesalerCode: string,
  workspaceId: string = 'default'
): Promise<WholesaleMorningOrderDraft[]> {
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return [];

  const [localIncomingRaw, cloudOrders, localDrafts] = await Promise.all([
    AsyncStorage.getItem(`${INCOMING_ORDERS_PREFIX}${code}`).catch(() => null),
    pullIncomingOrdersFromCloudBestEffort(code).catch(() => []),
    listMorningOrderDrafts(workspaceId).catch(() => []),
  ]);

  let localIncoming: WholesaleMorningOrderDraft[] = [];
  try {
    if (localIncomingRaw) {
      const parsed = JSON.parse(localIncomingRaw) as WholesaleMorningOrderDraft[];
      if (Array.isArray(parsed)) localIncoming = parsed;
    }
  } catch {
    localIncoming = [];
  }

  const byId = new Map<string, WholesaleMorningOrderDraft>();
  const all = [
    ...cloudOrders,
    ...localIncoming,
    ...localDrafts.filter((d) => normalizeWholesalerCode(d.wholesalerCode) === code),
  ];
  for (const ord of all) {
    if (ord && ord.id && Array.isArray(ord.items) && ord.items.length > 0) {
      if (!byId.has(ord.id)) {
        byId.set(ord.id, ord);
      }
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
  );
}

/**
 * Parses a quick manually-logged WhatsApp order string like:
 * "Tomato 10 crate, Onion 8 bag, Potato 5 bag"
 */
export function parseQuickIncomingOrderLine(
  rawText: string,
  sheetItems: WholesaleRateItem[]
): WholesaleMorningOrderItem[] {
  const normalized = normalizeIndicNumerals(rawText).replace(/[;|\n]+/g, ',').trim();
  if (!normalized) return [];

  const sheetByLower = new Map<string, WholesaleRateItem>();
  for (const it of sheetItems) {
    sheetByLower.set(it.name.trim().toLowerCase(), it);
  }

  const out: WholesaleMorningOrderItem[] = [];
  const itemFirstRegex = new RegExp(
    `([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,26}?)\\s*[:-]?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F]))?`,
    'gi'
  );
  const qtyFirstRegex = new RegExp(
    `^(\\d+(?:\\.\\d+)?)\\s*(?:(${UNIT_TOKEN_PATTERN})(?![a-zA-Z\\u0900-\\u0D7F]))?\\s+([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,26})$`,
    'i'
  );

  const segments = normalized
    .split(',')
    .map((seg) => seg.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const qtyFirst = qtyFirstRegex.exec(seg);
    if (qtyFirst) {
      const qty = safePositivePrice(qtyFirst[1]);
      const name = titleCaseItemName(cleanParsedItemName(qtyFirst[3]));
      const matched = sheetByLower.get(name.toLowerCase());
      const rates = matched ? computeEffectiveItemRates(matched) : null;
      const unit = qtyFirst[2]
        ? normalizeWholesaleRateUnit(qtyFirst[2])
        : matched?.unit ?? 'crate';
      if (qty > 0 && name.length >= 2) {
        out.push({
          itemId: matched?.id || uuidv4(),
          name: matched?.name || name,
          unit,
          qty,
          wholesalePrice: rates ? rates.creditRate : 0,
          spotCashPrice: rates && rates.hasSpotDiscount ? rates.spotRate : null,
        });
      }
      continue;
    }

    itemFirstRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = itemFirstRegex.exec(seg)) !== null) {
      const name = titleCaseItemName(cleanParsedItemName(m[1]));
      const qty = safePositivePrice(m[2]);
      const matched = sheetByLower.get(name.toLowerCase());
      const rates = matched ? computeEffectiveItemRates(matched) : null;
      const unit = m[3] ? normalizeWholesaleRateUnit(m[3]) : matched?.unit ?? 'crate';
      if (qty > 0 && name.length >= 2) {
        out.push({
          itemId: matched?.id || uuidv4(),
          name: matched?.name || name,
          unit,
          qty,
          wholesalePrice: rates ? rates.creditRate : 0,
          spotCashPrice: rates && rates.hasSpotDiscount ? rates.spotRate : null,
        });
      }
    }
  }

  return out;
}

export function aggregateMorningOrders(
  orders: WholesaleMorningOrderDraft[],
  sheetItems: WholesaleRateItem[] = []
): MorningOrderConsolidationSummary {
  const sheetByLower = new Map<string, WholesaleRateItem>();
  for (const it of sheetItems) {
    sheetByLower.set(it.name.trim().toLowerCase(), it);
  }

  const rowMap = new Map<string, ConsolidatedPackingRow>();
  let totalUnits = 0;
  let totalSpotValue = 0;
  let totalCreditValue = 0;

  for (const order of orders) {
    const seenKeysInOrder = new Set<string>();
    for (const item of order.items) {
      const qty = safePositivePrice(item.qty);
      if (qty <= 0) continue;
      const cleanName = item.name.trim();
      const unit = normalizeWholesaleRateUnit(item.unit);
      const key = `${cleanName.toLowerCase()}::${unit}`;

      const matchedSheet = sheetByLower.get(cleanName.toLowerCase());
      const sheetRates = matchedSheet ? computeEffectiveItemRates(matchedSheet) : null;
      const creditRate =
        item.wholesalePrice > 0 ? item.wholesalePrice : sheetRates?.creditRate ?? 0;
      const spotRate =
        item.spotCashPrice && item.spotCashPrice > 0 && item.spotCashPrice < creditRate
          ? item.spotCashPrice
          : sheetRates?.hasSpotDiscount
            ? sheetRates.spotRate
            : creditRate;

      const lineCredit = round2(qty * creditRate);
      const lineSpot = round2(qty * spotRate);

      const existing = rowMap.get(key);
      if (existing) {
        existing.totalQty = round2(existing.totalQty + qty);
        existing.creditValue = round2(existing.creditValue + lineCredit);
        existing.spotValue = round2(existing.spotValue + lineSpot);
        if (!seenKeysInOrder.has(key)) {
          existing.orderCount += 1;
          seenKeysInOrder.add(key);
        }
      } else {
        rowMap.set(key, {
          key,
          name: cleanName,
          unit,
          totalQty: qty,
          orderCount: 1,
          spotValue: lineSpot,
          creditValue: lineCredit,
        });
        seenKeysInOrder.add(key);
      }

      totalUnits = round2(totalUnits + qty);
      totalCreditValue = round2(totalCreditValue + lineCredit);
      totalSpotValue = round2(totalSpotValue + lineSpot);
    }
  }

  const rows = Array.from(rowMap.values()).sort((a, b) => b.totalQty - a.totalQty);
  return {
    totalOrders: orders.length,
    totalUnits,
    totalSpotValue,
    totalCreditValue,
    rows,
  };
}

export async function loadPackedTallyKeys(wholesalerCode: string): Promise<string[]> {
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return [];
  const key = `${PACKED_TALLY_PREFIX}${code}:${todayDateString()}`;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePackedTallyKeys(
  wholesalerCode: string,
  keys: string[]
): Promise<void> {
  const code = normalizeWholesalerCode(wholesalerCode);
  if (!code) return;
  const storageKey = `${PACKED_TALLY_PREFIX}${code}:${todayDateString()}`;
  await AsyncStorage.setItem(storageKey, JSON.stringify(keys));
}

export function buildPackingTallySpeechText(
  summary: MorningOrderConsolidationSummary,
  packedKeys: string[],
  lang: VaaniLang
): string {
  const s = getWholesaleBridgeStrings(lang);
  const packedSet = new Set(packedKeys);
  const pendingRows = summary.rows.filter((r) => !packedSet.has(r.key));
  const targetRows = pendingRows.length > 0 ? pendingRows : summary.rows;
  if (targetRows.length === 0) {
    return s.speechPackingEmpty;
  }
  const intro = s.speechPackingIntro.replace('{orders}', String(summary.totalOrders));
  const parts = targetRows.slice(0, 20).map((row) =>
    s.speechPackingItem
      .replace('{qty}', String(row.totalQty))
      .replace('{unit}', s.unitLabels[row.unit] || row.unit)
      .replace('{name}', row.name)
  );
  return `${intro} ${parts.join(', ')}.`;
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
  draft: Omit<
    WholesaleMorningOrderDraft,
    'id' | 'createdAtIso' | 'estimatedTotal' | 'creditTotal' | 'spotCashTotal' | 'instantPaySavings'
  >;
  workspaceId: string;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
}): Promise<WholesaleMorningOrderDraft> {
  const cleanItems = params.draft.items.filter((it) => it.qty > 0 && it.wholesalePrice > 0);
  if (cleanItems.length === 0) {
    throw new Error('Select at least one item for the morning order.');
  }

  const settlementTier: WholesaleSettlementTier = params.draft.settlementTier || 'spot_cash';
  const creditTotal = round2(
    cleanItems.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0)
  );
  const spotCashTotal = round2(
    cleanItems.reduce((sum, it) => {
      const rate =
        it.spotCashPrice && it.spotCashPrice > 0 && it.spotCashPrice < it.wholesalePrice
          ? it.spotCashPrice
          : it.wholesalePrice;
      return sum + it.qty * rate;
    }, 0)
  );
  const instantPaySavings = Math.max(0, round2(creditTotal - spotCashTotal));
  const estimatedTotal = settlementTier === 'spot_cash' ? spotCashTotal : creditTotal;

  const fullDraft: WholesaleMorningOrderDraft = {
    ...params.draft,
    id: uuidv4(),
    items: cleanItems,
    settlementTier,
    creditTotal,
    spotCashTotal,
    instantPaySavings,
    estimatedTotal,
    createdAtIso: new Date().toISOString(),
  };

  // Persist local AsyncStorage draft history (never alters SQLite v28 columns)
  const key = `${DRAFTS_STORAGE_PREFIX}${params.workspaceId || 'default'}`;
  const existing = await listMorningOrderDrafts(params.workspaceId);
  const nextList = [fullDraft, ...existing].slice(0, 20);
  await AsyncStorage.setItem(key, JSON.stringify(nextList));

  // Feed into the wholesaler's Morning Order Consolidation & Packing Tally
  await recordIncomingWholesaleOrder({
    wholesalerCode: fullDraft.wholesalerCode,
    order: fullDraft,
  }).catch(() => {});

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
            expectedRate:
              settlementTier === 'spot_cash' &&
              it.spotCashPrice &&
              it.spotCashPrice > 0 &&
              it.spotCashPrice < it.wholesalePrice
                ? it.spotCashPrice
                : it.wholesalePrice,
          })),
          status: 'draft',
          notes: `B2B Rate Bridge (${fullDraft.wholesalerCode}) · ${settlementTier === 'spot_cash' ? 'Spot Cash/UPI' : 'Credit/Khata'}`,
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
  settlementTier?: WholesaleSettlementTier;
  lang: VaaniLang;
}): string {
  const s = getWholesaleBridgeStrings(params.lang);
  const tier: WholesaleSettlementTier = params.settlementTier || 'spot_cash';
  const tierLabel = tier === 'spot_cash' ? s.spotCashShort : s.creditRateShort;

  const creditTotal = round2(
    params.items.reduce((sum, it) => sum + it.qty * it.wholesalePrice, 0)
  );
  const spotTotal = round2(
    params.items.reduce((sum, it) => {
      const rate =
        it.spotCashPrice && it.spotCashPrice > 0 && it.spotCashPrice < it.wholesalePrice
          ? it.spotCashPrice
          : it.wholesalePrice;
      return sum + it.qty * rate;
    }, 0)
  );
  const activeTotal = tier === 'spot_cash' ? spotTotal : creditTotal;
  const savings = tier === 'spot_cash' ? Math.max(0, round2(creditTotal - spotTotal)) : 0;

  const lines = params.items.map((it, idx) => {
    const unitRate =
      tier === 'spot_cash' &&
      it.spotCashPrice &&
      it.spotCashPrice > 0 &&
      it.spotCashPrice < it.wholesalePrice
        ? it.spotCashPrice
        : it.wholesalePrice;
    return `${idx + 1}. ${it.name} - ${it.qty} ${s.unitLabels[it.unit]} x ₹${unitRate} = ₹${round2(
      it.qty * unitRate
    )}`;
  });

  const out = [
    `${s.waOrderHeading} (${params.wholesalerShopName})`,
    s.waOrderFromLine
      .replace('{retailer}', params.retailerName)
      .replace('{shop}', params.retailerShopName)
      .replace('{phone}', params.retailerPhone),
    s.waOrderCodeLine.replace('{code}', params.wholesalerCode),
    s.waOrderTierLine.replace('{tier}', tierLabel),
    '',
    ...lines,
    '',
    s.waOrderTotalLine.replace('{total}', String(activeTotal)),
  ];

  if (savings > 0) {
    out.push(s.instantPaySavingsLine.replace('{amount}', String(savings)));
  }

  return out.join('\n');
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
    const rates = computeEffectiveItemRates(item);
    const parts: string[] = [
      s.speechItemPhrase
        .replace('{name}', item.name)
        .replace('{price}', String(rates.creditRate))
        .replace('{unit}', unitWord),
    ];

    if (rates.isFlashClearance) {
      parts.push(s.speechClearancePhrase);
    }
    if (rates.hasSpotDiscount) {
      parts.push(s.speechSpotCashPhrase.replace('{price}', String(rates.spotRate)));
    }
    if (item.stockStatus === 'sold_out') {
      parts.push(s.speechSoldOutPhrase);
    } else if (item.stockStatus === 'low_stock' && item.availableQty != null && item.availableQty > 0) {
      parts.push(
        s.speechLowStockPhrase
          .replace('{qty}', String(item.availableQty))
          .replace('{unit}', unitWord)
      );
    }

    const delta = computeRateDelta(item);
    if (delta.direction === 'up') {
      parts.push(s.speechUpPhrase.replace('{diff}', String(delta.diff)));
    } else if (delta.direction === 'down') {
      parts.push(s.speechDownPhrase.replace('{diff}', String(delta.diff)));
    } else if (delta.direction === 'same') {
      parts.push(s.speechSamePhrase);
    }

    return `${parts.join(', ')}.`;
  });
  return `${intro} ${itemSentences.join(' ')}`;
}
