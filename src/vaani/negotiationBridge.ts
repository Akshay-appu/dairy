import { formatINR } from '../utils/format';
import { getVaaniLangNativeBadge } from './locationService';
import { lookupMandiPrice } from './mandiService';
import { normalizeSpeechQuery } from './speechNormalizer';
import { VaaniLang } from './types';
import {
  getLocalizedUnits,
  localizeCropByNameOrId,
  localizeUnitWord,
} from './vaaniI18n';

export type NegotiationSpeaker = 'seller' | 'buyer';

export type NegotiationUnit = 'crates' | 'bags' | 'kg' | 'quintal';

export type NegotiationIntent =
  | 'offer'
  | 'counter'
  | 'final'
  | 'accept'
  | 'reject'
  | 'quality_query'
  | 'transport_note'
  | 'general';

export interface ParsedTradeUtterance {
  rawText: string;
  speaker: NegotiationSpeaker;
  cropId: string | null;
  cropRaw: string | null;
  quantity: number | null;
  unit: NegotiationUnit;
  rate: number | null;
  grade: 'A' | 'B' | 'Natural' | null;
  commissionPct: number | null;
  transportAmount: number | null;
  intent: NegotiationIntent;
  totalAmount: number | null;
}

export interface NegotiationDealState {
  cropId: string | null;
  cropRaw: string | null;
  quantity: number | null;
  unit: NegotiationUnit;
  latestRate: number | null;
  grade: 'A' | 'B' | 'Natural' | null;
  commissionPct: number | null;
  transportAmount: number | null;
  totalAmount: number | null;
  status: 'open' | 'locked';
}

export interface NegotiationTurn {
  id: string;
  speaker: NegotiationSpeaker;
  sourceLang: VaaniLang;
  targetLang: VaaniLang;
  originalText: string;
  translatedText: string;
  spokenTargetText: string;
  parsed: ParsedTradeUtterance;
  timestamp: string;
}

export const INITIAL_DEAL_STATE: NegotiationDealState = {
  cropId: null,
  cropRaw: null,
  quantity: null,
  unit: 'crates',
  latestRate: null,
  grade: null,
  commissionPct: null,
  transportAmount: null,
  totalAmount: null,
  status: 'open',
};

const BRIDGE_TRIGGER_RE =
  /\b(?:open\s+trade\s+bridge|trade\s+bridge|negotiation\s+bridge|negotiation\s+interpreter|border\s+mandi\s+bridge|negotiat(?:e|ion)\s+(?:in|with)\s+(?:tamil|telugu|kannada|malayalam|hindi|english)|translate\s+(?:for|to)\s+(?:buyer|seller|tamil|telugu|kannada|malayalam|hindi))\b|ಟ್ರೇಡ್\s*ಬ್ರಿಡ್ಜ್|ವ್ಯಾಪಾರ\s*ಸೇತುವೆ|ದರ\s*ಮಾತುಕತೆ|ట్రేడ్\s*బ్రిడ్జ్|వ్యాపార\s*అనువాద|வர்த்தக\s*பாலம்|பேச்சுவார்த்தை\s*பாலம்|ട്രേഡ്\s*ബ്രിഡ്ജ്|വ്യാപാര\s*വിവർത്തന|ट्रेड\s*ब्रिज|मंडी\s*बातचीत\s*अनुवाद/i;

export function hasNegotiationBridgeSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  return BRIDGE_TRIGGER_RE.test(combined);
}

export function detectRequestedBridgeLanguage(raw: string): VaaniLang | null {
  const lower = raw.toLowerCase();
  if (/\btamil\b|தமிழ்|ತಮಿಳು|తమిళ|തമിഴ്|तमिल/.test(lower)) return 'ta-IN';
  if (/\btelugu\b|తెలుగు|ತೆಲುಗು|தெலுங்கு|തെലുങ്ക്|तेलुगु/.test(lower)) return 'te-IN';
  if (/\bkannada\b|ಕನ್ನಡ|కన్నడ|கன்னடம்|കന്നഡ|कन्नड़/.test(lower)) return 'kn-IN';
  if (/\bmalayalam\b|മലയാളം|ಮಲಯಾಳಂ|మలయాళం|மலையாளம்|मलयालम/.test(lower)) return 'ml-IN';
  if (/\bhindi\b|हिन्दी|हिंदी|ಹಿಂದಿ|హిందీ|இந்தி|ഹിന്ദി/.test(lower)) return 'hi-IN';
  if (/\benglish\b|ಇಂಗ್ಲಿಷ್|ఇంగ్లీష్|ஆங்கிலம்|ഇംഗ്ലീഷ്|अंग्रेजी/.test(lower)) return 'en-IN';
  return null;
}

