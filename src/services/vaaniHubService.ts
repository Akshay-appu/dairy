import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { get as rtdbGet, ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { doc as fsDoc, getDoc as fsGetDoc, setDoc as fsSetDoc } from 'firebase/firestore';
import {
  computeCustomerKhataKey,
  getDailyGallaSummary,
  listCustomerBills,
  listCustomerKhataSummaries,
} from '../db/customerBillsRepo';
import { listFinanceEntries } from '../db/financeRepo';
import { cleanIndianPhone, listPurchaseOrders } from '../db/wholesaleOrdersRepo';
import { db as firestoreDb, isFirebaseConfigured, rtdb } from '../firebase/config';
import { todayDateString } from '../utils/format';
import { uuidv4 } from '../utils/uuid';
import type { VaaniLang } from '../vaani/types';
import { getVaaniHubStrings, type KhataAgingBucketKey } from '../vaani/vaaniHubI18n';
import {
  normalizeWholesaleRateUnit,
  type WholesaleRateUnit,
} from './wholesaleBridgeService';

export interface KhataRecoveryRecord {
  customerKey: string;
  customerName: string;
  customerPhone: string | null;
  totalBalanceDue: number;
  pendingBillsCount: number;
  daysOverdue: number;
  oldestPendingAt: string;
  lastActivityAt: string;
}

export interface EveningProfitBrief {
  dateYmd: string;
  billsCount: number;
  totalSales: number;
  cashCollected: number;
  upiCollected: number;
  purchaseCost: number;
  newCreditGiven: number;
  estimatedNetProfit: number;
}

export interface HarvestMatchPost {
  id: string;
  crop: string;
  qty: number;
  reservedQty: number;
  unit: WholesaleRateUnit;
  expectedPrice: number;
  villageMandiNote: string;
  farmerName: string;
  farmerPhone: string;
  createdAtIso: string;
  workspaceId: string;
}

export interface MandiPoolMember {
  id: string;
  name: string;
  qty: number;
  shareCost: number;
  joinedAtIso: string;
}

export interface MandiGroupPool {
  id: string;
  itemName: string;
  targetQty: number;
  claimedQty: number;
  unit: WholesaleRateUnit;
  unitRate: number;
  mandiNote: string;
  organizerName: string;
  organizerUpiId: string;
  organizerPhone: string;
  members: MandiPoolMember[];
  createdAtIso: string;
  workspaceId: string;
}

export interface ParsedBillScaleLine {
  name: string;
  qty: number;
  unit: WholesaleRateUnit;
  rate: number;
  subtotal: number;
}

export interface ParsedBillScaleReading {
  items: ParsedBillScaleLine[];
  detectedWeightKg: number | null;
  totalAmount: number;
  rawText: string;
}

const HARVESTS_STORAGE_KEY = '@bs_vaani_hub_harvests_v1';
const POOLS_STORAGE_KEY = '@bs_vaani_hub_pools_v1';
const CLOUD_TIMEOUT_MS = 4000;

const INDIC_DIGIT_MAP: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4', '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4', '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9',
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
  '൦': '0', '൧': '1', '൨': '2', '൩': '3', '൪': '4', '൫': '5', '൬': '6', '൭': '7', '൮': '8', '൯': '9',
};

