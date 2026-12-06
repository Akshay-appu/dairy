import type {
  CustomerKitchenItem,
  MonthlyMilkmanSummary,
} from '../db/customerHubRepo';
import type { PassportPhiStatus } from '../db/passportRepo';
import {
  buildUpiPayUri,
  formatUpiPaymentSection,
  getUpiSettings,
  type UpiSettings,
} from '../services/upiService';
import { normalizeIndicDigits } from '../utils/billing';
import { formatINR, todayDateString } from '../utils/format';
import {
  CROP_FRESHNESS_BY_ID,
  CROP_FRESHNESS_GUIDE,
  getCustomerHubUiStrings,
  getFssaiDartTests,
  type CropFreshnessEntry,
} from './customerHubI18n';
import { addDaysToYmd, diffDaysYmd } from './dairyShieldEngine';
import type { VaaniLedgerContext } from './localLedgerService';
import {
  DEFAULT_VAANI_LOCATION,
  localizePlaceLabel,
} from './locationService';
import {
  analyzeNearbyCropMarketsWithRoadRouting,
  fetchLiveAgmarknetPrices,
  getLocalizedCropName,
  getLocalizedMarketName,
  lookupMandiPrice,
} from './mandiService';
import type {
  SuggestedCustomerHubCard,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';
import {
  getLocalizedUnits,
  localizeCropByNameOrId,
  localizeMarketByIdOrName,
  matchAnyCropInText,
} from './vaaniI18n';
import type { WeatherSummary } from './weatherService';

export const FSSAI_HELPLINE_TEL = 'tel:1800112100';
export const FSSAI_WHATSAPP_URL = 'https://wa.me/919868686868';
export const FSSAI_CONNECT_URL = 'https://foscos.fssai.gov.in/consumergrievance';

export const SAMPLE_SAFE_HARVEST_QR = [
  'BHOOMISHAKTI SAFE-HARVEST PASSPORT',
  'ID: SHP-20261206-K8M4',
  'Crop: Tomato (Grade A)',
  'Qty: 20 crates',
  `Harvest: ${todayDateString()}`,
  'Farmer: Manjunath Gowda',
  'Location: Bangarapet, Kolar',
  'PHI Status: VERIFIED SAFE (PHI Passed)',
  'Last Spray: Neem oil / Bio-spray (2026-12-01, PHI 2d)',
].join('\n');

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ============================================================================
// TOOL 1: FAIR-PRICE RADAR (Mandi-to-Kitchen Price Check + Top 3 Value Crops)
// ============================================================================

export type FairPriceVerdict = 'great_deal' | 'fair_price' | 'slightly_high' | 'overpriced';

export interface FairPriceEvaluation {
  cropId: string;
  cropName: string;
  marketName: string;
  distanceKm: number | null;
  mandiModalPerQtl: number;
  mandiModalPerKg: number;
  fairMinPerKg: number;
  fairMaxPerKg: number;
  quotedRetailPerKg: number | null;
  verdict: FairPriceVerdict | null;
  verdictLabel: string;
  savingsTip: string;
  trustBadge: 'agmarknet_live' | 'mandi_reference';
  spokenSummary: string;
}

export interface SeasonalValueCrop {
  cropId: string;
  cropName: string;
  mandiModalPerKg: number;
  fairMinPerKg: number;
  fairMaxPerKg: number;
  marketName: string;
}

const SEASONAL_VEG_CANDIDATE_IDS = [
  'tomato',
  'onion',
  'potato',
  'cabbage',
  'carrot',
  'beans',
  'green-chilli',
  'banana',
];

function computeFairPriceVerdict(
  quotedPerKg: number,
  fairMin: number,
  fairMax: number
): FairPriceVerdict {
  if (quotedPerKg <= fairMin) return 'great_deal';
  if (quotedPerKg <= fairMax) return 'fair_price';
  if (quotedPerKg <= Math.round(fairMax * 1.18)) return 'slightly_high';
  return 'overpriced';
}

function formatFairPriceSavingsTip(params: {
  cropName: string;
  quotedPerKg: number | null;
  fairMin: number;
  fairMax: number;
  mandiModalPerKg: number;
  marketName: string;
  verdict: FairPriceVerdict | null;
  lang: VaaniLang;
}): string {
  const { cropName, quotedPerKg, fairMin, fairMax, mandiModalPerKg, marketName, verdict, lang } =
    params;
  const overBy = quotedPerKg !== null ? Math.max(0, Math.round(quotedPerKg - fairMax)) : 0;
  const saveBelow = quotedPerKg !== null ? Math.max(0, Math.round(fairMin - quotedPerKg)) : 0;

  if (quotedPerKg === null || verdict === null) {
    switch (lang) {
      case 'kn-IN':
        return `${marketName} ಸಗಟು ದರ ₹${mandiModalPerKg}/ಕೆಜಿ ಆಧಾರದ ಮೇಲೆ ${cropName} ನ್ಯಾಯಯುತ ಚಿಲ್ಲರೆ ದರ ₹${fairMin}–₹${fairMax}/ಕೆಜಿ.`;
      case 'kn-en':
        return `${marketName} wholesale rate ₹${mandiModalPerKg}/kg prakara ${cropName} fair retail price ₹${fairMin}–₹${fairMax}/kg.`;
      case 'te-IN':
        return `${marketName} హోల్‌సేల్ ధర ₹${mandiModalPerKg}/కిలో ప్రకారం ${cropName} సరైన రిటైల్ ధర ₹${fairMin}–₹${fairMax}/కిలో.`;
      case 'ta-IN':
        return `${marketName} மொத்த விலை ₹${mandiModalPerKg}/கிலோ அடிப்படையில் ${cropName} நியாய சில்லறை விலை ₹${fairMin}–₹${fairMax}/கிலோ.`;
      case 'ml-IN':
        return `${marketName} മൊത്തവില ₹${mandiModalPerKg}/കിലോ പ്രകാരം ${cropName} ന്യായമായ ചില്ലറ വില ₹${fairMin}–₹${fairMax}/കിലോ.`;
      case 'hi-IN':
        return `${marketName} थोक भाव ₹${mandiModalPerKg}/किलो के अनुसार ${cropName} का उचित फुटकर दाम ₹${fairMin}–₹${fairMax}/किलो है।`;
      default:
        return `Based on ${marketName} APMC wholesale ₹${mandiModalPerKg}/kg, fair retail for ${cropName} is ₹${fairMin}–₹${fairMax}/kg.`;
    }
  }

  switch (lang) {
    case 'kn-IN':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/ಕೆಜಿ ಉತ್ತಮ ಬೆಲೆ! ಸಾಮಾನ್ಯ ಚಿಲ್ಲರೆಗಿಂತ ಕಿಲೋಗೆ ₹${Math.max(2, saveBelow)} ಉಳಿತಾಯ.`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/ಕೆಜಿ ನ್ಯಾಯಯುತ ದರದಲ್ಲಿದೆ (₹${fairMin}–₹${fairMax}/ಕೆಜಿ ಒಳಗೆ).`;
      }
      return `${cropName} ₹${quotedPerKg}/ಕೆಜಿ ನ್ಯಾಯಯುತ ದರ ₹${fairMax}/ಕೆಜಿಗಿಂತ ₹${overBy} ಹೆಚ್ಚು — ಕಡಿಮೆ ಕೇಳಿ ಅಥವಾ ಪಕ್ಕದ ಅಂಗಡಿ ನೋಡಿ.`;
    case 'kn-en':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/kg super deal ide! Normal retail ginta ₹${Math.max(2, saveBelow)}/kg saving.`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/kg fair price range (₹${fairMin}–₹${fairMax}/kg) olage ide.`;
      }
      return `${cropName} ₹${quotedPerKg}/kg fair max ₹${fairMax}/kg ginta ₹${overBy} jaasti ide — bargain maadi athava bere stall check maadi.`;
    case 'te-IN':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/కిలో అద్భుతమైన ధర! రిటైల్ కంటే కిలోకు ₹${Math.max(2, saveBelow)} ఆదా.`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/కిలో సరైన ధర పరిధిలో (₹${fairMin}–₹${fairMax}/కిలో) ఉంది.`;
      }
      return `${cropName} ₹${quotedPerKg}/కిలో సరైన గరిష్ట ధర ₹${fairMax}/కిలో కంటే ₹${overBy} ఎక్కువ — బేరం చేయండి లేదా పక్క దుకాణం చూడండి.`;
    case 'ta-IN':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/கிலோ சிறந்த விலை! வழக்கமான சில்லறையை விட கிலோவுக்கு ₹${Math.max(2, saveBelow)} சேமிப்பு.`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/கிலோ நியாய விலை வரம்பில் (₹${fairMin}–₹${fairMax}/கிலோ) உள்ளது.`;
      }
      return `${cropName} ₹${quotedPerKg}/கிலோ நியாய வரம்பு ₹${fairMax}/கிலோவை விட ₹${overBy} அதிகம் — விலை பேசிப் பார்க்கவும்.`;
    case 'ml-IN':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/കിലോ മികച്ച വിലയാണ്! സാധാരണ ചില്ലറയേക്കാൾ കിലോയ്ക്ക് ₹${Math.max(2, saveBelow)} ലാഭം.`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/കിലോ ന്യായവില പരിധിയിൽ (₹${fairMin}–₹${fairMax}/കിലോ) ആണ്.`;
      }
      return `${cropName} ₹${quotedPerKg}/കിലോ ന്യായമായ ₹${fairMax}/കിലോയേക്കാൾ ₹${overBy} കൂടുതലാണ് — വില കുറച്ചു ചോദിക്കുക.`;
    case 'hi-IN':
      if (verdict === 'great_deal') {
        return `${cropName} ₹${quotedPerKg}/किलो बढ़िया सौदा है! सामान्य फुटकर से प्रति किलो ₹${Math.max(2, saveBelow)} बचत।`;
      }
      if (verdict === 'fair_price') {
        return `${cropName} ₹${quotedPerKg}/किलो उचित फुटकर दायरे (₹${fairMin}–₹${fairMax}/किलो) में है।`;
      }
      return `${cropName} ₹${quotedPerKg}/किलो उचित दाम ₹${fairMax}/किलो से ₹${overBy} अधिक है — मोलभाव करें या दूसरी दुकान देखें।`;
    default:
      if (verdict === 'great_deal') {
        return `₹${quotedPerKg}/kg for ${cropName} is a great deal — saving about ₹${Math.max(2, saveBelow)}/kg below typical retail.`;
      }
      if (verdict === 'fair_price') {
        return `₹${quotedPerKg}/kg for ${cropName} is right inside the fair retail band (₹${fairMin}–₹${fairMax}/kg).`;
      }
      return `₹${quotedPerKg}/kg for ${cropName} is ₹${overBy}/kg above the fair retail ceiling of ₹${fairMax}/kg — bargain down or compare a nearby stall.`;
  }
}

