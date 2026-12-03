import mandiData from './data/mandiPrices.json';
import { DEFAULT_VAANI_LOCATION, haversineKm } from './locationService';
import { MandiRecord, SouthIndianMarket, VaaniLang, VaaniLocation } from './types';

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

export function listSupportedCrops(): string {
  return records.map((r) => r.crop).join(', ');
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

export function formatMandiReply(
  record: MandiRecord,
  lang: VaaniLang,
  loc?: VaaniLocation
): string {
  const analysis = analyzeNearbyCropMarkets(record, loc ?? DEFAULT_VAANI_LOCATION, 3);
  const { nearest, nearby, bestNetReturn } = analysis;
  const perKg = Math.round(nearest.modalPrice / 100);
  const others = nearby.slice(1, 3);
  const refLabel = loc?.displayLabel || DEFAULT_VAANI_LOCATION.displayLabel;

  const othersText = others
    .map(
      (o) =>
        `• ${o.market.name} (${o.distanceKm} km): ₹${o.modalPrice}/qtl (~₹${Math.round(o.modalPrice / 100)}/kg)`
    )
    .join('\n');

  const bestGain = bestNetReturn.netReturnPerQuintal - nearest.netReturnPerQuintal;

  switch (lang) {
    case 'kn-IN': {
      const bestLine =
        bestGain > 40
          ? `💡 ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ (Best Net Return): ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} ಕಿ.ಮೀ) — ಸಾಗಣೆ ವೆಚ್ಚ (~₹${bestNetReturn.estimatedTransportCost}/ಕ್ವಿಂ) ಕಳೆದ ನಂತರ ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}/ಕ್ವಿಂ (+₹${bestGain} ಹೆಚ್ಚು).`
          : `💡 ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ: ಹತ್ತಿರದ ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} ಕಿ.ಮೀ) — ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}/ಕ್ವಿಂ.`;
      return (
        `${record.crop} — ಹತ್ತಿರದ APMC (${refLabel} ಸಮೀಪ):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} ಕಿ.ಮೀ): ₹${nearest.modalPrice}/ಕ್ವಿಂ (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/ಕೆ.ಜಿ\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    case 'kn-en': {
      const bestLine =
        bestGain > 40
          ? `💡 Best Net Return APMC: ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} km) — transport (~₹${bestNetReturn.estimatedTransportCost}/qtl) kaleda mele net ₹${bestNetReturn.netReturnPerQuintal}/qtl (+₹${bestGain} jaasti).`
          : `💡 Best Net Return APMC: Hattirada ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} km) — net ₹${bestNetReturn.netReturnPerQuintal}/qtl.`;
      return (
        `${record.crop} — Hattirada APMC Rates (${refLabel}):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} km): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    case 'te-IN': {
      const bestLine =
        bestGain > 40
          ? `💡 అత్యధిక నికర లాభం (Best Net Return): ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} కి.మీ) — రవాణా (~₹${bestNetReturn.estimatedTransportCost}/క్విం) తర్వాత నికర ₹${bestNetReturn.netReturnPerQuintal}/క్విం (+₹${bestGain} అదనం).`
          : `💡 అత్యధిక నికర లాభం: సమీప ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} కి.మీ) — నికర ₹${bestNetReturn.netReturnPerQuintal}/క్విం.`;
      return (
        `${record.crop} — సమీప APMC ధరలు (${refLabel}):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} కి.మీ): ₹${nearest.modalPrice}/క్విం (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/కిలో\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    case 'ta-IN': {
      const bestLine =
        bestGain > 40
          ? `💡 சிறந்த நிகர வருமானம் (Best Net Return): ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} கி.மீ) — போக்குவரத்து (~₹${bestNetReturn.estimatedTransportCost}/குவிಂ) கழித்த பின் நிகர ₹${bestNetReturn.netReturnPerQuintal}/குவிಂ (+₹${bestGain} அதிகம்).`
          : `💡 சிறந்த நிகர வருமானம்: அருகிலுள்ள ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} கி.மீ) — நிகர ₹${bestNetReturn.netReturnPerQuintal}/குவிಂ.`;
      return (
        `${record.crop} — அருகிலுள்ள சந்தை விலைகள் (${refLabel}):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} கி.மீ): ₹${nearest.modalPrice}/குவிம் (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/கிலோ\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    case 'ml-IN': {
      const bestLine =
        bestGain > 40
          ? `💡 മികച്ച അറ്റവരുമാനം (Best Net Return): ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} കി.മീ) — ഗതാഗത ചെലവ് (~₹${bestNetReturn.estimatedTransportCost}/ക്വിൻ) കഴിഞ്ഞ് അറ്റം ₹${bestNetReturn.netReturnPerQuintal}/ക്വിൻ (+₹${bestGain} കൂടുതൽ).`
          : `💡 മികച്ച അറ്റവരുമാനം: സമീപമുള്ള ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} കി.മീ) — അറ്റം ₹${bestNetReturn.netReturnPerQuintal}/ക്വിൻ.`;
      return (
        `${record.crop} — സമീപ APMC നിരക്കുകൾ (${refLabel}):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} കി.മീ): ₹${nearest.modalPrice}/ക്വിൻ (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/കിലോ\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    case 'hi-IN': {
      const bestLine =
        bestGain > 40
          ? `💡 सर्वश्रेष्ठ शुद्ध लाभ (Best Net Return): ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} किमी) — भाड़ा (~₹${bestNetReturn.estimatedTransportCost}/क्विं) घटाकर शुद्ध ₹${bestNetReturn.netReturnPerQuintal}/क्विं (+₹${bestGain} अधिक)।`
          : `💡 सर्वश्रेष्ठ शुद्ध लाभ: नजदीकी ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} किमी) — शुद्ध ₹${bestNetReturn.netReturnPerQuintal}/क्विं।`;
      return (
        `${record.crop} — नजदीकी APMC भाव (${refLabel}):\n` +
        `• ${nearest.market.name} (${nearest.distanceKm} किमी): ₹${nearest.modalPrice}/क्विं (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/किलो\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
    default: {
      const bestLine =
        bestGain > 40
          ? `💡 Best Net Return APMC: ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} km) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl after ~₹${bestNetReturn.estimatedTransportCost} freight (+₹${bestGain}/qtl vs nearest).`
          : `💡 Best Net Return APMC: Nearest ${bestNetReturn.market.name} (${bestNetReturn.distanceKm} km) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl net.`;
      return (
        `${record.crop} — Nearby APMC Rates (${refLabel}):\n` +
        `• Nearest: ${nearest.market.name} (${nearest.distanceKm} km): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${record.updatedAt})`
      );
    }
  }
}

