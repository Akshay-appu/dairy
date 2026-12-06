import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  formatTempoDriveTime,
  getRoadRoute,
  type RoadRouteSource,
} from '../services/roadRoutingService';
import mandiData from './data/mandiPrices.json';
import {
  DEFAULT_VAANI_LOCATION,
  haversineKm,
  localizePlaceLabel,
} from './locationService';
import {
  LiveAgmarknetMarketQuote,
  MandiPriceRecord,
  MandiRecord,
  SouthIndianMarket,
  VaaniLang,
  VaaniLocation,
} from './types';
import {
  getLocalizedUnits,
  LOCALIZED_CROPS,
  localizeCropByNameOrId,
  localizeMarketByIdOrName,
  matchAnyCropInText,
} from './vaaniI18n';

export const DEFAULT_DATA_GOV_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const AGMARKNET_CACHE_PREFIX = '@bhoomi_agmarknet_v1_';
const AGMARKNET_CACHE_TTL_MS = 30 * 60 * 1000;
const AGMARKNET_TIMEOUT_MS = 5000;

interface AgmarknetRawRow {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  arrival_date?: string;
  min_price?: string | number;
  max_price?: string | number;
  modal_price?: string | number;
}

interface AgmarknetCacheEntry {
  expiresAt: number;
  records: MandiPriceRecord[];
}

export interface LiveAgmarknetResult {
  records: MandiPriceRecord[];
  isLive: boolean;
  trustBadge: 'agmarknet_live' | 'mandi_reference';
}

const agmarknetMemoryCache = new Map<string, AgmarknetCacheEntry>();

const AGMARKNET_COMMODITY_NAMES: Record<string, string> = {
  tomato: 'Tomato',
  onion: 'Onion',
  potato: 'Potato',
  'green-chilli': 'Green Chilli',
  beans: 'Beans',
  carrot: 'Carrot',
  cabbage: 'Cabbage',
  banana: 'Banana',
  mango: 'Mango',
  grapes: 'Grapes',
  pomegranate: 'Pomegranate',
  papaya: 'Papaya',
  coconut: 'Coconut',
  watermelon: 'Watermelon',
  ragi: 'Ragi (Finger Millet)',
  paddy: 'Paddy(Dhan)(Common)',
  groundnut: 'Groundnut',
  tur: 'Arhar (Tur/Red Gram)(Whole)',
  brinjal: 'Brinjal',
  cauliflower: 'Cauliflower',
  okra: 'Bhindi(Ladies Finger)',
  coriander: 'Coriander(Leaves)',
  drumstick: 'Drumstick',
  beetroot: 'Beetroot',
  cucumber: 'Cucumbar(Kheera)',
};

interface MandiDataset {
  markets: SouthIndianMarket[];
  crops: MandiRecord[];
}

const dataset = mandiData as MandiDataset;
const markets: SouthIndianMarket[] = dataset.markets ?? [];
const marketById = new Map<string, SouthIndianMarket>(markets.map((m) => [m.id, m]));
const records: MandiRecord[] = dataset.crops ?? [];

/** Realistic rural truck/tempo freight estimate per quintal per km for net return comparison */
const FREIGHT_PER_KM_PER_QUINTAL = 2.5;

export interface NearbyMarketQuote {
  market: SouthIndianMarket;
  distanceKm: number;
  roadDurationMinutes?: number;
  routeSource?: RoadRouteSource;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  estimatedTransportCost: number;
  netReturnPerQuintal: number;
}

export interface CropNearbyAnalysis {
  record: MandiRecord;
  nearest: NearbyMarketQuote;
  nearby: NearbyMarketQuote[];
  bestNetReturn: NearbyMarketQuote;
}

export function getLocalizedCropName(record: MandiRecord, lang: VaaniLang): string {
  return record.localizedCrop?.[lang] || localizeCropByNameOrId(record.id || record.crop, lang);
}

export function getLocalizedMarketName(market: SouthIndianMarket, lang: VaaniLang): string {
  return market.localizedName?.[lang] || localizeMarketByIdOrName(market.id || market.name, lang);
}

export function listAllMarkets(): SouthIndianMarket[] {
  return markets;
}

export function lookupMandiPrices(query: string): MandiRecord[] {
  const q = query.toLowerCase();
  const matches: MandiRecord[] = [];
  for (const item of records) {
    if (item.aliases.some((alias) => q.includes(alias.toLowerCase()))) {
      matches.push(item);
    }
  }
  return matches;
}