export async function evaluateFairPrice(params: {
  cropQuery: string;
  quotedRetailPerKg?: number | null;
  userLocation?: VaaniLocation | null;
  lang: VaaniLang;
}): Promise<FairPriceEvaluation> {
  const ui = getCustomerHubUiStrings(params.lang);
  const loc = params.userLocation ?? DEFAULT_VAANI_LOCATION;
  const matched = matchAnyCropInText(params.cropQuery);
  const offlineRecord =
    lookupMandiPrice(matched?.cropId || params.cropQuery) ?? lookupMandiPrice('tomato')!;
  const cropId = matched?.cropId ?? offlineRecord.id;
  const cropName = localizeCropByNameOrId(cropId, params.lang);

  let mandiModalPerQtl = offlineRecord.modalPrice;
  let marketName = localizeMarketByIdOrName(offlineRecord.market, params.lang);
  let distanceKm: number | null = null;
  let trustBadge: 'agmarknet_live' | 'mandi_reference' = 'mandi_reference';

  const liveRes = await fetchLiveAgmarknetPrices(loc, offlineRecord.crop).catch(() => ({
    records: [],
    isLive: false,
    trustBadge: 'mandi_reference' as const,
  }));

  if (liveRes.isLive && liveRes.records.length > 0) {
    const liveRec = liveRes.records[0];
    mandiModalPerQtl = liveRec.modalPrice;
    marketName = localizeMarketByIdOrName(liveRec.market, params.lang);
    trustBadge = 'agmarknet_live';
  } else {
    const routed = await analyzeNearbyCropMarketsWithRoadRouting(offlineRecord, loc, 3);
    mandiModalPerQtl = routed.nearest.modalPrice;
    marketName = getLocalizedMarketName(routed.nearest.market, params.lang);
    distanceKm = routed.nearest.distanceKm;
  }

  const mandiModalPerKg = Math.max(1, Math.round(mandiModalPerQtl / 100));
  const fairMinPerKg = Math.max(mandiModalPerKg + 2, Math.round(mandiModalPerKg * 1.25));
  const fairMaxPerKg = Math.max(fairMinPerKg + 2, Math.round(mandiModalPerKg * 1.48));

  const quoted =
    typeof params.quotedRetailPerKg === 'number' &&
    Number.isFinite(params.quotedRetailPerKg) &&
    params.quotedRetailPerKg > 0
      ? Math.round(params.quotedRetailPerKg)
      : null;

  const verdict =
    quoted !== null ? computeFairPriceVerdict(quoted, fairMinPerKg, fairMaxPerKg) : null;

  const verdictLabel =
    verdict === 'great_deal'
      ? ui.verdictGreatDeal
      : verdict === 'fair_price'
        ? ui.verdictFairPrice
        : verdict === 'slightly_high'
          ? ui.verdictSlightlyHigh
          : verdict === 'overpriced'
            ? ui.verdictOverpriced
            : ui.expectedFairRangeLabel;

  const savingsTip = formatFairPriceSavingsTip({
    cropName,
    quotedPerKg: quoted,
    fairMin: fairMinPerKg,
    fairMax: fairMaxPerKg,
    mandiModalPerKg,
    marketName,
    verdict,
    lang: params.lang,
  });

  const spokenSummary =
    verdict !== null
      ? `${verdictLabel}. ${savingsTip}`
      : `${cropName}: ${savingsTip}`;

  return {
    cropId,
    cropName,
    marketName,
    distanceKm,
    mandiModalPerQtl,
    mandiModalPerKg,
    fairMinPerKg,
    fairMaxPerKg,
    quotedRetailPerKg: quoted,
    verdict,
    verdictLabel,
    savingsTip,
    trustBadge,
    spokenSummary,
  };
}

export async function getTopSeasonalValueCrops(
  userLocation: VaaniLocation | null | undefined,
  lang: VaaniLang,
  limit: number = 3
): Promise<SeasonalValueCrop[]> {
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const rows: SeasonalValueCrop[] = [];
  for (const id of SEASONAL_VEG_CANDIDATE_IDS) {
    const rec = lookupMandiPrice(id);
    if (!rec) continue;
    const routed = await analyzeNearbyCropMarketsWithRoadRouting(rec, loc, 1);
    const modalKg = Math.max(1, Math.round(routed.nearest.modalPrice / 100));
    rows.push({
      cropId: rec.id,
      cropName: getLocalizedCropName(rec, lang),
      mandiModalPerKg: modalKg,
      fairMinPerKg: Math.max(modalKg + 2, Math.round(modalKg * 1.25)),
      fairMaxPerKg: Math.max(modalKg + 4, Math.round(modalKg * 1.48)),
      marketName: getLocalizedMarketName(routed.nearest.market, lang),
    });
  }
  return rows.sort((a, b) => a.mandiModalPerKg - b.mandiModalPerKg).slice(0, limit);
}

