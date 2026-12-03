import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  geocodePlaceName,
  getUserLocation,
  localizePlaceLabel,
} from './locationService';
import { VaaniLang, VaaniLocation } from './types';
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
