import mandiData from './data/mandiPrices.json';
import {
  DEFAULT_VAANI_LOCATION,
  haversineKm,
  localizePlaceLabel,
} from './locationService';
import { MandiRecord, SouthIndianMarket, VaaniLang, VaaniLocation } from './types';
import {
  getLocalizedUnits,
  localizeCropByNameOrId,
  localizeMarketByIdOrName,
} from './vaaniI18n';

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
  const effectiveLoc = loc ?? DEFAULT_VAANI_LOCATION;
  const analysis = analyzeNearbyCropMarkets(record, effectiveLoc, 3);
  const { nearest, nearby, bestNetReturn } = analysis;
  const perKg = Math.round(nearest.modalPrice / 100);
  const others = nearby.slice(1, 3);
  const u = getLocalizedUnits(lang);

  const cropName = getLocalizedCropName(record, lang);
  const nearestName = getLocalizedMarketName(nearest.market, lang);
  const bestName = getLocalizedMarketName(bestNetReturn.market, lang);
  const refLabel = localizePlaceLabel(
    effectiveLoc.placeName,
    effectiveLoc.district,
    effectiveLoc.state,
    lang
  );

  const othersText = others
    .map(
      (o) =>
        `• ${getLocalizedMarketName(o.market, lang)} (${o.distanceKm} ${u.km}): ₹${o.modalPrice}${u.perQtl} (${u.approx} ₹${Math.round(o.modalPrice / 100)}${u.perKg})`
    )
    .join('\n');

  const bestGain = bestNetReturn.netReturnPerQuintal - nearest.netReturnPerQuintal;

  switch (lang) {
    case 'kn-IN': {
      const bestLine =
        bestGain > 40
          ? `ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ: ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — ಸಾಗಣೆ ವೆಚ್ಚ (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) ಕಳೆದ ನಂತರ ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} ಹೆಚ್ಚು).`
          : `ಉತ್ತಮ ನಿವ್ವಳ ಲಾಭ: ಹತ್ತಿರದ ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — ನಿವ್ವಳ ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರಗಳು (${refLabel} ಸಮೀಪ):\n` +
        `• ${nearestName} (${nearest.distanceKm} ${u.km}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'kn-en': {
      const bestLine =
        bestGain > 40
          ? `Best Net Return APMC: ${bestName} (${bestNetReturn.distanceKm} km) — transport (~₹${bestNetReturn.estimatedTransportCost}/qtl) kaleda mele net ₹${bestNetReturn.netReturnPerQuintal}/qtl (+₹${bestGain} jaasti).`
          : `Best Net Return APMC: Hattirada ${bestName} (${bestNetReturn.distanceKm} km) — net ₹${bestNetReturn.netReturnPerQuintal}/qtl.`;
      return (
        `${cropName} — Hattirada APMC Rates (${refLabel}):\n` +
        `• ${nearestName} (${nearest.distanceKm} km): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'te-IN': {
      const bestLine =
        bestGain > 40
          ? `అత్యధిక నికర లాభం: ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — రవాణా (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) తర్వాత నికర ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} అదనం).`
          : `అత్యధిక నికర లాభం: సమీప ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — నికర ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — సమీప ఏపీఎంసీ ధరలు (${refLabel}):\n` +
        `• ${nearestName} (${nearest.distanceKm} ${u.km}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'ta-IN': {
      const bestLine =
        bestGain > 40
          ? `சிறந்த நிகர வருமானம்: ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — போக்குவரத்து (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) கழித்த பின் நிகர ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} அதிகம்).`
          : `சிறந்த நிகர வருமானம்: அருகிலுள்ள ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — நிகர ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — அருகிலுள்ள சந்தை விலைகள் (${refLabel}):\n` +
        `• ${nearestName} (${nearest.distanceKm} ${u.km}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'ml-IN': {
      const bestLine =
        bestGain > 40
          ? `മികച്ച അറ്റവരുമാനം: ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — ഗതാഗത ചെലവ് (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) കഴിഞ്ഞ് അറ്റം ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} കൂടുതൽ).`
          : `മികച്ച അറ്റവരുമാനം: സമീപമുള്ള ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — അറ്റം ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}.`;
      return (
        `${cropName} — സമീപ മാർക്കറ്റ് നിരക്കുകൾ (${refLabel}):\n` +
        `• ${nearestName} (${nearest.distanceKm} ${u.km}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    case 'hi-IN': {
      const bestLine =
        bestGain > 40
          ? `सर्वश्रेष्ठ शुद्ध लाभ: ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — भाड़ा (${u.approx} ₹${bestNetReturn.estimatedTransportCost}${u.perQtl}) घटाकर शुद्ध ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl} (+₹${bestGain} अधिक)।`
          : `सर्वश्रेष्ठ शुद्ध लाभ: नजदीकी ${bestName} (${bestNetReturn.distanceKm} ${u.km}) — शुद्ध ₹${bestNetReturn.netReturnPerQuintal}${u.perQtl}।`;
      return (
        `${cropName} — नजदीकी मंडी भाव (${refLabel}):\n` +
        `• ${nearestName} (${nearest.distanceKm} ${u.km}): ₹${nearest.modalPrice}${u.perQtl} (₹${nearest.minPrice}–₹${nearest.maxPrice}), ${u.approx} ₹${perKg}${u.perKg}\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
      );
    }
    default: {
      const bestLine =
        bestGain > 40
          ? `Best Net Return APMC: ${bestName} (${bestNetReturn.distanceKm} km) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl after ~₹${bestNetReturn.estimatedTransportCost} freight (+₹${bestGain}/qtl vs nearest).`
          : `Best Net Return APMC: Nearest ${bestName} (${bestNetReturn.distanceKm} km) — est. ₹${bestNetReturn.netReturnPerQuintal}/qtl net.`;
      return (
        `${cropName} — Nearby APMC Rates (${refLabel}):\n` +
        `• Nearest: ${nearestName} (${nearest.distanceKm} km): ₹${nearest.modalPrice}/qtl (₹${nearest.minPrice}–₹${nearest.maxPrice}), ~₹${perKg}/kg\n` +
        (othersText ? `${othersText}\n` : '') +
        `${bestLine} (${u.updatedSample})`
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
