import type {
  BillContainerType,
  BillPaymentMethod,
  BillPaymentMode,
  CustomerBillItem,
} from '../db/customerBillsRepo';
import type { FarmProfile } from '../db/schema';

export const CUSTOMER_BILL_BASE_URL = 'https://app.bhoomishakti.in/';

export type ResolvedShopIdentity = {
  shopName: string;
  ownerName: string;
  shopPhone: string;
};

export function resolveShopIdentity(
  farmProfile?: Pick<FarmProfile, 'shopName' | 'ownerName' | 'shopPhone' | 'farmName' | 'farmerName'> | null,
  workspaceName?: string
): ResolvedShopIdentity {
  const shopName =
    farmProfile?.shopName?.trim() ||
    farmProfile?.farmName?.trim() ||
    workspaceName?.trim() ||
    'BS Diary';
  const ownerName =
    farmProfile?.ownerName?.trim() ||
    farmProfile?.farmerName?.trim() ||
    '';
  const shopPhone = farmProfile?.shopPhone?.trim() || '';
  return { shopName, ownerName, shopPhone };
}

export type SharedCustomerBillPayload = {
  billCode: string;
  shopName: string;
  ownerName?: string;
  shopPhone?: string;
  customerName?: string;
  date: string;
  totalAmount: number;
  upiId?: string;
  items: CustomerBillItem[];
  subtotalAmount?: number;
  discountAmount?: number;
  paymentMode?: BillPaymentMode;
  paymentMethod?: BillPaymentMethod;
  cashPaidAmount?: number;
  upiPaidAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  containerType?: BillContainerType;
  containerQty?: number;
  containerDepositPerUnit?: number;
  containerDepositTotal?: number;
  containerReturnBy?: string;
  walletUsed?: number;
  walletCredited?: number;
  walletBalanceAfter?: number;
};

type CompactBillPayload = {
  v: 1;
  c: string;
  sn?: string;
  on?: string;
  sp?: string;
  s?: string;
  n?: string;
  d: string;
  t: number;
  u?: string;
  i: [string, number, number][];
  sb?: number;
  da?: number;
  pm?: BillPaymentMode;
  pmt?: BillPaymentMethod;
  cp?: number;
  up?: number;
  pa?: number;
  bd?: number;
  ct?: 'g' | 'c';
  cq?: number;
  cd?: number;
  cdt?: number;
  cr?: string;
  wu?: number;
  wc?: number;
  wb?: number;
};

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const c0 = b0 >> 2;
    const c1 = ((b0 & 0x03) << 4) | (b1 >> 4);
    const c2 = ((b1 & 0x0f) << 2) | (b2 >> 6);
    const c3 = b2 & 0x3f;

    out += BASE64_CHARS[c0] + BASE64_CHARS[c1];
    if (hasB1) out += BASE64_CHARS[c2];
    if (hasB2) out += BASE64_CHARS[c3];
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  const len = clean.length;
  const byteLen = Math.floor((len * 3) / 4);
  const bytes = new Uint8Array(byteLen);
  let p = 0;

  for (let i = 0; i < len; i += 4) {
    const e0 = BASE64_CHARS.indexOf(clean[i] ?? 'A');
    const e1 = BASE64_CHARS.indexOf(clean[i + 1] ?? 'A');
    const e2 = i + 2 < len ? BASE64_CHARS.indexOf(clean[i + 2]) : -1;
    const e3 = i + 3 < len ? BASE64_CHARS.indexOf(clean[i + 3]) : -1;

    if (e0 < 0 || e1 < 0) break;
    if (p < byteLen) bytes[p++] = (e0 << 2) | (e1 >> 4);
    if (e2 >= 0 && p < byteLen) bytes[p++] = ((e1 & 0x0f) << 4) | (e2 >> 2);
    if (e3 >= 0 && p < byteLen) bytes[p++] = ((e2 & 0x03) << 6) | e3;
  }

  return bytes;
}

function encodeUtf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i += 1) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