const ACCEPT_RE =
  /\b(?:deal|ok|okay|done|agreed|agree|accept|accepted|confirm|confirmed|lock\s+it|final\s+deal|yes\s+deal)\b|ಸರಿ\s*ಡೀಲ್|ಒಪ್ಪಿಗೆ|ಡೀಲ್\s*ಫೈನಲ್|సరే\s*డీల్|ఒప్పుకున్నా|சரி\s*டீல்|சம்மதம்|ശരി\s*ഡീൽ|സമ്മതം|सौदा\s*पक्का|मंजूर|ठीक\s*है\s*पक्का/i;

const REJECT_RE =
  /\b(?:no\s+deal|too\s+low|too\s+high|cannot|can't\s+sell|not\s+possible|reject|cancel\s+deal|less\s+rate)\b|ಆಗಲ್ಲ|ಕಡಿಮೆ\s*ಆಯ್ತು|ಬೇಡ|కాదు|తక్కువ|முடியாது|குறைவு|പറ്റില്ല|കുറവാണ്|नहीं\s*होगा|बहुत\s*कम/i;

const FINAL_RE =
  /\b(?:final|last\s+rate|last\s+price|not\s+less\s+than|fixed)\b|ಫೈನಲ್|ಕೊನೆಯ\s*ದರ|ಕೊನೆ\s*ಬೆಲೆ|ఫైనల్|చివరి\s*ధర|ஃபைனல்|இறுதி\s*விலை|ഫൈനൽ|അവസാന\s*വില|फाइनल|आखिरी\s*भाव/i;

const QUALITY_RE =
  /\b(?:quality|fresh|grade|ripeness|size|good\s+stock|super\s+quality|first\s+quality)\b|ಕ್ವಾಲಿಟಿ|ಗುಣಮಟ್ಟ|ತಾಜಾ|క్వాలిటీ|నాణ్యత|தரம்|புதிய|ഗുണനിലവാരം|ഫ്രഷ്|क्वालिटी|ताजा|बढ़िया\s*माल/i;

const TRANSPORT_RE =
  /\b(?:transport|tempo|hamali|loading|unloading|commission|comm|weighing)\b|ಬಾಡಿಗೆ|ಟೆಂಪೋ|ಹಮಾಲಿ|ಕಮಿಷನ್|రవాణా|టెంపో|హమాలీ|கமிஷன்|டெம்போ|சுமைக்கூலி|ടെമ്പോ|കമ്മീഷൻ|भाड़ा|टेम्पो|हमाली|कमीशन/i;

function detectUnit(text: string): NegotiationUnit {
  const lower = text.toLowerCase();
  if (/\b(?:quintals?|qtls?)\b|ಕ್ವಿಂಟಾಲ್|క్వింటాల్|குவிண்டால்|ക്വിന്റൽ|क्विंटल/.test(lower)) {
    return 'quintal';
  }
  if (/\b(?:bags?|sacks?|gunny|bardana|katta|bori)\b|ಚೀಲ|మూట|బస్తా|மூட்டை|ചാക്ക്|बोरी/.test(lower)) {
    return 'bags';
  }
  if (/\b(?:kgs?|kilos?|kilograms?)\b|ಕೆ\.?ಜಿ|ಕಿಲೋ|కిలో|கிலோ|കിലോ|किलो|किग्रा/.test(lower)) {
    return 'kg';
  }
  return 'crates';
}

function detectGrade(text: string): 'A' | 'B' | 'Natural' | null {
  const lower = text.toLowerCase();
  if (/\b(?:grade\s*a|a\s*grade|first\s+quality|super\s+quality|number\s*1|no\.?\s*1)\b|ಎ\s*ಗ್ರೇಡ್|ಮೊದಲ\s*ದರ್ಜೆ/.test(lower)) {
    return 'A';
  }
  if (/\b(?:grade\s*b|b\s*grade|second\s+quality|medium\s+quality)\b|ಬಿ\s*ಗ್ರೇಡ್|ಎರಡನೇ\s*ದರ್ಜೆ/.test(lower)) {
    return 'B';
  }
  if (/\b(?:natural|organic|chemical\s*free)\b|ನೈಸರ್ಗಿಕ|ಸಾವಯವ|సేంద్రీయ|இயற்கை|ജൈവ|जैविक/.test(lower)) {
    return 'Natural';
  }
  return null;
}

/**
 * Deterministically parses a trade utterance from Seller or Buyer, locking exact numbers
 * and mapping crop names across all 7 Indian languages so numbers are never corrupted.
 */
export function parseTradeUtterance(
  rawText: string,
  speaker: NegotiationSpeaker,
  currentDeal?: NegotiationDealState
): ParsedTradeUtterance {
  const clean = rawText.trim();
  const normalized = normalizeSpeechQuery(clean);
  const combined = `${normalized} ${clean.toLowerCase()}`;

  // 1. Crop lookup (falls back to active deal crop if speaker only says a counter-rate)
  const cropMatch = lookupMandiPrice(combined) ?? lookupMandiPrice(clean);
  const cropId = cropMatch?.id ?? currentDeal?.cropId ?? null;
  const cropRaw = cropMatch?.crop ?? currentDeal?.cropRaw ?? null;

  // 2. Unit & Grade
  const explicitUnit = /\b(?:crates?|bags?|sacks?|kgs?|kilos?|quintals?|qtls?|trays?)\b|ಕ್ರೇಟ್|ಚೀಲ|ಕೆ\.?ಜಿ|ಕಿಲೋ|ಕ್ವಿಂಟಾಲ್|క్రేట్|బస్తా|కిలో|క్వింటాల్|கிரேட்|மூட்டை|கிலோ|குவிண்டால்|ക്രേറ്റ്|ചാക്ക്|കിലോ|ക്വിന്റൽ|क्रेट|बोरी|किलो|क्विंटल/i.test(
    clean
  );
  const unit: NegotiationUnit = explicitUnit
    ? detectUnit(clean)
    : (currentDeal?.unit ?? 'crates');
  const grade = detectGrade(clean) ?? currentDeal?.grade ?? null;

  // 3. Commission % & Transport ₹
  const commMatch = /(\d+(?:\.\d+)?)\s*(?:%|percent|pct|ಕಮಿಷನ್|கமிஷன்|కమిషన్|कमीशन)/i.exec(clean);
  const commissionPct = commMatch ? Number(commMatch[1]) : null;

  const transportMatch =
    /(?:transport|tempo|hamali|loading|ಬಾಡಿಗೆ|ಟೆಂಪೋ|भाड़ा|டெம்போ|రవాణా|ടെമ്പോ)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rs\.?|₹)?\s*(?:transport|tempo|hamali|ಬಾಡಿಗೆ|भाड़ा)/i.exec(
      clean
    );
  const transportAmount = transportMatch
    ? Number(transportMatch[1] || transportMatch[2])
    : null;

  // 4. Quantity extraction (number immediately preceding a unit word)
  let quantity: number | null = null;
  const qtyMatch =
    /(\d+(?:\.\d+)?)\s*(?:crates?|bags?|sacks?|kgs?|kilos?|kilograms?|quintals?|qtls?|ಕ್ರೇಟ್(?:ಗಳು)?|ಚೀಲ(?:ಗಳು)?|ಕೆ\.?ಜಿ|ಕಿಲೋ|ಕ್ವಿಂಟಾಲ್|క్రేట్(?:లు)?|బస్తా(?:లు)?|కిలో(?:లు)?|క్వింటాల్|கிரேட்(?:கள்)?|மூட்டை(?:கள்)?|கிலோ|குவிண்டால்|ക്രേറ്റ്(?:കൾ)?|ചാക്ക്(?:കൾ)?|കിലോ|ക്വിന്റൽ|क्रेट|बोरी|किलो|क्विंटल)/i.exec(
      clean
    );
  if (qtyMatch) {
    const val = Number(qtyMatch[1]);
    if (Number.isFinite(val) && val > 0) quantity = val;
  }

  // 5. Rate extraction (explicit @/rs/₹/per/rate/final or second standalone number)
  let rate: number | null = null;
  const explicitRateMatch =
    /(?:@|rs\.?|₹|rate|price|for|at|final|last|offer|give|take|ದರ|ಬೆಲೆ|ధర|விலை|വില|भाव|रुपये|ರೂ)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rs\.?|₹|rupees?|per\s*(?:crate|bag|kg|quintal|qtl)|final|last|ರೂಪಾಯಿ|ರೂ|రూ|ரூ|രൂപ|रुपये|फाइनल|ಫೈನಲ್|ఫైనల్|ஃபைனல்|ഫൈനൽ)/i.exec(
      clean
    );
  if (explicitRateMatch) {
    const val = Number(explicitRateMatch[1] || explicitRateMatch[2]);
    if (Number.isFinite(val) && val > 0 && val !== quantity) {
      rate = val;
    }
  }

  // Fallback: inspect all numbers in utterance after excluding quantity, commission, transport
  if (rate === null) {
    const allNums = Array.from(clean.matchAll(/\d+(?:\.\d+)?/g))
      .map((m) => Number(m[0]))
      .filter(
        (n) =>
          Number.isFinite(n) &&
          n > 0 &&
          n !== quantity &&
          n !== commissionPct &&
          n !== transportAmount
      );
    if (allNums.length > 0) {
      rate = allNums[allNums.length - 1];
    }
  }

  const effectiveQty = quantity ?? currentDeal?.quantity ?? null;
  const effectiveRate = rate ?? currentDeal?.latestRate ?? null;
  const totalAmount =
    effectiveQty !== null && effectiveRate !== null
      ? Math.round(effectiveQty * effectiveRate * 100) / 100
      : null;

  // 6. Intent classification
  let intent: NegotiationIntent = 'general';
  if (ACCEPT_RE.test(combined) && !REJECT_RE.test(combined)) {
    intent = 'accept';
  } else if (REJECT_RE.test(combined)) {
    intent = 'reject';
  } else if (FINAL_RE.test(combined)) {
    intent = 'final';
  } else if (rate !== null || quantity !== null) {
    intent = currentDeal?.latestRate !== null && currentDeal?.latestRate !== undefined
      ? 'counter'
      : 'offer';
  } else if (QUALITY_RE.test(combined)) {
    intent = 'quality_query';
  } else if (TRANSPORT_RE.test(combined)) {
    intent = 'transport_note';
  }

  return {
    rawText: clean,
    speaker,
    cropId,
    cropRaw,
    quantity: effectiveQty,
    unit,
    rate: effectiveRate,
    grade,
    commissionPct,
    transportAmount,
    intent,
    totalAmount,
  };
}