// ============================================================================
// TOOL 2: PURE-PLATE (FSSAI DART Audio + Farmer Safe-Harvest QR Verifier)
// ============================================================================

export interface VerifiedSafeHarvestPassport {
  passportCode: string;
  cropName: string;
  grade: string;
  quantityLabel: string;
  harvestDate: string;
  farmerName: string;
  villageLocation: string;
  contactPhone: string | null;
  phiStatus: PassportPhiStatus;
  lastSprayChemical: string | null;
  lastSprayDate: string | null;
  phiDays: number | null;
  clearanceDate: string | null;
  note: string | null;
}

export function verifySafeHarvestQrPayload(rawPayload: string): VerifiedSafeHarvestPassport | null {
  const clean = (rawPayload || '').trim();
  if (!clean) return null;

  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const fields: Record<string, string> = {};
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[\s*•\-–—]+/, '').trim();
    const idx = line.indexOf(':');
    if (idx > 0 && idx < 32) {
      const k = line.slice(0, idx).replace(/\*/g, '').trim().toLowerCase();
      const v = line.slice(idx + 1).replace(/^\*+|\*+$/g, '').trim();
      if (v) fields[k] = v;
    }
  }

  const hasPassportMarker =
    /BHOOMISHAKTI\s+SAFE-HARVEST\s+PASSPORT/i.test(clean) ||
    /SHP-\d{8}-[A-Z0-9]+/i.test(clean) ||
    (Boolean(fields.crop) && Boolean(fields['phi status'] || fields.farmer));

  if (!hasPassportMarker) return null;

  const idMatch = /(SHP-\d{8}-[A-Z0-9]+)/i.exec(clean);
  const passportCode = fields.id || idMatch?.[1] || 'SHP-VERIFIED';

  const rawCrop = fields.crop || '';
  const cropGradeMatch = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(rawCrop);
  const cropName = (cropGradeMatch ? cropGradeMatch[1] : rawCrop).trim() || 'Produce';
  const grade = (cropGradeMatch ? cropGradeMatch[2] : 'Grade A').trim();

  const quantityLabel = fields.qty || fields.quantity || '';
  const harvestDate = fields.harvest || fields['harvest date'] || todayDateString();
  const farmerName = fields.farmer || '';
  const villageLocation = fields.location || fields.village || '';
  const contactPhone = fields.phone || null;
  const rawPhiStatus = (fields['phi status'] || '').toLowerCase();

  let phiStatus: PassportPhiStatus = 'no_spray';
  if (/wait|warning|active/.test(rawPhiStatus)) {
    phiStatus = 'active_wait';
  } else if (/passed|verified\s+safe/.test(rawPhiStatus)) {
    phiStatus = 'passed';
  } else if (/zero|no\s+spray/.test(rawPhiStatus)) {
    phiStatus = 'no_spray';
  }

  let lastSprayChemical: string | null = null;
  let lastSprayDate: string | null = null;
  let phiDays: number | null = null;
  let clearanceDate: string | null = null;

  const rawSpray = fields['last spray'] || '';
  if (rawSpray) {
    const sprayMatch = /^(.+?)\s*\((\d{4}-\d{2}-\d{2})(?:,\s*PHI\s*(\d+)d)?\)/i.exec(rawSpray);
    if (sprayMatch) {
      lastSprayChemical = sprayMatch[1].trim();
      lastSprayDate = sprayMatch[2];
      phiDays = sprayMatch[3] ? Number(sprayMatch[3]) : null;
      if (lastSprayDate && phiDays !== null) {
        clearanceDate = addDaysToYmd(lastSprayDate, phiDays);
      }
    } else {
      lastSprayChemical = rawSpray;
    }
  }

  return {
    passportCode,
    cropName,
    grade,
    quantityLabel,
    harvestDate,
    farmerName,
    villageLocation,
    contactPhone,
    phiStatus,
    lastSprayChemical,
    lastSprayDate,
    phiDays,
    clearanceDate,
    note: fields.note || null,
  };
}

export function buildVerifiedPassportSpeech(
  p: VerifiedSafeHarvestPassport,
  lang: VaaniLang
): string {
  const crop = localizeCropByNameOrId(p.cropName, lang);
  const farmerPart = p.farmerName ? p.farmerName : '';
  const locPart = p.villageLocation ? p.villageLocation : '';
  const origin = [farmerPart, locPart].filter(Boolean).join(', ');

  if (p.phiStatus === 'active_wait') {
    const clearPart = p.clearanceDate ? ` (${p.clearanceDate})` : '';
    switch (lang) {
      case 'kn-IN':
        return `ಎಚ್ಚರಿಕೆ: ${crop} ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಕಾಯುವ ಅವಧಿ ಇನ್ನೂ ಮುಗಿದಿಲ್ಲ${clearPart}. ಖರೀದಿಸುವ ಮುನ್ನ ಪರಿಶೀಲಿಸಿ.`;
      case 'kn-en':
        return `Warning: ${crop} PHI waiting period innu mugidilla${clearPart}. Kharidisuva munche check maadi.`;
      case 'te-IN':
        return `హెచ్చరిక: ${crop} పిహెచ్ఐ సురక్షిత గడువు ఇంకా పూర్తికాలేదు${clearPart}. కొనుగోలు ముందు సరిచూడండి.`;
      case 'ta-IN':
        return `எச்சரிக்கை: ${crop} பாதுகாப்பான அறுவடை காத்திருப்பு காலம் இன்னும் முடியவில்லை${clearPart}.`;
      case 'ml-IN':
        return `മുന്നറിയിപ്പ്: ${crop} സുരക്ഷിത വിളവെടുപ്പ് കാത്തിരിപ്പ് കാലാവധി കഴിഞ്ഞിട്ടില്ല${clearPart}.`;
      case 'hi-IN':
        return `चेतावनी: ${crop} की सुरक्षित कटाई प्रतीक्षा अवधि अभी पूरी नहीं हुई है${clearPart}।`;
      default:
        return `Warning: This ${crop} lot is still within its active spray waiting period${clearPart}.`;
    }
  }

  const sprayInfo =
    p.phiStatus === 'passed' && p.clearanceDate
      ? p.clearanceDate
      : p.harvestDate;

  switch (lang) {
    case 'kn-IN':
      return `ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ: ${crop}${origin ? `, ರೈತ ${origin}` : ''}. ಕೊಯ್ಲು ದಿನಾಂಕ ${p.harvestDate}, ರಾಸಾಯನಿಕ ಸುರಕ್ಷತೆ ಪೂರ್ಣಗೊಂಡಿದೆ (${sprayInfo}).`;
    case 'kn-en':
      return `Safe-Harvest Passport verified: ${crop}${origin ? `, farmer ${origin}` : ''}. Harvest date ${p.harvestDate}, residue-safe clearance complete (${sprayInfo}).`;
    case 'te-IN':
      return `సురక్షిత కోత పాస్‌పోర్ట్ ధృవీకరించబడింది: ${crop}${origin ? `, రైతు ${origin}` : ''}. కోత తేదీ ${p.harvestDate}, రసాయన భద్రత పూర్తి (${sprayInfo}).`;
    case 'ta-IN':
      return `பாதுகாப்பான அறுவடை பாஸ்போர்ட் உறுதி: ${crop}${origin ? `, விவசாயி ${origin}` : ''}. அறுவடை தேதி ${p.harvestDate}, ரசாயன பாதுகாப்பு முடிந்தது (${sprayInfo}).`;
    case 'ml-IN':
      return `സുരക്ഷിത വിളവെടുപ്പ് പാസ്‌പോർട്ട് സ്ഥിരീകരിച്ചു: ${crop}${origin ? `, കർഷകൻ ${origin}` : ''}. വിളവെടുപ്പ് തീയതി ${p.harvestDate}, രാസ സുരക്ഷ പൂർത്തിയായി (${sprayInfo}).`;
    case 'hi-IN':
      return `सुरक्षित कटाई पासपोर्ट सत्यापित: ${crop}${origin ? `, किसान ${origin}` : ''}। कटाई तारीख ${p.harvestDate}, कीटनाशक सुरक्षा अवधि पूर्ण (${sprayInfo})।`;
    default:
      return `Safe-Harvest Passport verified for ${crop}${origin ? ` from ${origin}` : ''}. Harvested on ${p.harvestDate}, residue-safe clearance confirmed (${sprayInfo}).`;
  }
}