export function formatMultipleMandiReplies(
  items: MandiRecord[],
  lang: VaaniLang,
  loc?: VaaniLocation
): string {
  return items.map((item) => formatMandiReply(item, lang, loc)).join('\n\n');
}

/**
 * Formats a "Nearby Markets / Today's Market Prices" overview listing top
 * vegetables and fruits across the user's closest APMC and 2 neighboring markets.
 */
export function formatNearbyMarketsOverview(
  lang: VaaniLang,
  loc: VaaniLocation = DEFAULT_VAANI_LOCATION
): string {
  const closest = getNearestMarkets(loc, 3);
  const topMarketNames = closest
    .map((c) => `${c.market.name} (${c.distanceKm} km)`)
    .join(' • ');

  const featuredIds = ['tomato', 'onion', 'potato', 'green-chilli', 'banana', 'mango'];
  const cropLines = featuredIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is MandiRecord => Boolean(r))
    .map((rec) => {
      const a = analyzeNearbyCropMarkets(rec, loc, 3);
      const n = a.nearest;
      return `• ${rec.crop}: ₹${n.modalPrice}/qtl (~₹${Math.round(n.modalPrice / 100)}/kg) @ ${n.market.name} (${n.distanceKm} km)`;
    })
    .join('\n');

  switch (lang) {
    case 'kn-IN':
      return `📍 ${loc.displayLabel} ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳು:\n${topMarketNames}\n\nಇಂದಿನ ಪ್ರಮುಖ ತರಕಾರಿ ಮತ್ತು ಹಣ್ಣು ದರಗಳು:\n${cropLines}`;
    case 'kn-en':
      return `📍 ${loc.displayLabel} hattirada markets:\n${topMarketNames}\n\nIndina pramukha veg & fruit rates:\n${cropLines}`;
    case 'te-IN':
      return `📍 ${loc.displayLabel} సమీప మార్కెట్లు:\n${topMarketNames}\n\nనేటి ప్రధాన కూరగాయలు & పండ్ల ధరలు:\n${cropLines}`;
    case 'ta-IN':
      return `📍 ${loc.displayLabel} அருகிலுள்ள சந்தைகள்:\n${topMarketNames}\n\nஇன்றைய முக்கிய காய்கறி & பழ விலைகள்:\n${cropLines}`;
    case 'ml-IN':
      return `📍 ${loc.displayLabel} സമീപ മാർക്കറ്റുകൾ:\n${topMarketNames}\n\nഇന്നത്തെ പ്രധാന പച്ചക്കറി & പഴം നിരക്കുകൾ:\n${cropLines}`;
    case 'hi-IN':
      return `📍 ${loc.displayLabel} के नजदीकी बाजार:\n${topMarketNames}\n\nआज के प्रमुख सब्जी व फल भाव:\n${cropLines}`;
    default:
      return `📍 Nearest APMC Markets to ${loc.displayLabel}:\n${topMarketNames}\n\nToday's top Veg & Fruit rates:\n${cropLines}`;
  }
}