function decodeUtf8Bytes(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(binary));
}

export function encodeBillReceiptPayload(payload: SharedCustomerBillPayload): string {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const cleanShop = payload.shopName.trim() || 'BS Diary';
  const compact: CompactBillPayload = {
    v: 1,
    c: payload.billCode.trim(),
    sn: cleanShop,
    ...(payload.ownerName?.trim() ? { on: payload.ownerName.trim() } : {}),
    ...(payload.shopPhone?.trim() ? { sp: payload.shopPhone.trim() } : {}),
    ...(payload.customerName?.trim() ? { n: payload.customerName.trim() } : {}),
    d: payload.date,
    t: r2(payload.totalAmount),
    ...(payload.upiId?.trim() ? { u: payload.upiId.trim() } : {}),
    i: payload.items.map(item => [
      item.name.trim(),
      item.qty > 0 ? item.qty : 1,
      r2(item.price),
    ]),
    ...(payload.subtotalAmount != null && payload.subtotalAmount > 0
      ? { sb: r2(payload.subtotalAmount) }
      : {}),
    ...(payload.discountAmount != null && payload.discountAmount > 0
      ? { da: r2(payload.discountAmount) }
      : {}),
    ...(payload.paymentMode && payload.paymentMode !== 'paid'
      ? { pm: payload.paymentMode }
      : {}),
    ...(payload.paymentMethod === 'split'
      ? {
          pmt: 'split' as const,
          ...(payload.cashPaidAmount != null && payload.cashPaidAmount > 0
            ? { cp: r2(payload.cashPaidAmount) }
            : {}),
          ...(payload.upiPaidAmount != null && payload.upiPaidAmount >= 0
            ? { up: r2(payload.upiPaidAmount) }
            : {}),
        }
      : {}),
    ...(payload.paidAmount != null && (payload.paymentMode !== 'paid' || (payload.balanceDue ?? 0) > 0)
      ? { pa: r2(payload.paidAmount) }
      : {}),
    ...(payload.balanceDue != null && payload.balanceDue > 0
      ? { bd: r2(payload.balanceDue) }
      : {}),
    ...(payload.containerQty != null && payload.containerQty > 0 && (payload.containerDepositTotal ?? 0) > 0
      ? {
          ct: payload.containerType === 'crate' ? 'c' : 'g',
          cq: Math.floor(payload.containerQty),
          cd: r2(payload.containerDepositPerUnit ?? 0),
          cdt: r2(payload.containerDepositTotal ?? 0),
          ...(payload.containerReturnBy?.trim() ? { cr: payload.containerReturnBy.trim() } : {}),
        }
      : {}),
    ...(payload.walletUsed != null && payload.walletUsed > 0
      ? { wu: r2(payload.walletUsed) }
      : {}),
    ...(payload.walletCredited != null && payload.walletCredited > 0
      ? { wc: r2(payload.walletCredited) }
      : {}),
    ...(payload.walletBalanceAfter != null &&
    ((payload.walletUsed ?? 0) > 0 || (payload.walletCredited ?? 0) > 0)
      ? { wb: r2(Math.max(0, payload.walletBalanceAfter)) }
      : {}),
  };
  return bytesToBase64Url(encodeUtf8Bytes(JSON.stringify(compact)));
}

