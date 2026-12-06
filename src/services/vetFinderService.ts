import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_VAANI_LOCATION,
  haversineKm,
  localizePlaceLabel,
} from '../vaani/locationService';
import type { VaaniLang, VaaniLocation } from '../vaani/types';
import { getLocalizedUnits } from '../vaani/vaaniI18n';

export type VetPlaceType = 'vet_hospital' | 'vet_pharmacy';

export interface NearbyVetPlace {
  id: string;
  name: string;
  phone: string | null;
  address: string;
  lat: number;
  lon: number;
  type: VetPlaceType;
  distanceKm: number;
  telUrl: string | null;
  directionsUrl: string;
}

export interface VetFinderResult {
  places: NearbyVetPlace[];
  helplineNumber: string;
  helplineTelUrl: string;
  mapsSearchUrl: string;
  isOfflineFallback: boolean;
  isCached: boolean;
  fetchedAtIso: string;
  lat: number;
  lon: number;
}

interface CachedVetResult {
  expiresAt: number;
  result: VetFinderResult;
}

const VET_CACHE_PREFIX = '@bs_vet_finder_v1_';
const VET_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const OVERPASS_TIMEOUT_MS = 6000; // 6-second timeout
const VET_SEARCH_RADIUS_M = 25000; // 25 km

const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const memoryCache = new Map<string, CachedVetResult>();

function buildCacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

function sanitizeTel(rawPhone: string): string | null {
  const first = rawPhone.split(/[;,/]/)[0] || '';
  const cleaned = first.replace(/[^+\d]/g, '');
  if (cleaned.length < 4) return null;
  return cleaned;
}

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string | undefined>;
}

function parseOverpassElements(
  elements: OverpassElement[],
  userLat: number,
  userLon: number
): NearbyVetPlace[] {
  const seen = new Set<string>();
  const list: NearbyVetPlace[] = [];

  for (const el of elements) {
    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const tags = el.tags || {};
    const amenity = (tags.amenity || '').toLowerCase();
    const type: VetPlaceType =
      amenity === 'veterinary_pharmacy' ? 'vet_pharmacy' : 'vet_hospital';

    const rawName = (tags.name || tags['name:en'] || tags.operator || '').trim();
    const name = rawName || (type === 'vet_pharmacy' ? 'Veterinary Pharmacy' : 'Veterinary Hospital');

    const dedupeKey = `${name.toLowerCase()}_${lat.toFixed(3)}_${lon.toFixed(3)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const rawPhone =
      tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags.mobile || '';
    const cleanPhone = rawPhone ? sanitizeTel(rawPhone) : null;

    const addressParts = [
      tags['addr:full'],
      tags['addr:street'],
      tags['addr:suburb'],
      tags['addr:village'],
      tags['addr:town'],
      tags['addr:city'],
      tags['addr:district'],
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean);
    const uniqueAddrParts = Array.from(new Set(addressParts));
    const address = uniqueAddrParts.join(', ');

    const distanceKm = haversineKm(userLat, userLon, lat, lon);

    list.push({
      id: `${el.type || 'n'}-${el.id ?? list.length}`,
      name,
      phone: cleanPhone,
      address,
      lat,
      lon,
      type,
      distanceKm,
      telUrl: cleanPhone ? `tel:${cleanPhone}` : null,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`,
    });
  }

  return list.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 8);
}