// ============================================================================
// TOOL 3: SMART-BASKET (Stall Bill & Change Witness + Milkman Reconciliation)
// ============================================================================

export interface StallBillItem {
  cropId: string | null;
  name: string;
  qty: number;
  unit: string;
  ratePerUnit: number;
  lineTotal: number;
}

export interface StallBillVerification {
  items: StallBillItem[];
  exactTotal: number;
  cashGiven: number | null;
  changeToReceive: number | null;
  shortfall: number | null;
  spokenSummary: string;
}

export function parseStallBillAndChange(
  rawText: string,
  lang: VaaniLang
): StallBillVerification | null {
  const normalizedDigits = normalizeIndicDigits(rawText || '').trim();
  if (!normalizedDigits) return null;

  // Extract cash given (e.g. "gave 500", "paid 200", "500 note", "500 ಕೊಟ್ಟೆ", "500 ఇచ్చా", "500 दिए")
  let cashGiven: number | null = null;
  const cashRegexes = [
    /(?:gave|paid|given|cash|note|tendered|kotte|kodutte|ichanu|iccha|koduthen|koduthu|diye|diya)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/i,
    /(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?\s*)?(?:given|gave|paid|note|ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|ఇచ్చా|ఇచ్చాను|கொடுத்தேன்|കൊടുത്തു|दिए|दिया|का\s*नोट)/i,
  ];
  let workText = normalizedDigits;
  for (const re of cashRegexes) {
    const m = re.exec(workText);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > 0) {
        cashGiven = round2(val);
        workText = workText.replace(m[0], ' ');
        break;
      }
    }
  }

  const segments = workText
    .split(/[,;\n]+|\band\b|\bmattu\b|\bಮತ್ತು\b|\bమరియు\b|\bமற்றும்\b|\bഅതും\b|\bऔर\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: StallBillItem[] = [];
  const u = getLocalizedUnits(lang);

  for (const seg of segments) {
    // Match patterns like: "2.5 kg onion at 35", "1.5 tomato @ 40", "onion 2 kg 35"
    const qtyUnitRate =
      /(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|g|gm|gms|grams?|bunch|bunches|dozen|pcs?|pieces?|l|ltr|litre|ಕೆಜಿ|ಕೆ\.ಜಿ|కిలో|கிலோ|കിലോ|किलो|किग्रा)?\s+([a-zA-Z\u0900-\u0D7F\s-]{2,26}?)\s*(?:@|at|for|rate|rs\.?|₹|ಗೆ|కు|க்கு|ന്|पर|रुपये)?\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\b/i.exec(
        seg
      );

    let qty = 0;
    let unitRaw = 'kg';
    let itemLabel = '';
    let rate = 0;

    if (qtyUnitRate) {
      qty = Number(qtyUnitRate[1]) || 0;
      unitRaw = (qtyUnitRate[2] || 'kg').toLowerCase();
      itemLabel = qtyUnitRate[3].trim();
      rate = Number(qtyUnitRate[4]) || 0;
    } else {
      const nameQtyRate =
        /([a-zA-Z\u0900-\u0D7F\s-]{2,24}?)\s+(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|g|gm|bunch|dozen|pcs?|l|ltr|ಕೆಜಿ|కిలో|கிலோ|കിലോ|किलो)?\s*(?:@|at|for|rate|₹|rs\.?)?\s*(\d+(?:\.\d+)?)\b/i.exec(
          seg
        );
      if (nameQtyRate) {
        itemLabel = nameQtyRate[1].trim();
        qty = Number(nameQtyRate[2]) || 0;
        unitRaw = (nameQtyRate[3] || 'kg').toLowerCase();
        rate = Number(nameQtyRate[4]) || 0;
      }
    }

    if (qty <= 0 || rate <= 0 || !itemLabel) continue;
    const matchedCrop = matchAnyCropInText(itemLabel);
    const displayName = matchedCrop
      ? localizeCropByNameOrId(matchedCrop.cropId, lang)
      : itemLabel.replace(/\b(at|for|rate|rupees|rs)\b/gi, '').trim();

    const isGrams = /^(g|gm|gms|gram|grams)$/.test(unitRaw);
    const effectiveQtyForPrice = isGrams ? qty / 1000 : qty;
    const lineTotal = round2(effectiveQtyForPrice * rate);
    const unitLabel = isGrams ? 'g' : u.kg;

    items.push({
      cropId: matchedCrop?.cropId ?? null,
      name: displayName || itemLabel,
      qty,
      unit: unitLabel,
      ratePerUnit: rate,
      lineTotal,
    });
  }

  if (items.length === 0) return null;

  const exactTotal = round2(items.reduce((acc, it) => acc + it.lineTotal, 0));
  const changeToReceive =
    cashGiven !== null && cashGiven >= exactTotal ? round2(cashGiven - exactTotal) : null;
  const shortfall =
    cashGiven !== null && cashGiven < exactTotal ? round2(exactTotal - cashGiven) : null;

  const itemSummary = items
    .map((it) => `${it.qty} ${it.unit} ${it.name} ${formatINR(it.lineTotal)}`)
    .join(', ');

  let spokenSummary = '';
  switch (lang) {
    case 'kn-IN':
      spokenSummary =
        `${itemSummary}. ಒಟ್ಟು ಮೊತ್ತ ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` ನೀವು ${formatINR(cashGiven!)} ಕೊಟ್ಟಿದ್ದೀರಿ, ವಾಪಸ್ ಚಿಲ್ಲರೆ ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` ಇನ್ನೂ ${formatINR(shortfall)} ಬಾಕಿ ಕೊಡಬೇಕು.`
            : '');
      break;
    case 'kn-en':
      spokenSummary =
        `${itemSummary}. Exact total ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` Neevu ${formatINR(cashGiven!)} kottiddiri, return change ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` Innu ${formatINR(shortfall)} balance kodbeku.`
            : '');
      break;
    case 'te-IN':
      spokenSummary =
        `${itemSummary}. మొత్తం ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` మీరు ${formatINR(cashGiven!)} ఇచ్చారు, తిరిగి రావలసిన చిల్లర ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` ఇంకా ${formatINR(shortfall)} చెల్లించాలి.`
            : '');
      break;
    case 'ta-IN':
      spokenSummary =
        `${itemSummary}. மொத்த தொகை ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` நீங்கள் ${formatINR(cashGiven!)} கொடுத்தீர்கள், திரும்பப் பெறும் சில்லறை ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` இன்னும் ${formatINR(shortfall)} செலுத்த வேண்டும்.`
            : '');
      break;
    case 'ml-IN':
      spokenSummary =
        `${itemSummary}. ആകെ തുക ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` നിങ്ങൾ ${formatINR(cashGiven!)} നൽകി, തിരികെ ലഭിക്കേണ്ട ബാക്കി ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` ഇനി ${formatINR(shortfall)} കൂടി നൽകണം.`
            : '');
      break;
    case 'hi-IN':
      spokenSummary =
        `${itemSummary}। कुल राशि ${formatINR(exactTotal)}।` +
        (changeToReceive !== null
          ? ` आपने ${formatINR(cashGiven!)} दिए, वापसी छुट्टा ${formatINR(changeToReceive)} है।`
          : shortfall !== null
            ? ` अभी ${formatINR(shortfall)} और देने हैं।`
            : '');
      break;
    default:
      spokenSummary =
        `${itemSummary}. Exact total is ${formatINR(exactTotal)}.` +
        (changeToReceive !== null
          ? ` Cash given ${formatINR(cashGiven!)}. Exact return change is ${formatINR(changeToReceive)}.`
          : shortfall !== null
            ? ` Balance still to pay is ${formatINR(shortfall)}.`
            : '');
  }

  return {
    items,
    exactTotal,
    cashGiven,
    changeToReceive,
    shortfall,
    spokenSummary,
  };
}