export function decodeBillReceiptPayload(encoded: string): SharedCustomerBillPayload | null {
  try {
    const trimmed = encoded.trim();
    if (!trimmed) return null;
    const rawJson = decodeUtf8Bytes(base64UrlToBytes(trimmed));
    const parsed = JSON.parse(rawJson) as Partial<CompactBillPayload>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.c !== 'string' || !Array.isArray(parsed.i)) {
      return null;
    }

    const items: CustomerBillItem[] = [];
    for (const tuple of parsed.i) {
      if (Array.isArray(tuple) && tuple.length >= 3) {
        const name = String(tuple[0] ?? '').trim();
        const qty = Number(tuple[1]) || 1;
        const price = Number(tuple[2]) || 0;
        if (name || price > 0) {
          items.push({ name: name || 'Item', qty, price });
        }
      }
    }

    const computedTotal = items.reduce((sum, it) => sum + it.price, 0);
    const totalAmount =
      typeof parsed.t === 'number' && Number.isFinite(parsed.t)
        ? parsed.t
        : Math.round(computedTotal * 100) / 100;

    const paymentMode: BillPaymentMode =
      parsed.pm === 'partial' || parsed.pm === 'udhaar' ? parsed.pm : 'paid';
    const balanceDue =
      typeof parsed.bd === 'number' && Number.isFinite(parsed.bd) ? parsed.bd : 0;
    const paidAmount =
      typeof parsed.pa === 'number' && Number.isFinite(parsed.pa)
        ? parsed.pa
        : Math.max(0, Math.round((totalAmount - balanceDue) * 100) / 100);

    const decodedShopName =
      (typeof parsed.sn === 'string' && parsed.sn.trim()) ||
      (typeof parsed.s === 'string' && parsed.s.trim()) ||
      'BS Diary';
    const decodedOwnerName =
      typeof parsed.on === 'string' && parsed.on.trim() ? parsed.on.trim() : undefined;
    const decodedShopPhone =
      typeof parsed.sp === 'string' && parsed.sp.trim() ? parsed.sp.trim() : undefined;

    return {
      billCode: parsed.c,
      shopName: decodedShopName,
      ownerName: decodedOwnerName,
      shopPhone: decodedShopPhone,
      customerName: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim() : undefined,
      date: typeof parsed.d === 'string' && parsed.d ? parsed.d : new Date().toISOString(),
      totalAmount,
      upiId: typeof parsed.u === 'string' && parsed.u.trim() ? parsed.u.trim() : undefined,
      items,
      subtotalAmount:
        typeof parsed.sb === 'number' && Number.isFinite(parsed.sb) ? parsed.sb : computedTotal,
      discountAmount:
        typeof parsed.da === 'number' && Number.isFinite(parsed.da) ? parsed.da : 0,
      paymentMode,
      ...(parsed.pmt === 'split' || parsed.pmt === 'upi' || parsed.pmt === 'cash'
        ? { paymentMethod: parsed.pmt }
        : {}),
      ...(typeof parsed.cp === 'number' && Number.isFinite(parsed.cp)
        ? { cashPaidAmount: parsed.cp }
        : {}),
      ...(typeof parsed.up === 'number' && Number.isFinite(parsed.up)
        ? { upiPaidAmount: parsed.up }
        : {}),
      paidAmount,
      balanceDue,
      containerType: parsed.ct === 'c' ? 'crate' : 'gunny_bag',
      containerQty: typeof parsed.cq === 'number' && Number.isFinite(parsed.cq) ? parsed.cq : 0,
      containerDepositPerUnit:
        typeof parsed.cd === 'number' && Number.isFinite(parsed.cd) ? parsed.cd : 0,
      containerDepositTotal:
        typeof parsed.cdt === 'number' && Number.isFinite(parsed.cdt) ? parsed.cdt : 0,
      containerReturnBy: typeof parsed.cr === 'string' && parsed.cr.trim() ? parsed.cr.trim() : undefined,
      walletUsed: typeof parsed.wu === 'number' && Number.isFinite(parsed.wu) ? parsed.wu : 0,
      walletCredited: typeof parsed.wc === 'number' && Number.isFinite(parsed.wc) ? parsed.wc : 0,
      walletBalanceAfter:
        typeof parsed.wb === 'number' && Number.isFinite(parsed.wb) ? parsed.wb : undefined,
    };
  } catch {
    return null;
  }
}

