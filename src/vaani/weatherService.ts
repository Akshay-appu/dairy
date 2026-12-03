import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { VaaniLang } from './types';

export interface WeatherSummary {
  locationLabel: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  rainProbNext6h: number;
  safeToSpray: boolean;
  perishableRisk: boolean;
  isOfflineCache?: boolean;
  cachedAtIso?: string;
}

const WEATHER_CACHE_KEY = '@bs_vaani_weather_cache_v1';

let inMemoryWeatherCache: WeatherSummary | null = null;

const DEFAULT_COORDS = {
  latitude: 12.9906,
  longitude: 78.1779,
  label: 'Bangarapet / Kolar',
};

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

async function getCoordinates(): Promise<{ latitude: number; longitude: number; label: string }> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return DEFAULT_COORDS;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      label: 'Your Farm Location',
    };
  } catch {
    return DEFAULT_COORDS;
  }
}

export async function fetchLiveWeather(): Promise<WeatherSummary> {
  try {
    const { latitude, longitude, label } = await getCoordinates();
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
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
      locationLabel: label,
      tempC,
      humidity,
      windKmh,
      rainProbNext6h,
      safeToSpray,
      perishableRisk,
      isOfflineCache: false,
      cachedAtIso: new Date().toISOString(),
    };
    await saveWeatherCache(summary);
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
  if (lang === 'kn-IN') {
    return ' ಹಣ್ಣು/ತರಕಾರಿ ಎಚ್ಚರಿಕೆ: ಹೆಚ್ಚಿನ ಬಿಸಿಲು ಅಥವಾ ತೇವಾಂಶದಿಂದ ಟೊಮೆಟೊ ಮತ್ತು ಸೊಪ್ಪು ಬೇಗ ಹಾಳಾಗಬಹುದು — ನೆರಳಿನಲ್ಲಿ, ಗಾಳಿಯಾಡುವ ಕ್ರೇಟ್‌ಗಳಲ್ಲಿ ಸಂಗ್ರಹಿಸಿ ಬೆಳಿಗ್ಗೆ ಬೇಗ ಮಂಡಿಗೆ ಕಳುಹಿಸಿ.';
  }
  if (lang === 'hi-IN') {
    return ' फसल भंडारण सलाह: अधिक गर्मी या नमी से टमाटर व हरी सब्जियां जल्दी खराब हो सकती हैं — छाया में हवादार क्रेट में रखें और सुबह जल्दी मंडी भेजें।';
  }
  if (lang === 'ta-IN') {
    return ' காய்கறி சேமிப்பு எச்சரிக்கை: அதிக வெப்பம் அல்லது ஈரப்பதத்தால் தக்காளி மற்றும் கீரைகள் விரைவில் கெடலாம் — நிழலில் காற்றோட்டமான கிரேட்டுகளில் வைத்து காலையில் சந்தைக்கு அனுப்பவும்.';
  }
  return ' Perishable Heat/Spoilage Advisory: High heat or humidity increases spoilage risk for tomatoes and greens — store in shade using ventilated crates and dispatch early morning.';
}

export function formatWeatherReply(w: WeatherSummary, lang: VaaniLang): string {
  const cacheStamp = w.isOfflineCache ? formatCacheTimestamp(w.cachedAtIso) : '';
  const offlinePrefix = w.isOfflineCache
    ? `[Offline Cached${cacheStamp ? ` • ${cacheStamp}` : ''}] `
    : '';
  const spoilageNote = formatSpoilageAdvisory(w, lang);

  if (lang === 'kn-IN') {
    const sprayAdvice = w.safeToSpray
      ? 'ಔಷಧಿ ಸಿಂಪಡಣೆಗೆ ಈಗ ಅನುಕೂಲಕರವಾಗಿದೆ.'
      : 'ಮಳೆ ಅಥವಾ ಗಾಳಿ ಸಾಧ್ಯತೆ ಇರುವುದರಿಂದ ಸಿಂಪಡಣೆಯನ್ನು ಮುಂದೂಡಿ.';
    return `${offlinePrefix}${w.locationLabel} ಹವಾಮಾನ: ತಾಪಮಾನ ${w.tempC}°C, ತೇವಾಂಶ ${w.humidity}%, ಗಾಳಿ ${w.windKmh} ಕಿ.ಮೀ/ಗಂ, ಮುಂದಿನ 6 ಗಂಟೆ ಮಳೆ ಸಾಧ್ಯತೆ ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
  }
  if (lang === 'hi-IN') {
    const sprayAdvice = w.safeToSpray
      ? 'अभी छिड़काव के लिए मौसम सुरक्षित है।'
      : 'बारिश या तेज हवा की संभावना है, इसलिए छिड़काव अभी टालें।';
    return `${offlinePrefix}${w.locationLabel} मौसम: तापमान ${w.tempC}°C, नमी ${w.humidity}%, हवा ${w.windKmh} किमी/घंटा, अगले 6 घंटे बारिश की संभावना ${w.rainProbNext6h}%। ${sprayAdvice}${spoilageNote}`;
  }
  if (lang === 'ta-IN') {
    const sprayAdvice = w.safeToSpray
      ? 'இப்போது மருந்து தெளிக்க ஏற்ற வானிலை உள்ளது.'
      : 'மழை அல்லது காற்று வாய்ப்பு உள்ளதால் தெளிப்பை ஒத்திவைக்கவும்.';
    return `${offlinePrefix}${w.locationLabel} வானிலை: வெப்பநிலை ${w.tempC}°C, ஈரப்பதம் ${w.humidity}%, காற்று ${w.windKmh} கி.மீ/மணி, அடுத்த 6 மணி மழை வாய்ப்பு ${w.rainProbNext6h}%. ${sprayAdvice}${spoilageNote}`;
  }
  const sprayAdvice = w.safeToSpray
    ? 'Conditions are good for spraying right now.'
    : 'Hold off on spraying due to expected rain or higher wind.';
  return `${offlinePrefix}${w.locationLabel} live weather: ${w.tempC}°C, humidity ${w.humidity}%, wind ${w.windKmh} km/h, and ${w.rainProbNext6h}% rain chance over the next 6 hours. ${sprayAdvice}${spoilageNote}`;
}