export function updateDealState(
  prev: NegotiationDealState,
  parsed: ParsedTradeUtterance
): NegotiationDealState {
  const cropId = parsed.cropId ?? prev.cropId;
  const cropRaw = parsed.cropRaw ?? prev.cropRaw;
  const quantity = parsed.quantity ?? prev.quantity;
  const unit = parsed.quantity !== null ? parsed.unit : prev.unit;
  const latestRate = parsed.rate ?? prev.latestRate;
  const grade = parsed.grade ?? prev.grade;
  const commissionPct = parsed.commissionPct ?? prev.commissionPct;
  const transportAmount = parsed.transportAmount ?? prev.transportAmount;
  const totalAmount =
    quantity !== null && latestRate !== null
      ? Math.round(quantity * latestRate * 100) / 100
      : prev.totalAmount;
  const status: 'open' | 'locked' =
    parsed.intent === 'accept' ? 'locked' : prev.status;

  return {
    cropId,
    cropRaw,
    quantity,
    unit,
    latestRate,
    grade,
    commissionPct,
    transportAmount,
    totalAmount,
    status,
  };
}

interface BridgePhrases {
  sellerRole: string;
  buyerRole: string;
  offerLead: string;
  counterLead: string;
  finalLead: string;
  acceptLine: string;
  rejectLine: string;
  qualityLine: string;
  transportLine: string;
  totalWord: string;
  gradePrefix: string;
  commWord: string;
  transportWord: string;
  perWord: string;
  askConfirm: string;
  generalFallback: string;
}

