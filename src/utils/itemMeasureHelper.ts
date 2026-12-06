import type { RateBookUnit } from '../db/rateBookRepo';
import type { VaaniLang } from '../vaani/types';

export type ItemMeasureUnit = 'kg' | 'g' | 'pkt' | 'L' | 'pcs' | 'box' | 'bag' | 'qtl' | 'doz';

export const ITEM_MEASURE_UNITS: ItemMeasureUnit[] = [
  'kg',
  'g',
  'pkt',
  'L',
  'pcs',
  'box',
  'bag',
  'qtl',
  'doz',
];

export const MEASURE_LANG_CYCLE: { lang: VaaniLang; badge: string }[] = [
  { lang: 'en-IN', badge: 'EN' },
  { lang: 'kn-IN', badge: 'KN' },
  { lang: 'kn-en', badge: 'KN+EN' },
  { lang: 'te-IN', badge: 'TE' },
  { lang: 'ta-IN', badge: 'TA' },
  { lang: 'ml-IN', badge: 'ML' },
  { lang: 'hi-IN', badge: 'HI' },
];

export function getMeasureLangBadge(lang: VaaniLang): string {
  return MEASURE_LANG_CYCLE.find((x) => x.lang === lang)?.badge ?? 'EN';
}

export function getNextMeasureLang(current: VaaniLang): VaaniLang {
  const idx = MEASURE_LANG_CYCLE.findIndex((x) => x.lang === current);
  const nextIdx = idx < 0 ? 0 : (idx + 1) % MEASURE_LANG_CYCLE.length;
  return MEASURE_LANG_CYCLE[nextIdx].lang;
}

export interface ItemMeasureUiStrings {
  qtyLabel: string;
  addQtyUnitBtn: string;
  removeMeasureBoxA11y: string;
  speakMeasureA11y: string;
  stopMeasureMicA11y: string;
  switchLangA11y: string;
  listeningHint: string;
  unitLabels: Record<ItemMeasureUnit, string>;
}

