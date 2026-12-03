import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

export type SupportedLanguageCode = 'en' | 'kn' | 'te' | 'ta' | 'ml' | 'hi';
export type VoiceLocale = 'en-IN' | 'kn-IN' | 'te-IN' | 'ta-IN' | 'ml-IN' | 'hi-IN';

export interface LanguageOptionMeta {
  code: SupportedLanguageCode;
  voiceLocale: VoiceLocale;
  nativeLabel: string;
  shortBadge: string;
  englishName: string;
  regionHint: string;
}

export const ALL_LANGUAGE_META: readonly LanguageOptionMeta[] = [
  {
    code: 'en',
    voiceLocale: 'en-IN',
    nativeLabel: 'English',
    shortBadge: 'EN',
    englishName: 'English',
    regionHint: 'Default',
  },
  {
    code: 'kn',
    voiceLocale: 'kn-IN',
    nativeLabel: 'ಕನ್ನಡ',
    shortBadge: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    regionHint: 'Karnataka',
  },
  {
    code: 'te',
    voiceLocale: 'te-IN',
    nativeLabel: 'తెలుగు',
    shortBadge: 'తెలుగు',
    englishName: 'Telugu',
    regionHint: 'Andhra Pradesh & Telangana',
  },
  {
    code: 'ta',
    voiceLocale: 'ta-IN',
    nativeLabel: 'தமிழ்',
    shortBadge: 'தமிழ்',
    englishName: 'Tamil',
    regionHint: 'Tamil Nadu & Puducherry',
  },
  {
    code: 'ml',
    voiceLocale: 'ml-IN',
    nativeLabel: 'മലയാളം',
    shortBadge: 'മലയാളം',
    englishName: 'Malayalam',
    regionHint: 'Kerala',
  },
  {
    code: 'hi',
    voiceLocale: 'hi-IN',
    nativeLabel: 'हिन्दी',
    shortBadge: 'हिन्दी',
    englishName: 'Hindi',
    regionHint: 'India',
  },
] as const;

export const LANGUAGE_META_BY_CODE: Record<SupportedLanguageCode, LanguageOptionMeta> = {
  en: ALL_LANGUAGE_META[0],
  kn: ALL_LANGUAGE_META[1],
  te: ALL_LANGUAGE_META[2],
  ta: ALL_LANGUAGE_META[3],
  ml: ALL_LANGUAGE_META[4],
  hi: ALL_LANGUAGE_META[5],
};

export const LANGUAGE_META_BY_LOCALE: Record<VoiceLocale, LanguageOptionMeta> = {
  'en-IN': ALL_LANGUAGE_META[0],
  'kn-IN': ALL_LANGUAGE_META[1],
  'te-IN': ALL_LANGUAGE_META[2],
  'ta-IN': ALL_LANGUAGE_META[3],
  'ml-IN': ALL_LANGUAGE_META[4],
  'hi-IN': ALL_LANGUAGE_META[5],
};

export const REGION_LANGUAGE_CACHE_KEY = '@bhoomi_region_lang_v1';

export type RegionDetectionSource =
  | 'reverse_geocode'
  | 'bounding_box'
  | 'profile'
  | 'cache'
  | 'default';

export interface DetectedRegionLanguage {
  priorityLang: SupportedLanguageCode;
  voiceLocale: VoiceLocale;
  stateName: string | null;
  source: RegionDetectionSource;
}

const DEFAULT_FALLBACK_LANG: SupportedLanguageCode = 'en';

export function languageToVoiceLocale(code: SupportedLanguageCode): VoiceLocale {
  return LANGUAGE_META_BY_CODE[code]?.voiceLocale ?? 'en-IN';
}

export function voiceLocaleToLanguage(locale: VoiceLocale): SupportedLanguageCode {
  return LANGUAGE_META_BY_LOCALE[locale]?.code ?? 'en';
}