export function formatReturnDeadlinePreset(
  preset: 'today_evening' | 'tomorrow' | 'three_days'
): string {
  const d = new Date();
  if (preset === 'today_evening') {
    d.setHours(19, 0, 0, 0);
  } else if (preset === 'tomorrow') {
    d.setDate(d.getDate() + 1);
    d.setHours(18, 0, 0, 0);
  } else {
    d.setDate(d.getDate() + 3);
    d.setHours(18, 0, 0, 0);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function parseReturnDeadlineDate(raw: string | null | undefined): Date | null {
  if (!raw || !raw.trim()) return null;
  const clean = raw.trim();
  const ymdHm = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(clean);
  if (ymdHm) {
    const [, y, m, d, hh, mm] = ymdHm;
    const dt = new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      hh !== undefined ? Number(hh) : 23,
      mm !== undefined ? Number(mm) : 59,
      0,
      0
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isReturnDeadlineOverdue(raw: string | null | undefined): boolean {
  const dt = parseReturnDeadlineDate(raw);
  if (!dt) return false;
  return Date.now() > dt.getTime();
}

export function formatReturnDeadlineDisplay(
  raw: string | null | undefined,
  locale: string
): string {
  const dt = parseReturnDeadlineDate(raw);
  if (!dt) return raw?.trim() || '';
  return dt.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildCustomerBillQrUrl(payload: SharedCustomerBillPayload): string {
  const encoded = encodeBillReceiptPayload(payload);
  return `${CUSTOMER_BILL_BASE_URL}?bill=${encodeURIComponent(encoded)}`;
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const cleanUpi = params.upiId.trim();
  const cleanName = (params.payeeName.trim() || 'BS Diary').slice(0, 60);
  const cleanAmount = Math.max(0, Math.round(params.amount * 100) / 100).toFixed(2);
  const cleanNote = params.note.trim().slice(0, 50);

  return (
    `upi://pay?pa=${encodeURIComponent(cleanUpi)}` +
    `&pn=${encodeURIComponent(cleanName)}` +
    `&am=${encodeURIComponent(cleanAmount)}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent(cleanNote)}`
  );
}

// Convert Kannada (೦-೯), Telugu (౦-౯), Tamil (௦-௯), Malayalam (൦-൯), and Devanagari (०-९) numerals to ASCII digits
export function normalizeIndicDigits(raw: string): string {
  return raw.replace(
    /[\u0CE6-\u0CEF\u0C66-\u0C6F\u0BE6-\u0BEF\u0D66-\u0D6F\u0966-\u096F]/g,
    ch => {
      const code = ch.charCodeAt(0);
      if (code >= 0x0ce6 && code <= 0x0cef) return String(code - 0x0ce6); // Kannada
      if (code >= 0x0c66 && code <= 0x0c6f) return String(code - 0x0c66); // Telugu
      if (code >= 0x0be6 && code <= 0x0bef) return String(code - 0x0be6); // Tamil
      if (code >= 0x0d66 && code <= 0x0d6f) return String(code - 0x0d66); // Malayalam
      if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966); // Devanagari
      return ch;
    }
  );
}

const SPOKEN_NUMBER_WORDS: Record<string, number> = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
  // Kannada common words
  'ಸೊನ್ನೆ': 0, 'ಒಂದು': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5,
  'ಆರು': 6, 'ಏಳು': 7, 'ಎಂಟು': 8, 'ಒಂಬತ್ತು': 9, 'ಹತ್ತು': 10,
  'ಹನ್ನೊಂದು': 11, 'ಹನ್ನೆರಡು': 12, 'ಹದಿಮೂರು': 13, 'ಹದಿನಾಲ್ಕು': 14,
  'ಹದಿನೈದು': 15, 'ಹದಿನಾರು': 16, 'ಹದಿನೇಳು': 17, 'ಹದಿನೆಂಟು': 18, 'ಹತ್ತೊಂಬತ್ತು': 19,
  'ಇಪ್ಪತ್ತು': 20, 'ಇಪ್ಪತ್ತೈದು': 25, 'ಮೂವತ್ತು': 30, 'ಮೂವತ್ತೈದು': 35,
  'ನಲವತ್ತು': 40, 'ನಲವತ್ತೈದು': 45, 'ಐವತ್ತು': 50, 'ಐವತ್ತೈದು': 55,
  'ಅರವತ್ತು': 60, 'ಅರವತ್ತೈದು': 65, 'ಎಪ್ಪತ್ತು': 70, 'ಎಪ್ಪತ್ತೈದು': 75,
  'ಎಂಬತ್ತು': 80, 'ಎಂಬತ್ತೈದು': 85, 'ತೊಂಬತ್ತು': 90, 'ತೊಂಬತ್ತೈದು': 95,
  'ನೂರು': 100, 'ನೂರಾ': 100, 'ಇನ್ನೂರು': 200, 'ಇನ್ನೂರಾ': 200,
  'ಮುನ್ನೂರು': 300, 'ಮುನ್ನೂರಾ': 300, 'ನಾಲ್ಕುನೂರು': 400, 'ನಾನೂರು': 400,
  'ಐನೂರು': 500, 'ಐನೂರಾ': 500, 'ಆರುನೂರು': 600,
  'ಏಳುನೂರು': 700, 'ಎಂಟುನೂರು': 800, 'ಒಂಬೈನೂರು': 900, 'ಸಾವಿರ': 1000,
  'ಅರ್ಧ': 0.5, 'ಒಂದೂವರೆ': 1.5, 'ಎರಡೂವರೆ': 2.5,
  // Hindi common words
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
  'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'पैंतीस': 35,
  'चालीस': 40, 'पैंतालीस': 45, 'पचास': 50, 'पचपन': 55,
  'साठ': 60, 'पैंसठ': 65, 'सत्तर': 70, 'पचहत्तर': 75,
  'अस्सी': 80, 'पचासी': 85, 'नब्बे': 90, 'पचानवे': 95,
  'सौ': 100, 'डेढ़': 150, 'ढाई': 250, 'हजार': 1000, 'हज़ार': 1000,
  'आधा': 0.5,
  // Telugu common words
  'సున్నా': 0, 'ఒకటి': 1, 'ఒక': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5,
  'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
  'పదకొండు': 11, 'పన్నెండు': 12, 'పదమూడు': 13, 'పద్నాలుగు': 14, 'పదిహేను': 15,
  'పదహారు': 16, 'పదిహేడు': 17, 'పద్దెనిమిది': 18, 'పంతొమ్మిది': 19,
  'ఇరవై': 20, 'ఇరవైఐదు': 25, 'ముప్పై': 30, 'నలభై': 40, 'యాభై': 50,
  'అరవై': 60, 'డెబ్బై': 70, 'ఎనభై': 80, 'తొంభై': 90,
  'వంద': 100, 'నూరు': 100, 'రెండువందలు': 200, 'మూడువందలు': 300,
  'నాలుగువందలు': 400, 'ఐదువందలు': 500, 'వేయి': 1000, 'వెయ్యి': 1000, 'అర': 0.5,
  // Tamil common words
  'பூஜ்ஜியம்': 0, 'சுழியம்': 0, 'ஒன்று': 1, 'ஒரு': 1, 'இரண்டு': 2, 'ரெண்டு': 2,
  'மூன்று': 3, 'மூணு': 3, 'நான்கு': 4, 'நாலு': 4, 'ஐந்து': 5, 'அஞ்சு': 5,
  'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10,
  'பதினொன்று': 11, 'பன்னிரண்டு': 12, 'பதிமூன்று': 13, 'பதினான்கு': 14, 'பதினைந்து': 15,
  'இருபது': 20, 'இருபத்தைந்து': 25, 'முப்பது': 30, 'நாற்பது': 40, 'ஐம்பது': 50,
  'அறுபது': 60, 'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90,
  'நூறு': 100, 'நூற்று': 100, 'இருநூறு': 200, 'முந்நூறு': 300, 'நானூறு': 400,
  'ஐநூறு': 500, 'ஆயிரம்': 1000, 'அரை': 0.5,
  // Malayalam common words
  'പൂജ്യം': 0, 'ഒന്ന്': 1, 'ഒരു': 1, 'രണ്ട്': 2, 'മൂന്ന്': 3, 'നാല്': 4, 'അഞ്ച്': 5,
  'ആറ്': 6, 'ഏഴ്': 7, 'എട്ട്': 8, 'ഒമ്പത്': 9, 'ഒൻപത്': 9, 'പത്ത്': 10,
  'പതിനൊന്ന്': 11, 'പന്ത്രണ്ട്': 12, 'പതിമൂന്ന്': 13, 'പതിനാല്': 14, 'പതിനഞ്ച്': 15,
  'ഇരുപത്': 20, 'ഇരുപത്തിയഞ്ച്': 25, 'മുപ്പത്': 30, 'നാല്പത്': 40, 'അമ്പത്': 50,
  'അറുപത്': 60, 'എഴുപത്': 70, 'എൺപത്': 80, 'തൊണ്ണൂറ്': 90,
  'നൂറ്': 100, 'ഇരുന്നൂറ്': 200, 'മുന്നൂറ്': 300, 'നാനൂറ്': 400,
  'അഞ്ഞൂറ്': 500, 'ആയിരം': 1000, 'അര': 0.5,
};

const MULTIPLIER_WORDS: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  'ನೂರು': 100,
  'ಸಾವಿರ': 1000,
  'सौ': 100,
  'हजार': 1000,
  'हज़ार': 1000,
  'వంద': 100,
  'వందలు': 100,
  'వేయి': 1000,
  'వెయ్యి': 1000,
  'వేలు': 1000,
  'நூறு': 100,
  'ஆயிரம்': 1000,
  'നൂറ്': 100,
  'ആയിരം': 1000,
};

/**
 * Extracts a clean numeric price string from typed or voice-transcribed EN/KN/HI text.
 * Examples:
 *  - "₹ 250 rupees" -> "250"
 *  - "120.50" -> "120.50"
 *  - "two hundred fifty" -> "250"
 *  - "ಎರಡು ನೂರು ಐವತ್ತು" -> "250"
 *  - "दो सौ पचास रुपये" -> "250"
 */
export function extractSpokenPrice(raw: string): string {
  const normalized = normalizeIndicDigits(raw).replace(/,/g, '').trim();
  if (!normalized) return '';

  // 1. Direct numeric sequence (handles Google Speech Services outputs like "250", "₹150.50", "150 ರೂಪಾಯಿ")
  const digitMatches = normalized.match(/\d+(?:\.\d+)?/g);
  if (digitMatches && digitMatches.length > 0) {
    // Prefer the latest spoken number if user appended via voice (e.g., "100 250" or "250")
    const numericCandidate = digitMatches[digitMatches.length - 1];
    const num = Number(numericCandidate);
    if (Number.isFinite(num) && num >= 0) {
      return numericCandidate;
    }
  }

  // 2. Spoken word-number parser for EN / KN / HI
  const tokens = normalized
    .toLowerCase()
    .replace(/[₹.,!?;:/\\-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let matchedAny = false;

  for (const token of tokens) {
    if (token in MULTIPLIER_WORDS) {
      const mult = MULTIPLIER_WORDS[token];
      matchedAny = true;
      if (mult === 1000) {
        total += (current || 1) * 1000;
        current = 0;
      } else {
        current = (current || 1) * mult;
      }
      continue;
    }

    if (token in SPOKEN_NUMBER_WORDS) {
      const val = SPOKEN_NUMBER_WORDS[token];
      matchedAny = true;
      if (val >= 100 && current > 0 && current < 10) {
        current = current * val;
      } else {
        current += val;
      }
    }
  }

  if (matchedAny) {
    const result = total + current;
    if (Number.isFinite(result) && result >= 0) {
      return String(result);
    }
  }

  return '';
}

export function sanitizeTypedPrice(raw: string): string {
  const normalized = normalizeIndicDigits(raw);
  let cleaned = normalized.replace(/[^0-9.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx !== -1) {
    cleaned = cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '');
  }
  return cleaned;
}

const PHONE_DIGIT_WORDS: Record<string, string> = {
  // English
  zero: '0', oh: '0', o: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  // Kannada
  'ಸೊನ್ನೆ': '0', 'ಒಂದು': '1', 'ಎರಡು': '2', 'ಮೂರು': '3', 'ನಾಲ್ಕು': '4',
  'ಐದು': '5', 'ಆರು': '6', 'ಏಳು': '7', 'ಎಂಟು': '8', 'ಒಂಬತ್ತು': '9',
  // Hindi
  'शून्य': '0', 'जीरो': '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4',
  'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'सात': '7', 'आठ': '8', 'नौ': '9',
  // Telugu
  'సున్నా': '0', 'ఒకటి': '1', 'రెండు': '2', 'మూడు': '3', 'నాలుగు': '4',
  'ఐదు': '5', 'ఆరు': '6', 'ఏడు': '7', 'ఎనిమిది': '8', 'తొమ్మిది': '9',
  // Tamil
  'பூஜ்ஜியம்': '0', 'சுழியம்': '0', 'ஒன்று': '1', 'இரண்டு': '2', 'ரெண்டு': '2',
  'மூன்று': '3', 'மூணு': '3', 'நான்கு': '4', 'நாலு': '4', 'ஐந்து': '5', 'அஞ்சு': '5',
  'ஆறு': '6', 'ஏழு': '7', 'எட்டு': '8', 'ஒன்பது': '9',
  // Malayalam
  'പൂജ്യം': '0', 'ഒന്ന്': '1', 'രണ്ട്': '2', 'മൂന്ന്': '3', 'നാല്': '4',
  'അഞ്ച്': '5', 'ആറ്': '6', 'ഏഴ്': '7', 'എട്ട്': '8', 'ഒമ്പത്': '9', 'ഒൻപത്': '9',
};

/**
 * Extracts a clean phone digit string from typed or voice-transcribed EN/KN/TE/TA/ML/HI text.
 * Supports ASCII digits, Kannada/Telugu/Tamil/Malayalam/Devanagari numerals, spoken single-digit words,
 * and Indian English "double <digit>" / "triple <digit>" phrasing.
 */
export function extractSpokenPhone(raw: string): string {
  const normalized = normalizeIndicDigits(raw).trim();
  if (!normalized) return '';

  const hasLeadingPlus =
    normalized.startsWith('+') ||
    /^(?:plus|ಪ್ಲಸ್|प्लस|ప్లస్|பிளஸ்|പ്ലസ്)\b/i.test(normalized);

  const tokens = normalized
    .toLowerCase()
    .replace(/[(),\-./]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let digits = '';
  let repeatCount = 1;

  for (const token of tokens) {
    if (
      token === 'plus' ||
      token === '+' ||
      token === 'ಪ್ಲಸ್' ||
      token === 'प्लस' ||
      token === 'ప్లస్' ||
      token === 'பிளஸ்' ||
      token === 'പ്ലസ്'
    ) {
      continue;
    }
    if (token === 'double') {
      repeatCount = 2;
      continue;
    }
    if (token === 'triple') {
      repeatCount = 3;
      continue;
    }

    const strippedDigits = token.replace(/[^0-9]/g, '');
    if (strippedDigits) {
      if (repeatCount > 1 && strippedDigits.length === 1) {
        digits += strippedDigits.repeat(repeatCount);
      } else {
        digits += strippedDigits;
      }
      repeatCount = 1;
      continue;
    }

    if (token in PHONE_DIGIT_WORDS) {
      digits += PHONE_DIGIT_WORDS[token].repeat(repeatCount);
      repeatCount = 1;
      continue;
    }

    if (token in SPOKEN_NUMBER_WORDS) {
      const val = SPOKEN_NUMBER_WORDS[token];
      if (Number.isInteger(val) && val >= 0 && val < 100) {
        digits += String(val);
      }
      repeatCount = 1;
    }
  }

  if (!digits) return '';
  return hasLeadingPlus ? `+${digits}` : digits;
}