export function lookupMandiPrice(query: string): MandiRecord | null {
  const matches = lookupMandiPrices(query);
  return matches.length > 0 ? matches[0] : null;
}

export function listSupportedCrops(lang: VaaniLang = 'en-IN'): string {
  return records.map((r) => getLocalizedCropName(r, lang)).join(', ');
}

function getDataGovConfig(): { apiKey: string; resourceId: string } {
  const apiKey = (process.env.EXPO_PUBLIC_DATA_GOV_API_KEY ?? '').trim();
  const resourceId =
    (process.env.EXPO_PUBLIC_DATA_GOV_RESOURCE_ID ?? '').trim() || DEFAULT_DATA_GOV_RESOURCE_ID;
  return { apiKey, resourceId };
}

function parsePositivePrice(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  }
  if (typeof raw === 'string') {
    const num = Number(raw.replace(/,/g, '').trim());
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  }
  return 0;
}

function slugifyKey(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'all';
}

function matchKnownMarketId(marketName: string, district: string): string | null {
  const mLower = (marketName || '').trim().toLowerCase();
  const dLower = (district || '').trim().toLowerCase();
  for (const m of markets) {
    const knownName = m.name.toLowerCase();
    const knownDist = m.district.toLowerCase();
    if (
      knownName === mLower ||
      mLower.includes(m.id) ||
      knownName.includes(mLower) ||
      (dLower && knownDist === dLower)
    ) {
      return m.id;
    }
  }
  return null;
}

function normalizeAgmarknetRows(
  rows: AgmarknetRawRow[],
  userLocation: VaaniLocation,
  cropQuery?: string
): MandiPriceRecord[] {
  const targetCropMatch = cropQuery ? matchAnyCropInText(cropQuery) : null;
  const targetQueryLower = (cropQuery || '').trim().toLowerCase();
  const userDistrictLower = (userLocation.district || '').trim().toLowerCase();

  const grouped = new Map<
    string,
    {
      cropId: string;
      cropEn: string;
      localizedCrop?: Record<VaaniLang, string>;
      liveMarkets: LiveAgmarknetMarketQuote[];
    }
  >();

  for (const row of rows) {
    const rawCommodity = (row.commodity || '').trim();
    const rawMarket = (row.market || '').trim();
    const rawDistrict = (row.district || '').trim();
    const rawState = (row.state || userLocation.state || '').trim();
    const arrivalDate = (row.arrival_date || '').trim();

    const modalPrice = parsePositivePrice(row.modal_price);
    const minPrice = parsePositivePrice(row.min_price) || modalPrice;
    const maxPrice = parsePositivePrice(row.max_price) || modalPrice;

    if (!rawCommodity || !rawMarket || modalPrice <= 0) continue;

    const matchedCrop = matchAnyCropInText(rawCommodity);
    const cropId = matchedCrop?.cropId ?? slugifyKey(rawCommodity);
    const cropEn = matchedCrop?.canonicalEn ?? rawCommodity;

    if (targetCropMatch) {
      const matchesTarget =
        matchedCrop?.cropId === targetCropMatch.cropId ||
        rawCommodity.toLowerCase().includes(targetCropMatch.canonicalEn.toLowerCase());
      if (!matchesTarget) continue;
    } else if (targetQueryLower && !rawCommodity.toLowerCase().includes(targetQueryLower)) {
      const offlineMatch = lookupMandiPrice(targetQueryLower);
      if (offlineMatch && matchedCrop?.cropId !== offlineMatch.id) {
        continue;
      }
    }

    const bucket = grouped.get(cropId) ?? {
      cropId,
      cropEn,
      localizedCrop: matchedCrop ? LOCALIZED_CROPS[matchedCrop.cropId] : undefined,
      liveMarkets: [],
    };

    const existingMarketIdx = bucket.liveMarkets.findIndex(
      (q) => q.market.toLowerCase() === rawMarket.toLowerCase()
    );
    const liveQuote: LiveAgmarknetMarketQuote = {
      market: rawMarket,
      district: rawDistrict,
      state: rawState,
      minPrice,
      modalPrice,
      maxPrice,
      arrivalDate,
    };
    if (existingMarketIdx >= 0) {
      bucket.liveMarkets[existingMarketIdx] = liveQuote;
    } else {
      bucket.liveMarkets.push(liveQuote);
    }

    grouped.set(cropId, bucket);
  }

  const normalized: MandiPriceRecord[] = [];
  for (const bucket of grouped.values()) {
    // Prioritize user's detected district first, then highest modal price / known markets
    bucket.liveMarkets.sort((a, b) => {
      const aMatch = userDistrictLower && a.district.toLowerCase() === userDistrictLower ? 1 : 0;
      const bMatch = userDistrictLower && b.district.toLowerCase() === userDistrictLower ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return b.modalPrice - a.modalPrice;
    });

    const primary = bucket.liveMarkets[0];
    if (!primary) continue;

    const offlineRef = records.find((r) => r.id === bucket.cropId);
    const knownQuotes = bucket.liveMarkets
      .map((lm) => {
        const knownId = matchKnownMarketId(lm.market, lm.district);
        if (!knownId) return null;
        return {
          marketId: knownId,
          minPrice: lm.minPrice,
          modalPrice: lm.modalPrice,
          maxPrice: lm.maxPrice,
        };
      })
      .filter((x): x is { marketId: string; minPrice: number; modalPrice: number; maxPrice: number } => x !== null);

    normalized.push({
      id: bucket.cropId,
      crop: bucket.cropEn,
      localizedCrop: bucket.localizedCrop ?? offlineRef?.localizedCrop,
      category: offlineRef?.category ?? 'vegetable',
      aliases: offlineRef?.aliases ?? [bucket.cropEn.toLowerCase()],
      unit: 'quintal',
      updatedAt: primary.arrivalDate || 'Agmarknet Live',
      market: primary.market,
      district: primary.district,
      state: primary.state,
      arrivalDate: primary.arrivalDate,
      minPrice: primary.minPrice,
      modalPrice: primary.modalPrice,
      maxPrice: primary.maxPrice,
      sourceType: 'agmarknet_live',
      quotes: knownQuotes,
      liveMarkets: bucket.liveMarkets.slice(0, 6),
    });
  }

  return normalized;
}