export function buildMilkmanReconciliationSlip(
  summary: MonthlyMilkmanSummary,
  lang: VaaniLang
): string {
  const ui = getCustomerHubUiStrings(lang);
  const u = getLocalizedUnits(lang);
  const vendorLine = summary.vendorName ? ` (${summary.vendorName})` : '';
  return [
    `${ui.milkmanTitle}${vendorLine} — ${summary.yearMonth}`,
    `• ${ui.milkMorningLabel}: ${summary.totalMorningLitres} ${u.litre} | ${ui.milkEveningLabel}: ${summary.totalEveningLitres} ${u.litre}`,
    `• ${ui.milkMonthlyTotalLabel}: ${summary.totalLitres} ${u.litre} (${ui.milkDeliveredDaysLabel}: ${summary.deliveredDays}, ${ui.milkSkippedDaysLabel}: ${summary.skippedDays})`,
    `• ${ui.milkRateLabel}: ₹${summary.avgRatePerLitre || 0}/${u.litre}`,
    `• ${ui.milkPayableLabel}: ${formatINR(summary.totalPayableInr)}`,
  ].join('\n');
}

// ============================================================================
// TOOL 4: FRESH-PICK & WEATHER-AWARE KITCHEN GUARD
// ============================================================================

export interface EvaluatedKitchenItem {
  item: CustomerKitchenItem;
  daysElapsed: number;
  effectiveShelfDays: number;
  daysLeft: number;
  urgency: 'cook_today' | 'use_soon' | 'fresh' | 'used';
  storageTip: string;
}

export function getCropFreshnessEntry(cropQueryOrId: string): CropFreshnessEntry {
  const matched = matchAnyCropInText(cropQueryOrId);
  const byId = CROP_FRESHNESS_BY_ID.get(matched?.cropId || cropQueryOrId.toLowerCase());
  return byId ?? CROP_FRESHNESS_GUIDE[0];
}

export function evaluateKitchenItemFreshness(
  item: CustomerKitchenItem,
  weather: WeatherSummary | null,
  todayYmd: string,
  lang: VaaniLang
): EvaluatedKitchenItem {
  const entry = getCropFreshnessEntry(item.cropName);
  const daysElapsed = Math.max(0, diffDaysYmd(item.boughtDate, todayYmd));
  const baseShelf =
    item.shelfDays > 0
      ? item.shelfDays
      : item.storageMode === 'fridge'
        ? entry.fridgeShelfDays
        : entry.roomShelfDays;

  const isHotOrHumid = Boolean(weather && (weather.tempC >= 32 || weather.humidity >= 78));
  let weatherFactor = 1.0;
  if (isHotOrHumid && item.storageMode === 'room') {
    weatherFactor = entry.heatSensitive ? 0.65 : 0.85;
  } else if (isHotOrHumid && item.storageMode === 'fridge' && entry.heatSensitive) {
    weatherFactor = 0.9;
  }

  const effectiveShelfDays = Math.max(1, Math.round(baseShelf * weatherFactor));
  const daysLeft = effectiveShelfDays - daysElapsed;

  let urgency: 'cook_today' | 'use_soon' | 'fresh' | 'used' = 'fresh';
  if (item.status === 'used') {
    urgency = 'used';
  } else if (daysLeft <= 1) {
    urgency = 'cook_today';
  } else if (daysLeft <= 2) {
    urgency = 'use_soon';
  }

  return {
    item,
    daysElapsed,
    effectiveShelfDays,
    daysLeft,
    urgency,
    storageTip: entry.storeTip[lang] || entry.storeTip['en-IN'],
  };
}

export function buildCookFirstSpeech(
  evaluated: EvaluatedKitchenItem[],
  lang: VaaniLang
): string {
  const urgent = evaluated.filter((e) => e.urgency === 'cook_today');
  const soon = evaluated.filter((e) => e.urgency === 'use_soon');

  if (urgent.length === 0 && soon.length === 0) {
    switch (lang) {
      case 'kn-IN':
        return 'ನಿಮ್ಮ ಅಡುಗೆಮನೆಯ ಎಲ್ಲಾ ತರಕಾರಿಗಳು ಇಂದು ತಾಜಾವಾಗಿವೆ.';
      case 'kn-en':
        return 'Nimma kitchen nalli iruva ella tarkarigalu indu fresh aagive.';
      case 'te-IN':
        return 'మీ వంటగదిలోని కూరగాయలన్నీ ఈరోజు తాజాగా ఉన్నాయి.';
      case 'ta-IN':
        return 'உங்கள் சமையலறையில் உள்ள காய்கறிகள் அனைத்தும் இன்று புதிதாக உள்ளன.';
      case 'ml-IN':
        return 'നിങ്ങളുടെ അടുക്കളയിലെ എല്ലാ പച്ചക്കറികളും ഇന്ന് പുതിയതാണ്.';
      case 'hi-IN':
        return 'आपकी रसोई की सभी सब्जियाँ आज ताज़ा हैं।';
      default:
        return 'All tracked items in your kitchen look fresh today.';
    }
  }

  const urgentNames = urgent.map((e) => e.item.cropName).join(', ');
  const soonNames = soon.map((e) => e.item.cropName).join(', ');

  switch (lang) {
    case 'kn-IN':
      return (
        (urgentNames ? `ಇಂದೇ ಅಡುಗೆ ಮಾಡಿ: ${urgentNames}. ` : '') +
        (soonNames ? `ಮುಂದಿನ 2 ದಿನಗಳಲ್ಲಿ ಬಳಸಿ: ${soonNames}.` : '')
      ).trim();
    case 'kn-en':
      return (
        (urgentNames ? `Inde cook maadi: ${urgentNames}. ` : '') +
        (soonNames ? `Mundina 2 dinadalli use maadi: ${soonNames}.` : '')
      ).trim();
    case 'te-IN':
      return (
        (urgentNames ? `ఈరోజే వండండి: ${urgentNames}. ` : '') +
        (soonNames ? `త్వరగా వాడండి: ${soonNames}.` : '')
      ).trim();
    case 'ta-IN':
      return (
        (urgentNames ? `இன்றே சமைக்கவும்: ${urgentNames}. ` : '') +
        (soonNames ? `விரைவில் பயன்படுத்தவும்: ${soonNames}.` : '')
      ).trim();
    case 'ml-IN':
      return (
        (urgentNames ? `ഇന്നുതന്നെ പാകം ചെയ്യുക: ${urgentNames}. ` : '') +
        (soonNames ? `വേഗം ഉപയോഗിക്കുക: ${soonNames}.` : '')
      ).trim();
    case 'hi-IN':
      return (
        (urgentNames ? `आज ही पकाएं: ${urgentNames}। ` : '') +
        (soonNames ? `जल्दी उपयोग करें: ${soonNames}।` : '')
      ).trim();
    default:
      return (
        (urgentNames ? `Cook today to avoid waste: ${urgentNames}. ` : '') +
        (soonNames ? `Use within 2 days: ${soonNames}.` : '')
      ).trim();
  }
}