const MEASURE_UI: Record<VaaniLang, ItemMeasureUiStrings> = {
  'en-IN': {
    qtyLabel: 'Qty & Unit',
    addQtyUnitBtn: 'Add Qty / Unit',
    removeMeasureBoxA11y: 'Remove quantity and unit box',
    speakMeasureA11y: 'Speak quantity and unit',
    stopMeasureMicA11y: 'Stop listening',
    switchLangA11y: 'Switch voice language',
    listeningHint: 'Say e.g. "2 packets", "1.5 kg", "500 gram"...',
    unitLabels: {
      kg: 'kg',
      g: 'g',
      pkt: 'pkt',
      L: 'L',
      pcs: 'pcs',
      box: 'box',
      bag: 'bag',
      qtl: 'qtl',
      doz: 'doz',
    },
  },
  'kn-IN': {
    qtyLabel: 'ಪ್ರಮಾಣ & ಘಟಕ',
    addQtyUnitBtn: 'ಪ್ರಮಾಣ / ಘಟಕ ಸೇರಿಸಿ',
    removeMeasureBoxA11y: 'ಪ್ರಮಾಣ ಮತ್ತು ಘಟಕ ಬಾಕ್ಸ್ ತೆಗೆಯಿರಿ',
    speakMeasureA11y: 'ಪ್ರಮಾಣ ಮತ್ತು ಘಟಕ ಮಾತನಾಡಿ',
    stopMeasureMicA11y: 'ಮೈಕ್ ನಿಲ್ಲಿಸಿ',
    switchLangA11y: 'ಧ್ವನಿ ಭಾಷೆ ಬದಲಿಸಿ',
    listeningHint: 'ಹೇಳಿ ಉದಾ: "2 ಪ್ಯಾಕೆಟ್", "1.5 ಕೆಜಿ", "500 ಗ್ರಾಂ"...',
    unitLabels: {
      kg: 'ಕೆಜಿ',
      g: 'ಗ್ರಾಂ',
      pkt: 'ಪ್ಯಾಕೆಟ್',
      L: 'ಲೀಟರ್',
      pcs: 'ಪೀಸ್',
      box: 'ಬಾಕ್ಸ್',
      bag: 'ಚೀಲ',
      qtl: 'ಕ್ವಿಂಟಲ್',
      doz: 'ಡಜನ್',
    },
  },
  'kn-en': {
    qtyLabel: 'Qty & Unit',
    addQtyUnitBtn: 'Qty / Unit Serisi',
    removeMeasureBoxA11y: 'Qty & Unit box tegi',
    speakMeasureA11y: 'Qty mattu unit maatanadi',
    stopMeasureMicA11y: 'Mic stop maadi',
    switchLangA11y: 'Voice bhashe badalisi',
    listeningHint: 'Heli e.g. "2 packet", "1.5 kg", "500 gram"...',
    unitLabels: {
      kg: 'kg',
      g: 'g',
      pkt: 'pkt',
      L: 'L',
      pcs: 'pcs',
      box: 'box',
      bag: 'bag',
      qtl: 'qtl',
      doz: 'doz',
    },
  },
  'te-IN': {
    qtyLabel: 'పరిమాణం & యూనిట్',
    addQtyUnitBtn: 'పరిమాణం / యూనిట్ చేర్చు',
    removeMeasureBoxA11y: 'పరిమాణం బాక్స్ తొలగించు',
    speakMeasureA11y: 'పరిమాణం మరియు యూనిట్ చెప్పండి',
    stopMeasureMicA11y: 'మైక్ ఆపు',
    switchLangA11y: 'వాయిస్ భాష మార్చు',
    listeningHint: 'చెప్పండి ఉదా: "2 ప్యాకెట్లు", "1.5 కిలో", "500 గ్రాము"...',
    unitLabels: {
      kg: 'కిలో',
      g: 'గ్రా',
      pkt: 'ప్యాకెట్',
      L: 'లీటర్',
      pcs: 'పీస్',
      box: 'బాక్స్',
      bag: 'బస్తా',
      qtl: 'క్వింటాల్',
      doz: 'డజను',
    },
  },
  'ta-IN': {
    qtyLabel: 'அளவு & அலகு',
    addQtyUnitBtn: 'அளவு / அலகு சேர்',
    removeMeasureBoxA11y: 'அளவு பெட்டியை நீக்கு',
    speakMeasureA11y: 'அளவு மற்றும் அலகைச் சொல்லுங்கள்',
    stopMeasureMicA11y: 'மைக் நிறுத்து',
    switchLangA11y: 'குரல் மொழியை மாற்று',
    listeningHint: 'சொல்லுங்கள் எ.கா: "2 பாக்கெட்", "1.5 கிலோ", "500 கிராம்"...',
    unitLabels: {
      kg: 'கிலோ',
      g: 'கிராம்',
      pkt: 'பாக்கெட்',
      L: 'லிட்டர்',
      pcs: 'பீஸ்',
      box: 'பாக்ஸ்',
      bag: 'மூட்டை',
      qtl: 'குவிண்டால்',
      doz: 'டஜன்',
    },
  },
  'ml-IN': {
    qtyLabel: 'അളവ് & യൂണിറ്റ്',
    addQtyUnitBtn: 'അളവ് / യൂണിറ്റ് ചേർക്കുക',
    removeMeasureBoxA11y: 'അളവ് ബോക്സ് നീക്കുക',
    speakMeasureA11y: 'അളവും യൂണിറ്റും പറയുക',
    stopMeasureMicA11y: 'മൈക്ക് നിർത്തുക',
    switchLangA11y: 'വോയ്‌സ് ഭാഷ മാറ്റുക',
    listeningHint: 'പറയുക ഉദാ: "2 പാക്കറ്റ്", "1.5 കിലോ", "500 ഗ്രാം"...',
    unitLabels: {
      kg: 'കിലോ',
      g: 'ഗ്രാം',
      pkt: 'പാക്കറ്റ്',
      L: 'ലിറ്റർ',
      pcs: 'പീസ്',
      box: 'ബോക്സ്',
      bag: 'ചാക്ക്',
      qtl: 'ക്വിന്റൽ',
      doz: 'ഡസൻ',
    },
  },
  'hi-IN': {
    qtyLabel: 'मात्रा व इकाई',
    addQtyUnitBtn: 'मात्रा / इकाई जोड़ें',
    removeMeasureBoxA11y: 'मात्रा और इकाई बॉक्स हटाएँ',
    speakMeasureA11y: 'मात्रा और इकाई बोलें',
    stopMeasureMicA11y: 'माइक रोकें',
    switchLangA11y: 'वॉइस भाषा बदलें',
    listeningHint: 'बोलें उदा: "2 पैकेट", "1.5 किलो", "500 ग्राम"...',
    unitLabels: {
      kg: 'किलो',
      g: 'ग्राम',
      pkt: 'पैकेट',
      L: 'लीटर',
      pcs: 'पीस',
      box: 'बॉक्स',
      bag: 'बोरी',
      qtl: 'क्विंटल',
      doz: 'दर्जन',
    },
  },
};

export function getItemMeasureUiStrings(lang: VaaniLang): ItemMeasureUiStrings {
  return MEASURE_UI[lang] || MEASURE_UI['en-IN'];
}

