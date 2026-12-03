import { detectLedgerQueryType } from './localLedgerService';
import { lookupMandiPrice } from './mandiService';
import { hasPattiIntentSignal } from './pattiCalculator';
import { parseQuickFinanceEntry } from './quickEntryParser';
import { normalizeSpeechQuery } from './speechNormalizer';
import { VaaniIntent } from './types';

const WEATHER_KEYS = [
  'weather', 'rain', 'temperature', 'forecast', 'climate', 'wind', 'heat', 'spoilage', 'humidity',
  'havamana', 'male', 'ಹವಾಮಾನ', 'ಮಳೆ', 'ಬಿಸಿಲು',
  'mausam', 'barish', 'मौसम', 'बारिश', 'गर्मी',
  'vanilai', 'mazhai', 'வானிலை', 'மழை', 'வெப்பம்',
];

const MANDI_KEYS = [
  'price', 'rate', 'mandi', 'market', 'apmc', 'bele', 'bhav', 'vilai',
  'ದರ', 'ಬೆಲೆ', 'ಮಾರುಕಟ್ಟೆ', 'ಮಂಡಿ', 'भाव', 'मंडी', 'दाम', 'விலை', 'சந்தை',
];

const REMINDER_KEYS = [
  'remind', 'reminder', 'alert', 'schedule', 'alarm',
  'ಜ್ಞಾಪನೆ', 'ನೆನಪಿಸು', 'रिमाइंडर', 'याद', 'நினைவூட்டல்',
];

const SCHEME_KEYS = [
  'scheme', 'yojana', 'subsidy', 'kisan', 'pm-kisan', 'pmkisan', 'pmfby',
  'bima', 'insurance', 'loan', 'kcc', 'krishi bhagya',
  'ಯೋಜನೆ', 'ಸಬ್ಸಿಡಿ', 'ವಿಮೆ', 'ಸಾಲ', 'ಪಿಎಂ-ಕಿಸಾನ್', 'ಪಿಎಂ ಕಿಸಾನ್',
  'योजना', 'सब्सिडी', 'बीमा', 'पीएम-किसान', 'पीएम किसान',
  'திட்டம்', 'மானியம்', 'காப்பீடு', 'பிஎம்-கிசான்', 'பிஎம் கிசான்',
];

const GUIDE_KEYS = [
  'spray', 'spraying', 'sowing', 'seed', 'blight', 'pest', 'disease', 'fertilizer', 'crop', 'guide',
  'ಸಿಂಪಡಣೆ', 'ಬಿತ್ತನೆ', 'ರೋಗ', 'ಕೀಟ', 'ಮಾರ್ಗದರ್ಶನ',
  'छिड़काव', 'बुवाई', 'रोग', 'मार्गदर्शन',
  'தெளிப்பு', 'விதைப்பு', 'நோய்', 'வழிகாட்டுதல்',
];

function hasAny(q: string, keys: string[]): boolean {
  return keys.some((k) => q.includes(k));
}

export function detectIntent(query: string): VaaniIntent {
  const raw = query.trim();
  const normalized = normalizeSpeechQuery(raw);
  if (!normalized) return 'out_of_scope';

  const combined = `${normalized} ${raw.toLowerCase()}`;

  // 1. Deterministic Mandi Patti calculation (e.g. "20 crates @ 450, 5% comm" or "tomato patti calculation")
  if (hasPattiIntentSignal(normalized, raw)) {
    return 'patti_calc';
  }

  // 2. Voice-to-Finance draft entry (e.g. "spent 1200 on urea", "sold 500 tomato")
  if (parseQuickFinanceEntry(raw, normalized) !== null) {
    return 'quick_entry';
  }

  // 3. Personal / Shop SQLite ledger queries (Galla, Khata, Rate Book, Diary logs, Weekly expenses)
  if (detectLedgerQueryType(normalized, raw) !== null) {
    return 'ledger';
  }

  // 4. Core farm & market intents
  if (hasAny(combined, REMINDER_KEYS)) return 'reminder';
  if (hasAny(combined, WEATHER_KEYS)) return 'weather';
  if (hasAny(combined, MANDI_KEYS)) return 'mandi';
  if (hasAny(combined, SCHEME_KEYS)) return 'scheme';
  if (hasAny(combined, GUIDE_KEYS)) return 'guide';

  // 5. Ambiguity detection: bare crop name without a clear price/disease/patti intent
  if (lookupMandiPrice(normalized) !== null || lookupMandiPrice(raw) !== null) {
    return 'ambiguous';
  }

  return 'out_of_scope';
}
