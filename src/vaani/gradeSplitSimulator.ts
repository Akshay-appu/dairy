import { getRoadRoute } from '../services/roadRoutingService';
import { formatINR } from '../utils/format';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import {
  analyzeNearbyCropMarkets,
  getLocalizedMarketName,
  listAllMarkets,
  lookupMandiPrice,
} from './mandiService';
import { SuggestedGradeSplitCard, VaaniLang, VaaniLocation, VaaniReply } from './types';
import {
  getLocalizedUnits,
  localizeCropByNameOrId,
  matchAnyCropInText,
} from './vaaniI18n';
import { fetchLiveWeather } from './weatherService';

const GRADE_SPLIT_SIGNAL_RE =
  /\b(?:sort\s+vs\.?\s*mixed|grade[\s-]*split|grade\s*a.*grade\s*b|shrinkage|heat[\s-]*shrinkage|sorting\s+profit|mixed\s+lot|unsorted|grade\s+lot)\b|ಗ್ರೇಡ್\s*ವಿಭಜನೆ|ವಿಂಗಡಣೆ\s*ಲಾಭ|ಮಿಶ್ರ\s*ದರ|గ్రేడ్\s*విభజన|వేరు\s*చేస్తే\s*లాభం|தரம்\s*பிரிப்பு|கலப்பு\s*விற்பனை|ഗ്രേഡ്\s*വിഭജനം|വേർതിരിച്ചാൽ\s*ലാഭം|ग्रेड\s*विभाजन|छंटाई\s*लाभ|मिक्स\s*बनाम\s*ग्रेड/i;

export function hasGradeSplitSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return GRADE_SPLIT_SIGNAL_RE.test(combined);
}

const HIGH_PERISHABLE = new Set([
  'tomato', 'coriander', 'banana', 'grapes', 'papaya', 'okra', 'watermelon',
]);
const LOW_PERISHABLE = new Set([
  'onion', 'potato', 'beetroot', 'coconut', 'ragi', 'paddy', 'groundnut', 'tur',
]);

/** Typical kg per crate for South Indian produce */
const CRATE_KG = 20;
const SORTING_LABOUR_PER_CRATE = 12; // ₹12/crate farm-gate sorting labour

function parseGradeSplitInput(raw: string, normalized: string): {
  cropId: string;
  totalCrates: number;
  gradeACrates: number;
  gradeBCrates: number;
  gradeCCrates: number;
  tripHours: number;
  hasExplicitTripHours: boolean;
} {
  const cropMatch = matchAnyCropInText(raw) ?? matchAnyCropInText(normalized);
  const mandiMatch = !cropMatch ? lookupMandiPrice(`${normalized} ${raw}`) : null;
  const cropId = cropMatch?.cropId ?? mandiMatch?.id ?? 'tomato';

  const totalMatch =
    /(\d+)\s*(?:crates?|bags?|boxes?|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट)/i.exec(raw);
  const gradeAMatch =
    /(\d+)\s*(?:grade\s*a|a\s*grade|first\s*grade|super|ಎ\s*ಗ್ರೇಡ್|ए\s*ग्रेड)/i.exec(raw);
  const gradeBMatch =
    /(\d+)\s*(?:grade\s*b|b\s*grade|second\s*grade|medium|ಬಿ\s*ಗ್ರೇಡ್|बी\s*ग्रेड)/i.exec(raw);
  const gradeCMatch =
    /(\d+)\s*(?:grade\s*c|c\s*grade|small|seconds?|reject|ಚಿಕ್ಕ|छोटा|सಣ್ಣ)/i.exec(raw);
  const tripMatch =
    /(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:hours?|hrs?|hr|ಗಂಟೆ|గంటలు|மணி|മണിക്കൂർ|घंटे|घंटा)/i.exec(raw);

  const hasExplicitTripHours = Boolean(tripMatch);
  const tripHours = tripMatch ? Math.max(0.5, Math.min(24, Number(tripMatch[1]) || 3)) : 3;

  let gradeA = gradeAMatch ? Number(gradeAMatch[1]) || 0 : 0;
  let gradeB = gradeBMatch ? Number(gradeBMatch[1]) || 0 : 0;
  let gradeC = gradeCMatch ? Number(gradeCMatch[1]) || 0 : 0;

  let totalCrates = totalMatch ? Number(totalMatch[1]) || 0 : 0;
  const sumExplicit = gradeA + gradeB + gradeC;

  if (totalCrates <= 0 && sumExplicit > 0) {
    totalCrates = sumExplicit;
  } else if (totalCrates <= 0) {
    totalCrates = 40;
  }

  if (sumExplicit === 0) {
    // Default realistic South Indian harvest grade mix: 60% A, 25% B, 15% Small/C
    gradeA = Math.round(totalCrates * 0.6);
    gradeB = Math.round(totalCrates * 0.25);
    gradeC = Math.max(0, totalCrates - gradeA - gradeB);
  } else if (sumExplicit !== totalCrates) {
    totalCrates = sumExplicit;
  }

  return {
    cropId,
    totalCrates,
    gradeACrates: gradeA,
    gradeBCrates: gradeB,
    gradeCCrates: gradeC,
    tripHours,
    hasExplicitTripHours,
  };
}

