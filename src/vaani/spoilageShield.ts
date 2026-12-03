import { formatINR } from '../utils/format';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import { lookupMandiPrice } from './mandiService';
import { VaaniLang, VaaniLocation, VaaniReply } from './types';
import { getLocalizedUnits, localizeCropByNameOrId, localizeUnitWord } from './vaaniI18n';
import { fetchLiveWeather } from './weatherService';

export interface SpoilageStockItem {
  name: string;
  qty: number;
  unit: string;
  buyRate: number;
  perishability: 'high' | 'medium' | 'low';
}

export interface ThreeWindowPricing extends SpoilageStockItem {
  morningRate: number;
  afternoonRate: number;
  eveningRate: number;
  totalCost: number;
  projectedRevenue: number;
  projectedProfit: number;
}

const SPOILAGE_SHIELD_TRIGGER_RE =
  /(?:3[\s-]?window|three[\s-]?window|spoilage\s+shield|price\s+shield|pricing\s+shield|clearance\s+rate|morning.*evening\s+rate|3\s+ವಿಂಡೋ|3\s+విండో|3\s+விண்டோ|3\s+വിൻഡോ|3\s+विंडो)/i;

const MULTI_STOCK_BOUGHT_RE =
  /(?:bought|stock|stocked|purchased|got)\s+\d+(?:\.\d+)?\s*(?:kg|kgs|crate|crates|dozen|bunches?|bags?)\s+[a-z\u0900-\u0D7F]+.*?(?:at|@|for|₹|rs\.?)\s*\d+/i;

const HIGH_PERISHABLE_RE = /tomato|banana|grapes|papaya|watermelon|greens|coriander|spinach|palak|methi|leaf|soppu|ಟೊಮೆಟೊ|ಬಾಳೆ|टमाटर|केला|தக்காளி|வாழை/i;
const LOW_PERISHABLE_RE = /onion|potato|coconut|ragi|paddy|groundnut|tur|dal|garlic|ginger|ಈರುಳ್ಳಿ|ಆಲೂ|प्याज|आलू|வெங்காயம்|உருளை/i;

function classifyPerishability(name: string): 'high' | 'medium' | 'low' {
  if (HIGH_PERISHABLE_RE.test(name)) return 'high';
  if (LOW_PERISHABLE_RE.test(name)) return 'low';
  return 'medium';
}

export function hasSpoilageShieldSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return SPOILAGE_SHIELD_TRIGGER_RE.test(combined) || MULTI_STOCK_BOUGHT_RE.test(combined);
}

export function parseSpoilageStockItems(rawQuery: string): SpoilageStockItem[] {
  const items: SpoilageStockItem[] = [];
  const cleaned = rawQuery.replace(/,/g, ' , ');

  // Pattern: "40 kg tomato at 22" / "30 kg banana @ 38"
  const patternA =
    /(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|crates?|bags?|dozen)\s+([a-zA-Z\u0900-\u0D7F]+(?:\s+[a-zA-Z\u0900-\u0D7F]+)?)\s+(?:at|@|for|rate|price|₹|rs\.?)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/gi;

  let m: RegExpExecArray | null;
  while ((m = patternA.exec(cleaned)) !== null) {
    const qty = Number(m[1]);
    const unit = m[2].toLowerCase().startsWith('kg') || m[2].toLowerCase() === 'kilo' ? 'kg' : m[2].toLowerCase();
    const rawCrop = m[3].trim();
    const buyRate = Number(m[4]);
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(buyRate) && buyRate > 0) {
      const matched = lookupMandiPrice(rawCrop);
      const name = matched ? matched.crop : rawCrop.charAt(0).toUpperCase() + rawCrop.slice(1);
      items.push({
        name,
        qty,
        unit,
        buyRate,
        perishability: classifyPerishability(name),
      });
    }
  }

  // Fallback pattern: "tomato 40 kg at 22"
  if (items.length === 0) {
    const patternB =
      /([a-zA-Z\u0900-\u0D7F]+)\s+(\d+(?:\.\d+)?)\s*(kg|kgs|crates?|bags?)\s+(?:at|@|for|₹|rs\.?)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/gi;
    while ((m = patternB.exec(cleaned)) !== null) {
      const rawCrop = m[1].trim();
      if (/^(bought|stock|shield|window|price|rate|for|and)$/i.test(rawCrop)) continue;
      const qty = Number(m[2]);
      const unit = m[3].toLowerCase().startsWith('kg') ? 'kg' : m[3].toLowerCase();
      const buyRate = Number(m[4]);
      if (Number.isFinite(qty) && qty > 0 && Number.isFinite(buyRate) && buyRate > 0) {
        const matched = lookupMandiPrice(rawCrop);
        const name = matched ? matched.crop : rawCrop.charAt(0).toUpperCase() + rawCrop.slice(1);
        items.push({
          name,
          qty,
          unit,
          buyRate,
          perishability: classifyPerishability(name),
        });
      }
    }
  }

  return items;
}