export function fromRateBookUnitToMeasure(unit?: RateBookUnit | null): ItemMeasureUnit | null {
  switch (unit) {
    case 'kg':
      return 'kg';
    case 'box':
    case 'crate':
      return 'box';
    case 'pcs':
      return 'pcs';
    case 'bundle':
      return 'pkt';
    default:
      return null;
  }
}

export function detectSmartMeasureUnit(
  itemName: string,
  rateBookUnit?: RateBookUnit | null
): ItemMeasureUnit {
  const fromRb = fromRateBookUnitToMeasure(rateBookUnit);
  if (fromRb) return fromRb;

  const lower = itemName.trim().toLowerCase();
  if (!lower) return 'kg';

  // Packets / pouches / FMCG items
  if (
    /packet|pkt|pouch|sachet|satchet|colgate|paste|soap|shampoo|biscuit|maggi|noodle|chips|masala|powder|tea|coffee|salt|detergent|surf|ಪ್ಯಾಕೆಟ್|ಸಾಬೂನು|पैक|पैकेट|साबुन|ప్యాకెట్|பாக்கெட்|പാക്കറ്റ്/i.test(
      lower
    )
  ) {
    return 'pkt';
  }

  // Liquids / Dairy / Oils / Ghee
  if (
    /milk|oil|ghee|tupp|tuppa|water|juice|curd|buttermilk|lassi|honey|petrol|diesel|ತುಪ್ಪ|ಹಾಲು|ಎಣ್ಣೆ|ನೀರು|दूध|तेल|घी|पानी|పాలు|నూనె|నెయ్యి|பால்|எண்ணெய்|நெய்|പാൽ|എണ്ണ|നെയ്യ്/i.test(
      lower
    )
  ) {
    return 'L';
  }

  // Dozen items
  if (
    /egg|banana|ಮೊಟ್ಟೆ|ಬಾಳೆ|अंडा|केला|గుడ్డు|అరటి|முட்டை|வாழை|മുട്ട|വാഴപ്പഴം/i.test(lower)
  ) {
    return 'doz';
  }

  // Pieces / Individual items
  if (
    /coconut|pumpkin|cabbage|cauliflower|bottle|brush|pen|notebook|ತೆಂಗಿನ|ಎಲೆಕೋಸು|नारियल|गोभी|కొబ్బరి|தேங்காய்|തേങ്ങ/i.test(
      lower
    )
  ) {
    return 'pcs';
  }

  // Sacks / Bags
  if (
    /sack|bag|gunny|urea|fertilizer|cement|ಚೀಲ|ಬ್ಯಾಗ್|बोरी|बैग|బస్తా|మూட்டை|மூட்டை|ചാക്ക്/i.test(
      lower
    )
  ) {
    return 'bag';
  }

  // Boxes / Crates
  if (/box|crate|tray|carton|ಕ್ರೇಟ್|ಬಾಕ್ಸ್|क्रेट|बॉक्स|బాక్స్|பாக்ஸ்|ബോക്സ്/i.test(lower)) {
    return 'box';
  }

  return 'kg';
}

function normalizeIndicDigits(input: string): string {
  return input
    .replace(/[\u0CE6-\u0CEF]/g, (c) => String(c.charCodeAt(0) - 0x0ce6))
    .replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x0966))
    .replace(/[\u0C66-\u0C6F]/g, (c) => String(c.charCodeAt(0) - 0x0c66))
    .replace(/[\u0BE6-\u0BEF]/g, (c) => String(c.charCodeAt(0) - 0x0be6))
    .replace(/[\u0D66-\u0D6F]/g, (c) => String(c.charCodeAt(0) - 0x0d66));
}