function computeShrinkagePct(cropId: string, tempC: number, humidity: number, tripHours: number): number {
  const basePerHour = HIGH_PERISHABLE.has(cropId)
    ? 1.15
    : LOW_PERISHABLE.has(cropId)
      ? 0.35
      : 0.7;
  const heatMultiplier = tempC >= 36 ? 1.55 : tempC >= 32 ? 1.3 : tempC >= 28 ? 1.1 : 0.9;
  const dryMultiplier = humidity < 45 ? 1.15 : humidity > 80 ? 1.1 : 1.0;
  const rawPct = basePerHour * tripHours * heatMultiplier * dryMultiplier;
  return Math.round(Math.max(1.0, Math.min(18.0, rawPct)) * 10) / 10;
}

function buildGradeLotWhatsAppSlip(card: SuggestedGradeSplitCard, marketName: string, lang: VaaniLang): string {
  const u = getLocalizedUnits(lang);
  switch (lang) {
    case 'kn-IN':
      return (
        `ಬಿಎಸ್ ವಾಣಿ · ಗ್ರೇಡ್ ಲಾಟ್ ಕಾರ್ಡ್ (${marketName})\n` +
        `• ಬೆಳೆ: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• ಎ-ಗ್ರೇಡ್: ${card.gradeACrates} | ಬಿ-ಗ್ರೇಡ್: ${card.gradeBCrates} | ಚಿಕ್ಕದು: ${card.gradeCCrates}\n` +
        `• ಬಿಸಿಲು ನಷ್ಟ ಅಂದಾಜು: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours} ಗಂ)\n` +
        `• ವಿಂಗಡಿಸಿದ ನಿವ್ವಳ ಮೌಲ್ಯ: ${formatINR(card.sortedNetTotal)} (ಹೆಚ್ಚುವರಿ ಲಾಭ ${formatINR(card.extraProfit)})`
      );
    case 'te-IN':
      return (
        `బిఎస్ వాణి · గ్రేడ్ లాట్ కార్డ్ (${marketName})\n` +
        `• పంట: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• ఎ-గ్రేడ్: ${card.gradeACrates} | బి-గ్రేడ్: ${card.gradeBCrates} | చిన్నవి: ${card.gradeCCrates}\n` +
        `• వేడి నష్టం అంచనా: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours} గం)\n` +
        `• వేరు చేసిన నికర విలువ: ${formatINR(card.sortedNetTotal)} (అదనపు లాభం ${formatINR(card.extraProfit)})`
      );
    case 'ta-IN':
      return (
        `பிஎஸ் வாணி · தரம் பிரிப்பு அட்டை (${marketName})\n` +
        `• பயிர்: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• ஏ-கிரேடு: ${card.gradeACrates} | பி-கிரேடு: ${card.gradeBCrates} | சிறியது: ${card.gradeCCrates}\n` +
        `• வெப்ப எடை இழப்பு: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours} மணி)\n` +
        `• பிரித்த நிகர மதிப்பு: ${formatINR(card.sortedNetTotal)} (கூடுதல் லாபம் ${formatINR(card.extraProfit)})`
      );
    case 'ml-IN':
      return (
        `ബിഎസ് വാണി · ഗ്രേഡ് ലോട്ട് കാർഡ് (${marketName})\n` +
        `• വിള: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• എ-ഗ്രേഡ്: ${card.gradeACrates} | ബി-ഗ്രേഡ്: ${card.gradeBCrates} | ചെറുത്: ${card.gradeCCrates}\n` +
        `• ചൂട് കുറവ്: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours} മണിക്കൂർ)\n` +
        `• വേർതിരിച്ച മൂല്യം: ${formatINR(card.sortedNetTotal)} (അധിക ലാഭം ${formatINR(card.extraProfit)})`
      );
    case 'hi-IN':
      return (
        `बीएस वाणी · ग्रेड लॉट कार्ड (${marketName})\n` +
        `• फसल: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• ग्रेड ए: ${card.gradeACrates} | ग्रेड बी: ${card.gradeBCrates} | छोटा: ${card.gradeCCrates}\n` +
        `• गर्मी वजन हानि: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours} घंटे)\n` +
        `• छंटाई शुद्ध मूल्य: ${formatINR(card.sortedNetTotal)} (अतिरिक्त लाभ ${formatINR(card.extraProfit)})`
      );
    default:
      return (
        `BS VAANI · Grade-Lot Dispatch Card (${marketName})\n` +
        `• Crop: ${card.cropName} (${card.totalCrates} ${u.crates})\n` +
        `• Grade A: ${card.gradeACrates} | Grade B: ${card.gradeBCrates} | Small: ${card.gradeCCrates}\n` +
        `• Transit Heat Shrinkage: ${card.shrinkagePct}% (${card.tempC}°C · ${card.tripHours}h trip)\n` +
        `• Sorted Net Value: ${formatINR(card.sortedNetTotal)} (+${formatINR(card.extraProfit)} extra vs mixed)`
      );
  }
}

