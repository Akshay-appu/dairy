import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import {
  mapCoordsToStateLanguage,
  mapStateNameToLanguage,
  type SupportedLanguageCode,
} from '../services/regionLanguage';
import { VaaniLang, VaaniLocation } from './types';

const VAANI_LOCATION_CACHE_KEY = '@bs_vaani_location_v1';

interface KnownPlaceEntry {
  names: string[];
  placeName: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
}

/**
 * Built-in South Indian villages, towns, and APMC district hubs for instant
 * offline geocoding and reverse-geocode fallback when network is weak.
 */
const KNOWN_SOUTH_INDIAN_PLACES: KnownPlaceEntry[] = [
  { names: ['karahalli', 'karahally'], placeName: 'Karahalli', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2856, lon: 77.7419 },
  { names: ['bangarapet', 'bangarpet'], placeName: 'Bangarapet', district: 'Kolar', state: 'Karnataka', lat: 12.9906, lon: 78.1779 },
  { names: ['kolar', 'ಕೋಲಾರ', 'कोलार'], placeName: 'Kolar', district: 'Kolar', state: 'Karnataka', lat: 13.1367, lon: 78.1292 },
  { names: ['malur'], placeName: 'Malur', district: 'Kolar', state: 'Karnataka', lat: 13.0046, lon: 77.9383 },
  { names: ['mulbagal'], placeName: 'Mulbagal', district: 'Kolar', state: 'Karnataka', lat: 13.1643, lon: 78.3951 },
  { names: ['chikkaballapur', 'chikkaballapura', 'chickballapur', 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ'], placeName: 'Chikkaballapur', district: 'Chikkaballapur', state: 'Karnataka', lat: 13.4355, lon: 77.7315 },
  { names: ['devanahalli'], placeName: 'Devanahalli', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2473, lon: 77.7131 },
  { names: ['doddaballapur', 'doddaballapura'], placeName: 'Doddaballapur', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.2957, lon: 77.5378 },
  { names: ['hoskote'], placeName: 'Hoskote', district: 'Bengaluru Rural', state: 'Karnataka', lat: 13.0707, lon: 77.7981 },
  { names: ['bengaluru', 'bangalore', 'yeshwanthpur', 'kr market', 'ಬೆಂಗಳೂರು'], placeName: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { names: ['mandya', 'ಮಂಡ್ಯ'], placeName: 'Mandya', district: 'Mandya', state: 'Karnataka', lat: 12.5218, lon: 76.8951 },
  { names: ['mysuru', 'mysore', 'ಮೈಸೂರು'], placeName: 'Mysuru', district: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { names: ['tumakuru', 'tumkur', 'ತುಮಕೂರು'], placeName: 'Tumakuru', district: 'Tumakuru', state: 'Karnataka', lat: 13.3379, lon: 77.1173 },
  { names: ['chitradurga', 'ಚಿತ್ರದುರ್ಗ'], placeName: 'Chitradurga', district: 'Chitradurga', state: 'Karnataka', lat: 14.2251, lon: 76.3980 },
  { names: ['hubballi', 'hubli', 'dharwad', 'ಹುಬ್ಬಳ್ಳಿ'], placeName: 'Hubballi', district: 'Dharwad', state: 'Karnataka', lat: 15.3647, lon: 75.1240 },
  { names: ['kalaburagi', 'gulbarga', 'ಕಲಬುರಗಿ'], placeName: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka', lat: 17.3297, lon: 76.8343 },
  { names: ['belagavi', 'belgaum'], placeName: 'Belagavi', district: 'Belagavi', state: 'Karnataka', lat: 15.8497, lon: 74.4977 },
  { names: ['shivamogga', 'shimoga'], placeName: 'Shivamogga', district: 'Shivamogga', state: 'Karnataka', lat: 13.9299, lon: 75.5681 },
  { names: ['hassan'], placeName: 'Hassan', district: 'Hassan', state: 'Karnataka', lat: 13.0068, lon: 76.0996 },
  { names: ['madanapalle', 'madanapalli', 'మదనపల్లె'], placeName: 'Madanapalle', district: 'Annamayya', state: 'Andhra Pradesh', lat: 13.5503, lon: 78.5029 },
  { names: ['chittoor', 'చిత్తూరు'], placeName: 'Chittoor', district: 'Chittoor', state: 'Andhra Pradesh', lat: 13.2172, lon: 79.1003 },
  { names: ['tirupati', 'తిరుపతి'], placeName: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lon: 79.4192 },
  { names: ['guntur', 'గుంటూరు'], placeName: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lon: 80.4365 },
  { names: ['vijayawada', 'విజయవాడ'], placeName: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', lat: 16.5062, lon: 80.6480 },
  { names: ['hyderabad', 'bowenpally', 'హైదరాబాద్'], placeName: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', lat: 17.4685, lon: 78.4770 },
  { names: ['warangal', 'వరంగల్'], placeName: 'Warangal', district: 'Warangal', state: 'Telangana', lat: 17.9689, lon: 79.5941 },
  { names: ['hosur', 'ஓசூர்'], placeName: 'Hosur', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.7409, lon: 77.8253 },
  { names: ['krishnagiri', 'கிருஷ்ணகிரி'], placeName: 'Krishnagiri', district: 'Krishnagiri', state: 'Tamil Nadu', lat: 12.5186, lon: 78.2137 },
  { names: ['chennai', 'koyambedu', 'சென்னை'], placeName: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', lat: 13.0694, lon: 80.1948 },
  { names: ['coimbatore', 'கோயம்புத்தூர்'], placeName: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lon: 76.9558 },
  { names: ['salem', 'சேலம்'], placeName: 'Salem', district: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lon: 78.1460 },
  { names: ['madurai', 'மதுரை'], placeName: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lon: 78.1198 },
  { names: ['ernakulam', 'kochi', 'cochin', 'എറണാകുളം', 'കൊച്ചി'], placeName: 'Ernakulam', district: 'Ernakulam', state: 'Kerala', lat: 9.9816, lon: 76.2999 },
  { names: ['kozhikode', 'calicut', 'കോഴിക്കോട്'], placeName: 'Kozhikode', district: 'Kozhikode', state: 'Kerala', lat: 11.2588, lon: 75.7804 },
  { names: ['thrissur', 'തൃശ്ശൂർ'], placeName: 'Thrissur', district: 'Thrissur', state: 'Kerala', lat: 10.5276, lon: 76.2144 },
  { names: ['palakkad', 'പാലക്കാട്'], placeName: 'Palakkad', district: 'Palakkad', state: 'Kerala', lat: 10.7867, lon: 76.6548 },
  { names: ['wayanad', 'വയനാട്'], placeName: 'Wayanad', district: 'Wayanad', state: 'Kerala', lat: 11.6854, lon: 76.1320 },
];

export const DEFAULT_VAANI_LOCATION: VaaniLocation = {
  latitude: 12.9906,
  longitude: 78.1779,
  placeName: 'Bangarapet',
  district: 'Kolar',
  state: 'Karnataka',
  displayLabel: 'Bangarapet, Kolar',
  autoLang: 'kn-IN',
  source: 'default',
  updatedAtIso: new Date().toISOString(),
};

let cachedLocation: VaaniLocation | null = null;

export function mapLanguageCodeToVaaniLang(code: SupportedLanguageCode | null | undefined): VaaniLang {
  switch (code) {
    case 'kn':
      return 'kn-IN';
    case 'te':
      return 'te-IN';
    case 'ta':
      return 'ta-IN';
    case 'ml':
      return 'ml-IN';
    case 'hi':
      return 'hi-IN';
    default:
      return 'en-IN';
  }
}

export function resolveAutoLangForLocation(
  stateName?: string | null,
  lat?: number,
  lon?: number
): VaaniLang {
  const fromState = mapStateNameToLanguage(stateName);
  if (fromState && fromState !== 'en') {
    return mapLanguageCodeToVaaniLang(fromState);
  }
  if (typeof lat === 'number' && typeof lon === 'number') {
    const box = mapCoordsToStateLanguage(lat, lon);
    return mapLanguageCodeToVaaniLang(box.lang);
  }
  return 'kn-IN';
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function findNearestKnownPlace(lat: number, lon: number): KnownPlaceEntry {
  let best = KNOWN_SOUTH_INDIAN_PLACES[1]; // Bangarapet fallback
  let bestDist = Number.POSITIVE_INFINITY;
  for (const place of KNOWN_SOUTH_INDIAN_PLACES) {
    const d = haversineKm(lat, lon, place.lat, place.lon);
    if (d < bestDist) {
      bestDist = d;
      best = place;
    }
  }
  return best;
}

function formatDisplayLabel(placeName: string, district: string, state: string): string {
  const p = placeName.trim();
  const d = district.trim();
  const s = state.trim();
  if (p && d && p.toLowerCase() !== d.toLowerCase()) {
    return `${p}, ${d}`;
  }
  if (p && s && p.toLowerCase() !== s.toLowerCase()) {
    return `${p}, ${s}`;
  }
  return p || d || s || 'Bangarapet, Kolar';
}

async function saveLocationCache(loc: VaaniLocation): Promise<void> {
  cachedLocation = loc;
  try {
    await AsyncStorage.setItem(VAANI_LOCATION_CACHE_KEY, JSON.stringify(loc));
  } catch {
    // Non-fatal
  }
}

export async function loadCachedVaaniLocation(): Promise<VaaniLocation | null> {
  if (cachedLocation) return cachedLocation;
  try {
    const raw = await AsyncStorage.getItem(VAANI_LOCATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VaaniLocation>;
    if (typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number') {
      const placeName = parsed.placeName || 'Bangarapet';
      const district = parsed.district || 'Kolar';
      const state = parsed.state || 'Karnataka';
      const loc: VaaniLocation = {
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        placeName,
        district,
        state,
        displayLabel: parsed.displayLabel || formatDisplayLabel(placeName, district, state),
        autoLang: parsed.autoLang || resolveAutoLangForLocation(state, parsed.latitude, parsed.longitude),
        source: 'cache',
        updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      };
      cachedLocation = loc;
      return loc;
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<{ placeName: string; district: string; state: string }> {
  // 1. Native reverse geocode via expo-location
  if (Platform.OS !== 'web') {
    try {
      const res = await Promise.race([
        Location.reverseGeocodeAsync({ latitude, longitude }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
      const addr = res?.[0];
      if (addr) {
        const placeName = addr.city || addr.subregion || addr.district || addr.name || '';
        const district = addr.subregion || addr.district || addr.city || '';
        const state = addr.region || '';
        if (placeName || district) {
          const fallback = findNearestKnownPlace(latitude, longitude);
          return {
            placeName: placeName || fallback.placeName,
            district: district || fallback.district,
            state: state || fallback.state,
          };
        }
      }
    } catch {
      // Fall through to web/offline fallback
    }
  }

  // 2. Web / fallback keyless reverse geocode (BigDataCloud free client endpoint)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const json = (await resp.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        localityInfo?: { administrative?: { name?: string; order?: number }[] };
      };
      const placeName = json.locality || json.city || '';
      const adminList = json.localityInfo?.administrative ?? [];
      const districtObj = adminList.find((a) => /district/i.test(a.name ?? ''));
      const district = (districtObj?.name ?? json.city ?? '').replace(/\s*district$/i, '').trim();
      const state = json.principalSubdivision || '';
      if (placeName || district) {
        const fallback = findNearestKnownPlace(latitude, longitude);
        return {
          placeName: placeName || fallback.placeName,
          district: district || fallback.district,
          state: state || fallback.state,
        };
      }
    }
  } catch {
    // Offline fallback below
  }

  // 3. Offline nearest South Indian town fallback (never returns generic "Your Farm Location")
  const nearest = findNearestKnownPlace(latitude, longitude);
  return {
    placeName: nearest.placeName,
    district: nearest.district,
    state: nearest.state,
  };
}

function getBrowserCoords(timeoutMs: number): Promise<{ latitude: number; longitude: number } | null> {
  if (
    Platform.OS !== 'web' ||
    typeof navigator === 'undefined' ||
    !navigator.geolocation ||
    typeof navigator.geolocation.getCurrentPosition !== 'function'
  ) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: { latitude: number; longitude: number } | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          finish({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          clearTimeout(timer);
          finish(null);
        },
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60 * 1000 }
      );
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

async function getNativeCoords(): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
    ]);
    if (pos && 'coords' in pos && pos.coords) {
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    }
    const last = await Location.getLastKnownPositionAsync({ maxAge: 60 * 60 * 1000 }).catch(() => null);
    if (last?.coords) {
      return { latitude: last.coords.latitude, longitude: last.coords.longitude };
    }
  } catch {
    // Non-fatal
  }
  return null;
}

/**
 * Fetches & reverse-geocodes the user's current location, resolving a real
 * place/district name (e.g., "Bangarapet, Kolar") and auto-detected regional language.
 */
export async function getUserLocation(options?: { forceRefresh?: boolean }): Promise<VaaniLocation> {
  if (!options?.forceRefresh && cachedLocation) {
    return cachedLocation;
  }

  const stored = !options?.forceRefresh ? await loadCachedVaaniLocation() : null;

  const coords =
    Platform.OS === 'web'
      ? await getBrowserCoords(5000)
      : await getNativeCoords();

  if (coords) {
    const rev = await reverseGeocodeCoordinates(coords.latitude, coords.longitude);
    const loc: VaaniLocation = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      placeName: rev.placeName,
      district: rev.district,
      state: rev.state,
      displayLabel: formatDisplayLabel(rev.placeName, rev.district, rev.state),
      autoLang: resolveAutoLangForLocation(rev.state, coords.latitude, coords.longitude),
      source: 'gps',
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocationCache(loc);
    return loc;
  }

  if (stored) {
    return stored;
  }

  return { ...DEFAULT_VAANI_LOCATION };
}

/**
 * Resolves an explicitly requested place name (e.g. "Karahalli", "Coimbatore", "Madanapalle")
 * via Open-Meteo Geocoding API (no API key) with instant built-in South Indian offline fallback.
 */
export async function geocodePlaceName(placeQuery: string): Promise<VaaniLocation | null> {
  const clean = placeQuery.trim().replace(/[?,!.]+$/g, '').trim();
  if (!clean || clean.length < 2) return null;
  const lower = clean.toLowerCase();

  // 1. Fast built-in South Indian place match
  const localMatch = KNOWN_SOUTH_INDIAN_PLACES.find((entry) =>
    entry.names.some((n) => lower === n || lower.includes(n))
  );
  if (localMatch) {
    return {
      latitude: localMatch.lat,
      longitude: localMatch.lon,
      placeName: localMatch.placeName,
      district: localMatch.district,
      state: localMatch.state,
      displayLabel: `${localMatch.placeName}, ${localMatch.state}`,
      autoLang: resolveAutoLangForLocation(localMatch.state, localMatch.lat, localMatch.lon),
      source: 'geocode',
      updatedAtIso: new Date().toISOString(),
    };
  }

  // 2. Live Open-Meteo Geocoding API (free, no API key, prefers India)
  try {
    const url =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}` +
      `&count=5&language=en&format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      results?: {
        name?: string;
        latitude?: number;
        longitude?: number;
        country_code?: string;
        admin1?: string;
        admin2?: string;
      }[];
    };
    const results = json.results ?? [];
    if (results.length === 0) return null;

    const picked = results.find((r) => r.country_code === 'IN') ?? results[0];
    if (typeof picked.latitude !== 'number' || typeof picked.longitude !== 'number') {
      return null;
    }

    const placeName = picked.name || clean;
    const state = picked.admin1 || 'India';
    const district = picked.admin2 || placeName;
    return {
      latitude: picked.latitude,
      longitude: picked.longitude,
      placeName,
      district,
      state,
      displayLabel: `${placeName}, ${state}`,
      autoLang: resolveAutoLangForLocation(state, picked.latitude, picked.longitude),
      source: 'geocode',
      updatedAtIso: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Extracts an explicitly mentioned place/village/district name from a weather or market query
 * (e.g. "weather in Karahalli", "Karahalli weather", "rain at Madanapalle", "Mysuru mandi price").
 */
export function extractPlaceFromQuery(rawQuery: string): string | null {
  const clean = rawQuery.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  // Check built-in South Indian towns/districts first (works across English & Indic scripts!)
  for (const place of KNOWN_SOUTH_INDIAN_PLACES) {
    for (const alias of place.names) {
      if (alias.length >= 4 && lower.includes(alias)) {
        return place.placeName;
      }
    }
  }

  // Pattern 1: "weather in <Place>" / "rain at <Place>" / "forecast for <Place>"
  const prepMatch =
    /\b(?:in|at|for|near|around)\s+([a-zA-Z][a-zA-Z\s-]{2,28})/i.exec(clean);
  if (prepMatch) {
    const candidate = prepMatch[1]
      .replace(
        /\b(today|tomorrow|now|weather|rain|forecast|price|prices|rate|rates|mandi|market|apmc|spray|spraying|window|heat|spoilage|risk|and|or)\b.*$/i,
        ''
      )
      .trim();
    if (
      candidate.length >= 3 &&
      !/^(my|our|this|that|the|local|nearby|current|today|tomorrow|farm|field|shop|area|district|village)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  // Pattern 2: "<Place> weather" / "<Place> rain" / "<Place> havamana"
  const prefixMatch =
    /^([a-zA-Z][a-zA-Z-]{2,22})\s+(?:weather|rain|forecast|havamana|mausam|vanilai|climate|temperature)\b/i.exec(
      clean
    );
  if (prefixMatch) {
    const candidate = prefixMatch[1].trim();
    if (
      !/^(today|todays|tomorrow|live|local|current|check|get|show|tell|what|how|heat|spoilage|spray|spraying|farm|my)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

export function getVaaniLangNativeBadge(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಕನ್ನಡ';
    case 'kn-en':
      return 'Kanglish';
    case 'te-IN':
      return 'తెలుగు';
    case 'ta-IN':
      return 'தமிழ்';
    case 'ml-IN':
      return 'മലയാളം';
    case 'hi-IN':
      return 'हिन्दी';
    default:
      return 'English';
  }
}