const BRIDGE_PHRASES: Record<VaaniLang, BridgePhrases> = {
  'en-IN': {
    sellerRole: 'Seller',
    buyerRole: 'Buyer',
    offerLead: 'offers',
    counterLead: 'counters with',
    finalLead: 'gives final rate',
    acceptLine: 'accepts and confirms the deal',
    rejectLine: 'says this rate does not work and asks for a better price',
    qualityLine: 'asks about fresh quality and grade',
    transportLine: 'shares transport and mandi cost details',
    totalWord: 'Total',
    gradePrefix: 'Grade',
    commWord: 'Commission',
    transportWord: 'Transport',
    perWord: 'per',
    askConfirm: 'Do you agree?',
    generalFallback: 'says:',
  },
  'kn-IN': {
    sellerRole: 'ಮಾರಾಟಗಾರರು',
    buyerRole: 'ಖರೀದಿದಾರರು',
    offerLead: 'ದರ ಹೇಳುತ್ತಿದ್ದಾರೆ',
    counterLead: 'ಹೊಸ ದರ ಕೇಳುತ್ತಿದ್ದಾರೆ',
    finalLead: 'ಕೊನೆಯ ಫೈನಲ್ ದರ ಹೇಳುತ್ತಿದ್ದಾರೆ',
    acceptLine: 'ಈ ದರಕ್ಕೆ ಒಪ್ಪಿಗೆ ನೀಡಿ ಡೀಲ್ ಪಕ್ಕಾ ಮಾಡಿದ್ದಾರೆ',
    rejectLine: 'ಈ ದರ ಸಾಧ್ಯವಿಲ್ಲ, ಸ್ವಲ್ಪ ಉತ್ತಮ ದರ ನೀಡಿ ಎಂದು ಕೇಳುತ್ತಿದ್ದಾರೆ',
    qualityLine: 'ಮಾಲಿನ ತಾಜಾತನ ಮತ್ತು ಗ್ರೇಡ್ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದಾರೆ',
    transportLine: 'ಸಾಗಾಟ ಮತ್ತು ಹಮಾಲಿ ವಿವರ ಹೇಳುತ್ತಿದ್ದಾರೆ',
    totalWord: 'ಒಟ್ಟು',
    gradePrefix: 'ಗ್ರೇಡ್',
    commWord: 'ಕಮಿಷನ್',
    transportWord: 'ಬಾಡಿಗೆ',
    perWord: 'ಪ್ರತಿ',
    askConfirm: 'ನಿಮಗೆ ಒಪ್ಪಿಗೆ ಇದೆಯೇ?',
    generalFallback: 'ಹೇಳುತ್ತಿದ್ದಾರೆ:',
  },
  'kn-en': {
    sellerRole: 'Seller',
    buyerRole: 'Buyer',
    offerLead: 'offer maadta iddare',
    counterLead: 'counter rate kelta iddare',
    finalLead: 'final rate helta iddare',
    acceptLine: 'ee rate ge oppige needi deal confirm maadiddare',
    rejectLine: 'ee rate aagalla, swalpa better rate kodi anta helta iddare',
    qualityLine: 'stock freshness mattu grade bagge kelta iddare',
    transportLine: 'transport mattu hamali details helta iddare',
    totalWord: 'Total',
    gradePrefix: 'Grade',
    commWord: 'Commission',
    transportWord: 'Transport',
    perWord: 'per',
    askConfirm: 'Deal ok na?',
    generalFallback: 'helta iddare:',
  },
  'te-IN': {
    sellerRole: 'అమ్మకందారు',
    buyerRole: 'కొనుగోలుదారు',
    offerLead: 'ధర చెబుతున్నారు',
    counterLead: 'కొత్త ధర అడుగుతున్నారు',
    finalLead: 'చివరి ఫైనల్ ధర చెబుతున్నారు',
    acceptLine: 'ఈ ధరకు ఒప్పుకొని డీల్ ఖాయం చేశారు',
    rejectLine: 'ఈ ధర కుదరదు, ఇంకొంచెం మంచి ధర ఇవ్వమని అడుగుతున్నారు',
    qualityLine: 'సరుకు నాణ్యత మరియు గ్రేడ్ గురించి అడుగుతున్నారు',
    transportLine: 'రవాణా మరియు హమాలీ వివరాలు చెబుతున్నారు',
    totalWord: 'మొత్తం',
    gradePrefix: 'గ్రేడ్',
    commWord: 'కమిషన్',
    transportWord: 'రవాణా',
    perWord: 'ప్రతి',
    askConfirm: 'మీకు సమ్మతమా?',
    generalFallback: 'చెబుతున్నారు:',
  },
  'ta-IN': {
    sellerRole: 'விற்பனையாளர்',
    buyerRole: 'வாங்குபவர்',
    offerLead: 'விலை சொல்கிறார்',
    counterLead: 'மாற்று விலை கேட்கிறார்',
    finalLead: 'இறுதி விலை சொல்கிறார்',
    acceptLine: 'இந்த விலைக்கு சம்மதித்து ஒப்பந்தத்தை உறுதி செய்தார்',
    rejectLine: 'இந்த விலை ஒத்துவராது, சற்று நல்ல விலை கேட்கிறார்',
    qualityLine: 'பொருளின் தரம் மற்றும் கிரேடு பற்றி கேட்கிறார்',
    transportLine: 'போக்குவரத்து மற்றும் சுமைக்கூலி விவரம் சொல்கிறார்',
    totalWord: 'மொத்தம்',
    gradePrefix: 'கிரேடு',
    commWord: 'கமிஷன்',
    transportWord: 'போக்குவரத்து',
    perWord: 'ஒரு',
    askConfirm: 'சம்மதமா?',
    generalFallback: 'சொல்கிறார்:',
  },
  'ml-IN': {
    sellerRole: 'വിൽപ്പനക്കാരൻ',
    buyerRole: 'വാങ്ങുന്നയാൾ',
    offerLead: 'വില പറയുന്നു',
    counterLead: 'പുതിയ വില ചോദിക്കുന്നു',
    finalLead: 'അവസാന ഫൈനൽ വില പറയുന്നു',
    acceptLine: 'ഈ വില സമ്മതിച്ച് ഡീൽ ഉറപ്പിച്ചു',
    rejectLine: 'ഈ വിലയ്ക്ക് കഴിയില്ല, അല്പം മെച്ചപ്പെട്ട വില ചോദിക്കുന്നു',
    qualityLine: 'സാധനത്തിന്റെ ഗുണനിലവാരവും ഗ്രേഡും ചോദിക്കുന്നു',
    transportLine: 'വാഹന വാടകയും കയറ്റിറക്കു വിവരവും പറയുന്നു',
    totalWord: 'ആകെ',
    gradePrefix: 'ഗ്രേഡ്',
    commWord: 'കമ്മീഷൻ',
    transportWord: 'വാടക',
    perWord: 'ഒരു',
    askConfirm: 'സമ്മതമാണോ?',
    generalFallback: 'പറയുന്നു:',
  },
  'hi-IN': {
    sellerRole: 'विक्रेता',
    buyerRole: 'खरीदार',
    offerLead: 'भाव बता रहे हैं',
    counterLead: 'नया भाव दे रहे हैं',
    finalLead: 'आखिरी फाइनल भाव बता रहे हैं',
    acceptLine: 'इस भाव पर सहमत होकर सौदा पक्का कर रहे हैं',
    rejectLine: 'कह रहे हैं यह भाव नहीं जमेगा, बेहतर भाव दें',
    qualityLine: 'माल की ताजगी और ग्रेड के बारे में पूछ रहे हैं',
    transportLine: 'भाड़ा और हमाली की जानकारी दे रहे हैं',
    totalWord: 'कुल',
    gradePrefix: 'ग्रेड',
    commWord: 'कमीशन',
    transportWord: 'भाड़ा',
    perWord: 'प्रति',
    askConfirm: 'क्या सौदा पक्का करें?',
    generalFallback: 'कह रहे हैं:',
  },
};