async function queryOverpassEndpoint(
  endpoint: string,
  overpassQuery: string
): Promise<OverpassElement[] | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
      },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { elements?: OverpassElement[] };
    if (!Array.isArray(json?.elements)) return null;
    return json.elements;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readVetCache(key: string): Promise<VetFinderResult | null> {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > now) {
    return { ...mem.result, isCached: true };
  }
  try {
    const raw = await AsyncStorage.getItem(`${VET_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedVetResult>;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      parsed.result &&
      Array.isArray(parsed.result.places)
    ) {
      memoryCache.set(key, { expiresAt: parsed.expiresAt, result: parsed.result });
      return { ...parsed.result, isCached: true };
    }
  } catch {
    // Ignore storage read failure
  }
  return null;
}

async function writeVetCache(key: string, result: VetFinderResult): Promise<void> {
  const entry: CachedVetResult = {
    expiresAt: Date.now() + VET_CACHE_TTL_MS,
    result,
  };
  memoryCache.set(key, entry);
  try {
    await AsyncStorage.setItem(`${VET_CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Non-fatal
  }
}

export function buildMapsVetSearchUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/veterinary+hospital/@${lat},${lon},13z`;
}

/**
 * Finds nearby veterinary hospitals and veterinary pharmacies within 25 km via
 * OpenStreetMap Overpass API (`overpass.private.coffee` -> `overpass-api.de`),
 * with 6-second timeout, 24-hour AsyncStorage cache, and guaranteed 1962 offline fallback.
 */
export async function findNearbyVets(
  lat: number = DEFAULT_VAANI_LOCATION.latitude,
  lon: number = DEFAULT_VAANI_LOCATION.longitude,
  options?: { forceRefresh?: boolean }
): Promise<VetFinderResult> {
  const safeLat = Number.isFinite(lat) ? lat : DEFAULT_VAANI_LOCATION.latitude;
  const safeLon = Number.isFinite(lon) ? lon : DEFAULT_VAANI_LOCATION.longitude;
  const cacheKey = buildCacheKey(safeLat, safeLon);

  if (!options?.forceRefresh) {
    const cached = await readVetCache(cacheKey);
    if (cached) return cached;
  }

  const overpassQuery =
    `[out:json][timeout:6];(` +
    `node["amenity"="veterinary"](around:${VET_SEARCH_RADIUS_M},${safeLat},${safeLon});` +
    `way["amenity"="veterinary"](around:${VET_SEARCH_RADIUS_M},${safeLat},${safeLon});` +
    `node["amenity"="veterinary_pharmacy"](around:${VET_SEARCH_RADIUS_M},${safeLat},${safeLon});` +
    `way["amenity"="veterinary_pharmacy"](around:${VET_SEARCH_RADIUS_M},${safeLat},${safeLon});` +
    `);out center tags;`;

  let rawElements: OverpassElement[] | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    rawElements = await queryOverpassEndpoint(endpoint, overpassQuery);
    if (rawElements !== null) break;
  }

  const mapsSearchUrl = buildMapsVetSearchUrl(safeLat, safeLon);
  const fetchedAtIso = new Date().toISOString();

  if (rawElements && rawElements.length > 0) {
    const places = parseOverpassElements(rawElements, safeLat, safeLon);
    if (places.length > 0) {
      const result: VetFinderResult = {
        places,
        helplineNumber: '1962',
        helplineTelUrl: 'tel:1962',
        mapsSearchUrl,
        isOfflineFallback: false,
        isCached: false,
        fetchedAtIso,
        lat: safeLat,
        lon: safeLon,
      };
      await writeVetCache(cacheKey, result);
      return result;
    }
  }

  return {
    places: [],
    helplineNumber: '1962',
    helplineTelUrl: 'tel:1962',
    mapsSearchUrl,
    isOfflineFallback: true,
    isCached: false,
    fetchedAtIso,
    lat: safeLat,
    lon: safeLon,
  };
}

// --- Intent Signal Detection (All 7 Languages) ---

const VET_FINDER_SIGNAL_RE =
  /\b(?:nearest\s+vet(?:erinary)?|vet(?:erinary)?\s*(?:hospital|clinic|doctor|pharmacy|ambulance|near\s+me|helpline)|emergency\s+vet|call\s+(?:cow|cattle|animal|buffalo)\s+doctor|cow\s+doctor|cattle\s+doctor|animal\s+doctor|mobile\s+vet(?:erinary)?|1962|pashu\s*(?:aaspatre|aspatre|hospital|vaidya|doctor|dawai|chikitsalaya)|hasu\s+doctor)\b|ಪಶು\s*(?:ಆಸ್ಪತ್ರೆ|ವೈದ್ಯ|ಚಿಕಿತ್ಸಾಲಯ|ಔಷಧ)|ಹಸು\s*ಡಾಕ್ಟರ್|పశువుల\s*(?:ఆసుపత్రి|డాక్టర్|వైద్య)|ఆవు\s*డాక్టర్|கால்நடை\s*(?:மருத்துவமனை|மருத்துவர்|மருந்தகம்)|மாடு\s*டாக்டர்|മൃഗാശുപത്രി|മൃഗഡോക്ടർ|പശു\s*ഡോക്ടർ|വെറ്ററിനറി|पशु\s*(?:अस्पताल|चिकित्सालय|डॉक्टर|दवाई|एम्बुलेंस)|गाय\s*का\s*डॉक्टर/i;

export function hasVetFinderSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return VET_FINDER_SIGNAL_RE.test(combined);
}

// --- 7-Language UI Strings ---

export interface VetFinderUiStrings {
  cardTitle: string;
  cardSubtitle: string;
  call1962Btn: string;
  callClinicBtn: string;
  directionsBtn: string;
  searchMapsBtn: string;
  shareWhatsAppBtn: string;
  refreshBtn: string;
  loadingLabel: string;
  vetHospitalTag: string;
  vetPharmacyTag: string;
  offlineFallbackTitle: string;
  offlineFallbackHint: string;
  helplineBannerText: string;
  sourceOsmName: string;
  source1962Name: string;
}

const VET_UI_BY_LANG: Record<VaaniLang, VetFinderUiStrings> = {
  'en-IN': {
    cardTitle: 'Emergency Vet & 1962 Helpline',
    cardSubtitle: 'Nearby veterinary hospitals, pharmacies & Mobile Vet Ambulance (25 km)',
    call1962Btn: 'Call 1962 (Mobile Vet Ambulance)',
    callClinicBtn: 'Call',
    directionsBtn: 'Directions',
    searchMapsBtn: 'Search Nearest Vet on Google Maps',
    shareWhatsAppBtn: 'Share Emergency Vet Brief on WhatsApp',
    refreshBtn: 'Refresh',
    loadingLabel: 'Searching nearby veterinary clinics…',
    vetHospitalTag: 'Vet Hospital',
    vetPharmacyTag: 'Vet Pharmacy',
    offlineFallbackTitle: 'Quick Emergency Vet Access',
    offlineFallbackHint:
      'No mapped clinics returned right now or offline. Call 1962 Mobile Vet Ambulance immediately, search Google Maps, or send your cow brief on WhatsApp.',
    helplineBannerText: 'India 1962 Mobile Veterinary Unit — Free emergency cattle ambulance & doctor helpline.',
    sourceOsmName: 'OpenStreetMap Overpass (Nearby Vets)',
    source1962Name: 'Govt of India 1962 Mobile Vet Helpline',
  },
  'kn-IN': {
    cardTitle: 'ತುರ್ತು ಪಶು ವೈದ್ಯ ಮತ್ತು 1962 ಸಹಾಯವಾಣಿ',
    cardSubtitle: 'ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆಗಳು, ಔಷಧಾಲಯಗಳು ಮತ್ತು ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್ (25 ಕಿ.ಮೀ)',
    call1962Btn: '1962 ಕರೆ ಮಾಡಿ (ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್)',
    callClinicBtn: 'ಕರೆ',
    directionsBtn: 'ದಾರಿ',
    searchMapsBtn: 'ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆ ಹುಡುಕಿ',
    shareWhatsAppBtn: 'ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ತುರ್ತು ಪಶು ವರದಿ ಹಂಚಿ',
    refreshBtn: 'ನವೀಕರಿಸಿ',
    loadingLabel: 'ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆಗಳನ್ನು ಹುಡುಕುತ್ತಿದೆ…',
    vetHospitalTag: 'ಪಶು ಆಸ್ಪತ್ರೆ',
    vetPharmacyTag: 'ಪಶು ಔಷಧಾಲಯ',
    offlineFallbackTitle: 'ತ್ವರಿತ ತುರ್ತು ಪಶು ವೈದ್ಯ ಸೇವೆ',
    offlineFallbackHint:
      'ಈಗ ನಕ್ಷೆಯಲ್ಲಿ ಕ್ಲಿನಿಕ್ ಕಂಡುಬಂದಿಲ್ಲ ಅಥವಾ ಆಫ್‌ಲೈನ್ ಆಗಿದೆ. ತಕ್ಷಣ 1962 ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗೆ ಕರೆ ಮಾಡಿ, ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್ ತೆರೆಯಿರಿ ಅಥವಾ ವಾಟ್ಸಾಪ್ ವರದಿ ಕಳುಹಿಸಿ.',
    helplineBannerText: 'ಭಾರತ 1962 ಸಂಚಾರಿ ಪಶು ಚಿಕಿತ್ಸಾ ಘಟಕ — ತುರ್ತು ಹಸು ಆಂಬ್ಯುಲೆನ್ಸ್ ಮತ್ತು ವೈದ್ಯ ಸಹಾಯವಾಣಿ.',
    sourceOsmName: 'ಓಪನ್‌ಸ್ಟ್ರೀಟ್‌ಮ್ಯಾಪ್ (ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆ)',
    source1962Name: 'ಸರ್ಕಾರಿ 1962 ಸಂಚಾರಿ ಪಶು ಸಹಾಯವಾಣಿ',
  },
  'kn-en': {
    cardTitle: 'Emergency Vet & 1962 Helpline',
    cardSubtitle: 'Hattirada pashu aaspatre, vet pharmacy mattu Mobile Vet Ambulance (25 km)',
    call1962Btn: '1962 Call Maadi (Vet Ambulance)',
    callClinicBtn: 'Call',
    directionsBtn: 'Directions',
    searchMapsBtn: 'Google Maps nalli Vet Huduki',
    shareWhatsAppBtn: 'WhatsApp nalli Vet Brief Share Maadi',
    refreshBtn: 'Refresh',
    loadingLabel: 'Hattirada vet clinics hudukta ide…',
    vetHospitalTag: 'Pashu Aaspatre',
    vetPharmacyTag: 'Vet Pharmacy',
    offlineFallbackTitle: 'Quick Emergency Vet Access',
    offlineFallbackHint:
      'Eega mapped clinics sigalilla athava offline ide. Taksana 1962 Mobile Vet Ambulance ge call maadi, Google Maps open maadi athava WhatsApp brief kaluhisi.',
    helplineBannerText: 'India 1962 Mobile Veterinary Unit — Emergency cattle ambulance mattu doctor helpline.',
    sourceOsmName: 'OpenStreetMap Overpass (Nearby Vets)',
    source1962Name: 'India 1962 Mobile Vet Helpline',
  },
  'te-IN': {
    cardTitle: 'అత్యవసర పశు వైద్య & 1962 హెల్ప్‌లైన్',
    cardSubtitle: 'సమీప పశువుల ఆసుపత్రులు, మందుల దుకాణాలు & మొబైల్ అంబులెన్స్ (25 కి.మీ)',
    call1962Btn: '1962 కు కాల్ చేయండి (పశు అంబులెన్స్)',
    callClinicBtn: 'కాల్',
    directionsBtn: 'దారి',
    searchMapsBtn: 'గూగుల్ మ్యాప్స్‌లో సమీప పశు ఆసుపత్రి వెతకండి',
    shareWhatsAppBtn: 'వాట్సాప్‌లో అత్యవసర పశు నివేదిక షేర్ చేయండి',
    refreshBtn: 'రిఫ్రెష్',
    loadingLabel: 'సమీప పశు ఆసుపత్రులను వెతుకుతోంది…',
    vetHospitalTag: 'పశు ఆసుపత్రి',
    vetPharmacyTag: 'పశు మందుల దుకాణం',
    offlineFallbackTitle: 'త్వరిత అత్యవసర పశు వైద్య సేవ',
    offlineFallbackHint:
      'ప్రస్తుతం మ్యాప్‌లో క్లినిక్‌లు కనిపించలేదు లేదా ఆఫ్‌లైన్‌లో ఉన్నారు. వెంటనే 1962 మొబైల్ పశు అంబులెన్స్‌కు కాల్ చేయండి, గూగుల్ మ్యాప్స్ చూడండి లేదా వాట్సాప్‌లో పంపండి.',
    helplineBannerText: 'భారత్ 1962 మొబైల్ వెటర్నరీ యూనిట్ — ఉచిత అత్యవసర పశు అంబులెన్స్ & డాక్టర్ హెల్ప్‌లైన్.',
    sourceOsmName: 'ఓపెన్‌స్ట్రీట్‌మ్యాప్ (సమీప పశు ఆసుపత్రులు)',
    source1962Name: 'ప్రభుత్వ 1962 మొబైల్ పశు హెల్ప్‌లైన్',
  },
  'ta-IN': {
    cardTitle: 'அவசர கால்நடை மருத்துவர் & 1962 உதவி எண்',
    cardSubtitle: 'அருகிலுள்ள கால்நடை மருத்துவமனைகள், மருந்தகங்கள் & நடமாடும் ஆம்புலன்ஸ் (25 கி.மீ)',
    call1962Btn: '1962 அழைக்கவும் (கால்நடை ஆம்புலன்ஸ்)',
    callClinicBtn: 'அழைப்பு',
    directionsBtn: 'வழி',
    searchMapsBtn: 'கூகுள் மேப்ஸில் அருகிலுள்ள கால்நடை மருத்துவமனை தேடு',
    shareWhatsAppBtn: 'வாட்ஸ்அப்பில் அவசர கால்நடை சுருக்கம் பகிர்',
    refreshBtn: 'புதுப்பி',
    loadingLabel: 'அருகிலுள்ள கால்நடை மருத்துவமனைகளைத் தேடுகிறது…',
    vetHospitalTag: 'கால்நடை மருத்துவமனை',
    vetPharmacyTag: 'கால்நடை மருந்தகம்',
    offlineFallbackTitle: 'விரைவு அவசர கால்நடை உதவி',
    offlineFallbackHint:
      'தற்போது வரைபடத்தில் மருத்துவமனை இல்லை அல்லது ஆஃப்லைனில் உள்ளது. உடனடியாக 1962 நடமாடும் கால்நடை ஆம்புலன்ஸை அழைக்கவும் அல்லது கூகுள் மேப்ஸில் தேடவும்.',
    helplineBannerText: 'இந்தியா 1962 நடமாடும் கால்நடை பிரிவு — இலவச அவசர கால்நடை ஆம்புலன்ஸ் & மருத்துவர் உதவி.',
    sourceOsmName: 'ஓபன்ஸ்ட்ரீட்மேப் (அருகிலுள்ள கால்நடை மருத்துவமனை)',
    source1962Name: 'அரசு 1962 நடமாடும் கால்நடை உதவி எண்',
  },
  'ml-IN': {
    cardTitle: 'അടിയന്തര മൃഗഡോക്ടർ & 1962 ഹെൽപ്പ്‌ലൈൻ',
    cardSubtitle: 'സമീപ മൃഗാശുപത്രികൾ, മരുന്ന് കടകൾ & മൊബൈൽ ആംബുലൻസ് (25 കി.മീ)',
    call1962Btn: '1962 വിളിക്കുക (മൃഗ ആംബുലൻസ്)',
    callClinicBtn: 'വിളിക്കുക',
    directionsBtn: 'വഴി',
    searchMapsBtn: 'ഗൂഗിൾ മാപ്സിൽ സമീപ മൃഗാശുപത്രി തിരയുക',
    shareWhatsAppBtn: 'വാട്ട്‌സ്ആപ്പിൽ അടിയന്തര വെറ്റ് വിവരങ്ങൾ പങ്കിടുക',
    refreshBtn: 'പുതുക്കുക',
    loadingLabel: 'സമീപ മൃഗാശുപത്രികൾ തിരയുന്നു…',
    vetHospitalTag: 'മൃഗാശുപത്രി',
    vetPharmacyTag: 'വെറ്റ് ഫാർമസി',
    offlineFallbackTitle: 'വേഗത്തിലുള്ള അടിയന്തര വെറ്റ് സഹായം',
    offlineFallbackHint:
      'ഇപ്പോൾ മാപ്പിൽ ക്ലിനിക്കുകൾ കണ്ടെത്തിയില്ല അല്ലെങ്കിൽ ഓഫ്‌ലൈനിലാണ്. ഉടൻ 1962 മൊബൈൽ വെറ്റ് ആംബുലൻസ് വിളിക്കുക, ഗൂഗിൾ മാപ്സ് തുറക്കുക അല്ലെങ്കിൽ വാട്ട്‌സ്ആപ്പിൽ അയയ്ക്കുക.',
    helplineBannerText: 'ഇന്ത്യ 1962 മൊബൈൽ വെറ്ററിനറി യൂണിറ്റ് — സൗജന്യ അടിയന്തര കന്നുകാലി ആംബുലൻസ് ഹെൽപ്പ്‌ലൈൻ.',
    sourceOsmName: 'ഓപ്പൺസ്ട്രീറ്റ്മാപ്പ് (സമീപ മൃഗാശുപത്രികൾ)',
    source1962Name: 'സർക്കാർ 1962 മൊബൈൽ വെറ്റ് ഹെൽപ്പ്‌ലൈൻ',
  },
  'hi-IN': {
    cardTitle: 'आपातकालीन पशु चिकित्सक व 1962 हेल्पलाइन',
    cardSubtitle: 'नजदीकी पशु अस्पताल, पशु दवा दुकान व मोबाइल पशु एम्बुलेंस (25 किमी)',
    call1962Btn: '1962 पर कॉल करें (मोबाइल पशु एम्बुलेंस)',
    callClinicBtn: 'कॉल',
    directionsBtn: 'रास्ता',
    searchMapsBtn: 'गूगल मैप्स पर नजदीकी पशु अस्पताल खोजें',
    shareWhatsAppBtn: 'व्हाट्सएप पर आपातकालीन पशु विवरण भेजें',
    refreshBtn: 'ताज़ा करें',
    loadingLabel: 'नजदीकी पशु अस्पताल खोज रहे हैं…',
    vetHospitalTag: 'पशु अस्पताल',
    vetPharmacyTag: 'पशु दवा दुकान',
    offlineFallbackTitle: 'त्वरित आपातकालीन पशु सहायता',
    offlineFallbackHint:
      'अभी मानचित्र पर क्लिनिक नहीं मिले या ऑफ़लाइन हैं। तुरंत 1962 मोबाइल पशु एम्बुलेंस पर कॉल करें, गूगल मैप्स पर खोजें या व्हाट्सएप विवरण साझा करें।',
    helplineBannerText: 'भारत 1962 मोबाइल पशु चिकित्सा इकाई — निःशुल्क आपातकालीन पशु एम्बुलेंस व डॉक्टर हेल्पलाइन।',
    sourceOsmName: 'ओपनस्ट्रीटमैप (नजदीकी पशु अस्पताल)',
    source1962Name: 'भारत सरकार 1962 मोबाइल पशु हेल्पलाइन',
  },
};

export function getVetFinderUiStrings(lang: VaaniLang): VetFinderUiStrings {
  return VET_UI_BY_LANG[lang] || VET_UI_BY_LANG['en-IN'];
}

export function buildEmergencyVetWhatsAppBrief(
  loc: VaaniLocation,
  nearestPlace: NearbyVetPlace | null,
  lang: VaaniLang
): string {
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const mapsPin = `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`;
  const nearestLine = nearestPlace
    ? `${nearestPlace.name} (${nearestPlace.distanceKm} ${getLocalizedUnits(lang).km})`
    : '1962';

  switch (lang) {
    case 'kn-IN':
      return (
        `ತುರ್ತು ಪಶು ವೈದ್ಯ ಸಹಾಯ ವಿನಂತಿ\n` +
        `• ಸ್ಥಳ: ${locLabel}\n` +
        `• ಜಿಪಿಎಸ್ ಪಿನ್: ${mapsPin}\n` +
        `• ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆ: ${nearestLine}\n` +
        `• ಸರ್ಕಾರಿ ಸಹಾಯವಾಣಿ: 1962 (ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್)`
      );
    case 'kn-en':
      return (
        `Emergency Vet Help Request\n` +
        `• Sthala: ${locLabel}\n` +
        `• GPS Pin: ${mapsPin}\n` +
        `• Hattirada Vet: ${nearestLine}\n` +
        `• Govt Helpline: 1962 (Mobile Vet Ambulance)`
      );
    case 'te-IN':
      return (
        `అత్యవసర పశు వైద్య సహాయ అభ్యర్థన\n` +
        `• ప్రాంతం: ${locLabel}\n` +
        `• జిపిఎస్ పిన్: ${mapsPin}\n` +
        `• సమీప పశు ఆసుపత్రి: ${nearestLine}\n` +
        `• ప్రభుత్వ హెల్ప్‌లైన్: 1962 (మొబైల్ పశు అంబులెన్స్)`
      );
    case 'ta-IN':
      return (
        `அவசர கால்நடை மருத்துவ உதவி கோரிக்கை\n` +
        `• இடம்: ${locLabel}\n` +
        `• ஜிபிஎஸ் இருப்பிடம்: ${mapsPin}\n` +
        `• அருகிலுள்ள மருத்துவமனை: ${nearestLine}\n` +
        `• அரசு உதவி எண்: 1962 (நடமாடும் கால்நடை ஆம்புலன்ஸ்)`
      );
    case 'ml-IN':
      return (
        `അടിയന്തര മൃഗചികിത്സാ സഹായ അഭ്യർത്ഥന\n` +
        `• സ്ഥലം: ${locLabel}\n` +
        `• ജിപിഎസ് പിൻ: ${mapsPin}\n` +
        `• സമീപ മൃഗാശുപത്രി: ${nearestLine}\n` +
        `• സർക്കാർ ഹെൽപ്പ്‌ലൈൻ: 1962 (മൊബൈൽ വെറ്റ് ആംബുലൻസ്)`
      );
    case 'hi-IN':
      return (
        `आपातकालीन पशु चिकित्सा सहायता अनुरोध\n` +
        `• स्थान: ${locLabel}\n` +
        `• जीपीएस लोकेशन: ${mapsPin}\n` +
        `• नजदीकी पशु अस्पताल: ${nearestLine}\n` +
        `• सरकारी हेल्पलाइन: 1962 (मोबाइल पशु एम्बुलेंस)`
      );
    default:
      return (
        `Emergency Veterinary Help Request\n` +
        `• Location: ${locLabel}\n` +
        `• GPS Pin: ${mapsPin}\n` +
        `• Nearest Vet: ${nearestLine}\n` +
        `• Govt Helpline: 1962 (Mobile Vet Ambulance)`
      );
  }
}

export function formatVetFinderReply(
  result: VetFinderResult,
  loc: VaaniLocation,
  lang: VaaniLang
): { text: string; spokenText: string; whatsappBriefText: string } {
  const u = getLocalizedUnits(lang);
  const ui = getVetFinderUiStrings(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const nearest = result.places[0] ?? null;
  const whatsappBriefText = buildEmergencyVetWhatsAppBrief(loc, nearest, lang);

  if (result.places.length > 0 && nearest) {
    const topList = result.places
      .slice(0, 3)
      .map((p) => {
        const tag = p.type === 'vet_pharmacy' ? ui.vetPharmacyTag : ui.vetHospitalTag;
        const phoneStr = p.phone ? ` · ${p.phone}` : '';
        return `• ${p.name} (${tag}, ${p.distanceKm} ${u.km}${phoneStr})`;
      })
      .join('\n');

    switch (lang) {
      case 'kn-IN': {
        const text =
          `${locLabel} ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆಗಳು:\n${topList}\n\n` +
          `ತುರ್ತು ಸಹಾಯಕ್ಕೆ 1962 ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗೆ ತಕ್ಷಣ ಕರೆ ಮಾಡಿ.`;
        const spokenText =
          `${locLabel} ಹತ್ತಿರದ ಪಶು ಆಸ್ಪತ್ರೆ ${nearest.name}, ${nearest.distanceKm} ${u.km} ದೂರದಲ್ಲಿದೆ. ತುರ್ತು ಸಹಾಯಕ್ಕಾಗಿ 1962 ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗೆ ಕರೆ ಮಾಡಿ.`;
        return { text, spokenText, whatsappBriefText };
      }
      case 'kn-en': {
        const text =
          `${locLabel} hattirada veterinary clinics:\n${topList}\n\n` +
          `Emergency ge 1962 Mobile Vet Ambulance ge taksana call maadi.`;
        const spokenText =
          `${locLabel} hattirada veterinary hospital ${nearest.name}, ${nearest.distanceKm} km dooradallide. Emergency ge 1962 Mobile Vet Ambulance ge call maadi.`;
        return { text, spokenText, whatsappBriefText };
      }
      case 'te-IN': {
        const text =
          `${locLabel} సమీప పశువుల ఆసుపత్రులు:\n${topList}\n\n` +
          `అత్యవసర సహాయం కోసం వెంటనే 1962 మొబైల్ పశు అంబులెన్స్‌కు కాల్ చేయండి.`;
        const spokenText =
          `${locLabel} సమీప పశువుల ఆసుపత్రి ${nearest.name}, ${nearest.distanceKm} ${u.km} దూరంలో ఉంది. అత్యవసర సహాయం కోసం 1962 మొబైల్ పశు అంబులెన్స్‌కు కాల్ చేయండి.`;
        return { text, spokenText, whatsappBriefText };
      }
      case 'ta-IN': {
        const text =
          `${locLabel} அருகிலுள்ள கால்நடை மருத்துவமனைகள்:\n${topList}\n\n` +
          `அவசர உதவிக்கு உடனடியாக 1962 நடமாடும் கால்நடை ஆம்புலன்ஸை அழைக்கவும்.`;
        const spokenText =
          `${locLabel} அருகிலுள்ள கால்நடை மருத்துவமனை ${nearest.name}, ${nearest.distanceKm} ${u.km} தூரத்தில் உள்ளது. அவசர உதவிக்கு 1962 நடமாடும் கால்நடை ஆம்புலன்ஸை அழைக்கவும்.`;
        return { text, spokenText, whatsappBriefText };
      }
      case 'ml-IN': {
        const text =
          `${locLabel} സമീപ മൃഗാശുപത്രികൾ:\n${topList}\n\n` +
          `അടിയന്തര സഹായത്തിനായി ഉടൻ 1962 മൊബൈൽ വെറ്റ് ആംബുലൻസ് വിളിക്കുക.`;
        const spokenText =
          `${locLabel} സമീപ മൃഗാശുപത്രി ${nearest.name} ആണ്, ${nearest.distanceKm} ${u.km} അകലെ. അടിയന്തര സഹായത്തിന് 1962 മൊബൈൽ വെറ്റ് ആംബുലൻസ് വിളിക്കുക.`;
        return { text, spokenText, whatsappBriefText };
      }
      case 'hi-IN': {
        const text =
          `${locLabel} के नजदीकी पशु अस्पताल:\n${topList}\n\n` +
          `आपातकालीन सहायता के लिए तुरंत 1962 मोबाइल पशु एम्बुलेंस पर कॉल करें।`;
        const spokenText =
          `${locLabel} के सबसे नजदीक पशु अस्पताल ${nearest.name} है, जो ${nearest.distanceKm} ${u.km} दूर है। आपातकालीन सहायता के लिए तुरंत 1962 मोबाइल पशु एम्बुलेंस पर कॉल करें।`;
        return { text, spokenText, whatsappBriefText };
      }
      default: {
        const text =
          `Nearby Veterinary Clinics around ${locLabel}:\n${topList}\n\n` +
          `For emergencies, call 1962 (India Mobile Vet Ambulance) immediately.`;
        const spokenText =
          `The nearest veterinary clinic to ${locLabel} is ${nearest.name}, ${nearest.distanceKm} km away. For emergencies, call 1962 Mobile Vet Ambulance immediately.`;
        return { text, spokenText, whatsappBriefText };
      }
    }
  }

  // Graceful offline / 0 mapped places reply
  switch (lang) {
    case 'kn-IN': {
      const text = `${locLabel} ಸಮೀಪ ನಕ್ಷೆಯಲ್ಲಿ ಪಶು ಆಸ್ಪತ್ರೆ ಸಿಗಲಿಲ್ಲ. ತುರ್ತು ಸಹಾಯಕ್ಕಾಗಿ 1962 ಸಂಚಾರಿ ಪಶು ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗೆ ಕರೆ ಮಾಡಿ, ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ಹುಡುಕಿ ಅಥವಾ ಕೆಳಗಿನ ವಾಟ್ಸಾಪ್ ವರದಿ ಹಂಚಿ.`;
      return { text, spokenText: text, whatsappBriefText };
    }
    case 'kn-en': {
      const text = `${locLabel} hattira mapped vet clinic sigalilla. Emergency ge 1962 Mobile Vet Ambulance ge call maadi, Google Maps nalli huduki athava WhatsApp vet brief share maadi.`;
      return { text, spokenText: text, whatsappBriefText };
    }
    case 'te-IN': {
      const text = `${locLabel} సమీపంలో మ్యాప్ చేసిన పశు ఆసుపత్రి కనిపించలేదు. అత్యవసర సహాయానికి 1962 మొబైల్ పశు అంబులెన్స్‌కు కాల్ చేయండి, గూగుల్ మ్యాప్స్‌లో వెతకండి లేదా వాట్సాప్‌లో షేర్ చేయండి.`;
      return { text, spokenText: text, whatsappBriefText };
    }
    case 'ta-IN': {
      const text = `${locLabel} அருகே வரைபடத்தில் கால்நடை மருத்துவமனை கிடைக்கவில்லை. அவசர உதவிக்கு 1962 நடமாடும் கால்நடை ஆம்புலன்ஸை அழைக்கவும், கூகுள் மேப்ஸில் தேடவும் அல்லது வாட்ஸ்அப்பில் பகிரவும்.`;
      return { text, spokenText: text, whatsappBriefText };
    }
    case 'ml-IN': {
      const text = `${locLabel} സമീപം മാപ്പിൽ മൃഗാശുപത്രി കണ്ടെത്തിയില്ല. അടിയന്തര സഹായത്തിനായി 1962 മൊബൈൽ വെറ്റ് ആംബുലൻസ് വിളിക്കുക, ഗൂഗിൾ മാപ്സിൽ തിരയുക അല്ലെങ്കിൽ വാട്ട്‌സ്ആപ്പിൽ പങ്കിടുക.`;
      return { text, spokenText: text, whatsappBriefText };
    }
    case 'hi-IN': {
      const text = `${locLabel} के पास मानचित्र पर पशु अस्पताल नहीं मिला। आपातकालीन सहायता के लिए तुरंत 1962 मोबाइल पशु एम्बुलेंस पर कॉल करें, गूगल मैप्स पर खोजें या व्हाट्सएप विवरण साझा करें।`;
      return { text, spokenText: text, whatsappBriefText };
    }
    default: {
      const text = `No mapped veterinary clinics were returned around ${locLabel}. Tap below to call 1962 Mobile Vet Ambulance, search Google Maps, or share your emergency brief on WhatsApp.`;
      return { text, spokenText: text, whatsappBriefText };
    }
  }
}