export function computeThreeWindowPricing(
  item: SpoilageStockItem,
  tempC: number,
  humidity: number
): ThreeWindowPricing {
  const highHeat = tempC >= 32 || humidity >= 80;
  const moderateHeat = tempC >= 28 || humidity >= 72;

  // Deterministic markup multipliers tuned for Indian retail produce shops
  let morningMult = 1.32;
  let afternoonMult = 1.18;
  let eveningMult = 1.04;

  if (item.perishability === 'high') {
    morningMult = highHeat ? 1.38 : 1.32;
    afternoonMult = highHeat ? 1.15 : 1.20;
    // Protect cost recovery before overnight spoilage when heat/humidity is high
    eveningMult = highHeat ? 0.96 : moderateHeat ? 1.02 : 1.06;
  } else if (item.perishability === 'medium') {
    morningMult = 1.30;
    afternoonMult = 1.18;
    eveningMult = highHeat ? 1.02 : 1.06;
  } else {
    // Low perishability (onion/potato/coconut) keeps steady evening margin
    morningMult = 1.25;
    afternoonMult = 1.18;
    eveningMult = 1.10;
  }

  const morningRate = Math.max(item.buyRate + 2, Math.round(item.buyRate * morningMult));
  const afternoonRate = Math.max(item.buyRate + 1, Math.round(item.buyRate * afternoonMult));
  const eveningRate = Math.max(Math.round(item.buyRate * 0.92), Math.round(item.buyRate * eveningMult));

  // Realistic 50% morning, 35% afternoon, 15% evening sell-through
  const projectedRevenue = Math.round(
    item.qty * (0.5 * morningRate + 0.35 * afternoonRate + 0.15 * eveningRate)
  );
  const totalCost = Math.round(item.qty * item.buyRate);
  const projectedProfit = projectedRevenue - totalCost;

  return {
    ...item,
    morningRate,
    afternoonRate,
    eveningRate,
    totalCost,
    projectedRevenue,
    projectedProfit,
  };
}

export async function runSpoilageShield(
  rawQuery: string,
  lang: VaaniLang,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  let items = parseSpoilageStockItems(rawQuery);
  const usedSampleDemo = items.length === 0;
  if (usedSampleDemo) {
    items = [
      { name: 'Tomato', qty: 40, unit: 'kg', buyRate: 22, perishability: 'high' },
      { name: 'Banana', qty: 30, unit: 'kg', buyRate: 38, perishability: 'high' },
    ];
  }

  let tempC = 30;
  let humidity = 65;
  let weatherLive = false;
  try {
    const w = await fetchLiveWeather({ userLocation: loc });
    tempC = w.tempC;
    humidity = w.humidity;
    weatherLive = !w.isOfflineCache;
  } catch {
    // Keep safe ambient fallback
  }

  const u = getLocalizedUnits(lang);
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const heatRisk = tempC >= 32 || humidity >= 80;
  const priced = items.map((it) => computeThreeWindowPricing(it, tempC, humidity));
  const totalProfit = priced.reduce((acc, p) => acc + p.projectedProfit, 0);

  const lines = priced
    .map((p) => {
      const cropLabel = localizeCropByNameOrId(p.name, lang);
      const unitLabel = localizeUnitWord(p.unit, lang, false);
      return (
        `• ${cropLabel} (${p.qty} ${unitLabel}, ${formatINR(p.buyRate)}): ` +
        `${u.morning} ${formatINR(p.morningRate)}/${unitLabel} | ` +
        `${u.afternoon} ${formatINR(p.afternoonRate)}/${unitLabel} | ` +
        `${u.evening} ${formatINR(p.eveningRate)}/${unitLabel} ` +
        `(${u.estProfit} ${formatINR(p.projectedProfit)})`
      );
    })
    .join('\n');

  const text = formatSpoilageReply({
    lang,
    locationLabel: locLabel,
    tempC,
    humidity,
    heatRisk,
    lines,
    totalProfit,
  });

  const shareBoardLines = priced
    .map((p) => {
      const cropLabel = localizeCropByNameOrId(p.name, lang);
      const unitLabel = localizeUnitWord(p.unit, lang, false);
      return `• ${cropLabel}: ${u.morning} ${formatINR(p.morningRate)}/${unitLabel} • ${u.afternoon} ${formatINR(p.afternoonRate)}/${unitLabel} • ${u.evening} ${formatINR(p.eveningRate)}/${unitLabel}`;
    })
    .join('\n');

  const shareText = `${locLabel}\n${shareBoardLines}`;

  return {
    intent: 'spoilage_shield',
    text,
    spokenText: text,
    sources: [{ name: u.sourceOpenMeteo, url: 'https://open-meteo.com' }],
    trustBadge: weatherLive ? 'live_api' : 'calculator',
    shareText,
    shareLabel: getSpoilageShareLabel(lang),
  };
}

function getSpoilageShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'ಅಂಗಡಿ ದರ ಪಟ್ಟಿ ಶೇರ್';
    case 'kn-en': return 'Share Shop Rate Board';
    case 'te-IN': return 'రేట్ బోర్డ్ షేర్';
    case 'ta-IN': return 'கடை விலை பலகை பகிர்';
    case 'ml-IN': return 'റേറ്റ് ബോർഡ് ഷെയർ';
    case 'hi-IN': return 'दुकान रेट बोर्ड शेयर';
    default: return 'Share Shop Rate Board';
  }
}