export function normalizeSupportedLanguage(
  raw: string | null | undefined
): SupportedLanguageCode | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'en' || clean.startsWith('en-')) return 'en';
  if (clean === 'kn' || clean.startsWith('kn-')) return 'kn';
  if (clean === 'te' || clean.startsWith('te-')) return 'te';
  if (clean === 'ta' || clean.startsWith('ta-')) return 'ta';
  if (clean === 'ml' || clean.startsWith('ml-')) return 'ml';
  if (clean === 'hi' || clean.startsWith('hi-')) return 'hi';
  return null;
}

export function normalizeVoiceLocale(raw: string | null | undefined): VoiceLocale | null {
  const code = normalizeSupportedLanguage(raw);
  return code ? languageToVoiceLocale(code) : null;
}

const HINDI_BELT_PATTERNS = [
  'uttar pradesh',
  'madhya pradesh',
  'bihar',
  'rajasthan',
  'haryana',
  'delhi',
  'new delhi',
  'jharkhand',
  'chhattisgarh',
  'uttarakhand',
  'uttaranchal',
  'himachal pradesh',
  'chandigarh',
  'उत्तर प्रदेश',
  'मध्य प्रदेश',
  'बिहार',
  'राजस्थान',
  'हरियाणा',
  'दिल्ली',
  'झारखंड',
  'छत्तीसगढ़',
  'उत्तराखंड',
  'हिमाचल प्रदेश',
];

/**
 * Maps an Indian state/UT name (from reverse geocoding or farm profile) to the
 * primary regional language among the 6 supported languages:
 * - Karnataka -> kn
 * - Andhra Pradesh / Telangana -> te
 * - Tamil Nadu / Puducherry -> ta
 * - Kerala / Lakshadweep -> ml
 * - Hindi-belt states (UP, MP, Bihar, Rajasthan, Haryana, Delhi, Jharkhand,
 *   Chhattisgarh, Uttarakhand, HP) -> hi
 * - Other states -> en
 */
export function mapStateNameToLanguage(
  stateName: string | null | undefined
): SupportedLanguageCode | null {
  if (!stateName) return null;
  const s = stateName.trim().toLowerCase();
  if (!s) return null;

  if (s.includes('karnataka') || s.includes('ಕರ್ನಾಟಕ') || s === 'ka') {
    return 'kn';
  }
  if (
    s.includes('andhra') ||
    s.includes('telangana') ||
    s.includes('seemandhra') ||
    s.includes('తెలంగాణ') ||
    s.includes('ఆంధ్ర') ||
    s === 'ap' ||
    s === 'ts' ||
    s === 'tg'
  ) {
    return 'te';
  }
  if (
    s.includes('tamil') ||
    s.includes('puducherry') ||
    s.includes('pondicherry') ||
    s.includes('தமிழ்நாடு') ||
    s === 'tn' ||
    s === 'py'
  ) {
    return 'ta';
  }
  if (
    s.includes('kerala') ||
    s.includes('lakshadweep') ||
    s.includes('കേരളം') ||
    s === 'kl'
  ) {
    return 'ml';
  }
  if (
    HINDI_BELT_PATTERNS.some(p => s.includes(p)) ||
    ['up', 'mp', 'br', 'rj', 'hr', 'dl', 'jh', 'cg', 'ct', 'uk', 'ut', 'hp'].includes(s)
  ) {
    return 'hi';
  }

  // Other states default to English
  return 'en';
}

/**
 * Lightweight offline lat/lng bounding-box detector for Indian states
 * (works with zero internet in rural areas).
 */