function singularUnit(unit: NegotiationUnit): string {
  if (unit === 'crates') return 'crate';
  if (unit === 'bags') return 'bag';
  if (unit === 'quintal') return 'quintal';
  return 'kg';
}

/**
 * Generates an accurate, natural trade translation in `targetLang` while strictly
 * preserving every locked number (quantity, rate, total, commission, transport) and localized crop.
 */
export function translateTradeUtterance(
  parsed: ParsedTradeUtterance,
  targetLang: VaaniLang
): { translatedText: string; spokenTargetText: string } {
  const p = BRIDGE_PHRASES[targetLang] || BRIDGE_PHRASES['en-IN'];
  const speakerLabel = parsed.speaker === 'seller' ? p.sellerRole : p.buyerRole;

  const cropLabel = parsed.cropId
    ? localizeCropByNameOrId(parsed.cropId, targetLang)
    : parsed.cropRaw
      ? localizeCropByNameOrId(parsed.cropRaw, targetLang)
      : '';

  const unitWord = localizeUnitWord(parsed.unit, targetLang);
  const perUnitWord = localizeUnitWord(singularUnit(parsed.unit), targetLang);

  const qtyPart = parsed.quantity !== null ? `${parsed.quantity} ${unitWord}` : '';
  const gradePart = parsed.grade ? `${p.gradePrefix} ${parsed.grade}` : '';
  const itemSpec = [qtyPart, cropLabel, gradePart].filter(Boolean).join(' ');

  const ratePart =
    parsed.rate !== null
      ? `${p.perWord} ${perUnitWord} ${formatINR(parsed.rate)}`
      : '';
  const totalPart =
    parsed.totalAmount !== null
      ? `${p.totalWord} ${formatINR(parsed.totalAmount)}`
      : '';
  const extraParts: string[] = [];
  if (parsed.commissionPct !== null) {
    extraParts.push(`${p.commWord} ${parsed.commissionPct}%`);
  }
  if (parsed.transportAmount !== null) {
    extraParts.push(`${p.transportWord} ${formatINR(parsed.transportAmount)}`);
  }
  const extraStr = extraParts.length > 0 ? ` • ${extraParts.join(', ')}` : '';

  let translatedText = '';
  if (parsed.intent === 'accept') {
    const dealDetail = [itemSpec, ratePart, totalPart].filter(Boolean).join(', ');
    translatedText = dealDetail
      ? `${speakerLabel} ${p.acceptLine}: ${dealDetail}.${extraStr}`
      : `${speakerLabel} ${p.acceptLine}.`;
  } else if (parsed.intent === 'reject') {
    const rateHint = ratePart ? ` (${ratePart})` : '';
    translatedText = `${speakerLabel} ${p.rejectLine}${rateHint}.${extraStr}`;
  } else if (parsed.intent === 'final' || parsed.intent === 'offer' || parsed.intent === 'counter') {
    const lead =
      parsed.intent === 'final'
        ? p.finalLead
        : parsed.intent === 'counter'
          ? p.counterLead
          : p.offerLead;
    const body = [itemSpec, ratePart, totalPart].filter(Boolean).join(', ');
    translatedText = `${speakerLabel} ${lead}: ${body}${extraStr}. ${p.askConfirm}`;
  } else if (parsed.intent === 'quality_query') {
    const about = cropLabel ? ` (${cropLabel})` : '';
    translatedText = `${speakerLabel} ${p.qualityLine}${about}.`;
  } else if (parsed.intent === 'transport_note') {
    translatedText = `${speakerLabel} ${p.transportLine}${extraStr || `: ${parsed.rawText}`}.`;
  } else {
    const body = [itemSpec, ratePart, totalPart].filter(Boolean).join(', ');
    translatedText = body
      ? `${speakerLabel} ${p.offerLead}: ${body}${extraStr}.`
      : `${speakerLabel} ${p.generalFallback} ${parsed.rawText}`;
  }

  return {
    translatedText,
    spokenTargetText: translatedText.replace(/•/g, ','),
  };
}

