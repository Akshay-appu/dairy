import * as SQLite from 'expo-sqlite';
import {
  addHarvestIntent,
  getHarvestIntentsForMarketDate,
} from '../db/glutRadarRepo';
import { shiftDateYmd } from '../db/customerBillsRepo';
import { todayDateString } from '../utils/format';
import { VaaniLedgerContext } from './localLedgerService';
import { DEFAULT_VAANI_LOCATION, localizePlaceLabel } from './locationService';
import {
  getLocalizedMarketName,
  getNearestMarkets,
  listAllMarkets,
  lookupMandiPrice,
} from './mandiService';
import {
  SuggestedGlutCard,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';
import {
  getLocalizedUnits,
  localizeCropByNameOrId,
  matchAnyCropInText,
} from './vaaniI18n';

const GLUT_CODE_RE = /BS-GLUT\|([^|\s]+)\|(\d+)\|([^|\n]+)\|(\d{4}-\d{2}-\d{2})/i;

const GLUT_CHECK_RE =
  /\b(?:glut\s*(?:radar|risk|warning|alert|check)?|check\s+.*glut|oversupply|market\s+arrival|tomorrow'?s?\s+glut|village\s+glut)\b|ಬೆಲೆ\s*ಕುಸಿತ|ಆವಕ\s*ಎಚ್ಚರಿಕೆ|ಗ್ಲಟ್\s*ರಾಡಾರ್|ధర\s*పడిపోయే|గ్లట్\s*రాడార్|வரத்து\s*அதிகம்|கிளட்\s*ரேடார்|വരവ്\s*അധികം|ഗ്ലട്ട്\s*റഡാർ|आवक\s*अधिक|ग्लट\s*रडार|भाव\s*गिरने/i;

const HARVEST_INTENT_LOG_RE =
  /\b(?:picking|harvesting|bringing|taking|loading)\s+\d+\s*(?:crates?|bags?|quintals?)\b.*\b(?:tomorrow|today|for\s+[a-z]+)\b|ನಾಳೆ\s*.*\d+\s*(?:ಕ್ರೇಟ್|ಚೀಲ).*(?:ಕೊಯ್ಲು|ಕಟಾವು|ಕಳಿಸ)|రేపు\s*.*\d+\s*(?:క్రేట్|బస్తా).*(?:కోత|పంప)|நாளை\s*.*\d+\s*(?:கிரேட்|மூட்டை).*(?:அறுவடை|அனுப்ப)|നാളെ\s*.*\d+\s*(?:ക്രേറ്റ്|ചാക്ക്).*(?:വിളവെടു|അയ)|कल\s*.*\d+\s*(?:क्रेट|बोरी).*(?:तोड़|कटाई|ले\s*जा)/i;

export function hasGlutRadarSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (GLUT_CODE_RE.test(raw)) return true;
  if (GLUT_CHECK_RE.test(combined)) return true;
  if (HARVEST_INTENT_LOG_RE.test(combined)) return true;
  return false;
}

export function buildVillageGlutCode(params: {
  cropId: string;
  cratesQty: number;
  marketId: string;
  targetDate: string;
}): string {
  return `BS-GLUT|${params.cropId}|${Math.max(1, Math.round(params.cratesQty))}|${params.marketId}|${params.targetDate}`;
}

function resolveTargetMarket(
  raw: string,
  loc: VaaniLocation
): { marketId: string; marketObj: ReturnType<typeof listAllMarkets>[number] } {
  const lower = raw.toLowerCase();
  const all = listAllMarkets();
  for (const m of all) {
    if (
      lower.includes(m.id.toLowerCase()) ||
      lower.includes(m.district.toLowerCase()) ||
      lower.includes(m.name.toLowerCase().split(' ')[0])
    ) {
      return { marketId: m.id, marketObj: m };
    }
  }
  const nearest = getNearestMarkets(loc, 1)[0];
  return { marketId: nearest.market.id, marketObj: nearest.market };
}

function computeRiskLevel(totalCrates: number): 'low' | 'moderate' | 'high' {
  if (totalCrates >= 250) return 'high';
  if (totalCrates >= 100) return 'moderate';
  return 'low';
}

function riskLabel(risk: 'low' | 'moderate' | 'high', lang: VaaniLang): string {
  const map: Record<'low' | 'moderate' | 'high', Record<VaaniLang, string>> = {
    low: {
      'en-IN': 'LOW Glut Risk',
      'kn-IN': 'ಕಡಿಮೆ ಆವಕ ಒತ್ತಡ (ಸುರಕ್ಷಿತ)',
      'kn-en': 'LOW Glut Risk',
      'te-IN': 'తక్కువ గ్లట్ ప్రమాదం',
      'ta-IN': 'குறைந்த வரத்து அபாயம்',
      'ml-IN': 'കുറഞ്ഞ വരവ് ഭീഷണി',
      'hi-IN': 'कम आवक जोखिम (सुरक्षित)',
    },
    moderate: {
      'en-IN': 'MODERATE Glut Risk',
      'kn-IN': 'ಮಧ್ಯಮ ಆವಕ ಒತ್ತಡ (ಎಚ್ಚರಿಕೆ)',
      'kn-en': 'MODERATE Glut Risk',
      'te-IN': 'మధ్యస్థ గ్లట్ ప్రమాదం',
      'ta-IN': 'மிதமான வரத்து அபாயம்',
      'ml-IN': 'മിതമായ വരവ് ഭീഷണി',
      'hi-IN': 'मध्यम आवक जोखिम (सावधान)',
    },
    high: {
      'en-IN': 'HIGH Glut Risk (Oversupply Warning)',
      'kn-IN': 'ಹೆಚ್ಚಿನ ಆವಕ ಎಚ್ಚರಿಕೆ (ಬೆಲೆ ಕುಸಿತದ ಸಾಧ್ಯತೆ)',
      'kn-en': 'HIGH Glut Risk (Oversupply Warning)',
      'te-IN': 'అధిక గ్లట్ హెచ్చరిక (ధర పడిపోయే అవకాశం)',
      'ta-IN': 'அதிக வரத்து எச்சரிக்கை (விலை சரிய வாய்ப்பு)',
      'ml-IN': 'ഉയർന്ന വരവ് മുന്നറിയിപ്പ് (വില ഇടിയാൻ സാധ്യത)',
      'hi-IN': 'उच्च आवक चेतावनी (भाव गिरने का खतरा)',
    },
  };
  return map[risk][lang] || map[risk]['en-IN'];
}

function buildWhatsappShareMessage(card: SuggestedGlutCard, lang: VaaniLang): string {
  const u = getLocalizedUnits(lang);
  switch (lang) {
    case 'kn-IN':
      return (
        `ಬಿಎಸ್ ವಾಣಿ · ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್ (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} → ${card.targetMarketName}\n` +
        `ಗುಂಪಿನಲ್ಲಿ ಆವಕ ಪರಿಶೀಲಿಸಲು ಈ ಕೋಡ್ ಹಂಚಿ:\n${card.shareCode}`
      );
    case 'te-IN':
      return (
        `బిఎస్ వాణి · గ్రామ గ్లట్ రాడార్ (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} → ${card.targetMarketName}\n` +
        `గ్రామ వాట్సాప్‌లో ఈ కోడ్ షేర్ చేయండి:\n${card.shareCode}`
      );
    case 'ta-IN':
      return (
        `பிஎஸ் வாணி · கிராம வரத்து ரேடார் (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} → ${card.targetMarketName}\n` +
        `கிராம குழுவில் இந்த குறியீட்டைப் பகிரவும்:\n${card.shareCode}`
      );
    case 'ml-IN':
      return (
        `ബിഎസ് വാണി · ഗ്രാമ ഗ്ലട്ട് റഡാർ (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} → ${card.targetMarketName}\n` +
        `ഗ്രാമ വാട്ട്‌സ്ആപ്പ് ഗ്രൂപ്പിൽ ഈ കോഡ് പങ്കിടുക:\n${card.shareCode}`
      );
    case 'hi-IN':
      return (
        `बीएस वाणी · गाँव आवक रडार (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} → ${card.targetMarketName}\n` +
        `गाँव के व्हाट्सएप ग्रुप में यह कोड शेयर करें:\n${card.shareCode}`
      );
    default:
      return (
        `BS VAANI · Village Glut Radar (${card.targetDate})\n` +
        `${card.cropName}: ${card.cratesQty} ${u.crates} -> ${card.targetMarketName}\n` +
        `Paste this code in BS Vaani to aggregate village arrival volume:\n${card.shareCode}`
      );
  }
}

export async function buildGlutRadarReply(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const loc = userLocation ?? DEFAULT_VAANI_LOCATION;
  const u = getLocalizedUnits(lang);
  const tomorrow = shiftDateYmd(todayDateString(), 1);
  const villageArea = localizePlaceLabel(loc.placeName, loc.district, loc.state, lang);

  // Pick alternative nearby market (2nd closest APMC)
  const nearestMarkets = getNearestMarkets(loc, 3);

  // --- FLOW 1: Import Village WhatsApp Code (`BS-GLUT|Crop|Crates|Market|YYYY-MM-DD`) ---
  const codeMatch = GLUT_CODE_RE.exec(rawQuery);
  if (codeMatch) {
    const rawCrop = codeMatch[1].trim().toLowerCase();
    const cratesQty = Math.max(1, Number(codeMatch[2]) || 10);
    const rawMarket = codeMatch[3].trim();
    const targetDate = codeMatch[4].trim();
    const resolvedMarket = resolveTargetMarket(rawMarket, loc);
    const cropId = matchAnyCropInText(rawCrop)?.cropId ?? rawCrop;
    const cropName = localizeCropByNameOrId(cropId, lang);
    const marketName = getLocalizedMarketName(resolvedMarket.marketObj, lang);

    const existing = ledgerContext?.db
      ? await getHarvestIntentsForMarketDate(ledgerContext.db, {
          crop: cropId,
          targetDate,
          targetMarket: resolvedMarket.marketId,
          ownerId: ledgerContext.ownerId,
          workspaceId: ledgerContext.workspaceId,
        })
      : { totalCrates: 0, selfCrates: 0, peerCrates: 0, entriesCount: 0, records: [] };

    const projectedTotal = existing.totalCrates + cratesQty;
    const riskLevel = computeRiskLevel(projectedTotal);
    const alt = nearestMarkets.find((m) => m.market.id !== resolvedMarket.marketId) ?? nearestMarkets[0];
    const altHint = alt
      ? `${getLocalizedMarketName(alt.market, lang)} (${alt.distanceKm} ${u.km})`
      : '';
    const shareCode = buildVillageGlutCode({
      cropId,
      cratesQty,
      marketId: resolvedMarket.marketId,
      targetDate,
    });

    const card: SuggestedGlutCard = {
      mode: 'import_code',
      cropId,
      cropName,
      targetDate,
      targetMarketId: resolvedMarket.marketId,
      targetMarketName: marketName,
      cratesQty,
      villageArea,
      source: 'village_code',
      riskLevel,
      totalLoggedCrates: projectedTotal,
      selfCrates: existing.selfCrates,
      peerCrates: existing.peerCrates + cratesQty,
      entriesCount: existing.entriesCount + 1,
      shareCode,
      whatsappShareText: '',
      alternativeMarketHint: altHint,
    };
    card.whatsappShareText = buildWhatsappShareMessage(card, lang);

    const riskText = riskLabel(riskLevel, lang);
    const textByLang: Record<VaaniLang, string> = {
      'en-IN': `Village Harvest Code detected: ${cratesQty} ${u.crates} ${cropName} -> ${marketName} (${targetDate}). Projected volume: ${projectedTotal} ${u.crates} (${riskText}). Say "Yes" or tap Confirm to add to Village Glut Radar.`,
      'kn-IN': `ಗ್ರಾಮ ಕೊಯ್ಲು ಕೋಡ್ ಗುರುತಿಸಲಾಗಿದೆ: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). ಒಟ್ಟು ಅಂದಾಜು: ${projectedTotal} ${u.crates} (${riskText}). ಸೇರಿಸಲು "ಹೌದು" ಹೇಳಿ ಅಥವಾ ದೃಢೀಕರಿಸಿ.`,
      'kn-en': `Village Harvest Code siktu: ${cratesQty} crates ${cropName} -> ${marketName} (${targetDate}). Total volume: ${projectedTotal} crates (${riskText}). Add maadakke "Yes" heli athava Confirm otti.`,
      'te-IN': `గ్రామ కోత కోడ్ గుర్తించబడింది: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). మొత్తం అంచనా: ${projectedTotal} ${u.crates} (${riskText}). జోడించడానికి "అవును" చెప్పండి లేదా నిర్ధారించండి.`,
      'ta-IN': `கிராம அறுவடை குறியீடு கண்டறியப்பட்டது: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). மொத்த வரத்து: ${projectedTotal} ${u.crates} (${riskText}). சேர்க்க "ஆம்" சொல்லவும் அல்லது உறுதி செய்யவும்.`,
      'ml-IN': `ഗ്രാമ വിളവെടുപ്പ് കോഡ് ലഭിച്ചു: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). ആകെ അളവ്: ${projectedTotal} ${u.crates} (${riskText}). ചേർക്കാൻ "അതെ" പറയുക അല്ലെങ്കിൽ സ്ഥിരീകരിക്കുക.`,
      'hi-IN': `गाँव कटाई कोड मिला: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate})। कुल आवक अनुमान: ${projectedTotal} ${u.crates} (${riskText})। जोड़ने के लिए "हाँ" बोलें या पुष्टि करें।`,
    };
    const text = textByLang[lang] || textByLang['en-IN'];
    return {
      intent: 'glut_radar',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedGlutCard: card,
      shareText: card.whatsappShareText,
      expectsFollowUp: true,
    };
  }

  // Extract crop, market, date, and optional crate quantity
  const cropMatch = matchAnyCropInText(rawQuery) ?? matchAnyCropInText(normalized);
  const mandiMatch = !cropMatch ? lookupMandiPrice(`${normalized} ${rawQuery}`) : null;
  const cropId = cropMatch?.cropId ?? mandiMatch?.id ?? 'tomato';
  const cropName = localizeCropByNameOrId(cropId, lang);

  const isToday = /\btoday\b|ಇಂದು|ఈరోజు|இன்று|ഇന്ന്|आज/i.test(rawQuery);
  const targetDate = isToday ? todayDateString() : tomorrow;
  const resolvedMarket = resolveTargetMarket(rawQuery, loc);
  const marketName = getLocalizedMarketName(resolvedMarket.marketObj, lang);
  const alt = nearestMarkets.find((m) => m.market.id !== resolvedMarket.marketId) ?? nearestMarkets[0];
  const altHint = alt
    ? `${getLocalizedMarketName(alt.market, lang)} (${alt.distanceKm} ${u.km})`
    : '';

  const qtyMatch =
    /(\d+)\s*(?:crates?|bags?|boxes?|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट)/i.exec(rawQuery);
  const isExplicitCheck = GLUT_CHECK_RE.test(`${normalized} ${rawQuery.toLowerCase()}`) && !qtyMatch;

  const existing = ledgerContext?.db
    ? await getHarvestIntentsForMarketDate(ledgerContext.db, {
        crop: cropId,
        targetDate,
        targetMarket: resolvedMarket.marketId,
        ownerId: ledgerContext.ownerId,
        workspaceId: ledgerContext.workspaceId,
      })
    : { totalCrates: 0, selfCrates: 0, peerCrates: 0, entriesCount: 0, records: [] };

  // --- FLOW 2: Log Tomorrow's Harvest Intent (Confirm-First Card) ---
  if (!isExplicitCheck && qtyMatch) {
    const cratesQty = Math.max(1, Number(qtyMatch[1]) || 20);
    const projectedTotal = existing.totalCrates + cratesQty;
    const riskLevel = computeRiskLevel(projectedTotal);
    const shareCode = buildVillageGlutCode({
      cropId,
      cratesQty,
      marketId: resolvedMarket.marketId,
      targetDate,
    });

    const card: SuggestedGlutCard = {
      mode: 'log_intent',
      cropId,
      cropName,
      targetDate,
      targetMarketId: resolvedMarket.marketId,
      targetMarketName: marketName,
      cratesQty,
      villageArea,
      source: 'self',
      riskLevel,
      totalLoggedCrates: projectedTotal,
      selfCrates: existing.selfCrates + cratesQty,
      peerCrates: existing.peerCrates,
      entriesCount: existing.entriesCount + 1,
      shareCode,
      whatsappShareText: '',
      alternativeMarketHint: altHint,
    };
    card.whatsappShareText = buildWhatsappShareMessage(card, lang);

    const riskText = riskLabel(riskLevel, lang);
    const textByLang: Record<VaaniLang, string> = {
      'en-IN': `Harvest Intent ready: ${cratesQty} ${u.crates} ${cropName} for ${marketName} (${targetDate}). Projected arrival: ${projectedTotal} ${u.crates} (${riskText}). Say "Yes" to save and share the code with your village WhatsApp group.`,
      'kn-IN': `ಕೊಯ್ಲು ಯೋಜನೆ ಸಿದ್ಧವಾಗಿದೆ: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). ಒಟ್ಟು ಆವಕ: ${projectedTotal} ${u.crates} (${riskText}). ಉಳಿಸಲು "ಹೌದು" ಹೇಳಿ ಮತ್ತು ಗ್ರಾಮ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿ.`,
      'kn-en': `Harvest Intent ready ide: ${cratesQty} crates ${cropName} for ${marketName} (${targetDate}). Total arrival: ${projectedTotal} crates (${riskText}). Save maadakke "Yes" heli.`,
      'te-IN': `కోత ప్రణాళిక సిద్ధంగా ఉంది: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). మొత్తం రాక: ${projectedTotal} ${u.crates} (${riskText}). సేవ్ చేయడానికి "అవును" చెప్పండి.`,
      'ta-IN': `அறுவடைத் திட்டம் தயார்: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). மொத்த வரத்து: ${projectedTotal} ${u.crates} (${riskText}). சேமிக்க "ஆம்" சொல்லுங்கள்.`,
      'ml-IN': `വിളവെടുപ്പ് പദ്ധതി തയ്യാറാണ്: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate}). ആകെ വരവ്: ${projectedTotal} ${u.crates} (${riskText}). സേവ് ചെയ്യാൻ "അതെ" പറയുക.`,
      'hi-IN': `कटाई योजना तैयार है: ${cratesQty} ${u.crates} ${cropName} → ${marketName} (${targetDate})। कुल आवक अनुमान: ${projectedTotal} ${u.crates} (${riskText})। सेव करने के लिए "हाँ" बोलें।`,
    };
    const text = textByLang[lang] || textByLang['en-IN'];
    return {
      intent: 'glut_radar',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedGlutCard: card,
      shareText: card.whatsappShareText,
      expectsFollowUp: true,
    };
  }

  // --- FLOW 3: Check Tomorrow's Glut Risk (12-Hour Advance Warning + Alternative APMC) ---
  const riskLevel = computeRiskLevel(existing.totalCrates);
  const shareCode = buildVillageGlutCode({
    cropId,
    cratesQty: existing.selfCrates > 0 ? existing.selfCrates : 25,
    marketId: resolvedMarket.marketId,
    targetDate,
  });

  const card: SuggestedGlutCard = {
    mode: 'check_risk',
    cropId,
    cropName,
    targetDate,
    targetMarketId: resolvedMarket.marketId,
    targetMarketName: marketName,
    cratesQty: existing.totalCrates,
    villageArea,
    source: 'self',
    riskLevel,
    totalLoggedCrates: existing.totalCrates,
    selfCrates: existing.selfCrates,
    peerCrates: existing.peerCrates,
    entriesCount: existing.entriesCount,
    shareCode,
    whatsappShareText: '',
    alternativeMarketHint: altHint,
  };
  card.whatsappShareText = buildWhatsappShareMessage(card, lang);

  const riskText = riskLabel(riskLevel, lang);
  let text = '';
  switch (lang) {
    case 'kn-IN':
      text =
        `ಗ್ರಾಮ ಆವಕ ರಾಡಾರ್ (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• ಸ್ಥಿತಿ: ${riskText} (ದಾಖಲಾದ ಒಟ್ಟು: ${existing.totalCrates} ${u.crates} · ನಿಮ್ಮದು ${existing.selfCrates}, ಗ್ರಾಮದವರು ${existing.peerCrates})\n` +
        (altHint ? `• ಪರ್ಯಾಯ ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ: ${altHint}\n` : '') +
        `• ಗ್ರಾಮದ ವಾಟ್ಸಾಪ್ ಗುಂಪಿನಲ್ಲಿ ಕೋಡ್ ಹಂಚಿ ಒಟ್ಟಾರೆ ಆವಕ ತಿಳಿಯಿರಿ.`;
      break;
    case 'kn-en':
      text =
        `Village Glut Radar (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• Status: ${riskText} (Logged total: ${existing.totalCrates} crates · yours ${existing.selfCrates}, village ${existing.peerCrates})\n` +
        (altHint ? `• Alternative nearby APMC: ${altHint}\n` : '') +
        `• Village WhatsApp group nalli code share maadi arrival check maadi.`;
      break;
    case 'te-IN':
      text =
        `గ్రామ గ్లట్ రాడార్ (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• స్థితి: ${riskText} (మొత్తం నమోదు: ${existing.totalCrates} ${u.crates} · మీవి ${existing.selfCrates}, గ్రామం ${existing.peerCrates})\n` +
        (altHint ? `• ప్రత్యామ్నాయ సమీప మార్కెట్: ${altHint}\n` : '') +
        `• గ్రామ వాట్సాప్ గ్రూప్‌లో కోడ్ షేర్ చేసి మొత్తం రాక తెలుసుకోండి.`;
      break;
    case 'ta-IN':
      text =
        `கிராம வரத்து ரேடார் (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• நிலை: ${riskText} (பதிவான மொத்தம்: ${existing.totalCrates} ${u.crates} · உங்களுடையது ${existing.selfCrates}, கிராமம் ${existing.peerCrates})\n` +
        (altHint ? `• மாற்று அருகிலுள்ள சந்தை: ${altHint}\n` : '') +
        `• கிராம வாட்ஸ்அப் குழுவில் குறியீட்டைப் பகிர்ந்து வரத்தை அறியவும்.`;
      break;
    case 'ml-IN':
      text =
        `ഗ്രാമ ഗ്ലട്ട് റഡാർ (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• നില: ${riskText} (ആകെ രേഖപ്പെടുത്തിയത്: ${existing.totalCrates} ${u.crates} · നിങ്ങളുടേത് ${existing.selfCrates}, ഗ്രാമം ${existing.peerCrates})\n` +
        (altHint ? `• പകരമുള്ള സമീപ മാർക്കറ്റ്: ${altHint}\n` : '') +
        `• ഗ്രാമ വാട്ട്‌സ്ആപ്പ് ഗ്രൂപ്പിൽ കോഡ് പങ്കിട്ട് ആകെ വരവ് പരിശോധിക്കുക.`;
      break;
    case 'hi-IN':
      text =
        `गाँव आवक रडार (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• स्थिति: ${riskText} (दर्ज कुल आवक: ${existing.totalCrates} ${u.crates} · आपकी ${existing.selfCrates}, गाँव की ${existing.peerCrates})\n` +
        (altHint ? `• वैकल्पिक नजदीकी मंडी: ${altHint}\n` : '') +
        `• गाँव के व्हाट्सएप ग्रुप में कोड शेयर कर कुल आवक जानें।`;
      break;
    default:
      text =
        `Village Glut Radar (${cropName} · ${marketName} · ${targetDate}):\n` +
        `• Status: ${riskText} (Logged total: ${existing.totalCrates} ${u.crates} · yours ${existing.selfCrates}, village peers ${existing.peerCrates})\n` +
        (altHint ? `• Alternative nearby APMC: ${altHint}\n` : '') +
        `• Tap below to share your harvest code to your village WhatsApp group.`;
  }

  return {
    intent: 'glut_radar',
    text,
    spokenText: text,
    sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
    trustBadge: 'local_ledger',
    suggestedGlutCard: card,
    shareText: card.whatsappShareText,
  };
}

export async function saveConfirmedGlutIntent(
  db: SQLite.SQLiteDatabase,
  card: SuggestedGlutCard,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await addHarvestIntent(
    db,
    {
      crop: card.cropId,
      cratesQty: Math.max(1, card.cratesQty),
      targetDate: card.targetDate,
      targetMarket: card.targetMarketId,
      villageArea: card.villageArea,
      source: card.source,
    },
    ownerId,
    workspaceId
  );
}