export function mapCoordsToStateLanguage(
  latitude: number,
  longitude: number
): { lang: SupportedLanguageCode; stateName: string } {
  // 1. Kerala (southwest coastal strip)
  if (
    (latitude >= 8.15 && latitude < 10.5 && longitude >= 75.8 && longitude <= 77.25) ||
    (latitude >= 10.5 && latitude <= 12.79 && longitude >= 74.85 && longitude <= 76.35)
  ) {
    return { lang: 'ml', stateName: 'Kerala' };
  }

  // 2. Tamil Nadu & Puducherry (southeast peninsula)
  if (
    (latitude >= 8.05 && latitude < 11.85 && longitude >= 76.65 && longitude <= 80.45) ||
    (latitude >= 11.85 && latitude <= 13.55 && longitude >= 78.45 && longitude <= 80.45)
  ) {
    return { lang: 'ta', stateName: 'Tamil Nadu' };
  }

  // 3. Karnataka (western Deccan & coastal Karavali)
  if (
    (latitude >= 11.6 && latitude <= 13.85 && longitude >= 74.5 && longitude <= 78.45) ||
    (latitude > 13.85 && latitude <= 18.45 && longitude >= 74.05 && longitude <= 77.65)
  ) {
    return { lang: 'kn', stateName: 'Karnataka' };
  }

  // 4. Andhra Pradesh & Telangana (eastern Deccan & coastal Andhra)
  if (latitude >= 13.55 && latitude <= 19.95 && longitude >= 77.25 && longitude <= 84.85) {
    return { lang: 'te', stateName: 'Andhra Pradesh / Telangana' };
  }

  // 5. Core Hindi-belt states (MP, Rajasthan, UP, Haryana, Delhi, Bihar, Jharkhand, Chhattisgarh, Uttarakhand, HP)
  if (latitude >= 21.8 && latitude <= 32.8 && longitude >= 72.8 && longitude <= 87.6) {
    return { lang: 'hi', stateName: 'North / Central India' };
  }

  // 6. Other states / outside mapped regions -> English default
  return { lang: DEFAULT_FALLBACK_LANG, stateName: 'India' };
}

/**
 * Returns all 6 language codes ordered with English first (default UI),
 * followed immediately by the detected state language pinned at the top,
 * then the remaining languages.
 */
export function getOrderedLanguages(
  priorityLang?: SupportedLanguageCode | null
): SupportedLanguageCode[] {
  const canonical: SupportedLanguageCode[] = ['kn', 'te', 'ta', 'ml', 'hi'];
  const pin = priorityLang && priorityLang !== 'en' ? priorityLang : DEFAULT_FALLBACK_LANG;
  const rest = canonical.filter(code => code !== pin);
  return ['en', pin, ...rest];
}

/**
 * Returns all 6 voice locales ordered with the detected state language pinned
 * immediately after English (or first when `pinStateFirst` is true).
 */
export function getOrderedVoiceLocales(
  priorityLang?: SupportedLanguageCode | null,
  options?: { pinStateFirst?: boolean }
): VoiceLocale[] {
  const orderedCodes = getOrderedLanguages(priorityLang);
  if (options?.pinStateFirst && orderedCodes.length >= 2) {
    const [enCode, stateCode, ...rest] = orderedCodes;
    return [stateCode, enCode, ...rest].map(languageToVoiceLocale);
  }
  return orderedCodes.map(languageToVoiceLocale);
}

let inMemoryDetectedRegion: DetectedRegionLanguage | null = null;

export function getCachedRegionLanguageSync(): DetectedRegionLanguage | null {
  return inMemoryDetectedRegion;
}