// ============================================================================
// TOOL 5: NEIGHBOUR BULK-SPLIT (Direct Crate Pool + 0%-Fee UPI Collection)
// ============================================================================

export interface BulkSplitMemberInput {
  name: string;
  kg: number;
}

export interface BulkSplitMemberResult {
  name: string;
  kg: number;
  shareAmount: number;
  upiPayUri: string;
}

export interface NeighbourBulkSplitResult {
  cropName: string;
  totalKg: number;
  totalCost: number;
  ratePerKg: number;
  estimatedRetailPerKg: number | null;
  totalRetailSavings: number;
  members: BulkSplitMemberResult[];
  whatsappSlipText: string;
  spokenSummary: string;
}

export function parseNeighbourBulkSplitQuery(rawText: string): {
  cropQuery: string;
  totalKg: number;
  totalCost: number;
  members: BulkSplitMemberInput[];
} | null {
  const clean = normalizeIndicDigits(rawText || '').trim();
  if (!clean) return null;

  const cropMatch = matchAnyCropInText(clean);
  const cropQuery = cropMatch?.cropId || 'tomato';

  const costMatch =
    /(?:crate|bag|box|lot|total|cost|for|rs\.?|₹)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?|rs|₹)?/i.exec(
      clean
    ) || /(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|₹|ರೂಪಾಯಿ|రూపాయలు|ரூபாய்|രൂപ|रुपये)/i.exec(clean);

  const memberMatches = Array.from(
    clean.matchAll(
      /([A-Za-z\u0900-\u0D7F]{2,20})\s*(?:takes?|wants?|:|-)?\s*(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|ಕೆಜಿ|కిలో|கிலோ|കിലോ|किलो)/gi
    )
  );

  const stopNames = new Set([
    'crate', 'bag', 'box', 'total', 'bulk', 'split', 'share', 'pool', 'rupees',
    'tomato', 'onion', 'potato', 'beans', 'carrot', 'cabbage', 'banana', 'mango',
  ]);

  const members: BulkSplitMemberInput[] = [];
  for (const m of memberMatches) {
    const nm = m[1].trim();
    const kg = Number(m[2]) || 0;
    if (kg > 0 && !stopNames.has(nm.toLowerCase())) {
      members.push({ name: nm, kg });
    }
  }

  const totalKgExplicitMatch =
    /^[^:]*?(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|ಕೆಜಿ|కిలో|கிலோ|കിലോ|किलो)/i.exec(clean);
  const sumMemberKg = round2(members.reduce((s, m) => s + m.kg, 0));
  const totalKg =
    sumMemberKg > 0
      ? sumMemberKg
      : totalKgExplicitMatch
        ? Number(totalKgExplicitMatch[1]) || 0
        : 0;
  const totalCost = costMatch ? Number(costMatch[1]) || 0 : 0;

  if (totalCost <= 0 || totalKg <= 0 || members.length === 0) {
    return null;
  }

  return {
    cropQuery,
    totalKg,
    totalCost,
    members,
  };
}

export function computeNeighbourBulkSplit(params: {
  cropName: string;
  totalKg: number;
  totalCost: number;
  members: BulkSplitMemberInput[];
  estimatedRetailPerKg?: number | null;
  upiSettings?: UpiSettings | null;
  lang: VaaniLang;
}): NeighbourBulkSplitResult {
  const ui = getCustomerHubUiStrings(params.lang);
  const u = getLocalizedUnits(params.lang);
  const validMembers = params.members.filter((m) => m.name.trim() && m.kg > 0);
  const memberKgSum = round2(validMembers.reduce((s, m) => s + m.kg, 0));
  const totalKg = memberKgSum > 0 ? memberKgSum : Math.max(1, params.totalKg);
  const totalCost = Math.max(0, round2(params.totalCost));
  const ratePerKg = round2(totalCost / totalKg);

  const upiId = params.upiSettings?.upiId?.trim() || '';
  const payeeName = params.upiSettings?.payeeName?.trim() || 'Bulk Pool';

  const members: BulkSplitMemberResult[] = validMembers.map((m) => {
    const shareAmount = round2(m.kg * ratePerKg);
    const upiPayUri = upiId
      ? buildUpiPayUri({
          upiId,
          payeeName,
          amount: shareAmount,
          note: `${params.cropName} ${m.kg}kg ${m.name}`,
        })
      : '';
    return {
      name: m.name.trim(),
      kg: round2(m.kg),
      shareAmount,
      upiPayUri,
    };
  });

  const estRetail =
    typeof params.estimatedRetailPerKg === 'number' && params.estimatedRetailPerKg > 0
      ? Math.round(params.estimatedRetailPerKg)
      : null;
  const totalRetailSavings =
    estRetail !== null && estRetail > ratePerKg
      ? Math.round((estRetail - ratePerKg) * totalKg)
      : 0;

  const memberLines = members
    .map(
      (m) =>
        `• ${m.name}: ${m.kg} ${u.kg} = ${formatINR(m.shareAmount)}` +
        (m.upiPayUri ? `\n  UPI: ${m.upiPayUri}` : '')
    )
    .join('\n');

  const upiFooter = upiId
    ? `\n\n${formatUpiPaymentSection(
        {
          upiId,
          payeeName,
          amount: 0,
          note: `${params.cropName} Bulk Split`,
        },
        params.lang
      )}`
    : '';

  const savingLine =
    totalRetailSavings > 0
      ? `\n• ${ui.bulkRetailSavingLabel}: ${formatINR(totalRetailSavings)}`
      : '';

  const whatsappSlipText =
    `${ui.bulkSplitTitle}\n` +
    `• ${ui.bulkCropLabel}: ${params.cropName} (${totalKg} ${u.kg} · ${formatINR(totalCost)})\n` +
    `• ${ui.bulkRatePerKgLabel}: ${formatINR(ratePerKg)}${u.perKg}${savingLine}\n\n` +
    `${memberLines}${upiFooter}`;

  const spokenParts = members
    .map((m) => `${m.name} ${formatINR(m.shareAmount)}`)
    .join(', ');
  const spokenSummary =
    `${params.cropName} ${totalKg} ${u.kg}, ${formatINR(ratePerKg)} ${u.perKg}. ${spokenParts}.` +
    (totalRetailSavings > 0 ? ` ${ui.bulkRetailSavingLabel}: ${formatINR(totalRetailSavings)}.` : '');

  return {
    cropName: params.cropName,
    totalKg,
    totalCost,
    ratePerKg,
    estimatedRetailPerKg: estRetail,
    totalRetailSavings,
    members,
    whatsappSlipText,
    spokenSummary,
  };
}

// ============================================================================
// BS VAANI VOICE ROUTING & HANDLER FOR ALL 5 CUSTOMER HUB TOOLS
// ============================================================================

const FAIR_PRICE_RE =
  /\b(?:fair\s*price|is\s+\d+\s*(?:rs|rupees?)?\s*fair|overpriced|retail\s+price|fair\s+for|cheapest\s+veg|best\s+value\s+veg|mandi\s+to\s+kitchen)\b|ನ್ಯಾಯ\s*ದರ|ನ್ಯಾಯವೇ|ಬೆಲೆ\s*ಸರಿಯೇ|సరైన\s*ధర|ధర\s*సరైనదేనా|நியாய\s*விலை|விலை\s*சரியா|ന്യായവില|വില\s*ശരിയാണോ|सही\s*दाम|उचित\s*दाम|सही\s*है\s*क्या/i;

