import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  geocodePlaceName,
  getUserLocation,
  localizePlaceLabel,
} from './locationService';
import {
  DailyThiForecastItem,
  SuggestedIrrigationCard,
  VaaniLang,
  VaaniLocation,
} from './types';
import { getLocalizedUnits } from './vaaniI18n';

export interface WeatherSummary {
  locationLabel: string;
  placeName: string;
  district: string;
  state: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  rainProbNext6h: number;
  safeToSpray: boolean;
  perishableRisk: boolean;
  isOfflineCache?: boolean;
  cachedAtIso?: string;
}

const WEATHER_CACHE_KEY = '@bs_vaani_weather_cache_v2';

let inMemoryWeatherCache: WeatherSummary | null = null;

async function saveWeatherCache(summary: WeatherSummary): Promise<void> {
  const payload: WeatherSummary = {
    ...summary,
    cachedAtIso: summary.cachedAtIso ?? new Date().toISOString(),
    isOfflineCache: false,
  };
  inMemoryWeatherCache = payload;
  try {
    await AsyncStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors; in-memory cache still works
  }
}

async function loadWeatherCache(): Promise<WeatherSummary | null> {
  if (inMemoryWeatherCache) {
    return { ...inMemoryWeatherCache, isOfflineCache: true };
  }
  try {
    const raw = await AsyncStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSummary;
    if (typeof parsed?.tempC === 'number' && typeof parsed?.humidity === 'number') {
      inMemoryWeatherCache = parsed;
      return { ...parsed, isOfflineCache: true };
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

export async function fetchLiveWeather(options?: {
  placeQuery?: string | null;
  userLocation?: VaaniLocation | null;
}): Promise<WeatherSummary> {
  try {
    let targetLoc: VaaniLocation | null = null;
    if (options?.placeQuery) {
      targetLoc = await geocodePlaceName(options.placeQuery);
    }
    if (!targetLoc) {
      targetLoc = options?.userLocation ?? (await getUserLocation());
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${targetLoc.latitude}&longitude=${targetLoc.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m` +
      `&hourly=precipitation_probability&forecast_days=1&timezone=auto`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather API unavailable');
    const data = await res.json();

    const tempC = Math.round(data?.current?.temperature_2m ?? 26);
    const humidity = Math.round(data?.current?.relative_humidity_2m ?? 60);
    const windKmh = Math.round(data?.current?.wind_speed_10m ?? 8);
    const probs: number[] = data?.hourly?.precipitation_probability?.slice(0, 6) ?? [10];
    const rainProbNext6h = Math.max(...probs, 0);
    const safeToSpray = rainProbNext6h < 25 && windKmh < 15;
    const perishableRisk = tempC >= 32 || humidity >= 80;

    const summary: WeatherSummary = {
      locationLabel: targetLoc.displayLabel,
      placeName: targetLoc.placeName,
      district: targetLoc.district,
      state: targetLoc.state,
      tempC,
      humidity,
      windKmh,
      rainProbNext6h,
      safeToSpray,
      perishableRisk,
      isOfflineCache: false,
      cachedAtIso: new Date().toISOString(),
    };

    if (!options?.placeQuery) {
      await saveWeatherCache(summary);
    }
    return summary;
  } catch (err) {
    const cached = await loadWeatherCache();
    if (cached) {
      return cached;
    }
    throw err;
  }
}

function formatCacheTimestamp(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

function formatSpoilageAdvisory(w: WeatherSummary, lang: VaaniLang): string {
  if (!w.perishableRisk && w.tempC < 32 && w.humidity < 80) {
    return '';
  }
  switch (lang) {
    case 'kn-IN':
      return ' ಹಣ್ಣು/ತರಕಾರಿ ಎಚ್ಚರಿಕೆ: ಹೆಚ್ಚಿನ ಬಿಸಿಲು ಅಥವಾ ತೇವಾಂಶದಿಂದ ಟೊಮೆಟೊ ಮತ್ತು ಸೊಪ್ಪು ಬೇಗ ಹಾಳಾಗಬಹುದು — ನೆರಳಿನಲ್ಲಿ, ಗಾಳಿಯಾಡುವ ಕ್ರೇಟ್‌ಗಳಲ್ಲಿ ಸಂಗ್ರಹಿಸಿ ಬೆಳಿಗ್ಗೆ ಬೇಗ ಮಂಡಿಗೆ ಕಳುಹಿಸಿ.';
    case 'kn-en':
      return ' Perishable alert: Bisilu athava humidity jasti ide — tomato mattu soppu bega haalagabahudu. Neralinalli ventilated crate nalli ittu beligge bega mandige kaluhisi.';
    case 'te-IN':
      return ' కూరగాయలు/పండ్ల జాగ్రత్త: అధిక వేడి లేదా తేమ వల్ల టమాటా, ఆకుకూరలు త్వరగా పాడవుతాయి — నీడలో గాలి తగిలే క్రేట్లలో ఉంచి ఉదయాన్నే మార్కెట్‌కు పంపండి.';
    case 'ta-IN':
      return ' காய்கறி சேமிப்பு எச்சரிக்கை: அதிக வெப்பம் அல்லது ஈரப்பதத்தால் தக்காளி மற்றும் கீரைகள் விரைவில் கெடலாம் — நிழலில் காற்றோட்டமான கிரேட்டுகளில் வைத்து காலையில் சந்தைக்கு அனுப்பவும்.';
    case 'ml-IN':
      return ' പച്ചക്കറി സംഭരണ മുന്നറിയിപ്പ്: ഉയർന്ന ചൂടും ഈർപ്പവും കാരണം തക്കാളിയും ഇലക്കറികളും വേഗം കേടാകാം — തണലിൽ വായുസഞ്ചാരമുള്ള ക്രേറ്റുകളിൽ സൂക്ഷിച്ച് അതിരാവിലെ മാർക്കറ്റിലേക്ക് അയയ്ക്കുക.';
    case 'hi-IN':
      return ' फसल भंडारण सलाह: अधिक गर्मी या नमी से टमाटर व हरी सब्जियां जल्दी खराब हो सकती हैं — छाया में हवादार क्रेट में रखें और सुबह जल्दी मंडी भेजें।';
    default:
      return ' Perishable Heat/Spoilage Advisory: High heat or humidity increases spoilage risk for tomatoes, fruits, and greens — keep in shade using ventilated crates and dispatch early morning.';
  }
}

export function formatWeatherReply(w: WeatherSummary, lang: VaaniLang): string {
  const u = getLocalizedUnits(lang);
  const locLabel = localizePlaceLabel(w.placeName, w.district, w.state, lang);
  const cacheStamp = w.isOfflineCache ? formatCacheTimestamp(w.cachedAtIso) : '';
  const offlinePrefix = w.isOfflineCache
    ? `[${u.offlineCached}${cacheStamp ? ` • ${cacheStamp}` : ''}] `
    : '';
  const spoilageNote = formatSpoilageAdvisory(w, lang);

  switch (lang) {
    case 'kn-IN': {
      const sprayAdvice = w.safeToSpray
        ? 'ಔಷಧಿ ಸಿಂಪಡಣೆಗೆ ಈಗ ಅನುಕೂಲಕರವಾಗಿದೆ.'
        : 'ಮಳೆ ಅಥವಾ ಗಾಳಿ ಸಾಧ್ಯತೆ ಇರುವುದರಿಂದ ಸಿಂಪಡಣೆಯನ್ನು ಮುಂದೂಡಿ.';
      return `${offlinePrefix}${locLabel} ಹವಾಮಾನ: ತಾಪಮಾನ ${w.tempC}°C, ತೇವಾಂಶ ${w.humidity}%, ಗಾಳಿ ${w.windKmh} ${u.kmPerHour}, ಮುಂದಿನ 6 ಗಂಟೆ ಮಳೆ ಸಾಧ್ಯತೆ ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
    }
    case 'kn-en': {
      const sprayAdvice = w.safeToSpray
        ? 'Eega aushadhi spray maadakke safe time ide.'
        : 'Male athava gaali jaasti iruvudarinda spray swalpa mundoodi.';
      return `${offlinePrefix}${locLabel} havamana: Temp ${w.tempC}°C, humidity ${w.humidity}%, gaali ${w.windKmh} km/h, mundina 6 gante male chance ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
    }
    case 'te-IN': {
      const sprayAdvice = w.safeToSpray
        ? 'ఇప్పుడు మందు పిచికారీ చేయడానికి వాతావరణం అనుకూలంగా ఉంది.'
        : 'వర్షం లేదా బలమైన గాలి అవకాశం ఉన్నందున పిచికారీని వాయిదా వేయండి.';
      return `${offlinePrefix}${locLabel} వాతావరణం: ఉష్ణోగ్రత ${w.tempC}°C, తేమ ${w.humidity}%, గాలి ${w.windKmh} ${u.kmPerHour}, రాబోయే 6 గంటల్లో వర్షం అవకాశం ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
    }
    case 'ta-IN': {
      const sprayAdvice = w.safeToSpray
        ? 'இப்போது மருந்து தெளிக்க ஏற்ற வானிலை உள்ளது.'
        : 'மழை அல்லது காற்று வாய்ப்பு உள்ளதால் தெளிப்பை ஒத்திவைக்கவும்.';
      return `${offlinePrefix}${locLabel} வானிலை: வெப்பநிலை ${w.tempC}°C, ஈரப்பதம் ${w.humidity}%, காற்று ${w.windKmh} ${u.kmPerHour}, அடுத்த 6 மணி மழை வாய்ப்பு ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
    }
    case 'ml-IN': {
      const sprayAdvice = w.safeToSpray
        ? 'ഇപ്പോൾ മരുന്ന് തളിക്കാൻ അനുയോജ്യമായ കാലാവസ്ഥയാണ്.'
        : 'മഴയോ ശക്തമായ കാറ്റോ ഉണ്ടാകാൻ സാധ്യതയുള്ളതിനാൽ സ്പ്രേ ചെയ്യുന്നത് മാറ്റിവയ്ക്കുക.';
      return `${offlinePrefix}${locLabel} കാലാവസ്ഥ: താപനില ${w.tempC}°C, ഈർപ്പം ${w.humidity}%, കാറ്റ് ${w.windKmh} ${u.kmPerHour}, അടുത്ത 6 മണിക്കൂറിൽ മഴ സാധ്യത ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
    }
    case 'hi-IN': {
      const sprayAdvice = w.safeToSpray
        ? 'अभी छिड़काव के लिए मौसम सुरक्षित है।'
        : 'बारिश या तेज हवा की संभावना है, इसलिए छिड़काव अभी टालें।';
      return `${offlinePrefix}${locLabel} मौसम: तापमान ${w.tempC}°C, नमी ${w.humidity}%, हवा ${w.windKmh} ${u.kmPerHour}, अगले 6 घंटे बारिश की संभावना ${w.rainProbNext6h}%। ${sprayAdvice}${spoilageNote}`;
    }
    default: {
      const sprayAdvice = w.safeToSpray
        ? 'Conditions are good for spraying right now.'
        : 'Hold off on spraying due to expected rain or higher wind.';
      return `${offlinePrefix}${locLabel} live weather: ${w.tempC}°C, humidity ${w.humidity}%, wind ${w.windKmh} km/h, and ${w.rainProbNext6h}% rain chance over the next 6 hours. ${sprayAdvice}${spoilageNote}`;
    }
  }
}

// --- Zero-Sensor Smart Irrigation & 7-Day Dairy THI Forecast (Open-Meteo Soil & ET0 API) ---

export type IrrigationVerdict = 'irrigate_today' | 'light_drip' | 'skip_irrigation';

export interface AgriSoilAndIrrigationData {
  lat: number;
  lon: number;
  topsoilMoisture: number; // m³/m³ (0-1 cm)
  rootZoneMoisture: number; // m³/m³ (3-9 cm)
  soilTempC: number; // 6 cm soil temperature °C
  currentTempC: number;
  currentHumidityPct: number;
  et0MmDay: number; // FAO evapotranspiration mm/day
  rainNext48hMm: number; // next 48h precipitation sum mm
  verdict: IrrigationVerdict;
  thiForecast7d: DailyThiForecastItem[];
  nextHighThiDay: DailyThiForecastItem | null; // first day crossing THI >= 78
  isOfflineCache: boolean;
  cachedAtIso: string;
}

interface AgriSoilCacheEntry {
  expiresAt: number;
  data: AgriSoilAndIrrigationData;
}

const AGRI_SOIL_CACHE_PREFIX = '@bs_agri_soil_thi_v1_';
const AGRI_SOIL_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const AGRI_SOIL_TIMEOUT_MS = 5000; // 5-second timeout

const agriSoilMemoryCache = new Map<string, AgriSoilCacheEntry>();

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function computePeakThi(tempMaxC: number, rhMaxPct: number): number {
  const t = Number.isFinite(tempMaxC) ? tempMaxC : 30;
  const rh = Math.max(0, Math.min(100, Number.isFinite(rhMaxPct) ? rhMaxPct : 65));
  return round1(0.8 * t + (rh / 100) * (t - 14.4) + 46.4);
}

function classifyThiSeverity(thi: number): 'comfort' | 'caution' | 'alert' | 'severe' {
  if (thi >= 84) return 'severe';
  if (thi >= 78) return 'alert';
  if (thi >= 72) return 'caution';
  return 'comfort';
}

function computeIrrigationVerdict(params: {
  topsoilMoisture: number;
  rootZoneMoisture: number;
  et0MmDay: number;
  rainNext48hMm: number;
}): IrrigationVerdict {
  const { topsoilMoisture, rootZoneMoisture, et0MmDay, rainNext48hMm } = params;
  if (
    rainNext48hMm >= 12 ||
    (rootZoneMoisture >= 0.3 && topsoilMoisture >= 0.25) ||
    (rainNext48hMm >= 6 && rootZoneMoisture >= 0.24)
  ) {
    return 'skip_irrigation';
  }
  if (
    rainNext48hMm < 5 &&
    (rootZoneMoisture < 0.2 || topsoilMoisture < 0.16 || (et0MmDay >= 5.0 && rootZoneMoisture < 0.25))
  ) {
    return 'irrigate_today';
  }
  return 'light_drip';
}

function buildOfflineSoilFallback(lat: number, lon: number): AgriSoilAndIrrigationData {
  const now = new Date();
  const thiForecast7d: DailyThiForecastItem[] = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const tempMaxC = 31;
    const humidityMaxPct = 65;
    const peakThi = computePeakThi(tempMaxC, humidityMaxPct);
    return {
      dateYmd: ymd,
      dayOffset: i,
      tempMaxC,
      humidityMaxPct,
      peakThi,
      severity: classifyThiSeverity(peakThi),
    };
  });

  return {
    lat,
    lon,
    topsoilMoisture: 0.22,
    rootZoneMoisture: 0.24,
    soilTempC: 27,
    currentTempC: 30,
    currentHumidityPct: 62,
    et0MmDay: 4.5,
    rainNext48hMm: 0,
    verdict: 'light_drip',
    thiForecast7d,
    nextHighThiDay: thiForecast7d.find((d) => d.peakThi >= 78) ?? null,
    isOfflineCache: true,
    cachedAtIso: now.toISOString(),
  };
}

function soilCoordKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

async function readAgriSoilCache(
  key: string,
  allowStale: boolean
): Promise<AgriSoilAndIrrigationData | null> {
  const now = Date.now();
  const mem = agriSoilMemoryCache.get(key);
  if (mem && (allowStale || mem.expiresAt > now)) {
    return { ...mem.data, isOfflineCache: allowStale ? true : mem.data.isOfflineCache };
  }
  try {
    const raw = await AsyncStorage.getItem(`${AGRI_SOIL_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AgriSoilCacheEntry>;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      (allowStale || parsed.expiresAt > now) &&
      parsed.data &&
      Array.isArray(parsed.data.thiForecast7d)
    ) {
      agriSoilMemoryCache.set(key, { expiresAt: parsed.expiresAt, data: parsed.data });
      return {
        ...parsed.data,
        isOfflineCache: allowStale ? true : false,
      };
    }
  } catch {
    // Ignore cache read error
  }
  return null;
}

async function writeAgriSoilCache(key: string, data: AgriSoilAndIrrigationData): Promise<void> {
  const entry: AgriSoilCacheEntry = {
    expiresAt: Date.now() + AGRI_SOIL_CACHE_TTL_MS,
    data,
  };
  agriSoilMemoryCache.set(key, entry);
  try {
    await AsyncStorage.setItem(`${AGRI_SOIL_CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches Open-Meteo soil moisture, 6 cm soil temperature, FAO ET0 evapotranspiration,
 * 48-hour rainfall, and 7-day daily max temperature & humidity to compute:
 *  1) Smart Borewell / Irrigation Verdict
 *  2) 7-Day Dairy THI Heat-Stress Forecast
 * Protected by a 5-second timeout, 30-minute AsyncStorage cache, and offline fallback.
 */
export async function fetchAgriSoilAndIrrigation(
  lat: number,
  lon: number
): Promise<AgriSoilAndIrrigationData> {
  const safeLat = Number.isFinite(lat) ? lat : 12.9906;
  const safeLon = Number.isFinite(lon) ? lon : 78.1779;
  const key = soilCoordKey(safeLat, safeLon);

  const freshCached = await readAgriSoilCache(key, false);
  if (freshCached) {
    return freshCached;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AGRI_SOIL_TIMEOUT_MS);

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLon}` +
      `&hourly=soil_moisture_0_to_1cm,soil_moisture_3_to_9cm,soil_temperature_6cm,temperature_2m,relative_humidity_2m` +
      `&daily=et0_fao_evapotranspiration,precipitation_sum,temperature_2m_max,relative_humidity_2m_max` +
      `&forecast_days=7&timezone=auto`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Open-Meteo soil API unavailable');

    const json = (await res.json()) as {
      hourly?: {
        soil_moisture_0_to_1cm?: (number | null)[];
        soil_moisture_3_to_9cm?: (number | null)[];
        soil_temperature_6cm?: (number | null)[];
        temperature_2m?: (number | null)[];
        relative_humidity_2m?: (number | null)[];
      };
      daily?: {
        time?: string[];
        et0_fao_evapotranspiration?: (number | null)[];
        precipitation_sum?: (number | null)[];
        temperature_2m_max?: (number | null)[];
        relative_humidity_2m_max?: (number | null)[];
      };
    };

    const hourIdx = Math.max(0, Math.min(23, new Date().getHours()));
    const pickHourly = (arr: (number | null)[] | undefined, fallbackVal: number): number => {
      if (!Array.isArray(arr) || arr.length === 0) return fallbackVal;
      const atHour = arr[hourIdx];
      if (typeof atHour === 'number' && Number.isFinite(atHour)) return atHour;
      const firstValid = arr.find((v): v is number => typeof v === 'number' && Number.isFinite(v));
      return firstValid ?? fallbackVal;
    };

    const topsoilMoisture = round2(pickHourly(json.hourly?.soil_moisture_0_to_1cm, 0.22));
    const rootZoneMoisture = round2(pickHourly(json.hourly?.soil_moisture_3_to_9cm, 0.24));
    const soilTempC = round1(pickHourly(json.hourly?.soil_temperature_6cm, 27));
    const currentTempC = Math.round(pickHourly(json.hourly?.temperature_2m, 30));
    const currentHumidityPct = Math.round(pickHourly(json.hourly?.relative_humidity_2m, 62));

    const dailyTimes = Array.isArray(json.daily?.time) ? json.daily.time : [];
    const dailyEt0 = Array.isArray(json.daily?.et0_fao_evapotranspiration)
      ? json.daily.et0_fao_evapotranspiration
      : [];
    const dailyRain = Array.isArray(json.daily?.precipitation_sum)
      ? json.daily.precipitation_sum
      : [];
    const dailyTmax = Array.isArray(json.daily?.temperature_2m_max)
      ? json.daily.temperature_2m_max
      : [];
    const dailyRhMax = Array.isArray(json.daily?.relative_humidity_2m_max)
      ? json.daily.relative_humidity_2m_max
      : [];

    const et0MmDay = round1(
      typeof dailyEt0[0] === 'number' && Number.isFinite(dailyEt0[0]) ? dailyEt0[0] : 4.5
    );
    const rainDay0 =
      typeof dailyRain[0] === 'number' && Number.isFinite(dailyRain[0]) ? dailyRain[0] : 0;
    const rainDay1 =
      typeof dailyRain[1] === 'number' && Number.isFinite(dailyRain[1]) ? dailyRain[1] : 0;
    const rainNext48hMm = round1(Math.max(0, rainDay0 + rainDay1));

    const verdict = computeIrrigationVerdict({
      topsoilMoisture,
      rootZoneMoisture,
      et0MmDay,
      rainNext48hMm,
    });

    const hourlyRh = Array.isArray(json.hourly?.relative_humidity_2m)
      ? json.hourly.relative_humidity_2m
      : [];

    const thiForecast7d: DailyThiForecastItem[] = Array.from(
      { length: Math.min(7, Math.max(dailyTimes.length, 7)) },
      (_, i) => {
        const dt = new Date();
        dt.setDate(dt.getDate() + i);
        const fallbackYmd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const dateYmd = dailyTimes[i] || fallbackYmd;
        const tempMaxC = round1(
          typeof dailyTmax[i] === 'number' && Number.isFinite(dailyTmax[i])
            ? (dailyTmax[i] as number)
            : currentTempC
        );

        let rhMax =
          typeof dailyRhMax[i] === 'number' && Number.isFinite(dailyRhMax[i])
            ? (dailyRhMax[i] as number)
            : NaN;
        if (!Number.isFinite(rhMax)) {
          const daySlice = hourlyRh
            .slice(i * 24, (i + 1) * 24)
            .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
          rhMax = daySlice.length > 0 ? Math.max(...daySlice) : currentHumidityPct;
        }
        const humidityMaxPct = Math.round(Math.max(15, Math.min(100, rhMax)));
        const peakThi = computePeakThi(tempMaxC, humidityMaxPct);
        return {
          dateYmd,
          dayOffset: i,
          tempMaxC,
          humidityMaxPct,
          peakThi,
          severity: classifyThiSeverity(peakThi),
        };
      }
    );

    const nextHighThiDay = thiForecast7d.find((d) => d.peakThi >= 78) ?? null;

    const result: AgriSoilAndIrrigationData = {
      lat: safeLat,
      lon: safeLon,
      topsoilMoisture,
      rootZoneMoisture,
      soilTempC,
      currentTempC,
      currentHumidityPct,
      et0MmDay,
      rainNext48hMm,
      verdict,
      thiForecast7d,
      nextHighThiDay,
      isOfflineCache: false,
      cachedAtIso: new Date().toISOString(),
    };

    await writeAgriSoilCache(key, result);
    return result;
  } catch {
    const stale = await readAgriSoilCache(key, true);
    if (stale) return stale;
    return buildOfflineSoilFallback(safeLat, safeLon);
  } finally {
    clearTimeout(timeoutId);
  }
}

// --- Intent Signals for Smart Irrigation & 7-Day Cow THI Forecast ---

const IRRIGATION_SIGNAL_RE =
  /\b(?:irrigat(?:e|ion)|borewell|bore\s+well|soil\s+moisture|topsoil|root\s*zone|evapotranspiration|et0|water\s+(?:the\s+)?(?:crops?|field|farm|plants?)|neeru\s+haayisabeka|neeru\s+hakabeka|mannina\s+tevamsha)\b|ನೀರು\s*(?:ಹಾಯಿಸ|ಹಾಕ|ಕೊಡ)|ಮಣ್ಣಿನ\s*ತೇವಾಂಶ|ಬೋರ್‌?ವೆಲ್|నీరు\s*(?:పెట్టాలా|పారించ|అవసరమా)|నేల\s*తేమ|బోర్‌?వెల్|நீர்\s*(?:பாய்ச்ச|பாய்ச்சலாமா)|பாசனம்|மண்\s*ஈரப்பதம்|ജലസേചനം|വെള്ളം\s*(?:നനയ്ക്ക|ഒഴിക്ക)|മണ്ണിലെ\s*ഈർപ്പം|सिंचाई|पानी\s*(?:दें|देना|चलाएं)|मिट्टी\s*की\s*नमी|बोरवेल/i;

const THI_FORECAST_SIGNAL_RE =
  /\b(?:(?:7|seven)[\s-]*days?\s*(?:cow|cattle|dairy|buffalo)?\s*(?:heat\s*stress|thi)|cow\s+heat\s*stress|dairy\s+heat\s*stress|cattle\s+heat\s*stress|heat\s*stress\s+forecast|thi\s+forecast|next\s+7\s+days?\s+(?:cow|dairy|thi|heat))\b|7\s*ದಿನ.*(?:ಹಸು|ಡೈರಿ|ಬಿಸಿಲು|ಉಷ್ಣ)|ಹಸು\s*ಬಿಸಿಲು\s*ಒತ್ತಡ|7\s*రోజుల.*(?:ఆవు|పశు|వేడి)|7\s*நாள்.*(?:பசு|மாடு|வெப்ப)|7\s*ദിവസ.*(?:പശു|ചൂട്)|7\s*दिन.*(?:गाय|भैंस|डेयरी|गर्मी)/i;

export function hasIrrigationSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return IRRIGATION_SIGNAL_RE.test(combined);
}

export function hasThiForecastSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return THI_FORECAST_SIGNAL_RE.test(combined);
}

// --- 7-Language UI Strings for Irrigation & 7-Day Dairy THI ---

export interface IrrigationAndThiUiStrings {
  irrigationCardTitle: string;
  thiCardTitle: string;
  verdictIrrigate: string;
  verdictLightDrip: string;
  verdictSkip: string;
  topsoilLabel: string;
  rootZoneLabel: string;
  soilTempLabel: string;
  et0Label: string;
  rain48hLabel: string;
  thi7dStripTitle: string;
  thi7dAdvanceWarn: string;
  thi7dAllSafe: string;
  todayShort: string;
  tomorrowShort: string;
  dayPrefix: string;
  sourceSoilOpenMeteo: string;
}

const IRRIGATION_UI_BY_LANG: Record<VaaniLang, IrrigationAndThiUiStrings> = {
  'en-IN': {
    irrigationCardTitle: 'Smart Borewell & Soil Moisture',
    thiCardTitle: '7-Day Dairy THI Heat-Stress Forecast',
    verdictIrrigate: 'Irrigate Today',
    verdictLightDrip: 'Light Drip / Evening Only',
    verdictSkip: 'Skip Irrigation (Save Power & Water)',
    topsoilLabel: 'Topsoil',
    rootZoneLabel: 'Root-Zone',
    soilTempLabel: 'Soil 6cm',
    et0Label: 'ET0 Loss',
    rain48hLabel: '48h Rain',
    thi7dStripTitle: '7-Day Dairy THI Heat-Stress Strip',
    thi7dAdvanceWarn: 'Heat-stress alert (THI 78+) expected in {days}d on {date} — arrange shade, fans & cold drinking water early.',
    thi7dAllSafe: 'Next 7 days stay below THI 78 — comfortable dairy milk yield weather ahead.',
    todayShort: 'Today',
    tomorrowShort: 'Tmrw',
    dayPrefix: 'Day',
    sourceSoilOpenMeteo: 'Open-Meteo Soil Moisture & FAO ET0',
  },
  'kn-IN': {
    irrigationCardTitle: 'ಸ್ಮಾರ್ಟ್ ಬೋರ್‌ವೆಲ್ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ',
    thiCardTitle: '7 ದಿನಗಳ ಹಸು ಉಷ್ಣ ಒತ್ತಡ (THI) ಮುನ್ಸೂಚನೆ',
    verdictIrrigate: 'ಇಂದು ನೀರು ಹಾಯಿಸಿ',
    verdictLightDrip: 'ಲಘು ಹನಿ ನೀರಾವರಿ / ಸಂಜೆ ಮಾತ್ರ',
    verdictSkip: 'ನೀರು ಹಾಯಿಸುವುದು ಬೇಡ (ವಿದ್ಯುತ್ & ನೀರು ಉಳಿಸಿ)',
    topsoilLabel: 'ಮೇಲ್ಮಣ್ಣು',
    rootZoneLabel: 'ಬೇರು ವಲಯ',
    soilTempLabel: 'ಮಣ್ಣಿನ ಉಷ್ಣತೆ',
    et0Label: 'ಆವಿಯಾಗುವಿಕೆ',
    rain48hLabel: '48 ಗಂ ಮಳೆ',
    thi7dStripTitle: '7 ದಿನಗಳ ಡೈರಿ THI ಉಷ್ಣ ಒತ್ತಡ ಪಟ್ಟಿ',
    thi7dAdvanceWarn: '{days} ದಿನಗಳಲ್ಲಿ ({date}) THI 78+ ಉಷ್ಣ ಒತ್ತಡ ಸಾಧ್ಯತೆ — ನೆರಳು, ಫ್ಯಾನ್ ಮತ್ತು ತಣ್ಣೀರು ಮುಂಚಿತವಾಗಿ ಸಿದ್ಧಪಡಿಸಿ.',
    thi7dAllSafe: 'ಮುಂದಿನ 7 ದಿನಗಳು THI 78 ಕ್ಕಿಂತ ಕಡಿಮೆ ಇದೆ — ಹಾಲಿನ ಇಳುವರಿಗೆ ಹಿತಕರ ಹವಾಮಾನ.',
    todayShort: 'ಇಂದು',
    tomorrowShort: 'ನಾಳೆ',
    dayPrefix: 'ದಿನ',
    sourceSoilOpenMeteo: 'ಓಪನ್-ಮೆಟಿಯೊ ಮಣ್ಣಿನ ತೇವಾಂಶ & ET0',
  },
  'kn-en': {
    irrigationCardTitle: 'Smart Borewell & Soil Moisture',
    thiCardTitle: '7-Day Hasu THI Heat-Stress Forecast',
    verdictIrrigate: 'Indu Neeru Haayisi (Irrigate Today)',
    verdictLightDrip: 'Light Drip / Sanje Maatra',
    verdictSkip: 'Neeru Beda (Save Power & Water)',
    topsoilLabel: 'Topsoil',
    rootZoneLabel: 'Root-Zone',
    soilTempLabel: 'Soil 6cm',
    et0Label: 'ET0 Loss',
    rain48hLabel: '48h Male',
    thi7dStripTitle: '7-Day Dairy THI Heat-Stress Strip',
    thi7dAdvanceWarn: '{days} dinadalli ({date}) THI 78+ heat stress barabahudu — neralu, fan mattu thanneeru munche ready itkoli.',
    thi7dAllSafe: 'Mundina 7 dina THI 78 olage ide — haalina yield ge safe weather ide.',
    todayShort: 'Indu',
    tomorrowShort: 'Naale',
    dayPrefix: 'Dina',
    sourceSoilOpenMeteo: 'Open-Meteo Soil Moisture & FAO ET0',
  },
  'te-IN': {
    irrigationCardTitle: 'స్మార్ట్ బోర్‌వెల్ & నేల తేమ సలహా',
    thiCardTitle: '7 రోజుల ఆవుల వేడి ఒత్తిడి (THI) అంచనా',
    verdictIrrigate: 'ఈరోజు నీరు పెట్టండి',
    verdictLightDrip: 'తేలికపాటి డ్రిప్ / సాయంత్రం మాత్రమే',
    verdictSkip: 'నీరు పెట్టవద్దు (విద్యుత్ & నీరు ఆదా చేయండి)',
    topsoilLabel: 'పై నేల',
    rootZoneLabel: 'వేరు ప్రాంతం',
    soilTempLabel: 'నేల వేడి',
    et0Label: 'ఆవిరి నష్టం',
    rain48hLabel: '48గం వర్షం',
    thi7dStripTitle: '7 రోజుల డెయిరీ THI వేడి ఒత్తిడి పట్టీ',
    thi7dAdvanceWarn: '{days} రోజుల్లో ({date}) THI 78+ వేడి ఒత్తిడి అంచనా — నీడ, ఫ్యాన్ & చల్లని నీరు ముందుగా సిద్ధం చేయండి.',
    thi7dAllSafe: 'రాబోయే 7 రోజులు THI 78 లోపే ఉంది — పాల దిగుబడికి అనుకూల వాతావరణం.',
    todayShort: 'ఈరోజు',
    tomorrowShort: 'రేపు',
    dayPrefix: 'రోజు',
    sourceSoilOpenMeteo: 'ఓపెన్-మెటియో నేల తేమ & ET0',
  },
  'ta-IN': {
    irrigationCardTitle: 'ஸ்மார்ட் போர்வெல் & மண் ஈரப்பதம்',
    thiCardTitle: '7 நாள் பசு வெப்ப அழுத்த (THI) முன்னறிவிப்பு',
    verdictIrrigate: 'இன்று நீர் பாய்ச்சவும்',
    verdictLightDrip: 'லேசான சொட்டு நீர் / மாலை மட்டும்',
    verdictSkip: 'நீர் பாய்ச்ச வேண்டாம் (மின்சாரம் & நீர் சேமி)',
    topsoilLabel: 'மேல்மண்',
    rootZoneLabel: 'வேர் பகுதி',
    soilTempLabel: 'மண் வெப்பம்',
    et0Label: 'ஆவியாதல்',
    rain48hLabel: '48மணி மழை',
    thi7dStripTitle: '7 நாள் பால் பண்ணை THI வெப்ப அழுத்த பட்டை',
    thi7dAdvanceWarn: '{days} நாட்களில் ({date}) THI 78+ வெப்ப அழுத்தம் வரலாம் — நிழல், விசிறி & குளிர்ந்த நீரை முன்கூட்டியே ஏற்பாடு செய்யவும்.',
    thi7dAllSafe: 'அடுத்த 7 நாட்களும் THI 78 க்குள் உள்ளது — பால் உற்பத்திக்கு சாதகமான வானிலை.',
    todayShort: 'இன்று',
    tomorrowShort: 'நாளை',
    dayPrefix: 'நாள்',
    sourceSoilOpenMeteo: 'ஓபன்-மெட்டியோ மண் ஈரப்பதம் & ET0',
  },
  'ml-IN': {
    irrigationCardTitle: 'സ്മാർട്ട് ബോർവെൽ & മണ്ണിലെ ഈർപ്പം',
    thiCardTitle: '7 ദിവസത്തെ പശു ചൂട് സമ്മർദ്ദ (THI) പ്രവചനം',
    verdictIrrigate: 'ഇന്ന് നനയ്ക്കുക',
    verdictLightDrip: 'ലഘു ഡ്രിപ്പ് / വൈകുന്നേരം മാത്രം',
    verdictSkip: 'നന വേണ്ട (വൈദ്യുതിയും വെള്ളവും ലാഭിക്കുക)',
    topsoilLabel: 'മേൽമണ്ണ്',
    rootZoneLabel: 'വേര് മേഖല',
    soilTempLabel: 'മണ്ണിന്റെ ചൂട്',
    et0Label: 'ബാഷ്പീകരണം',
    rain48hLabel: '48മ മഴ',
    thi7dStripTitle: '7 ദിവസത്തെ ഡയറി THI ചൂട് മുന്നറിയിപ്പ്',
    thi7dAdvanceWarn: '{days} ദിവസത്തിനുള്ളിൽ ({date}) THI 78+ ചൂട് സമ്മർദ്ദം വരാം — തണലും ഫാനും തണുത്ത വെള്ളവും നേരത്തെ ഒരുക്കുക.',
    thi7dAllSafe: 'അടുത്ത 7 ദിവസവും THI 78-ൽ താഴെയാണ് — പാൽ ഉത്പാദനത്തിന് അനുകൂല കാലാവസ്ഥ.',
    todayShort: 'ഇന്ന്',
    tomorrowShort: 'നാളെ',
    dayPrefix: 'ദിനം',
    sourceSoilOpenMeteo: 'ഓപ്പൺ-മെറ്റിയോ മണ്ണിന്റെ ഈർപ്പം & ET0',
  },
  'hi-IN': {
    irrigationCardTitle: 'स्मार्ट बोरवेल व मिट्टी की नमी',
    thiCardTitle: '7-दिवसीय डेयरी THI हीट-स्ट्रेस पूर्वानुमान',
    verdictIrrigate: 'आज सिंचाई करें',
    verdictLightDrip: 'हल्की ड्रिप / केवल शाम को',
    verdictSkip: 'सिंचाई टालें (बिजली व पानी बचाएं)',
    topsoilLabel: 'ऊपरी मिट्टी',
    rootZoneLabel: 'जड़ क्षेत्र',
    soilTempLabel: 'मिट्टी ताप',
    et0Label: 'वाष्पीकरण',
    rain48hLabel: '48घं बारिश',
    thi7dStripTitle: '7-दिवसीय डेयरी THI हीट-स्ट्रेस पट्टी',
    thi7dAdvanceWarn: '{days} दिन में ({date}) THI 78+ हीट-स्ट्रेस की आशंका — छाया, पंखे व ठंडे पानी की तैयारी पहले से रखें।',
    thi7dAllSafe: 'अगले 7 दिन THI 78 से नीचे हैं — दूध उत्पादन के लिए मौसम अनुकूल है।',
    todayShort: 'आज',
    tomorrowShort: 'कल',
    dayPrefix: 'दिन',
    sourceSoilOpenMeteo: 'ओपन-मेटियो मिट्टी नमी व ET0',
  },
};

export function getIrrigationUiStrings(lang: VaaniLang): IrrigationAndThiUiStrings {
  return IRRIGATION_UI_BY_LANG[lang] || IRRIGATION_UI_BY_LANG['en-IN'];
}

export function getShortDayLabelForOffset(
  item: DailyThiForecastItem,
  lang: VaaniLang
): string {
  const ui = getIrrigationUiStrings(lang);
  if (item.dayOffset === 0) return ui.todayShort;
  if (item.dayOffset === 1) return ui.tomorrowShort;
  return item.dateYmd.slice(5);
}

export function formatIrrigationReply(
  data: AgriSoilAndIrrigationData,
  loc: VaaniLocation,
  lang: VaaniLang
): { text: string; spokenText: string; card: SuggestedIrrigationCard } {
  const ui = getIrrigationUiStrings(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const verdictLabel =
    data.verdict === 'irrigate_today'
      ? ui.verdictIrrigate
      : data.verdict === 'skip_irrigation'
        ? ui.verdictSkip
        : ui.verdictLightDrip;

  const topsoilPct = Math.round(data.topsoilMoisture * 100);
  const rootPct = Math.round(data.rootZoneMoisture * 100);

  let explanation = '';
  switch (lang) {
    case 'kn-IN':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `ಬೇರು ವಲಯದ ತೇವಾಂಶ ${rootPct}% ಮತ್ತು ಮುಂದಿನ 48 ಗಂಟೆಗಳಲ್ಲಿ ${data.rainNext48hMm} ಮಿ.ಮೀ ಮಳೆ ನಿರೀಕ್ಷೆ ಇರುವುದರಿಂದ ಇಂದು ಮೋಟಾರ್ ಹಾಕುವ ಅಗತ್ಯವಿಲ್ಲ.`
          : data.verdict === 'irrigate_today'
            ? `ಬೇರು ವಲಯದ ತೇವಾಂಶ ಕಡಿಮೆ (${rootPct}%) ಹಾಗೂ ದಿನದ ಆವಿಯಾಗುವಿಕೆ ${data.et0MmDay} ಮಿ.ಮೀ ಇದೆ, ಮಳೆ ಇಲ್ಲ — ಇಂದು ಬೆಳಿಗ್ಗೆ ಅಥವಾ ಸಂಜೆ ನೀರು ಹಾಯಿಸಿ.`
            : `ಮಣ್ಣಿನ ತೇವಾಂಶ ಮಧ್ಯಮವಾಗಿದೆ (${rootPct}%, ಆವಿಯಾಗುವಿಕೆ ${data.et0MmDay} ಮಿ.ಮೀ) — ಸಂಜೆ ವೇಳೆ ಲಘು ಹನಿ ನೀರಾವರಿ ಸಾಕು.`;
      break;
    case 'kn-en':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `Root-zone soil moisture ${rootPct}% ide mattu mundina 48 gante nalli ${data.rainNext48hMm} mm male barabahudu — indu borewell on maaduvudu beda.`
          : data.verdict === 'irrigate_today'
            ? `Root-zone soil dry aagide (${rootPct}%), ET0 loss ${data.et0MmDay} mm ide mattu male illa — indu beligge athava sanje neeru haayisi.`
            : `Soil moisture medium ide (${rootPct}%, ET0 ${data.et0MmDay} mm) — sanje light drip irrigation maadidre saaku.`;
      break;
    case 'te-IN':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `వేరు ప్రాంతంలో తేమ ${rootPct}% ఉంది మరియు రాబోయే 48 గంటల్లో ${data.rainNext48hMm} మి.మీ వర్షం అవకాశం ఉంది — ఈరోజు బోర్ వేయకండి.`
          : data.verdict === 'irrigate_today'
            ? `వేరు ప్రాంతంలో తేమ తక్కువగా (${rootPct}%) ఉంది, ఆవిరి నష్టం ${data.et0MmDay} మి.మీ, వర్షం లేదు — ఈరోజు ఉదయం లేదా సాయంత్రం నీరు పెట్టండి.`
            : `నేల తేమ మధ్యస్థంగా ఉంది (${rootPct}%, ఆవిరి నష్టం ${data.et0MmDay} మి.మీ) — సాయంత్రం తేలికపాటి డ్రిప్ సరిపోతుంది.`;
      break;
    case 'ta-IN':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `வேர் பகுதியில் ஈரப்பதம் ${rootPct}% உள்ளது மற்றும் அடுத்த 48 மணி நேரத்தில் ${data.rainNext48hMm} மி.மீ மழை வாய்ப்பு — இன்று போர்வெல் ஓட்ட வேண்டாம்.`
          : data.verdict === 'irrigate_today'
            ? `வேர் பகுதி ஈரப்பதம் குறைவாக (${rootPct}%) உள்ளது, ஆவியாதல் ${data.et0MmDay} மி.మీ, மழை இல்லை — இன்று காலை அல்லது மாலை நீர் பாய்ச்சவும்.`
            : `மண் ஈரப்பதம் மிதமாக உள்ளது (${rootPct}%, ஆவியாதல் ${data.et0MmDay} மி.மீ) — மாலையில் லேசான சொட்டு நீர் போதும்.`;
      break;
    case 'ml-IN':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `വേര് മേഖലയിൽ ഈർപ്പം ${rootPct}% ഉണ്ട്, അടുത്ത 48 മണിക്കൂറിൽ ${data.rainNext48hMm} മി.മീ മഴ സാധ്യതയുണ്ട് — ഇന്ന് മോട്ടോർ ഓൺ ചെയ്യേണ്ട.`
          : data.verdict === 'irrigate_today'
            ? `വേര് മേഖല വരണ്ടതാണ് (${rootPct}%), ബാഷ്പീകരണം ${data.et0MmDay} മി.മീ, മഴയില്ല — ഇന്ന് രാവിലെയോ വൈകിട്ടോ നനയ്ക്കുക.`
            : `മണ്ണിലെ ഈർപ്പം മിതമാണ് (${rootPct}%, ബാഷ്പീകരണം ${data.et0MmDay} മി.മീ) — വൈകുന്നേരം ലഘു ഡ്രിപ്പ് നന മതി.`;
      break;
    case 'hi-IN':
      explanation =
        data.verdict === 'skip_irrigation'
          ? `जड़ क्षेत्र में नमी ${rootPct}% है और अगले 48 घंटे में ${data.rainNext48hMm} मिमी बारिश की संभावना है — आज बोरवेल न चलाएं।`
          : data.verdict === 'irrigate_today'
            ? `जड़ क्षेत्र की नमी कम (${rootPct}%) है, वाष्पीकरण ${data.et0MmDay} मिमी है और बारिश नहीं है — आज सुबह या शाम सिंचाई करें।`
            : `मिट्टी की नमी मध्यम है (${rootPct}%, वाष्पीकरण ${data.et0MmDay} मिमी) — शाम को हल्की ड्रिप सिंचाई पर्याप्त है।`;
      break;
    default:
      explanation =
        data.verdict === 'skip_irrigation'
          ? `Root-zone moisture is ${rootPct}% and ${data.rainNext48hMm} mm rain is forecast over the next 48 hours — skip running the borewell today to save power and water.`
          : data.verdict === 'irrigate_today'
            ? `Root-zone moisture is low (${rootPct}%) with ${data.et0MmDay} mm/day evapotranspiration and little rain ahead — irrigate today morning or evening.`
            : `Soil moisture is moderate (${rootPct}%, ET0 ${data.et0MmDay} mm/day) — a light drip cycle in the evening is enough.`;
  }

  const text =
    `${locLabel} — ${verdictLabel}\n` +
    `• ${ui.topsoilLabel}: ${topsoilPct}% (${data.topsoilMoisture} m³/m³) · ${ui.rootZoneLabel}: ${rootPct}% (${data.rootZoneMoisture} m³/m³)\n` +
    `• ${ui.soilTempLabel}: ${data.soilTempC}°C · ${ui.et0Label}: ${data.et0MmDay} mm/d · ${ui.rain48hLabel}: ${data.rainNext48hMm} mm\n` +
    explanation;

  const spokenText = `${locLabel}. ${verdictLabel}. ${explanation}`;

  const card: SuggestedIrrigationCard = {
    mode: 'soil_irrigation',
    locationLabel: locLabel,
    verdict: data.verdict,
    verdictLabel,
    explanation,
    topsoilMoisture: data.topsoilMoisture,
    rootZoneMoisture: data.rootZoneMoisture,
    soilTempC: data.soilTempC,
    et0MmDay: data.et0MmDay,
    rainNext48hMm: data.rainNext48hMm,
    thiForecast7d: data.thiForecast7d,
    nextHighThiDay: data.nextHighThiDay,
    isOfflineCache: data.isOfflineCache,
  };

  return { text, spokenText, card };
}

export function formatThi7DayReply(
  data: AgriSoilAndIrrigationData,
  loc: VaaniLocation,
  lang: VaaniLang
): { text: string; spokenText: string; card: SuggestedIrrigationCard } {
  const ui = getIrrigationUiStrings(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const highDays = data.thiForecast7d.filter((d) => d.peakThi >= 78);
  const peakDay = data.thiForecast7d.reduce(
    (best, cur) => (cur.peakThi > best.peakThi ? cur : best),
    data.thiForecast7d[0]
  );

  const summaryLine = data.nextHighThiDay
    ? ui.thi7dAdvanceWarn
        .replace('{days}', String(Math.max(1, data.nextHighThiDay.dayOffset)))
        .replace('{date}', data.nextHighThiDay.dateYmd)
    : ui.thi7dAllSafe;

  const stripLines = data.thiForecast7d
    .slice(0, 7)
    .map(
      (d) =>
        `• ${getShortDayLabelForOffset(d, lang)}: THI ${d.peakThi} (${d.tempMaxC}°C · ${d.humidityMaxPct}%)`
    )
    .join('\n');

  const text = `${locLabel} — ${ui.thiCardTitle}\n${stripLines}\n\n${summaryLine}`;
  const spokenText =
    highDays.length > 0 && peakDay
      ? `${locLabel}. ${ui.thiCardTitle}. ${summaryLine} Peak THI ${peakDay.peakThi}.`
      : `${locLabel}. ${ui.thiCardTitle}. ${summaryLine}`;

  const verdictLabel =
    data.verdict === 'irrigate_today'
      ? ui.verdictIrrigate
      : data.verdict === 'skip_irrigation'
        ? ui.verdictSkip
        : ui.verdictLightDrip;

  const card: SuggestedIrrigationCard = {
    mode: 'thi_forecast',
    locationLabel: locLabel,
    verdict: data.verdict,
    verdictLabel,
    explanation: summaryLine,
    topsoilMoisture: data.topsoilMoisture,
    rootZoneMoisture: data.rootZoneMoisture,
    soilTempC: data.soilTempC,
    et0MmDay: data.et0MmDay,
    rainNext48hMm: data.rainNext48hMm,
    thiForecast7d: data.thiForecast7d,
    nextHighThiDay: data.nextHighThiDay,
    isOfflineCache: data.isOfflineCache,
  };

  return { text, spokenText, card };
}