export async function loadCachedRegionLanguage(): Promise<DetectedRegionLanguage | null> {
  if (inMemoryDetectedRegion) return inMemoryDetectedRegion;
  try {
    const raw = await AsyncStorage.getItem(REGION_LANGUAGE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DetectedRegionLanguage>;
    const lang = normalizeSupportedLanguage(parsed?.priorityLang);
    if (!lang) return null;
    const result: DetectedRegionLanguage = {
      priorityLang: lang,
      voiceLocale: languageToVoiceLocale(lang),
      stateName: typeof parsed.stateName === 'string' ? parsed.stateName : null,
      source: 'cache',
    };
    inMemoryDetectedRegion = result;
    return result;
  } catch {
    return null;
  }
}

async function saveRegionLanguageCache(detected: DetectedRegionLanguage): Promise<void> {
  inMemoryDetectedRegion = detected;
  try {
    await AsyncStorage.setItem(REGION_LANGUAGE_CACHE_KEY, JSON.stringify(detected));
  } catch {
    // Ignore storage write errors
  }
}

function getBrowserCoordsWithTimeout(
  timeoutMs: number
): Promise<{ latitude: number; longitude: number } | null> {
  if (
    Platform.OS !== 'web' ||
    typeof navigator === 'undefined' ||
    !navigator.geolocation ||
    typeof navigator.geolocation.getCurrentPosition !== 'function'
  ) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    let settled = false;
    const done = (val: { latitude: number; longitude: number } | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      navigator.geolocation.getCurrentPosition(
        pos => {
          clearTimeout(timer);
          done({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          clearTimeout(timer);
          done(null);
        },
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 30 * 60 * 1000 }
      );
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

async function getNativeCoordsNonBlocking(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  try {
    const existing = await Location.getForegroundPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.status === 'undetermined') {
      const requested = await Location.requestForegroundPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) {
      return null;
    }

    const lastKnown = await Location.getLastKnownPositionAsync({
      maxAge: 60 * 60 * 1000,
    }).catch(() => null);
    if (lastKnown?.coords) {
      return {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
      };
    }

    const current = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Low,
      }),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 5000)),
    ]).catch(() => null);

    if (current && 'coords' in current && current.coords) {
      return {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Detects the user's state on app launch using `expo-location` (reverse geocode
 * when online + offline lat/lng bounding-box fallback for South Indian states).
 * Never throws or blocks app startup; gracefully falls back to farm profile state,
 * cached region, or Karnataka (`kn`) default.
 */
export async function detectRegionLanguage(options?: {
  farmProfileState?: string | null;
}): Promise<DetectedRegionLanguage> {
  const cached = await loadCachedRegionLanguage();

  try {
    const coords =
      Platform.OS === 'web'
        ? await getBrowserCoordsWithTimeout(4500)
        : await getNativeCoordsNonBlocking();

    if (coords) {
      // 1. Try reverse geocode first on native when online
      if (Platform.OS !== 'web') {
        try {
          const addresses = await Promise.race([
            Location.reverseGeocodeAsync(coords),
            new Promise<null>(resolve => setTimeout(() => resolve(null), 3500)),
          ]);
          const regionName = addresses?.[0]?.region || addresses?.[0]?.subregion || null;
          const mapped = mapStateNameToLanguage(regionName);
          if (mapped) {
            const detected: DetectedRegionLanguage = {
              priorityLang: mapped,
              voiceLocale: languageToVoiceLocale(mapped),
              stateName: regionName,
              source: 'reverse_geocode',
            };
            await saveRegionLanguageCache(detected);
            return detected;
          }
        } catch {
          // Offline or geocoder unavailable — fall through to offline bounding box
        }
      }

      // 2. Offline lat/lng bounding-box fallback (works in low-network rural areas & web)
      const box = mapCoordsToStateLanguage(coords.latitude, coords.longitude);
      const detected: DetectedRegionLanguage = {
        priorityLang: box.lang,
        voiceLocale: languageToVoiceLocale(box.lang),
        stateName: box.stateName,
        source: 'bounding_box',
      };
      await saveRegionLanguageCache(detected);
      return detected;
    }
  } catch {
    // Non-fatal; continue to graceful fallbacks
  }

  // 3. Fallback to saved farm profile state if present
  const profileLang = mapStateNameToLanguage(options?.farmProfileState);
  if (profileLang && profileLang !== 'en') {
    const detected: DetectedRegionLanguage = {
      priorityLang: profileLang,
      voiceLocale: languageToVoiceLocale(profileLang),
      stateName: options?.farmProfileState?.trim() || null,
      source: 'profile',
    };
    await saveRegionLanguageCache(detected);
    return detected;
  }

  // 4. Cached value from a previous launch
  if (cached) {
    return cached;
  }

  // 5. Graceful default fallback (Kannada)
  const fallback: DetectedRegionLanguage = {
    priorityLang: DEFAULT_FALLBACK_LANG,
    voiceLocale: languageToVoiceLocale(DEFAULT_FALLBACK_LANG),
    stateName: null,
    source: 'default',
  };
  inMemoryDetectedRegion = fallback;
  return fallback;
}