function buildSingleLangDealSection(
  deal: NegotiationDealState,
  lang: VaaniLang,
  placeLabel: string
): string {
  const p = BRIDGE_PHRASES[lang] || BRIDGE_PHRASES['en-IN'];
  const u = getLocalizedUnits(lang);
  const cropName = deal.cropId
    ? localizeCropByNameOrId(deal.cropId, lang)
    : deal.cropRaw
      ? localizeCropByNameOrId(deal.cropRaw, lang)
      : '—';
  const unitWord = localizeUnitWord(deal.unit, lang);
  const perUnitWord = localizeUnitWord(singularUnit(deal.unit), lang);
  const qtyText = deal.quantity !== null ? `${deal.quantity} ${unitWord}` : '—';
  const rateText =
    deal.latestRate !== null ? `${formatINR(deal.latestRate)} / ${perUnitWord}` : '—';
  const totalText = deal.totalAmount !== null ? formatINR(deal.totalAmount) : '—';

  switch (lang) {
    case 'kn-IN':
      return (
        `[${getVaaniLangNativeBadge(lang)}] ಮಂಡಿ ವ್ಯಾಪಾರ ದೃಢೀಕರಣ (${placeLabel})\n` +
        `• ಬೆಳೆ: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• ಪ್ರಮಾಣ: ${qtyText} | ಒಪ್ಪಿದ ದರ: ${rateText}\n` +
        `• ಒಟ್ಟು ಮೊತ್ತ: ${totalText}`
      );
    case 'te-IN':
      return (
        `[${getVaaniLangNativeBadge(lang)}] మండీ వ్యాపార నిర్ధారణ (${placeLabel})\n` +
        `• పంట: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• పరిమాణం: ${qtyText} | ఒప్పుకున్న ధర: ${rateText}\n` +
        `• మొత్తం విలువ: ${totalText}`
      );
    case 'ta-IN':
      return (
        `[${getVaaniLangNativeBadge(lang)}] மண்டி ஒப்பந்த உறுதிப்படுத்தல் (${placeLabel})\n` +
        `• பயிர்: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• அளவு: ${qtyText} | ஒப்புக்கொண்ட விலை: ${rateText}\n` +
        `• மொத்த தொகை: ${totalText}`
      );
    case 'ml-IN':
      return (
        `[${getVaaniLangNativeBadge(lang)}] മണ്ടി വ്യാപാര സ്ഥിരീകരണം (${placeLabel})\n` +
        `• വിള: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• അളവ്: ${qtyText} | സമ്മതിച്ച വില: ${rateText}\n` +
        `• ആകെ തുക: ${totalText}`
      );
    case 'hi-IN':
      return (
        `[${getVaaniLangNativeBadge(lang)}] मंडी सौदा पुष्टि (${placeLabel})\n` +
        `• फसल: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• मात्रा: ${qtyText} | तय भाव: ${rateText}\n` +
        `• कुल राशि: ${totalText}`
      );
    default:
      return (
        `[${getVaaniLangNativeBadge(lang)}] Border-Mandi Deal Confirmation (${placeLabel})\n` +
        `• Crop: ${cropName}${deal.grade ? ` (${p.gradePrefix} ${deal.grade})` : ''}\n` +
        `• Quantity: ${qtyText} | Agreed Rate: ${rateText}\n` +
        `• ${u.estProfit ? 'Total Value' : 'Total'}: ${totalText}`
      );
  }
}

export function buildDualLanguageDealSlip(params: {
  deal: NegotiationDealState;
  sellerLang: VaaniLang;
  buyerLang: VaaniLang;
  placeLabel: string;
  timestampIso?: string;
}): string {
  const { deal, sellerLang, buyerLang, placeLabel } = params;
  const ts = (params.timestampIso || new Date().toISOString()).replace('T', ' ').slice(0, 16);
  const sellerBlock = buildSingleLangDealSection(deal, sellerLang, placeLabel);
  const buyerBlock =
    buyerLang === sellerLang
      ? ''
      : `\n\n---\n\n${buildSingleLangDealSection(deal, buyerLang, placeLabel)}`;

  return `BS VAANI · BhoomiShakti\n${sellerBlock}${buyerBlock}\n\n${ts}`;
}