const DART_PURE_PLATE_RE =
  /\b(?:fssai|dart\s+test|adulterat(?:ion|ed)|pure\s*plate|pure\s+milk\s+test|test\s+milk|detergent\s+in\s+milk|malachite|sawdust\s+in\s+turmeric|verify\s+qr|safe\s+harvest\s+qr)\b|ಕಲಬೆರಕೆ|ಶುದ್ಧ\s*ಹಾಲು\s*ಪರೀಕ್ಷೆ|ಶುದ್ಧ\s*ಆಹಾರ|కల్తీ|స్వచ్ఛ\s*పాలు|கலப்பட|தூய\s*பால்|മായം|ശുദ്ധ\s*പാൽ|मिलावट|शुद्ध\s*दूध\s*जांच|शुद्ध\s*थाली/i;

const STALL_CHANGE_RE =
  /\b(?:gave\s+\d+|return\s+change|stall\s+bill|change\s+witness|milkman\s+bill|milk\s+passbook|home\s+milk\s+bill)\b|\d+\s*(?:ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|ఇచ్చా|ఇచ్చాను|கொடுத்தேன்|കൊടുത്തു|दिए|दिया)|ಹಾಲು\s*ಹಾಕುವವರ\s*ಬಿಲ್|ಮನೆ\s*ಹಾಲಿನ|ಪಾಸ್‌ಬುಕ್|ఇంటి\s*పాల\s*బిల్|வீட்டு\s*பால்\s*பில்|വീട്ടിലെ\s*പാൽ\s*ബിൽ|घर\s*का\s*दूध\s*बिल/i;

const FARMER_DAIRY_GUARD_RE =
  /\b(?:fat|snf|clr|amcs|dairy\s+profit|cow|buffalo|mastitis|fodder|silage|lactation|heat\s+stress|thi)\b|ಫ್ಯಾಟ್|ಹಸು|ಎಮ್ಮೆ|ಡೈರಿ\s*ಲಾಭ|ఫ్యాట్|ఆవు|గేదె|డెయిరీ\s*లాభం|கொழுப்பு|பசு|எருமை|பண்ணை\s*லாபம்|ഫാറ്റ്|പശു|എരുമ|ഡെയറി\s*ലാഭം|फैट|गाय|भैंस|डेयरी\s*मुनाफा/i;

const KITCHEN_GUARD_RE =
  /\b(?:kitchen\s+guard|kitchen\s+storage|how\s+to\s+store|how\s+long\s+does|cook\s+today|cook\s+first|fresh\s*pick|shelf\s*life|naturally\s+ripened|carbide)\b|ಅಡುಗೆಮನೆ\s*(?:ರಕ್ಷಣೆ|ಸಂಗ್ರಹ)|ಹೇಗೆ\s*ಸಂಗ್ರಹ|కిచెన్\s*(?:గార్డ్|నిల్వ)|சமையலறை|அடுப்பாங்கரை|കിച്ചൺ|അടുക്കള|किचन\s*गार्ड|कैसे\s*रखें|ताज़गी/i;

const BULK_SPLIT_RE =
  /\b(?:neighbour\s+bulk|bulk\s*split|group\s+buy|crate\s+pool|split\s+(?:a\s+)?crate)\b|ಗುಂಪು\s*ಖರೀದಿ|ಕ್ರೇಟ್\s*ಹಂಚಿಕೆ|గ్రూప్\s*కొనుగోలు|குழு\s*வாங்குதல்|ഗ്രൂപ്പ്\s*വാങ്ങൽ|ग्रुप\s*खरीद|क्रेट\s*बंटवारा/i;

export function hasCustomerHubSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (DART_PURE_PLATE_RE.test(combined)) return true;
  if (FARMER_DAIRY_GUARD_RE.test(combined)) return false;
  if (FAIR_PRICE_RE.test(combined)) return true;
  if (STALL_CHANGE_RE.test(combined)) return true;
  if (KITCHEN_GUARD_RE.test(combined)) return true;
  if (BULK_SPLIT_RE.test(combined)) return true;
  // Detect multi-item stall bill with cash given or neighbour bulk split
  if (parseStallBillAndChange(raw, 'en-IN')?.cashGiven != null) return true;
  if (parseNeighbourBulkSplitQuery(raw) !== null) return true;
  return false;
}

