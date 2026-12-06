import AsyncStorage from '@react-native-async-storage/async-storage';
import { haversineKm } from '../vaani/locationService';
import type { VaaniLang } from '../vaani/types';

export type RoadRouteSource = 'osrm_road' | 'estimated_road';

export interface RoadRouteResult {
  distanceKm: number;
  durationMinutes: number;
  source: RoadRouteSource;
}

interface CachedRoadRoute {
  expiresAt: number;
  route: RoadRouteResult;
}

const ROAD_ROUTE_CACHE_PREFIX = '@bs_osrm_route_v1_';
const ROAD_ROUTE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OSRM_TIMEOUT_MS = 4000; // 4-second timeout
const RURAL_ROAD_FACTOR = 1.25;
const RURAL_TEMPO_SPEED_KMH = 38;

const memoryCache = new Map<string, CachedRoadRoute>();

function buildCoordPairKey(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): string {
  return `${fromLat.toFixed(2)}_${fromLon.toFixed(2)}__${toLat.toFixed(2)}_${toLon.toFixed(2)}`;
}

export function buildEstimatedRoadRoute(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): RoadRouteResult {
  const straightKm = haversineKm(fromLat, fromLon, toLat, toLon);
  const roadKm = Math.round(straightKm * RURAL_ROAD_FACTOR * 10) / 10;
  const durationMinutes =
    roadKm <= 0 ? 0 : Math.max(1, Math.round((roadKm / RURAL_TEMPO_SPEED_KMH) * 60));
  return {
    distanceKm: roadKm,
    durationMinutes,
    source: 'estimated_road',
  };
}

async function readRouteCache(key: string): Promise<RoadRouteResult | null> {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > now) {
    return mem.route;
  }
  try {
    const raw = await AsyncStorage.getItem(`${ROAD_ROUTE_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedRoadRoute>;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      parsed.route &&
      typeof parsed.route.distanceKm === 'number' &&
      typeof parsed.route.durationMinutes === 'number'
    ) {
      const route: RoadRouteResult = {
        distanceKm: parsed.route.distanceKm,
        durationMinutes: parsed.route.durationMinutes,
        source: parsed.route.source === 'osrm_road' ? 'osrm_road' : 'estimated_road',
      };
      memoryCache.set(key, { expiresAt: parsed.expiresAt, route });
      return route;
    }
  } catch {
    // Ignore cache read failure
  }
  return null;
}

async function writeRouteCache(key: string, route: RoadRouteResult): Promise<void> {
  const entry: CachedRoadRoute = {
    expiresAt: Date.now() + ROAD_ROUTE_CACHE_TTL_MS,
    route,
  };
  memoryCache.set(key, entry);
  try {
    await AsyncStorage.setItem(`${ROAD_ROUTE_CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches real driving road distance and duration via the free keyless OSRM API
 * with a 4-second timeout and 7-day AsyncStorage cache.
 * Falls back seamlessly to Haversine * 1.25 at 38 km/h rural tempo speed so callers
 * never fail or lag offline.
 */
export async function getRoadRoute(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): Promise<RoadRouteResult> {
  if (
    !Number.isFinite(fromLat) ||
    !Number.isFinite(fromLon) ||
    !Number.isFinite(toLat) ||
    !Number.isFinite(toLon)
  ) {
    return { distanceKm: 0, durationMinutes: 0, source: 'estimated_road' };
  }

  const fallback = buildEstimatedRoadRoute(fromLat, fromLon, toLat, toLon);
  if (fallback.distanceKm < 0.4) {
    return fallback;
  }

  const key = buildCoordPairKey(fromLat, fromLon, toLat, toLon);
  const cached = await readRouteCache(key);
  if (cached) {
    return cached;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), OSRM_TIMEOUT_MS);

  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${fromLon},${fromLat};${toLon},${toLat}?overview=false`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return fallback;
    }

    const json = (await res.json()) as {
      code?: string;
      routes?: { distance?: number; duration?: number }[];
    };
    const first = json?.routes?.[0];
    if (
      json?.code === 'Ok' &&
      first &&
      typeof first.distance === 'number' &&
      first.distance > 0 &&
      typeof first.duration === 'number' &&
      first.duration > 0
    ) {
      const distanceKm = Math.round((first.distance / 1000) * 10) / 10;
      // OSRM car duration adjusted gently (~1.18x) for loaded rural tempo pace, minimum 1 min
      const tempoMinutes = Math.max(1, Math.round((first.duration / 60) * 1.18));
      const route: RoadRouteResult = {
        distanceKm,
        durationMinutes: tempoMinutes,
        source: 'osrm_road',
      };
      await writeRouteCache(key, route);
      return route;
    }
    return fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Formats localized tempo drive time (e.g. "~42 min by tempo", "~1 hr 15 min by tempo")
 * across all 7 languages with zero English leaks.
 */
export function formatTempoDriveTime(durationMinutes: number, lang: VaaniLang): string {
  const mins = Math.max(1, Math.round(durationMinutes));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;

  switch (lang) {
    case 'kn-IN':
      return hrs > 0
        ? rem > 0
          ? `ಸುಮಾರು ${hrs} ಗಂ ${rem} ನಿಮಿಷ ಟೆಂಪೋ`
          : `ಸುಮಾರು ${hrs} ಗಂಟೆ ಟೆಂಪೋ`
        : `ಸುಮಾರು ${mins} ನಿಮಿಷ ಟೆಂಪೋ`;
    case 'kn-en':
      return hrs > 0
        ? rem > 0
          ? `~${hrs} hr ${rem} min tempo nalli`
          : `~${hrs} hr tempo nalli`
        : `~${mins} min tempo nalli`;
    case 'te-IN':
      return hrs > 0
        ? rem > 0
          ? `సుమారు ${hrs} గం ${rem} ని. టెంపో`
          : `సుమారు ${hrs} గంట టెంపో`
        : `సుమారు ${mins} నిమిషాలు టెంపో`;
    case 'ta-IN':
      return hrs > 0
        ? rem > 0
          ? `சுமார் ${hrs} மணி ${rem} நிமிடம் டெம்போ`
          : `சுமார் ${hrs} மணி டெம்போ`
        : `சுமார் ${mins} நிமிடம் டெம்போ`;
    case 'ml-IN':
      return hrs > 0
        ? rem > 0
          ? `ഏകദേശം ${hrs} മണിക്കൂർ ${rem} മിനിറ്റ് ടെമ്പോ`
          : `ഏകദേശം ${hrs} മണിക്കൂർ ടെമ്പോ`
        : `ഏകദേശം ${mins} മിനിറ്റ് ടെമ്പോ`;
    case 'hi-IN':
      return hrs > 0
        ? rem > 0
          ? `लगभग ${hrs} घंटे ${rem} मिनट टेम्पो से`
          : `लगभग ${hrs} घंटे टेम्पो से`
        : `लगभग ${mins} मिनट टेम्पो से`;
    default:
      return hrs > 0
        ? rem > 0
          ? `~${hrs} hr ${rem} min by tempo`
          : `~${hrs} hr by tempo`
        : `~${mins} min by tempo`;
  }
}