function formatSpoilageReply(p: {
  lang: VaaniLang;
  locationLabel: string;
  tempC: number;
  humidity: number;
  heatRisk: boolean;
  lines: string;
  totalProfit: number;
}): string {
  const { lang, locationLabel, tempC, humidity, heatRisk, lines, totalProfit } = p;
  const profitStr = formatINR(totalProfit);

  switch (lang) {
    case 'kn-IN':
      return (
        `3-ವಿಂಡೋ ಹಾಳಾಗುವಿಕೆ ತಡೆ ದರ ಪಟ್ಟಿ (${locationLabel} • ${tempC}°C, ತೇವಾಂಶ ${humidity}%):\n` +
        `${lines}\n` +
        `• ಅಂದಾಜು ಒಟ್ಟು ಲಾಭ: ${profitStr}. ${heatRisk ? 'ಹೆಚ್ಚಿನ ಬಿಸಿಲು/ತೇವಾಂಶ ಇರುವುದರಿಂದ ಸಂಜೆ 5 ಗಂಟೆಗೆ ಕ್ಲಿಯರೆನ್ಸ್ ದರಕ್ಕೆ ಬೇಗ ಮಾರಿ.' : 'ಸಂಜೆ ಉಳಿದ ಸ್ಟಾಕ್ ಅನ್ನು ನಷ್ಟವಿಲ್ಲದೆ ಕ್ಲಿಯರ್ ಮಾಡಿ.'}`
      );
    case 'kn-en':
      return (
        `3-Window Spoilage Price Shield (${locationLabel} • ${tempC}°C, humidity ${humidity}%):\n` +
        `${lines}\n` +
        `• Projected Profit: ${profitStr}. ${heatRisk ? 'Bisilu/humidity jaasti ide — sanje 5 PM ge clearance rate nalli stock clear maadi.' : 'Sanje ulida stock na safe clearance rate nalli sell maadi.'}`
      );
    case 'te-IN':
      return (
        `3-విండో చెడిపోకుండా రక్షించే ధరల పట్టిక (${locationLabel} • ${tempC}°C, తేమ ${humidity}%):\n` +
        `${lines}\n` +
        `• అంచనా మొత్తం లాభం: ${profitStr}. ${heatRisk ? 'అధిక వేడి/తేమ వల్ల సాయంత్రం 5 గంటలకు క్లియరెన్స్ ధరకు త్వరగా విక్రయించండి.' : 'సాయంత్రం మిగిలిన స్టాక్‌ను నష్టం లేకుండా విక్రయించండి.'}`
      );
    case 'ta-IN':
      return (
        `3-விண்டோ கெடாமல் காக்கும் விலை அட்டவணை (${locationLabel} • ${tempC}°C, ஈரப்பதம் ${humidity}%):\n` +
        `${lines}\n` +
        `• மதிப்பிடப்பட்ட லாபம்: ${profitStr}. ${heatRisk ? 'வெப்பம்/ஈரப்பதம் அதிகம் — மாலை 5 மணிக்கு கிளியரன்ஸ் விலையில் விரைவில் விற்கவும்.' : 'மாலை மீதமுள்ள ஸ்டாக்கை நஷ்டமின்றி விற்கவும்.'}`
      );
    case 'ml-IN':
      return (
        `3-വിൻഡോ കേടാകൽ തടയുന്ന വില പട്ടിക (${locationLabel} • ${tempC}°C, ഈർപ്പം ${humidity}%):\n` +
        `${lines}\n` +
        `• പ്രതീക്ഷിക്കുന്ന ലാഭം: ${profitStr}. ${heatRisk ? 'ചൂടും ഈർപ്പവും കൂടുതലാണ് — വൈകിട്ട് 5 മണിക്ക് ക്ലിയറൻസ് നിരക്കിൽ സ്റ്റോക്ക് വിറ്റഴിക്കുക.' : 'വൈകിട്ട് ബാക്കിയുള്ള സ്റ്റോക്ക് നഷ്ടമില്ലാതെ വിൽക്കുക.'}`
      );
    case 'hi-IN':
      return (
        `3-विंडो खराबी बचाव रेट शील्ड (${locationLabel} • ${tempC}°C, नमी ${humidity}%):\n` +
        `${lines}\n` +
        `• अनुमानित कुल लाभ: ${profitStr}। ${heatRisk ? 'अधिक गर्मी/नमी के कारण शाम 5 बजे क्लियरेंस भाव पर माल जल्दी निकालें।' : 'शाम को बचा स्टॉक बिना नुकसान क्लियर करें।'}`
      );
    default:
      return (
        `3-Window Spoilage Pricing Shield (${locationLabel} • ${tempC}°C, humidity ${humidity}%):\n` +
        `${lines}\n` +
        `• Projected Profit: ${profitStr}. ${heatRisk ? 'High heat/humidity alert — shift to Evening Clearance rate by 5 PM to protect capital before spoilage.' : 'Use Evening Clearance rate to close daily stock cleanly with zero wastage.'}`
      );
  }
}