function normalizeDigits(raw: string): string {
  return raw.replace(/[०-९೦-೯౦-౯௦-௯൦-൯]/g, (ch) => INDIC_DIGIT_MAP[ch] ?? ch);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safePos(n: unknown): number {
  const num = Number(n);
  return Number.isFinite(num) && num > 0 ? round2(num) : 0;
}

function titleCase(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((w) => (w && /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

async function withTimeout<T>(promise: Promise<T>, ms: number = CLOUD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('cloud_timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function pushCloudListBestEffort<T>(path: string, docId: string, items: T[]): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const payload = { items: items.slice(0, 80), updatedAtIso: new Date().toISOString() };
  if (rtdb) {
    try {
      await withTimeout(rtdbSet(rtdbRef(rtdb, `vaaniHub/${path}`), payload));
      return true;
    } catch {
      // fall through
    }
  }
  if (firestoreDb) {
    try {
      await withTimeout(fsSetDoc(fsDoc(firestoreDb, 'vaaniHub', docId), payload, { merge: true }));
      return true;
    } catch {
      // offline fallback
    }
  }
  return false;
}

async function pullCloudListBestEffort<T>(path: string, docId: string): Promise<T[] | null> {
  if (!isFirebaseConfigured) return null;
  if (rtdb) {
    try {
      const snap = await withTimeout(rtdbGet(rtdbRef(rtdb, `vaaniHub/${path}`)));
      if (snap.exists()) {
        const val = snap.val() as { items?: T[] };
        if (Array.isArray(val?.items)) return val.items;
      }
    } catch {
      // fall through
    }
  }
  if (firestoreDb) {
    try {
      const snap = await withTimeout(fsGetDoc(fsDoc(firestoreDb, 'vaaniHub', docId)));
      if (snap.exists()) {
        const val = snap.data() as { items?: T[] };
        if (Array.isArray(val?.items)) return val.items;
      }
    } catch {
      // offline fallback
    }
  }
  return null;
}

// ============================================================================
// 1. KHATA RECOVERY + AGING BUCKETS (7d+, 15d+, 30d+)
// ============================================================================

export async function loadKhataRecoveryList(
  db: SQLite.SQLiteDatabase | null,
  workspaceId: string = 'default'
): Promise<KhataRecoveryRecord[]> {
  if (!db) return [];
  const [summaries, bills] = await Promise.all([
    listCustomerKhataSummaries(db, workspaceId).catch(() => []),
    listCustomerBills(db, workspaceId, 500).catch(() => []),
  ]);

  const oldestUnpaidByKey = new Map<string, string>();
  for (const bill of bills) {
    if (bill.status === 'cancelled' || bill.balanceDue <= 0) continue;
    const key = computeCustomerKhataKey(bill);
    if (!key) continue;
    const existing = oldestUnpaidByKey.get(key);
    if (!existing || bill.createdAt < existing) {
      oldestUnpaidByKey.set(key, bill.createdAt);
    }
  }

  const nowMs = Date.now();
  return summaries
    .filter((sum) => sum.totalBalanceDue > 0)
    .map((sum) => {
      const oldestAt = oldestUnpaidByKey.get(sum.customerKey) || sum.lastActivityAt;
      const parsedMs = Date.parse(oldestAt);
      const daysOverdue = Number.isFinite(parsedMs)
        ? Math.max(0, Math.floor((nowMs - parsedMs) / (1000 * 60 * 60 * 24)))
        : 0;
      return {
        customerKey: sum.customerKey,
        customerName: sum.customerName,
        customerPhone: sum.customerPhone,
        totalBalanceDue: sum.totalBalanceDue,
        pendingBillsCount: sum.pendingBillsCount,
        daysOverdue,
        oldestPendingAt: oldestAt,
        lastActivityAt: sum.lastActivityAt,
      };
    })
    .sort((a, b) => {
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return b.totalBalanceDue - a.totalBalanceDue;
    });
}

export function filterKhataByBucket(
  records: KhataRecoveryRecord[],
  bucket: KhataAgingBucketKey
): KhataRecoveryRecord[] {
  if (bucket === '30d') return records.filter((r) => r.daysOverdue >= 30);
  if (bucket === '15d') return records.filter((r) => r.daysOverdue >= 15);
  if (bucket === '7d') return records.filter((r) => r.daysOverdue >= 7);
  return records;
}

export function buildKhataReminderWhatsAppText(params: {
  customerName: string;
  shopName: string;
  totalBalance: number;
  payAmount: number;
  daysOverdue: number;
  upiUri?: string | null;
  lang: VaaniLang;
}): string {
  const s = getVaaniHubStrings(params.lang);
  const lines = [
    s.khataWaHeading,
    s.khataWaBody
      .replace('{name}', params.customerName)
      .replace('{shop}', params.shopName)
      .replace('{balance}', String(round2(params.totalBalance)))
      .replace('{days}', String(params.daysOverdue))
      .replace('{amount}', String(round2(params.payAmount))),
  ];
  if (params.upiUri) {
    lines.push('', s.khataWaPayLinkLine.replace('{uri}', params.upiUri));
  }
  return lines.join('\n');
}

export function buildKhataReminderSpeechText(params: {
  customerName: string;
  shopName: string;
  totalBalance: number;
  payAmount: number;
  lang: VaaniLang;
}): string {
  const s = getVaaniHubStrings(params.lang);
  return s.khataSpeechReminder
    .replace('{name}', params.customerName)
    .replace('{shop}', params.shopName)
    .replace('{balance}', String(round2(params.totalBalance)))
    .replace('{amount}', String(round2(params.payAmount)));
}

// ============================================================================
// 2. EVENING 30-SEC SPOKEN PROFIT BRIEF
// ============================================================================

export async function computeEveningProfitBrief(
  db: SQLite.SQLiteDatabase | null,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<EveningProfitBrief> {
  const todayYmd = todayDateString();
  if (!db) {
    return {
      dateYmd: todayYmd,
      billsCount: 0,
      totalSales: 0,
      cashCollected: 0,
      upiCollected: 0,
      purchaseCost: 0,
      newCreditGiven: 0,
      estimatedNetProfit: 0,
    };
  }

  const [galla, financeEntries, purchaseOrders] = await Promise.all([
    getDailyGallaSummary(db, workspaceId, todayYmd).catch(() => null),
    listFinanceEntries(db, ownerId, workspaceId).catch(() => []),
    listPurchaseOrders(db, workspaceId, 80).catch(() => []),
  ]);

  const totalSales = round2(galla?.netProduceSales ?? 0);
  const cashCollected = round2(galla?.cashCollected ?? 0);
  const upiCollected = round2(galla?.upiCollected ?? 0);
  const newCreditGiven = round2(galla?.newUdhaarGiven ?? 0);
  const billsCount = galla?.billsCount ?? 0;

  const todayExpenses = round2(
    financeEntries
      .filter((f) => f.type === 'expense' && String(f.date || '').startsWith(todayYmd))
      .reduce((sum, f) => sum + (Number(f.amount) || 0), 0)
  );

  const todayPoCost = round2(
    purchaseOrders
      .filter((po) => po.status !== 'cancelled' && String(po.orderedAt || '').startsWith(todayYmd))
      .reduce((sum, po) => sum + (Number(po.actualTotal ?? po.expectedTotal) || 0), 0)
  );

  const trackedCogs = round2(galla?.trackedCostOfGoods ?? 0);
  const purchaseCost =
    trackedCogs > 0 ? round2(trackedCogs + todayExpenses) : round2(todayPoCost + todayExpenses);

  const estimatedNetProfit =
    galla && galla.trackedItemsCount > 0
      ? round2(galla.estimatedNetProfit - todayExpenses)
      : round2(totalSales - purchaseCost);

  return {
    dateYmd: todayYmd,
    billsCount,
    totalSales,
    cashCollected,
    upiCollected,
    purchaseCost,
    newCreditGiven,
    estimatedNetProfit,
  };
}

export function buildEveningProfitSpeechText(
  brief: EveningProfitBrief,
  shopName: string,
  lang: VaaniLang
): string {
  const s = getVaaniHubStrings(lang);
  if (brief.totalSales === 0 && brief.purchaseCost === 0 && brief.billsCount === 0) {
    return s.profitSpeechZero.replace('{shop}', shopName);
  }
  return s.profitSpeechScript
    .replace('{shop}', shopName)
    .replace('{bills}', String(brief.billsCount))
    .replace('{sales}', String(brief.totalSales))
    .replace('{cash}', String(brief.cashCollected))
    .replace('{upi}', String(brief.upiCollected))
    .replace('{cost}', String(brief.purchaseCost))
    .replace('{udhaar}', String(brief.newCreditGiven))
    .replace('{profit}', String(brief.estimatedNetProfit));
}

// ============================================================================
// 3. HARVEST-TO-SHOP DIRECT MATCH
// ============================================================================

export async function loadHarvestMatchPosts(): Promise<{
  posts: HarvestMatchPost[];
  syncSource: 'cloud' | 'local';
}> {
  let localPosts: HarvestMatchPost[] = [];
  try {
    const raw = await AsyncStorage.getItem(HARVESTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HarvestMatchPost[];
      if (Array.isArray(parsed)) localPosts = parsed;
    }
  } catch {
    localPosts = [];
  }

  const cloudPosts = await pullCloudListBestEffort<HarvestMatchPost>('harvestMatches', 'harvestMatches');
  if (cloudPosts && cloudPosts.length > 0) {
    const byId = new Map<string, HarvestMatchPost>();
    for (const p of [...cloudPosts, ...localPosts]) {
      if (p?.id && !byId.has(p.id)) byId.set(p.id, p);
    }
    const merged = Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
    );
    await AsyncStorage.setItem(HARVESTS_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
    return { posts: merged, syncSource: 'cloud' };
  }

  return { posts: localPosts, syncSource: 'local' };
}

async function persistHarvestPosts(posts: HarvestMatchPost[]): Promise<'cloud' | 'local'> {
  await AsyncStorage.setItem(HARVESTS_STORAGE_KEY, JSON.stringify(posts.slice(0, 80)));
  const ok = await pushCloudListBestEffort('harvestMatches', 'harvestMatches', posts);
  return ok ? 'cloud' : 'local';
}

export async function createHarvestMatchPost(
  current: HarvestMatchPost[],
  input: {
    crop: string;
    qty: number;
    unit: WholesaleRateUnit;
    expectedPrice: number;
    villageMandiNote?: string;
    farmerName: string;
    farmerPhone?: string;
    workspaceId: string;
  }
): Promise<{ posts: HarvestMatchPost[]; created: HarvestMatchPost; syncSource: 'cloud' | 'local' }> {
  const crop = input.crop.trim();
  const qty = safePos(input.qty);
  const expectedPrice = safePos(input.expectedPrice);
  if (!crop || qty <= 0 || expectedPrice <= 0) {
    throw new Error('Invalid harvest lot fields.');
  }
  const created: HarvestMatchPost = {
    id: uuidv4(),
    crop,
    qty,
    reservedQty: 0,
    unit: normalizeWholesaleRateUnit(input.unit),
    expectedPrice,
    villageMandiNote: String(input.villageMandiNote ?? '').trim(),
    farmerName: input.farmerName.trim() || 'Farmer',
    farmerPhone: cleanIndianPhone(input.farmerPhone),
    createdAtIso: new Date().toISOString(),
    workspaceId: input.workspaceId || 'default',
  };
  const next = [created, ...current];
  const syncSource = await persistHarvestPosts(next);
  return { posts: next, created, syncSource };
}

export async function reserveHarvestCrates(
  current: HarvestMatchPost[],
  postId: string,
  reserveQty: number
): Promise<{ posts: HarvestMatchPost[]; updated: HarvestMatchPost | null; syncSource: 'cloud' | 'local' }> {
  const qty = safePos(reserveQty);
  if (qty <= 0) return { posts: current, updated: null, syncSource: 'local' };
  let updated: HarvestMatchPost | null = null;
  const next = current.map((post) => {
    if (post.id !== postId) return post;
    const rem = Math.max(0, round2(post.qty - post.reservedQty));
    if (qty > rem) return post;
    updated = {
      ...post,
      reservedQty: round2(post.reservedQty + qty),
    };
    return updated;
  });
  if (!updated) return { posts: current, updated: null, syncSource: 'local' };
  const syncSource = await persistHarvestPosts(next);
  return { posts: next, updated, syncSource };
}

export async function deleteHarvestMatchPost(
  current: HarvestMatchPost[],
  postId: string
): Promise<{ posts: HarvestMatchPost[]; syncSource: 'cloud' | 'local' }> {
  const next = current.filter((p) => p.id !== postId);
  const syncSource = await persistHarvestPosts(next);
  return { posts: next, syncSource };
}

const HUB_UNIT_TOKEN =
  '(?:kg|kgs|kilo|kilos|crate|crates|crt|bag|bags|sack|sacks|bori|quintal|quintals|qtl|ltr|litre|litres|liter|liters|l|pcs|pc|piece|pieces|nos|ಕೆಜಿ|ಕ್ರೇಟ್|ಚೀಲ|ಕ್ವಿಂಟಾಲ್|ಲೀಟರ್|ನಗ|కిలో|క్రేట్|బస్తా|క్వింటాల్|లీటర్|నగ|கிலோ|கிரேட்|மூட்டை|குவிண்டால்|லிட்டர்|எண்|കിലോ|ക്രേറ്റ്|ചാക്ക്|ക്വിന്റൽ|ലിറ്റർ|എണ്ണം|किलो|क्रेट|बोरी|क्विंटल|लीटर|पीस)';

export function parseSpokenLotPrompt(raw: string): {
  name?: string;
  qty?: number;
  unit?: WholesaleRateUnit;
  price?: number;
  note?: string;
} {
  const clean = normalizeDigits(raw).trim();
  if (!clean) return {};
  const rx = new RegExp(
    `^([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,24}?)\\s+(\\d+(?:\\.\\d+)?)\\s*(?:(${HUB_UNIT_TOKEN})(?![a-zA-Z\\u0900-\\u0D7F]))?(?:\\s*(?:@|at|for|₹|rs\\.?|rupees?)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:₹|rs\\.?|rupees?|ರೂಪಾಯಿ|रुपये|రూపాయలు|ரூபாய்|രൂപ)?)?(.*)$`,
    'i'
  );
  const m = rx.exec(clean);
  if (!m) {
    return { name: titleCase(clean) };
  }
  const name = titleCase(m[1]);
  const qty = safePos(m[2]);
  const unit = m[3] ? normalizeWholesaleRateUnit(m[3]) : undefined;
  const price = m[4] ? safePos(m[4]) : undefined;
  const note = m[5]
    ? m[5].replace(/^(?:at|in|from|near|₹|rs\.?|rupees?|,|-)+\s*/i, '').trim()
    : '';
  return {
    ...(name ? { name } : {}),
    ...(qty > 0 ? { qty } : {}),
    ...(unit ? { unit } : {}),
    ...(price && price > 0 ? { price } : {}),
    ...(note ? { note } : {}),
  };
}

// ============================================================================
// 4. GROUP-BUY / MANDI POOL
// ============================================================================

export async function loadMandiGroupPools(): Promise<{
  pools: MandiGroupPool[];
  syncSource: 'cloud' | 'local';
}> {
  let localPools: MandiGroupPool[] = [];
  try {
    const raw = await AsyncStorage.getItem(POOLS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MandiGroupPool[];
      if (Array.isArray(parsed)) localPools = parsed;
    }
  } catch {
    localPools = [];
  }

  const cloudPools = await pullCloudListBestEffort<MandiGroupPool>('mandiPools', 'mandiPools');
  if (cloudPools && cloudPools.length > 0) {
    const byId = new Map<string, MandiGroupPool>();
    for (const p of [...cloudPools, ...localPools]) {
      if (p?.id && !byId.has(p.id)) byId.set(p.id, p);
    }
    const merged = Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
    );
    await AsyncStorage.setItem(POOLS_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
    return { pools: merged, syncSource: 'cloud' };
  }

  return { pools: localPools, syncSource: 'local' };
}

async function persistMandiPools(pools: MandiGroupPool[]): Promise<'cloud' | 'local'> {
  await AsyncStorage.setItem(POOLS_STORAGE_KEY, JSON.stringify(pools.slice(0, 80)));
  const ok = await pushCloudListBestEffort('mandiPools', 'mandiPools', pools);
  return ok ? 'cloud' : 'local';
}

export async function createMandiGroupPool(
  current: MandiGroupPool[],
  input: {
    itemName: string;
    targetQty: number;
    unit: WholesaleRateUnit;
    unitRate: number;
    mandiNote?: string;
    organizerName: string;
    organizerUpiId?: string;
    organizerPhone?: string;
    workspaceId: string;
  }
): Promise<{ pools: MandiGroupPool[]; created: MandiGroupPool; syncSource: 'cloud' | 'local' }> {
  const itemName = input.itemName.trim();
  const targetQty = safePos(input.targetQty);
  const unitRate = safePos(input.unitRate);
  if (!itemName || targetQty <= 0 || unitRate <= 0) {
    throw new Error('Invalid mandi pool fields.');
  }
  const created: MandiGroupPool = {
    id: uuidv4(),
    itemName,
    targetQty,
    claimedQty: 0,
    unit: normalizeWholesaleRateUnit(input.unit),
    unitRate,
    mandiNote: String(input.mandiNote ?? '').trim(),
    organizerName: input.organizerName.trim() || 'Organizer',
    organizerUpiId: String(input.organizerUpiId ?? '').trim(),
    organizerPhone: cleanIndianPhone(input.organizerPhone),
    members: [],
    createdAtIso: new Date().toISOString(),
    workspaceId: input.workspaceId || 'default',
  };
  const next = [created, ...current];
  const syncSource = await persistMandiPools(next);
  return { pools: next, created, syncSource };
}

export async function joinMandiGroupPool(
  current: MandiGroupPool[],
  poolId: string,
  memberName: string,
  claimQty: number
): Promise<{
  pools: MandiGroupPool[];
  member: MandiPoolMember | null;
  pool: MandiGroupPool | null;
  syncSource: 'cloud' | 'local';
}> {
  const cleanName = memberName.trim();
  const qty = safePos(claimQty);
  if (!cleanName || qty <= 0) {
    return { pools: current, member: null, pool: null, syncSource: 'local' };
  }
  let createdMember: MandiPoolMember | null = null;
  let updatedPool: MandiGroupPool | null = null;
  const next = current.map((pool) => {
    if (pool.id !== poolId) return pool;
    const rem = Math.max(0, round2(pool.targetQty - pool.claimedQty));
    if (qty > rem) return pool;
    createdMember = {
      id: uuidv4(),
      name: cleanName,
      qty,
      shareCost: round2(qty * pool.unitRate),
      joinedAtIso: new Date().toISOString(),
    };
    updatedPool = {
      ...pool,
      claimedQty: round2(pool.claimedQty + qty),
      members: [createdMember, ...(pool.members || [])],
    };
    return updatedPool;
  });
  if (!createdMember || !updatedPool) {
    return { pools: current, member: null, pool: null, syncSource: 'local' };
  }
  const syncSource = await persistMandiPools(next);
  return { pools: next, member: createdMember, pool: updatedPool, syncSource };
}

export async function deleteMandiGroupPool(
  current: MandiGroupPool[],
  poolId: string
): Promise<{ pools: MandiGroupPool[]; syncSource: 'cloud' | 'local' }> {
  const next = current.filter((p) => p.id !== poolId);
  const syncSource = await persistMandiPools(next);
  return { pools: next, syncSource };
}

export function buildMandiPoolSpeechText(pool: MandiGroupPool, lang: VaaniLang): string {
  const s = getVaaniHubStrings(lang);
  const rem = Math.max(0, round2(pool.targetQty - pool.claimedQty));
  return s.poolSpeechSummary
    .replace('{item}', pool.itemName)
    .replace('{rate}', String(pool.unitRate))
    .replace('{unit}', pool.unit)
    .replace('{claimed}', String(pool.claimedQty))
    .replace('{target}', String(pool.targetQty))
    .replace('{rem}', String(rem));
}

// ============================================================================
// 5. CAMERA BILL & SCALE READER PARSER
// ============================================================================

export function parseBillAndScaleText(rawText: string): ParsedBillScaleReading {
  const normalized = normalizeDigits(rawText).trim();
  if (!normalized) {
    return { items: [], detectedWeightKg: null, totalAmount: 0, rawText };
  }

  // Detect digital weighing scale weight (e.g. "Scale 42.5 kg", "Wt: 18.2 kg", "Weight 25 kg")
  let detectedWeightKg: number | null = null;
  const scaleMatch =
    /(?:scale|wt\.?|weight|ತೂಕ|वजन|తూకం|எடை|തൂക്കം)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|ಕೆಜಿ|किलो|కిలో|கிலோ|കിലോ)?/i.exec(
      normalized
    );
  if (scaleMatch) {
    const w = safePos(scaleMatch[1]);
    if (w > 0) detectedWeightKg = w;
  }

  // Detect explicit bill total (e.g. "Total ₹1700", "Grand Total: 1250")
  let explicitTotal = 0;
  const totalMatch =
    /(?:grand\s+total|net\s+total|total|bill\s+amount|ಒಟ್ಟು|कुल|మొత్తం|மொத்தம்|ആകെ)\s*[:=-]?\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)/i.exec(
      normalized
    );
  if (totalMatch) {
    explicitTotal = safePos(totalMatch[1]);
  }

  // Parse itemized lines: "Tomato 12 kg @ 28", "Onion 15 kg 34", "Urea 2 bag ₹540"
  const segments = normalized
    .replace(/[;|\n]+/g, ',')
    .split(',')
    .map((seg) => seg.trim())
    .filter(Boolean);

  const items: ParsedBillScaleLine[] = [];
  const lineWithQtyRateRx = new RegExp(
    `([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,26}?)\\s+(\\d+(?:\\.\\d+)?)\\s*(${HUB_UNIT_TOKEN})(?![a-zA-Z\\u0900-\\u0D7F])\\s*(?:@|x|\\*|at|rate|₹|rs\\.?|-|:)?\\s*(?:₹|rs\\.?)?\\s*(\\d+(?:\\.\\d+)?)`,
    'i'
  );
  const simplePairRx =
    /([a-zA-Z\u0900-\u0D7F][a-zA-Z\u0900-\u0D7F\s-]{1,26}?)\s*(?:@|:|-|₹|rs\.?)\s*(\d+(?:\.\d+)?)/i;

  for (const seg of segments) {
    if (/^(?:grand\s+total|net\s+total|total|bill\s+amount|ಒಟ್ಟು|कुल|మొత్తం|மொத்தம்|ആകെ)\b/i.test(seg)) {
      continue;
    }
    const strippedSeg = seg
      .replace(
        /^(?:scale|wt\.?|weight|ತೂಕ|वजन|తూకం|எடை|തൂക്കം)\s*[:=-]?\s*/i,
        ''
      )
      .trim();

    // Support "42.5 kg Tomato @ 28" (scale weight first, then item & rate)
    const weightFirstRx = new RegExp(
      `^(\\d+(?:\\.\\d+)?)\\s*(${HUB_UNIT_TOKEN})(?![a-zA-Z\\u0900-\\u0D7F])\\s+([a-zA-Z\\u0900-\\u0D7F][a-zA-Z\\u0900-\\u0D7F\\s-]{1,26}?)\\s*(?:@|x|\\*|at|₹|rs\\.?|-|:)?\\s*(?:₹|rs\\.?)?\\s*(\\d+(?:\\.\\d+)?)`,
      'i'
    );
    const wf = weightFirstRx.exec(strippedSeg);
    if (wf) {
      const qty = safePos(wf[1]);
      const unit = normalizeWholesaleRateUnit(wf[2]);
      const name = titleCase(wf[3]);
      const rate = safePos(wf[4]);
      if (qty > 0 && rate > 0 && name.length >= 2) {
        if (detectedWeightKg == null && unit === 'kg') detectedWeightKg = qty;
        items.push({ name, qty, unit, rate, subtotal: round2(qty * rate) });
        continue;
      }
    }

    const qr = lineWithQtyRateRx.exec(strippedSeg);
    if (qr) {
      const name = titleCase(qr[1]);
      const qty = safePos(qr[2]);
      const unit = normalizeWholesaleRateUnit(qr[3]);
      const rate = safePos(qr[4]);
      if (qty > 0 && rate > 0 && name.length >= 2) {
        if (detectedWeightKg == null && unit === 'kg') detectedWeightKg = qty;
        items.push({ name, qty, unit, rate, subtotal: round2(qty * rate) });
        continue;
      }
    }

    const sp = simplePairRx.exec(strippedSeg);
    if (sp) {
      const name = titleCase(sp[1]);
      const rate = safePos(sp[2]);
      if (rate > 0 && name.length >= 2 && !/^(?:scale|wt|weight|total)$/i.test(name)) {
        items.push({ name, qty: 1, unit: 'pcs', rate, subtotal: rate });
      }
    }
  }

  const summedItems = round2(items.reduce((sum, it) => sum + it.subtotal, 0));
  const totalAmount = summedItems > 0 ? summedItems : explicitTotal;

  return {
    items,
    detectedWeightKg,
    totalAmount,
    rawText,
  };
}

export function buildBillScaleSpeechText(
  reading: ParsedBillScaleReading,
  lang: VaaniLang
): string {
  const s = getVaaniHubStrings(lang);
  if (reading.items.length === 0 && reading.detectedWeightKg == null && reading.totalAmount === 0) {
    return s.readerSpeechEmpty;
  }
  const parts: string[] = [s.readerSpeechIntro];
  if (reading.detectedWeightKg != null) {
    parts.push(s.readerSpeechWeight.replace('{weight}', String(reading.detectedWeightKg)));
  }
  if (reading.items.length > 0 || reading.totalAmount > 0) {
    parts.push(
      s.readerSpeechTotal
        .replace('{total}', String(reading.totalAmount))
        .replace('{count}', String(reading.items.length))
    );
  }
  return parts.join(' ');
}