export async function runGradeSplitSimulator(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const parsed = parseGradeSplitInput(rawQuery, normalized);
  const cropName = localizeCropByNameOrId(parsed.cropId, lang);
  const u = getLocalizedUnits(lang);

  // Pull live/cached temperature & humidity
  let tempC = 30;
  let humidity = 58;
  try {
    const w = await fetchLiveWeather({ userLocation: loc });
    tempC = w.tempC;
    humidity = w.humidity;
  } catch {
    // Fallback to safe South Indian daytime average
  }

  // Pull nearby crop modal rate (per quintal -> per 20kg crate) & target APMC for OSRM road drive hours
  const record = lookupMandiPrice(parsed.cropId) ?? lookupMandiPrice('tomato');
  let ratePerCrate = 440;
  let marketName = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);
  const rawLower = rawQuery.toLowerCase();
  const explicitMarket = listAllMarkets().find(
    (m) => rawLower.includes(m.name.toLowerCase()) || rawLower.includes(m.district.toLowerCase())
  );
  let targetMarket = explicitMarket ?? null;

  if (record) {
    const analysis = analyzeNearbyCropMarkets(record, loc, 1);
    const modalPerQtl = analysis.nearest?.modalPrice || record.modalPrice || 2200;
    ratePerCrate = Math.round((modalPerQtl / 100) * CRATE_KG);
    if (!targetMarket && analysis.nearest?.market) {
      targetMarket = analysis.nearest.market;
    }
    if (targetMarket) {
      marketName = getLocalizedMarketName(targetMarket, lang);
    }
  }

  // Auto-use real road drive hours (OSRM with 1.25x road-factor fallback) when farmer didn't specify trip hours
  let effectiveTripHours = parsed.tripHours;
  if (!parsed.hasExplicitTripHours && targetMarket) {
    try {
      const route = await getRoadRoute(
        loc.latitude,
        loc.longitude,
        targetMarket.lat,
        targetMarket.lon
      );
      if (route.durationMinutes > 0) {
        effectiveTripHours = Math.max(
          0.5,
          Math.min(24, Math.round((route.durationMinutes / 60) * 10) / 10)
        );
      }
    } catch {
      // Keep default trip hours on unexpected error
    }
  }

  const shrinkagePct = computeShrinkagePct(parsed.cropId, tempC, humidity, effectiveTripHours);
  const retainFactor = 1 - shrinkagePct / 100;

  // Unsorted Mixed Rate typically suffers a 14% buyer discount + higher mixed-lot spoilage (+2% extra bruising)
  const mixedRate = Math.round(ratePerCrate * 0.86);
  const mixedRetain = Math.max(0.75, retainFactor - 0.02);
  const mixedTotal = Math.round(parsed.totalCrates * mixedRate * mixedRetain);

  // Sorted Grades: Grade A (+18%), Grade B (-5%), Small/C (-32%)
  const rateA = Math.round(ratePerCrate * 1.18);
  const rateB = Math.round(ratePerCrate * 0.95);
  const rateC = Math.round(ratePerCrate * 0.68);
  const sortedGrossTotal = Math.round(
    (parsed.gradeACrates * rateA + parsed.gradeBCrates * rateB + parsed.gradeCCrates * rateC) *
      retainFactor
  );
  const sortingLabourCost = Math.round(parsed.totalCrates * SORTING_LABOUR_PER_CRATE);
  const sortedNetTotal = Math.max(0, sortedGrossTotal - sortingLabourCost);
  const extraProfit = sortedNetTotal - mixedTotal;
  const recommendSort = extraProfit > 0;

  const card: SuggestedGradeSplitCard = {
    cropId: parsed.cropId,
    cropName,
    totalCrates: parsed.totalCrates,
    gradeACrates: parsed.gradeACrates,
    gradeBCrates: parsed.gradeBCrates,
    gradeCCrates: parsed.gradeCCrates,
    tripHours: effectiveTripHours,
    tempC,
    humidity,
    shrinkagePct,
    mixedTotal,
    sortedGrossTotal,
    sortingLabourCost,
    sortedNetTotal,
    extraProfit,
    recommendSort,
    gradeLotSlipText: '',
  };
  card.gradeLotSlipText = buildGradeLotWhatsAppSlip(card, marketName, lang);

  let text = '';
  switch (lang) {
    case 'kn-IN':
      text =
        `${cropName} ಗ್ರೇಡ್-ವಿಭಜನೆ ಲಾಭ ಲೆಕ್ಕ (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• ಬಿಸಿಲು ಸಾಗಾಟ ನಷ್ಟ: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours} ಗಂಟೆ ಪ್ರಯಾಣ)\n` +
        `• ಮಿಶ್ರ ಮಾರಾಟ (ವಿಂಗಡಿಸದೆ): ${formatINR(mixedTotal)}\n` +
        `• ಗ್ರೇಡ್ ವಿಂಗಡಿಸಿ ಮಾರಾಟ (ಕೂಲಿ ${formatINR(sortingLabourCost)} ಕಳೆದು): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• ಸಲಹೆ: ಗ್ರೇಡ್ ವಿಂಗಡಿಸಿ ಮಾರಿದರೆ ${formatINR(extraProfit)} ಹೆಚ್ಚುವರಿ ಲಾಭ ಸಿಗುತ್ತದೆ.`
          : `• ಸಲಹೆ: ಈ ದರದಲ್ಲಿ ಮಿಶ್ರ ಮಾರಾಟವೇ ಸೂಕ್ತ.`);
      break;
    case 'kn-en':
      text =
        `${cropName} Grade-Split Profit (${parsed.totalCrates} crates · ${marketName}):\n` +
        `• Transit heat shrinkage: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours}h trip)\n` +
        `• Unsorted Mixed Sale: ${formatINR(mixedTotal)}\n` +
        `• Sorted Grade A/B/C Net (after ${formatINR(sortingLabourCost)} sorting): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• Verdict: Sort maadi maaridre ${formatINR(extraProfit)} extra profit sigutte.`
          : `• Verdict: Ee lot ge mixed sale ok ide.`);
      break;
    case 'te-IN':
      text =
        `${cropName} గ్రేడ్-విభజన లాభ లెక్క (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• ప్రయాణ వేడి తరుగు: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours} గంటలు)\n` +
        `• కలగలిపి అమ్మకం: ${formatINR(mixedTotal)}\n` +
        `• గ్రేడ్ వేరు చేసి నికర విలువ (కూలి ${formatINR(sortingLabourCost)} పోను): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• సలహా: గ్రేడ్ వేరు చేసి అమ్మితే ${formatINR(extraProfit)} అదనపు లాభం వస్తుంది.`
          : `• సలహా: ఈ ధరలో కలగలిపి అమ్మడమే మేలు.`);
      break;
    case 'ta-IN':
      text =
        `${cropName} தரம் பிரிப்பு லாபக் கணக்கு (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• பயண வெப்ப எடை இழப்பு: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours} மணி)\n` +
        `• கலப்பு விற்பனை: ${formatINR(mixedTotal)}\n` +
        `• தரம் பிரித்த நிகர மதிப்பு (கூலி ${formatINR(sortingLabourCost)} கழித்து): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• பரிந்துரை: தரம் பிரித்து விற்றால் ${formatINR(extraProfit)} கூடுதல் லாபம் கிடைக்கும்.`
          : `• பரிந்துரை: இந்த விலையில் கலப்பு விற்பனையே போதுமானது.`);
      break;
    case 'ml-IN':
      text =
        `${cropName} ഗ്രേഡ്-വിഭജന ലാഭ കണക്ക് (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• യാത്രാ ചൂട് കുറവ്: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours} മണിക്കൂർ)\n` +
        `• മിക്സഡ് വിൽപ്പന: ${formatINR(mixedTotal)}\n` +
        `• ഗ്രേഡ് വേർതിരിച്ച തുക (കൂലി ${formatINR(sortingLabourCost)} കുറച്ച്): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• നിർദ്ദേശം: ഗ്രേഡ് തിരിച്ചു വിറ്റാൽ ${formatINR(extraProfit)} അധിക ലാഭം നേടാം.`
          : `• നിർദ്ദേശം: ഈ നിരക്കിൽ മിക്സഡ് വിൽപ്പന മതിയാകും.`);
      break;
    case 'hi-IN':
      text =
        `${cropName} ग्रेड-छंटाई लाभ हिसाब (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• यात्रा गर्मी वजन हानि: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours} घंटे)\n` +
        `• बिना छंटाई (मिक्स बिक्री): ${formatINR(mixedTotal)}\n` +
        `• ग्रेड छंटाई शुद्ध बिक्री (मजदूरी ${formatINR(sortingLabourCost)} काटकर): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• सलाह: ग्रेड छंटाई करके बेचने से ${formatINR(extraProfit)} अतिरिक्त लाभ होगा।`
          : `• सलाह: इस भाव में मिक्स बिक्री ठीक रहेगी।`);
      break;
    default:
      text =
        `${cropName} Sort vs. Mixed Profit (${parsed.totalCrates} ${u.crates} · ${marketName}):\n` +
        `• Transit Heat Shrinkage: ${shrinkagePct}% (${tempC}°C, ${effectiveTripHours}h trip)\n` +
        `• Unsorted Mixed Sale: ${formatINR(mixedTotal)}\n` +
        `• Sorted Grade A/B/C Net (minus ${formatINR(sortingLabourCost)} sorting): ${formatINR(sortedNetTotal)}\n` +
        (recommendSort
          ? `• Verdict: Sorting earns ${formatINR(extraProfit)} extra profit.`
          : `• Verdict: Selling mixed is fine for this lot.`);
  }

  const shareLabelByLang: Record<VaaniLang, string> = {
    'en-IN': 'WhatsApp Grade-Lot Card',
    'kn-IN': 'ವಾಟ್ಸಾಪ್ ಗ್ರೇಡ್ ಕಾರ್ಡ್',
    'kn-en': 'WhatsApp Grade-Lot Card',
    'te-IN': 'వాట్సాప్ గ్రేడ్ కార్డ్',
    'ta-IN': 'வாட்ஸ்அப் தரம் அட்டை',
    'ml-IN': 'വാട്ട്‌സ്ആപ്പ് ഗ്രേഡ് കാർഡ്',
    'hi-IN': 'व्हाट्सएप ग्रेड कार्ड',
  };

  return {
    intent: 'grade_split',
    text,
    spokenText: text,
    sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
    trustBadge: 'calculator',
    suggestedGradeSplit: card,
    shareText: card.gradeLotSlipText,
    shareLabel: shareLabelByLang[lang] || shareLabelByLang['en-IN'],
  };
}