export async function handleCustomerHubVaaniQuery(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  _ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const combined = `${normalized} ${rawQuery.toLowerCase()}`;
  const ui = getCustomerHubUiStrings(lang);
  const u = getLocalizedUnits(lang);
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const locLabel = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  // 1. Neighbour Bulk-Split
  const parsedBulk = parseNeighbourBulkSplitQuery(rawQuery);
  if (BULK_SPLIT_RE.test(combined) || parsedBulk) {
    if (parsedBulk) {
      const fair = await evaluateFairPrice({
        cropQuery: parsedBulk.cropQuery,
        userLocation: loc,
        lang,
      });
      const upiSettings = await getUpiSettings();
      const split = computeNeighbourBulkSplit({
        cropName: fair.cropName,
        totalKg: parsedBulk.totalKg,
        totalCost: parsedBulk.totalCost,
        members: parsedBulk.members,
        estimatedRetailPerKg: fair.fairMaxPerKg,
        upiSettings,
        lang,
      });
      const card: SuggestedCustomerHubCard = {
        tab: 'bulk_split',
        title: ui.bulkSplitTitle,
        badgeLabel: `${formatINR(split.ratePerKg)}${u.perKg}`,
        severity: 'good',
        summary: split.spokenSummary,
        whatsappText: split.whatsappSlipText,
      };
      return {
        intent: 'customer_hub',
        text: split.whatsappSlipText,
        spokenText: split.spokenSummary,
        sources: [],
        trustBadge: 'calculator',
        suggestedCustomerHub: card,
        openCustomerHubTab: 'bulk_split',
        shareText: split.whatsappSlipText,
        shareLabel: ui.bulkShareGroupBtn,
      };
    }
    const hint = `${ui.bulkSplitTitle}: ${ui.bulkSplitSubtitle} (${ui.bulkVoicePlaceholder})`;
    return {
      intent: 'customer_hub',
      text: hint,
      spokenText: `${ui.bulkSplitTitle}. ${ui.bulkSplitSubtitle}`,
      sources: [],
      trustBadge: 'calculator',
      suggestedCustomerHub: {
        tab: 'bulk_split',
        title: ui.bulkSplitTitle,
        badgeLabel: ui.tabBulkSplit,
        severity: 'info',
        summary: ui.bulkSplitSubtitle,
      },
      openCustomerHubTab: 'bulk_split',
    };
  }

  // 2. Stall Bill & Change Witness
  const parsedStall = parseStallBillAndChange(rawQuery, lang);
  if (parsedStall || STALL_CHANGE_RE.test(combined)) {
    if (parsedStall) {
      const lines = parsedStall.items.map(
        (it) => `• ${it.name}: ${it.qty} ${it.unit} × ₹${it.ratePerUnit} = ${formatINR(it.lineTotal)}`
      );
      const changeLine =
        parsedStall.changeToReceive !== null
          ? `\n${ui.stallCashGivenLabel}: ${formatINR(parsedStall.cashGiven!)} | ${ui.stallChangeLabel}: ${formatINR(parsedStall.changeToReceive)}`
          : parsedStall.shortfall !== null
            ? `\n${ui.stallCashGivenLabel}: ${formatINR(parsedStall.cashGiven!)} | ${ui.stallShortfallLabel}: ${formatINR(parsedStall.shortfall)}`
            : '';
      const text = `${ui.stallCalcTitle}\n${lines.join('\n')}\n${ui.stallTotalLabel}: ${formatINR(parsedStall.exactTotal)}${changeLine}`;
      return {
        intent: 'customer_hub',
        text,
        spokenText: parsedStall.spokenSummary,
        sources: [],
        trustBadge: 'calculator',
        suggestedCustomerHub: {
          tab: 'smart_basket',
          title: ui.stallCalcTitle,
          badgeLabel:
            parsedStall.changeToReceive !== null
              ? `${ui.stallChangeLabel}: ${formatINR(parsedStall.changeToReceive)}`
              : formatINR(parsedStall.exactTotal),
          severity: parsedStall.shortfall !== null ? 'caution' : 'good',
          summary: parsedStall.spokenSummary,
        },
        openCustomerHubTab: 'smart_basket',
      };
    }
    const hint = `${ui.stallCalcTitle}: ${ui.stallCalcSubtitle} (${ui.stallInputPlaceholder})`;
    return {
      intent: 'customer_hub',
      text: hint,
      spokenText: `${ui.stallCalcTitle}. ${ui.stallCalcSubtitle}`,
      sources: [],
      trustBadge: 'calculator',
      suggestedCustomerHub: {
        tab: 'smart_basket',
        title: ui.stallCalcTitle,
        badgeLabel: ui.tabSmartBasket,
        severity: 'info',
        summary: ui.stallCalcSubtitle,
      },
      openCustomerHubTab: 'smart_basket',
    };
  }

  // 3. Pure-Plate (FSSAI DART Home Tests)
  if (DART_PURE_PLATE_RE.test(combined)) {
    const tests = getFssaiDartTests(lang);
    let picked = tests[0];
    if (/detergent|soap|ಡಿಟರ್ಜೆಂಟ್|డిటర్జెంట్|டிடர்ஜென்ட்|ഡിറ്റർജന്റ്|डिटर्जेंट/i.test(combined)) {
      picked = tests[1];
    } else if (/starch|ghee|iodine|ಪಿಷ್ಟ|స్టార్చ్|ஸ்டார்ச்|സ്റ്റാർച്ച്|स्टार्च/i.test(combined)) {
      picked = tests[2];
    } else if (/malachite|chilli|gourd|veg|ತರಕಾರಿ|కూరగాయ|காய்கறி|പച്ചക്കറി|सब्ज/i.test(combined)) {
      picked = tests[3];
    } else if (/peas|ಬಟಾಣಿ|బఠానీ|பட்டாணி|പട്ടാണി|मटर/i.test(combined)) {
      picked = tests[4];
    } else if (/turmeric|powder|sawdust|spice|ಅರಿಶಿನ|పసుపు|மஞ்சள்|മഞ്ഞൾ|हल्दी/i.test(combined)) {
      picked = tests[5];
    }

    const text =
      `${picked.title}\n` +
      `• ${picked.stepText}\n` +
      `• ${ui.pureSignLabel} ${picked.pureSign}\n` +
      `• ${ui.adulteratedSignLabel} ${picked.adulteratedSign}\n\n` +
      `${ui.dartHonestNotice}`;
    const spokenText = `${picked.title}. ${picked.stepText} ${ui.pureSignLabel} ${picked.pureSign} ${ui.adulteratedSignLabel} ${picked.adulteratedSign}`;

    return {
      intent: 'customer_hub',
      text,
      spokenText,
      sources: [{ name: 'FSSAI DART / FoSCoS', url: FSSAI_CONNECT_URL }],
      trustBadge: 'govt_source',
      suggestedCustomerHub: {
        tab: 'pure_plate',
        title: picked.title,
        badgeLabel: ui.tabPurePlate,
        severity: 'info',
        summary: `${picked.stepText} ${picked.pureSign}`,
      },
      openCustomerHubTab: 'pure_plate',
    };
  }

  // 4. Kitchen Guard / Fresh-Pick Storage Coach
  if (KITCHEN_GUARD_RE.test(combined)) {
    const matched = matchAnyCropInText(rawQuery) ?? matchAnyCropInText(normalized);
    const cropId = matched?.cropId || 'tomato';
    const entry = getCropFreshnessEntry(cropId);
    const cropName = localizeCropByNameOrId(entry.cropId, lang);
    const pick = entry.pickTip[lang] || entry.pickTip['en-IN'];
    const store = entry.storeTip[lang] || entry.storeTip['en-IN'];
    const text =
      `${cropName} — ${ui.freshPickTitle}\n` +
      `• ${ui.buyingTipLabel} ${pick}\n` +
      `• ${ui.storageTipLabel} ${store}`;
    return {
      intent: 'customer_hub',
      text,
      spokenText: `${cropName}. ${ui.buyingTipLabel} ${pick} ${ui.storageTipLabel} ${store}`,
      sources: [],
      trustBadge: 'ready',
      suggestedCustomerHub: {
        tab: 'kitchen_guard',
        title: `${cropName} · ${ui.tabKitchenGuard}`,
        badgeLabel:
          entry.preferredStorage === 'fridge'
            ? `${ui.storageFridgeLabel} (${entry.fridgeShelfDays} ${u.days})`
            : `${ui.storageRoomLabel} (${entry.roomShelfDays} ${u.days})`,
        severity: 'good',
        summary: store,
      },
      openCustomerHubTab: 'kitchen_guard',
    };
  }

  // 5. Fair-Price Radar (Default customer query)
  const digitsStr = normalizeIndicDigits(rawQuery);
  const priceMatch =
    /(?:₹|rs\.?\s*)?(\d{2,4})\s*(?:rs|rupees?|₹|\/\s*kg|per\s*kg|ರೂಪಾಯಿ|రూపాయలు|ரூபாய்|രൂപ|रुपये)?/i.exec(
      digitsStr
    );
  const quoted = priceMatch ? Number(priceMatch[1]) : null;
  const cropMatch = matchAnyCropInText(rawQuery) ?? matchAnyCropInText(normalized);
  const evalRes = await evaluateFairPrice({
    cropQuery: cropMatch?.cropId || rawQuery,
    quotedRetailPerKg: quoted && quoted >= 5 && quoted <= 1500 ? quoted : null,
    userLocation: loc,
    lang,
  });

  const text =
    `${evalRes.cropName} — ${ui.fairPriceTitle} (${locLabel})\n` +
    `• ${ui.expectedFairRangeLabel}: ₹${evalRes.fairMinPerKg}–₹${evalRes.fairMaxPerKg}${u.perKg}\n` +
    `• ${ui.apmcModalLabel} (${evalRes.marketName}): ₹${evalRes.mandiModalPerKg}${u.perKg} (₹${evalRes.mandiModalPerQtl}${u.perQtl})\n` +
    `${evalRes.savingsTip}`;

  return {
    intent: 'customer_hub',
    text,
    spokenText: evalRes.spokenSummary,
    sources: [
      {
        name:
          evalRes.trustBadge === 'agmarknet_live'
            ? ui.liveAgmarknetBadge
            : ui.offlineRefBadge,
        url: 'https://agmarknet.gov.in',
      },
    ],
    trustBadge: evalRes.trustBadge,
    suggestedCustomerHub: {
      tab: 'fair_price',
      title: `${evalRes.cropName} · ${evalRes.verdictLabel}`,
      badgeLabel: `₹${evalRes.fairMinPerKg}–₹${evalRes.fairMaxPerKg}${u.perKg}`,
      severity:
        evalRes.verdict === 'overpriced'
          ? 'alert'
          : evalRes.verdict === 'slightly_high'
            ? 'caution'
            : 'good',
      summary: evalRes.savingsTip,
    },
    openCustomerHubTab: 'fair_price',
  };
}