async function readAgmarknetCache(cacheKey: string): Promise<MandiPriceRecord[] | null> {
  const now = Date.now();
  const mem = agmarknetMemoryCache.get(cacheKey);
  if (mem && mem.expiresAt > now && mem.records.length > 0) {
    return mem.records;
  }
  try {
    const raw = await AsyncStorage.getItem(`${AGMARKNET_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AgmarknetCacheEntry>;
    if (
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now &&
      Array.isArray(parsed.records) &&
      parsed.records.length > 0
    ) {
      agmarknetMemoryCache.set(cacheKey, {
        expiresAt: parsed.expiresAt,
        records: parsed.records,
      });
      return parsed.records;
    }
  } catch {
    // Ignore cache read failures
  }
  return null;
}

async function writeAgmarknetCache(cacheKey: string, items: MandiPriceRecord[]): Promise<void> {
  if (items.length === 0) return;
  const entry: AgmarknetCacheEntry = {
    expiresAt: Date.now() + AGMARKNET_CACHE_TTL_MS,
    records: items,
  };
  agmarknetMemoryCache.set(cacheKey, entry);
  try {
    await AsyncStorage.setItem(`${AGMARKNET_CACHE_PREFIX}${cacheKey}`, JSON.stringify(entry));
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches live nationwide daily APMC commodity prices from data.gov.in (Agmarknet).
 * Protected by a 5-second AbortController timeout and 30-minute memory + AsyncStorage cache.
 * Seamlessly falls back to `{ isLive: false, trustBadge: 'mandi_reference' }` on missing key,
 * offline state, timeout, or zero matching records with zero thrown errors.
 */
export async function fetchLiveAgmarknetPrices(
  userLocation: VaaniLocation = DEFAULT_VAANI_LOCATION,
  cropQuery?: string
): Promise<LiveAgmarknetResult> {
  const { apiKey, resourceId } = getDataGovConfig();
  if (!apiKey) {
    return { records: [], isLive: false, trustBadge: 'mandi_reference' };
  }

  const cleanState = (userLocation.state || '').trim();
  const cleanDistrict = (userLocation.district || '').trim();
  const matchedCrop = cropQuery ? matchAnyCropInText(cropQuery) : null;
  const commodityFilter = matchedCrop
    ? AGMARKNET_COMMODITY_NAMES[matchedCrop.cropId] ?? matchedCrop.canonicalEn
    : '';

  const cacheKey = [
    slugifyKey(cleanState || 'india'),
    slugifyKey(cleanDistrict || 'any'),
    slugifyKey(matchedCrop?.cropId || cropQuery || 'all'),
  ].join('__');

  const cached = await readAgmarknetCache(cacheKey);
  if (cached && cached.length > 0) {
    return { records: cached, isLive: true, trustBadge: 'agmarknet_live' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AGMARKNET_TIMEOUT_MS);

  try {
    const queryParts: string[] = [
      `api-key=${encodeURIComponent(apiKey)}`,
      'format=json',
      'limit=40',
    ];
    if (cleanState) {
      queryParts.push(`filters[state]=${encodeURIComponent(cleanState)}`);
    }
    if (commodityFilter) {
      queryParts.push(`filters[commodity]=${encodeURIComponent(commodityFilter)}`);
    } else if (cleanDistrict) {
      queryParts.push(`filters[district]=${encodeURIComponent(cleanDistrict)}`);
    }

    const url = `https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}?${queryParts.join('&')}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!res.ok) {
      return { records: [], isLive: false, trustBadge: 'mandi_reference' };
    }

    const payload = (await res.json()) as { records?: AgmarknetRawRow[] };
    const rawRows = Array.isArray(payload?.records) ? payload.records : [];
    const normalized = normalizeAgmarknetRows(rawRows, userLocation, cropQuery);

    if (normalized.length === 0) {
      return { records: [], isLive: false, trustBadge: 'mandi_reference' };
    }

    await writeAgmarknetCache(cacheKey, normalized);
    return { records: normalized, isLive: true, trustBadge: 'agmarknet_live' };
  } catch {
    return { records: [], isLive: false, trustBadge: 'mandi_reference' };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function formatLiveAgmarknetReply(
  liveRecords: MandiPriceRecord[],
  lang: VaaniLang,
  loc: VaaniLocation = DEFAULT_VAANI_LOCATION
): string {
  const u = getLocalizedUnits(lang);
  const refLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  return liveRecords
    .slice(0, 3)
    .map((record) => {
      const cropName = getLocalizedCropName(record, lang);
      const marketsList = (record.liveMarkets && record.liveMarkets.length > 0
        ? record.liveMarkets
        : [
            {
              market: record.market,
              district: record.district || loc.district,
              state: record.state || loc.state,
              minPrice: record.minPrice,
              modalPrice: record.modalPrice,
              maxPrice: record.maxPrice,
              arrivalDate: record.arrivalDate || record.updatedAt,
            },
          ]
      ).slice(0, 3);

      const lines = marketsList.map((m) => {
        const marketLabel = localizeMarketByIdOrName(m.market, lang);
        const perKg = Math.round(m.modalPrice / 100);
        const dateSuffix = m.arrivalDate ? ` • ${m.arrivalDate}` : '';
        return `• ${marketLabel}: ₹${m.modalPrice}${u.perQtl} (₹${m.minPrice}–₹${m.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}${dateSuffix}`;
      });

      const headerByLang: Record<VaaniLang, string> = {
        'en-IN': `${cropName} — Live APMC Rates (${refLabel}):`,
        'kn-IN': `${cropName} — ಲೈವ್ ಎಪಿಎಂಸಿ ದರಗಳು (${refLabel}):`,
        'kn-en': `${cropName} — Live APMC Rates (${refLabel}):`,
        'te-IN': `${cropName} — లైవ్ ఏపీఎంసీ ధరలు (${refLabel}):`,
        'ta-IN': `${cropName} — நேரடி சந்தை விலைகள் (${refLabel}):`,
        'ml-IN': `${cropName} — തത്സമയ എപിഎംസി നിരക്കുകൾ (${refLabel}):`,
        'hi-IN': `${cropName} — लाइव मंडी भाव (${refLabel}):`,
      };

      return `${headerByLang[lang]}\n${lines.join('\n')}\n(${u.updatedLive})`;
    })
    .join('\n\n');
}

export function formatLiveNearbyMarketsOverview(
  liveRecords: MandiPriceRecord[],
  lang: VaaniLang,
  loc: VaaniLocation = DEFAULT_VAANI_LOCATION
): string {
  const u = getLocalizedUnits(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  const lines = liveRecords.slice(0, 6).map((rec) => {
    const cropName = getLocalizedCropName(rec, lang);
    const marketName = localizeMarketByIdOrName(rec.market, lang);
    const perKg = Math.round(rec.modalPrice / 100);
    return `• ${cropName}: ₹${rec.modalPrice}${u.perQtl} (${u.approx} ₹${perKg}${u.perKg}) — ${marketName}`;
  });

  switch (lang) {
    case 'kn-IN':
      return `${locLabel} — ಲೈವ್ ಎಪಿಎಂಸಿ ದರಗಳು (${u.updatedLive}):\n${lines.join('\n')}`;
    case 'kn-en':
      return `${locLabel} — Live APMC Rates (${u.updatedLive}):\n${lines.join('\n')}`;
    case 'te-IN':
      return `${locLabel} — లైవ్ ఏపీఎంసీ ధరలు (${u.updatedLive}):\n${lines.join('\n')}`;
    case 'ta-IN':
      return `${locLabel} — நேரடி சந்தை விலைகள் (${u.updatedLive}):\n${lines.join('\n')}`;
    case 'ml-IN':
      return `${locLabel} — തത്സമയ എപിഎംസി നിരക്കുകൾ (${u.updatedLive}):\n${lines.join('\n')}`;
    case 'hi-IN':
      return `${locLabel} — लाइव मंडी भाव (${u.updatedLive}):\n${lines.join('\n')}`;
    default:
      return `${locLabel} — Live APMC Rates (${u.updatedLive}):\n${lines.join('\n')}`;
  }
}

export function getNearestMarkets(
  loc: Pick<VaaniLocation, 'latitude' | 'longitude'> = DEFAULT_VAANI_LOCATION,
  count: number = 3
): { market: SouthIndianMarket; distanceKm: number }[] {
  return markets
    .map((m) => ({
      market: m,
      distanceKm: haversineKm(loc.latitude, loc.longitude, m.lat, m.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, count);
}

export function analyzeNearbyCropMarkets(
  record: MandiRecord,
  loc: Pick<VaaniLocation, 'latitude' | 'longitude'> = DEFAULT_VAANI_LOCATION,
  limit: number = 3
): CropNearbyAnalysis {
  const resolved: NearbyMarketQuote[] = (record.quotes ?? [])
    .map((q) => {
      const m = marketById.get(q.marketId);
      if (!m) return null;
      const distanceKm = haversineKm(loc.latitude, loc.longitude, m.lat, m.lon);
      const estimatedTransportCost = Math.round(distanceKm * FREIGHT_PER_KM_PER_QUINTAL);
      const netReturnPerQuintal = Math.max(0, q.modalPrice - estimatedTransportCost);
      return {
        market: m,
        distanceKm,
        minPrice: q.minPrice,
        modalPrice: q.modalPrice,
        maxPrice: q.maxPrice,
        estimatedTransportCost,
        netReturnPerQuintal,
      };
    })
    .filter((x): x is NearbyMarketQuote => x !== null)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const nearby = resolved.slice(0, Math.max(limit, 3));
  const nearest = nearby[0] ?? {
    market: markets[0],
    distanceKm: 0,
    minPrice: record.minPrice,
    modalPrice: record.modalPrice,
    maxPrice: record.maxPrice,
    estimatedTransportCost: 0,
    netReturnPerQuintal: record.modalPrice,
  };

  let bestNetReturn = nearest;
  for (const item of nearby) {
    if (item.netReturnPerQuintal > bestNetReturn.netReturnPerQuintal) {
      bestNetReturn = item;
    }
  }

  return {
    record,
    nearest,
    nearby,
    bestNetReturn,
  };
}

/**
 * Enriches the top 3 nearby APMCs with real road distance and tempo drive time
 * via OSRM (with seamless 1.25x road-factor fallback when offline) for accurate
 * freight cost & net-return arbitrage.
 */
export async function analyzeNearbyCropMarketsWithRoadRouting(
  record: MandiRecord,
  loc: Pick<VaaniLocation, 'latitude' | 'longitude'> = DEFAULT_VAANI_LOCATION,
  limit: number = 3
): Promise<CropNearbyAnalysis> {
  const base = analyzeNearbyCropMarkets(record, loc, limit);
  const topCandidates = base.nearby.slice(0, 3);

  const enriched = await Promise.all(
    topCandidates.map(async (item) => {
      const route = await getRoadRoute(
        loc.latitude,
        loc.longitude,
        item.market.lat,
        item.market.lon
      );
      const distanceKm = route.distanceKm > 0 ? route.distanceKm : item.distanceKm;
      const estimatedTransportCost = Math.round(distanceKm * FREIGHT_PER_KM_PER_QUINTAL);
      const netReturnPerQuintal = Math.max(0, item.modalPrice - estimatedTransportCost);
      return {
        ...item,
        distanceKm,
        roadDurationMinutes: route.durationMinutes,
        routeSource: route.source,
        estimatedTransportCost,
        netReturnPerQuintal,
      };
    })
  );

  enriched.sort((a, b) => a.distanceKm - b.distanceKm);
  const nearest = enriched[0] ?? base.nearest;
  let bestNetReturn = nearest;
  for (const item of enriched) {
    if (item.netReturnPerQuintal > bestNetReturn.netReturnPerQuintal) {
      bestNetReturn = item;
    }
  }

  return {
    record,
    nearest,
    nearby: enriched,
    bestNetReturn,
  };
}

function formatDistanceWithTempo(
  distanceKm: number,
  durationMinutes: number | undefined,
  lang: VaaniLang
): string {
  const u = getLocalizedUnits(lang);
  if (typeof durationMinutes === 'number' && durationMinutes > 0) {
    return `${distanceKm} ${u.km}, ${formatTempoDriveTime(durationMinutes, lang)}`;
  }
  return `${distanceKm} ${u.km}`;
}

function formatMandiAnalysisText(
  analysis: CropNearbyAnalysis,
  lang: VaaniLang,
  effectiveLoc: VaaniLocation
): string {
  const { record, nearest, nearby, bestNetReturn } = analysis;
  const perKg = Math.round(nearest.modalPrice / 100);
  const others = nearby.slice(1, 3);
  const u = getLocalizedUnits(lang);

  const cropName = getLocalizedCropName(record, lang);
  const nearestName = getLocalizedMarketName(nearest.market, lang);
  const bestName = getLocalizedMarketName(bestNetReturn.market, lang);
  const nearestDist = formatDistanceWithTempo(
    nearest.distanceKm,
    nearest.roadDurationMinutes,
    lang
  );
  const bestDist = formatDistanceWithTempo(
    bestNetReturn.distanceKm,
    bestNetReturn.roadDurationMinutes,
    lang
  );
  const refLabel = localizePlaceLabel(
    effectiveLoc.placeName,
    effectiveLoc.district,
    effectiveLoc.state,
    lang
  );

  const othersText = others
    .map(
      (o) =>
        `• ${getLocalizedMarketName(o.market, lang)} (${formatDistanceWithTempo(o.distanceKm, o.roadDurationMinutes, lang)}): ₹${o.modalPrice}${u.perQtl} (${u.approx} ₹${Math.round(o.modalPrice / 100)}${u.perKg})`
    )
    .join('\n');

  const bestGain = bestNetReturn.netReturnPerQuintal - nearest.netReturnPerQuintal;

  switch (lang) {
    case 'kn-IN': {
      const bestLine =
        bestGain > 40
          ? `ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ: ${bestName} (${bestDist}) — ಸಾಗಣೆ ವೆಚ್ಚ (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) ಕಳೆದ ನಂತರ ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} ಹೆಚ್ಚು).`
          : `ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ: ಹತ್ತಿರದ ${bestName} (${bestDist}) — ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರಗಳು (${refLabel} ಸಮೀಪ):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'kn-en': {
      const bestLine =
        bestGain > 40
          ? `Best Net Return APMC: ${bestName} (${bestDist}) — transport (~₹${bestNetReturn.estimatedTransportCost}/qtl) kaleda mele net ₹${bestNetReturn.netReturnPerQuintal}/qtl (+₹${bestGain} jaasti).`
          : `Best Net Return APMC: Hattirada ${bestName} (${bestDist}) — net ₹${bestNetReturn.netReturnPerQuintal}/qtl.`;
      return (
        `${cropName} — Hattirada APMC Rates (${refLabel}):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'te-IN': {
      const bestLine =
        bestGain > 40
          ? `అత్యధిక నికర లాభం: ${bestName} (${bestDist}) — రవాణా (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) తర్వాత నికర ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} అదనం).`
          : `అత్యధిక నికర లాభం: సమీప ${bestName} (${bestDist}) — నికర ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — సమీప ఏపీఎంసీ ధరలు (${refLabel}):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'ta-IN': {
      const bestLine =
        bestGain > 40
          ? `சிறந்த நிகர வருமானம்: ${bestName} (${bestDist}) — போக்குவரத்து (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) கழித்த பின் நிகர ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} அதிகம்).`
          : `சிறந்த நிகர வருமானம்: அருகிலுள்ள ${bestName} (${bestDist}) — நிகர ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — அருகிலுள்ள சந்தை விலைகள் (${refLabel}):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'ml-IN': {
      const bestLine =
        bestGain > 40
          ? `മികച്ച അറ്റവരുമാനം: ${bestName} (${bestDist}) — ഗതാഗത ചെലവ് (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) കഴിഞ്ഞ് അറ്റം ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} കൂടുതൽ).`
          : `മികച്ച അറ്റവരുമാനം: സമീപമുള്ള ${bestName} (${bestDist}) — അറ്റം ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — സമീപ മാർക്കറ്റ് നിരക്കുകൾ (${refLabel}):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'hi-IN': {
      const bestLine =
        bestGain > 40
          ? `सर्वश्रेष्ठ शुद्ध लाभ: ${bestName} (${bestDist}) — भाड़ा (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) घटाकर शुद्ध ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} अधिक)।`
          : `सर्वश्रेष्ठ शुद्ध लाभ: नजदीकी ${bestName} (${bestDist}) — शुद्ध ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}।`;
      return (
        `${cropName} — नजदीकी मंडी भाव (${refLabel}):\n` +
        `• ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    default: {
      const bestLine =
        bestGain > 40
          ? `Best Net Return APMC: ${bestName} (${bestDist}) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl after ~₹${bestNetReturn.estimatedTransportCost} freight (+₹${bestGain}/qtl vs nearest).`
          : `Best Net Return APMC: Nearest ${bestName} (${bestDist}) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl net.`;
      return (
        `${cropName} — Nearby APMC Rates (${refLabel}):\n` +
        `• Nearest: ${nearestName} (${nearestDist}): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
  }
}

export function formatMandiReply(
  record: MandiRecord,
  lang: VaaniLang,
  loc?: VaaniLocation
): string {
  const effectiveLoc = loc ?? DEFAULT_VAANI_LOCATION;
  const analysis = analyzeNearbyCropMarkets(record, effectiveLoc, 3);
  return formatMandiAnalysisText(analysis, lang, effectiveLoc);
}

export async function formatMandiReplyWithRoadRouting(
  record: MandiRecord,
  lang: VaaniLang,
  loc?: VaaniLocation
): Promise<string> {
  const effectiveLoc = loc ?? DEFAULT_VAANI_LOCATION;
  const analysis = await analyzeNearbyCropMarketsWithRoadRouting(record, effectiveLoc, 3);
  return formatMandiAnalysisText(analysis, lang, effectiveLoc);
}

export function formatMultipleMandiReplies(
  items: MandiRecord[],
  lang: VaaniLang,
  loc?: VaaniLocation
): string {
  return items.map((item) => formatMandiReply(item, lang, loc)).join('\n\n');
}

export async function formatMultipleMandiRepliesWithRoadRouting(
  items: MandiRecord[],
  lang: VaaniLang,
  loc?: VaaniLocation
): Promise<string> {
  const parts = await Promise.all(
    items.map((item) => formatMandiReplyWithRoadRouting(item, lang, loc))
  );
  return parts.join('\n\n');
}

export async function formatNearbyMarketsOverviewWithRoadRouting(
  lang: VaaniLang,
  loc: VaaniLocation = DEFAULT_VAANI_LOCATION
): Promise<string> {
  const u = getLocalizedUnits(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const closest = getNearestMarkets(loc, 3);
  const routedClosest = await Promise.all(
    closest.map(async (c) => {
      const route = await getRoadRoute(loc.latitude, loc.longitude, c.market.lat, c.market.lon);
      return {
        market: c.market,
        distanceKm: route.distanceKm > 0 ? route.distanceKm : c.distanceKm,
        durationMinutes: route.durationMinutes,
      };
    })
  );
  const routeByMarketId = new Map(routedClosest.map((r) => [r.market.id, r]));

  const topMarketNames = routedClosest
    .map(
      (c) =>
        `${getLocalizedMarketName(c.market, lang)} (${formatDistanceWithTempo(c.distanceKm, c.durationMinutes, lang)})`
    )
    .join(' • ');

  const featuredIds = ['tomato', 'onion', 'potato', 'green-chilli', 'banana', 'mango'];
  const cropLines = featuredIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is MandiRecord => Boolean(r))
    .map((rec) => {
      const a = analyzeNearbyCropMarkets(rec, loc, 3);
      const n = a.nearest;
      const routed = routeByMarketId.get(n.market.id);
      const cropName = getLocalizedCropName(rec, lang);
      const marketName = getLocalizedMarketName(n.market, lang);
      const distStr = formatDistanceWithTempo(
        routed?.distanceKm ?? n.distanceKm,
        routed?.durationMinutes,
        lang
      );
      return `• ${cropName}: ₹${n.modalPrice}${u.perQtl} (${u.approx} ₹${Math.round(n.modalPrice / 100)}${u.perKg}) — ${marketName} (${distStr})`;
    })
    .join('\n');

  switch (lang) {
    case 'kn-IN':
      return `${locLabel} ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳು:\n${topMarketNames}\n\nಇಂದಿನ ಪ್ರಮುಖ ತರಕಾರಿ ಮತ್ತು ಹಣ್ಣು ದರಗಳು:\n${cropLines}`;
    case 'kn-en':
      return `${locLabel} hattirada markets:\n${topMarketNames}\n\nIndina pramukha veg & fruit rates:\n${cropLines}`;
    case 'te-IN':
      return `${locLabel} సమీప మార్కెట్లు:\n${topMarketNames}\n\nనేటి ప్రధాన కూరగాయలు & పండ్ల ధరలు:\n${cropLines}`;
    case 'ta-IN':
      return `${locLabel} அருகிலுள்ள சந்தைகள்:\n${topMarketNames}\n\nஇன்றைய முக்கிய காய்கறி & பழ விலைகள்:\n${cropLines}`;
    case 'ml-IN':
      return `${locLabel} സമീപ മാർക്കറ്റുകൾ:\n${topMarketNames}\n\nഇന്നത്തെ പ്രധാന പച്ചക്കറി & പഴം നിരക്കുകൾ:\n${cropLines}`;
    case 'hi-IN':
      return `${locLabel} के नजदीकी बाजार:\n${topMarketNames}\n\nआज के प्रमुख सब्जी व फल भाव:\n${cropLines}`;
    default:
      return `Nearest APMC Markets to ${locLabel}:\n${topMarketNames}\n\nToday's top Veg & Fruit rates:\n${cropLines}`;
  }
}

/**
 * Formats a "Nearby Markets / Today's Market Prices" overview listing top
 * vegetables and fruits across the user's closest APMC and 2 neighboring markets
 * strictly localized in the active language.
 */
export function formatNearbyMarketsOverview(
  lang: VaaniLang,
  loc: VaaniLocation = DEFAULT_VAANI_LOCATION
): string {
  const u = getLocalizedUnits(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const closest = getNearestMarkets(loc, 3);
  const topMarketNames = closest
    .map((c) => `${getLocalizedMarketName(c.market, lang)} (${c.distanceKm} ${u.km})`)
    .join(' • ');

  const featuredIds = ['tomato', 'onion', 'potato', 'green-chilli', 'banana', 'mango'];
  const cropLines = featuredIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is MandiRecord => Boolean(r))
    .map((rec) => {
      const a = analyzeNearbyCropMarkets(rec, loc, 3);
      const n = a.nearest;
      const cropName = getLocalizedCropName(rec, lang);
      const marketName = getLocalizedMarketName(n.market, lang);
      return `• ${cropName}: ₹${n.modalPrice}${u.perQtl} (${u.approx} ₹${Math.round(n.modalPrice / 100)}${u.perKg}) — ${marketName} (${n.distanceKm} ${u.km})`;
    })
    .join('\n');

  switch (lang) {
    case 'kn-IN':
      return `${locLabel} ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳು:\n${topMarketNames}\n\nಇಂದಿನ ಪ್ರಮುಖ ತರಕಾರಿ ಮತ್ತು ಹಣ್ಣು ದರಗಳು:\n${cropLines}`;
    case 'kn-en':
      return `${locLabel} hattirada markets:\n${topMarketNames}\n\nIndina pramukha veg & fruit rates:\n${cropLines}`;
    case 'te-IN':
      return `${locLabel} సమీప మార్కెట్లు:\n${topMarketNames}\n\nనేటి ప్రధాన కూరగాయలు & పండ్ల ధరలు:\n${cropLines}`;
    case 'ta-IN':
      return `${locLabel} அருகிலுள்ள சந்தைகள்:\n${topMarketNames}\n\nஇன்றைய முக்கிய காய்கறி & பழ விலைகள்:\n${cropLines}`;
    case 'ml-IN':
      return `${locLabel} സമീപ മാർക്കറ്റുകൾ:\n${topMarketNames}\n\nഇന്നത്തെ പ്രധാന പച്ചക്കറി & പഴം നിരക്കുകൾ:\n${cropLines}`;
    case 'hi-IN':
      return `${locLabel} के नजदीकी बाजार:\n${topMarketNames}\n\nआज के प्रमुख सब्जी व फल भाव:\n${cropLines}`;
    default:
      return `Nearest APMC Markets to ${locLabel}:\n${topMarketNames}\n\nToday's top Veg & Fruit rates:\n${cropLines}`;
  }
}
