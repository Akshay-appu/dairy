import AsyncStorage from '@react-native-async-storage/async-storage';
import type { VaaniLang } from '../vaani/types';

export interface IndianPincodeInfo {
  pincode: string;
  postOffice: string;
  taluk: string;
  district: string;
  state: string;
}

interface CachedPincodeEntry {
  expiresAt: number;
  info: IndianPincodeInfo;
}

const PINCODE_CACHE_PREFIX = '@bs_pincode_v1_';
const PINCODE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PINCODE_TIMEOUT_MS = 4000; // 4-second timeout
const INDIAN_PIN_RE = /\b([1-9]\d{5})\b/;

const memoryCache = new Map<string, CachedPincodeEntry>();

/**
 * Extracts a standalone 6-digit Indian PIN code (first digit 1-9) from text.
 * Ignores 10-digit phone numbers by checking boundaries.
 */
export function extractIndianPincode(text: string): string | null {
  if (!text) return null;
  const match = INDIAN_PIN_RE.exec(text);
  return match ? match[1] : null;
}

function cleanPinPart(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\b(S\.O|B\.O|H\.O|SO|BO|HO)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readPincodeCache(pin: string): Promise<IndianPincodeInfo | null> {
  const now = Date.now();
  const mem = memoryCache.get(pin);
  if (mem && mem.expiresAt > now) {
    return mem.info;
  }
  try {
    const raw = await AsyncStorage.getItem(`${PINCODE_CACHE_PREFIX}${pin}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPincodeEntry>;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      parsed.info &&
      parsed.info.pincode === pin &&
      parsed.info.district
    ) {
      memoryCache.set(pin, { expiresAt: parsed.expiresAt, info: parsed.info });
      return parsed.info;
    }
  } catch {
    // Ignore cache failure
  }
  return null;
}

async function writePincodeCache(pin: string, info: IndianPincodeInfo): Promise<void> {
  const entry: CachedPincodeEntry = {
    expiresAt: Date.now() + PINCODE_CACHE_TTL_MS,
    info,
  };
  memoryCache.set(pin, entry);
  try {
    await AsyncStorage.setItem(`${PINCODE_CACHE_PREFIX}${pin}`, JSON.stringify(entry));
  } catch {
    // Non-fatal
  }
}

interface PostalApiPostOffice {
  Name?: string;
  Block?: string;
  Taluk?: string;
  Division?: string;
  District?: string;
  State?: string;
}

interface PostalApiResponseItem {
  Status?: string;
  PostOffice?: PostalApiPostOffice[] | null;
}

/**
 * Looks up a 6-digit Indian PIN code using the free keyless India Post API
 * (`https://api.postalpincode.in/pincode/{pin}`) with a 4-second timeout and
 * AsyncStorage caching. Returns `null` cleanly if offline or not found.
 */
export async function lookupIndianPincode(pincode: string): Promise<IndianPincodeInfo | null> {
  const pin = (pincode || '').trim();
  if (!/^[1-9]\d{5}$/.test(pin)) {
    return null;
  }

  const cached = await readPincodeCache(pin);
  if (cached) {
    return cached;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PINCODE_TIMEOUT_MS);

  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const json = (await res.json()) as PostalApiResponseItem[];
    const first = Array.isArray(json) ? json[0] : null;
    if (!first || first.Status !== 'Success' || !Array.isArray(first.PostOffice) || first.PostOffice.length === 0) {
      return null;
    }

    const po = first.PostOffice[0];
    const postOffice = cleanPinPart(po.Name);
    const rawTaluk =
      po.Block && po.Block !== 'NA'
        ? po.Block
        : po.Taluk && po.Taluk !== 'NA'
          ? po.Taluk
          : po.Division && po.Division !== 'NA'
            ? po.Division
            : postOffice;
    const taluk = cleanPinPart(rawTaluk) || postOffice;
    const district = cleanPinPart(po.District) || taluk;
    const state = cleanPinPart(po.State) || 'India';

    if (!district && !postOffice) return null;

    const info: IndianPincodeInfo = {
      pincode: pin,
      postOffice: postOffice || taluk || district,
      taluk: taluk || district,
      district,
      state,
    };
    await writePincodeCache(pin, info);
    return info;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface PincodeUiStrings {
  badgeTitle: string;
  applyBtn: string;
  appliedToast: string;
  checkingLabel: string;
}

const PINCODE_UI_BY_LANG: Record<VaaniLang, PincodeUiStrings> = {
  'en-IN': {
    badgeTitle: 'PIN Delivery Area',
    applyBtn: 'Fill Area',
    appliedToast: 'Delivery area added from PIN code.',
    checkingLabel: 'Checking PIN…',
  },
  'kn-IN': {
    badgeTitle: 'ಪಿನ್ ವಿತರಣಾ ಪ್ರದೇಶ',
    applyBtn: 'ಪ್ರದೇಶ ಸೇರಿಸಿ',
    appliedToast: 'ಪಿನ್ ಕೋಡ್‌ನಿಂದ ವಿತರಣಾ ಪ್ರದೇಶ ಸೇರಿಸಲಾಗಿದೆ.',
    checkingLabel: 'ಪಿನ್ ಪರಿಶೀಲಿಸುತ್ತಿದೆ…',
  },
  'kn-en': {
    badgeTitle: 'PIN Delivery Area',
    applyBtn: 'Area Serisi',
    appliedToast: 'PIN code inda delivery area serisalagide.',
    checkingLabel: 'PIN check maadtide…',
  },
  'te-IN': {
    badgeTitle: 'పిన్ డెలివరీ ప్రాంతం',
    applyBtn: 'ప్రాంతం జోడించు',
    appliedToast: 'పిన్ కోడ్ నుండి డెలివరీ ప్రాంతం జోడించబడింది.',
    checkingLabel: 'పిన్ తనిఖీ చేస్తోంది…',
  },
  'ta-IN': {
    badgeTitle: 'பின் விநியோக பகுதி',
    applyBtn: 'பகுதியைச் சேர்',
    appliedToast: 'பின் குறியீட்டிலிருந்து பகுதி சேர்க்கப்பட்டது.',
    checkingLabel: 'பின் சரிபார்க்கிறது…',
  },
  'ml-IN': {
    badgeTitle: 'പിൻ ഡെലിവറി പ്രദേശം',
    applyBtn: 'പ്രദേശം ചേർക്കുക',
    appliedToast: 'പിൻ കോഡിൽ നിന്ന് പ്രദേശം ചേർത്തു.',
    checkingLabel: 'പിൻ പരിശോധിക്കുന്നു…',
  },
  'hi-IN': {
    badgeTitle: 'पिन डिलीवरी क्षेत्र',
    applyBtn: 'क्षेत्र जोड़ें',
    appliedToast: 'पिन कोड से डिलीवरी क्षेत्र जोड़ा गया।',
    checkingLabel: 'पिन जांच रहे हैं…',
  },
};

export function getPincodeUiStrings(lang: VaaniLang): PincodeUiStrings {
  return PINCODE_UI_BY_LANG[lang] || PINCODE_UI_BY_LANG['en-IN'];
}