const SPOKEN_NUMBER_WORDS: [RegExp, number][] = [
  [/\b(?:one\s+and\s+(?:a\s+)?half)\b|ಒಂದೂವರೆ|onduvare|डेढ़|एक\s*और\s*आधा|ఒకటిన్నర|ஒன்றரை|ഒന്നര/i, 1.5],
  [/\b(?:two\s+and\s+(?:a\s+)?half)\b|ಎರಡೂವರೆ|eraduvare|ढाई|రెండున్నర|இரண்டரை|രണ്ടര/i, 2.5],
  [/\b(?:half)\b|ಅರ್ಧ|ardha|आधा|అర|அரை|അര/i, 0.5],
  [/\b(?:quarter)\b|ಕಾಲು|paavu|पाव|పావు|கால்|കാൽ/i, 0.25],
  [/\b(?:one)\b|ಒಂದು|ondu|एक|ఒక|ஒன்று|ഒരു/i, 1],
  [/\b(?:two)\b|ಎರಡು|eradu|दो|రెండు|இரண்டு|രണ്ട്/i, 2],
  [/\b(?:three)\b|ಮೂರು|mooru|तीन|మూడు|மூன்று|മൂന്ന്/i, 3],
  [/\b(?:four)\b|ನಾಲ್ಕು|naalku|चार|నాలుగు|நான்கு|നാല്/i, 4],
  [/\b(?:five)\b|ಐದು|aidu|पाँच|पांच|ఐదు|ஐந்து|അഞ്ച്/i, 5],
  [/\b(?:six)\b|ಆರು|aaru|छह|आറു|ఆరు|ஆறு|ആറ്/i, 6],
  [/\b(?:seven)\b|ಏಳು|elu|सात|ఏడు|ஏழு|ഏഴ്/i, 7],
  [/\b(?:eight)\b|ಎಂಟು|entu|आठ|ఎనిమిది|எட்டு|എട്ട്/i, 8],
  [/\b(?:nine)\b|ಒಂಬತ್ತು|ombattu|नौ|తొమ్మిది|ஒன்பது|ഒമ്പത്/i, 9],
  [/\b(?:ten)\b|ಹತ್ತು|hattu|दस|పది|பத்து|പത്ത്/i, 10],
];

const SPOKEN_UNIT_PATTERNS: [RegExp, ItemMeasureUnit][] = [
  [/\b(?:qtl|quintals?|quintaal)\b|ಕ್ವಿಂಟಲ್|ಕ್ವಿಂಟಾಲ್|क्विंटल|క్వింటాల్|குவிண்டால்|ക്വിന്റൽ/i, 'qtl'],
  [/\b(?:kgs?|kilos?|kilograms?)\b|ಕೆಜಿ|ಕೆ\.ಜಿ|ಕಿಲೋ|किलो|किग्रा|కిలో|கிலோ|കിലോ/i, 'kg'],
  [/\b(?:gms?|grams?|g)\b|ಗ್ರಾಂ|ಗ್ರಾಮ್|ग्राम|గ్రాము|గ్రా|கிராம்|ഗ്രാം/i, 'g'],
  [/\b(?:pkts?|packets?|packs?|pouch(?:es)?|sachets?)\b|ಪ್ಯಾಕೆಟ್|ಪ್ಯಾಕ್|पैकेट|पैक|ప్యాకెట్|பாக்கெட்|പാക്കറ്റ്/i, 'pkt'],
  [/\b(?:litres?|liters?|ltrs?|ml|l)\b|ಲೀಟರ್|ಲೀ|लीटर|లీటర్|லிட்டர்|ലിറ്റർ/i, 'L'],
  [/\b(?:doz|dozens?)\b|ಡಜನ್|दर्जन|డజను|டஜன்|ഡസൻ/i, 'doz'],
  [/\b(?:box(?:es)?|crates?|trays?|cartons?)\b|ಬಾಕ್ಸ್|ಕ್ರೇಟ್|बॉक्स|क्रेट|బాక్స్|பாக்ஸ்|ബോക്സ്/i, 'box'],
  [/\b(?:bags?|sacks?|gunny|chila)\b|ಚೀಲ|ಬ್ಯಾಗ್|बोरी|बैग|బస్తా|மூட்டை|ചാക്ക്/i, 'bag'],
  [/\b(?:pcs?|pieces?|nos?|numbers?|units?)\b|ಪೀಸ್|ನಂಗ್|पीस|नग|పీస్|பீஸ்|പീസ്/i, 'pcs'],
];

export interface ParsedSpokenMeasure {
  quantity: number | null;
  unit: ItemMeasureUnit | null;
}

/**
 * Parses spoken quantity and unit across all 7 Indian languages (e.g. "2 packets",
 * "1.5 kg", "500 gram", "ಎರಡು ಪ್ಯಾಕೆಟ್", "आधा लीटर", "3 பீஸ்").
 */
export function parseSpokenMeasure(transcript: string): ParsedSpokenMeasure {
  const clean = normalizeIndicDigits(transcript).trim();
  if (!clean) return { quantity: null, unit: null };

  let quantity: number | null = null;
  const numMatch = /(\d+(?:\.\d+)?)/.exec(clean);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      quantity = Math.round(val * 100) / 100;
    }
  } else {
    for (const [regex, val] of SPOKEN_NUMBER_WORDS) {
      if (regex.test(clean)) {
        quantity = val;
        break;
      }
    }
  }

  let unit: ItemMeasureUnit | null = null;
  for (const [regex, u] of SPOKEN_UNIT_PATTERNS) {
    if (regex.test(clean)) {
      unit = u;
      break;
    }
  }

  return { quantity, unit };
}
