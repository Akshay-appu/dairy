import { VaaniLang } from './types';

interface UnitLexicon {
  kmPerHour: string;
  kilometers: string;
  meters: string;
  kilograms: string;
  grams: string;
  quintal: string;
  milliliters: string;
  liters: string;
  perKilogram: string;
  perQuintal: string;
  perCrate: string;
  perBag: string;
  degreesCelsius: string;
  percent: string;
  rupees: string;
  toWord: string;
  acres: string;
  hectares: string;
  days: string;
  hours: string;
  approximately: string;
  minimum: string;
  maximum: string;
}

const UNIT_LEXICON: Record<VaaniLang, UnitLexicon> = {
  'en-IN': {
    kmPerHour: 'kilometers per hour',
    kilometers: 'kilometers',
    meters: 'meters',
    kilograms: 'kilograms',
    grams: 'grams',
    quintal: 'quintal',
    milliliters: 'milliliters',
    liters: 'liters',
    perKilogram: 'per kilogram',
    perQuintal: 'per quintal',
    perCrate: 'per crate',
    perBag: 'per bag',
    degreesCelsius: 'degrees Celsius',
    percent: 'percent',
    rupees: 'rupees',
    toWord: 'to',
    acres: 'acres',
    hectares: 'hectares',
    days: 'days',
    hours: 'hours',
    approximately: 'approximately',
    minimum: 'minimum',
    maximum: 'maximum',
  },
  'kn-IN': {
    kmPerHour: 'ಕಿಲೋಮೀಟರ್ ಪ್ರತಿ ಗಂಟೆ',
    kilometers: 'ಕಿಲೋಮೀಟರ್',
    meters: 'ಮೀಟರ್',
    kilograms: 'ಕಿಲೋಗ್ರಾಂ',
    grams: 'ಗ್ರಾಂ',
    quintal: 'ಕ್ವಿಂಟಾಲ್',
    milliliters: 'ಮಿಲಿಲೀಟರ್',
    liters: 'ಲೀಟರ್',
    perKilogram: 'ಪ್ರತಿ ಕಿಲೋಗ್ರಾಂಗೆ',
    perQuintal: 'ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್‌ಗೆ',
    perCrate: 'ಪ್ರತಿ ಕ್ರೇಟ್‌ಗೆ',
    perBag: 'ಪ್ರತಿ ಚೀಲಕ್ಕೆ',
    degreesCelsius: 'ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್',
    percent: 'ಶೇಕಡಾ',
    rupees: 'ರೂಪಾಯಿ',
    toWord: 'ರಿಂದ',
    acres: 'ಎಕರೆ',
    hectares: 'ಹೆಕ್ಟೇರ್',
    days: 'ದಿನಗಳು',
    hours: 'ಗಂಟೆಗಳು',
    approximately: 'ಅಂದಾಜು',
    minimum: 'ಕನಿಷ್ಠ',
    maximum: 'ಗರಿಷ್ಠ',
  },
  'kn-en': {
    kmPerHour: 'kilometers per hour',
    kilometers: 'kilometers',
    meters: 'meters',
    kilograms: 'kilograms',
    grams: 'grams',
    quintal: 'quintal',
    milliliters: 'milliliters',
    liters: 'liters',
    perKilogram: 'per kilogram',
    perQuintal: 'per quintal',
    perCrate: 'per crate',
    perBag: 'per bag',
    degreesCelsius: 'degrees Celsius',
    percent: 'percent',
    rupees: 'rupees',
    toWord: 'to',
    acres: 'acres',
    hectares: 'hectares',
    days: 'days',
    hours: 'hours',
    approximately: 'approximately',
    minimum: 'minimum',
    maximum: 'maximum',
  },
  'te-IN': {
    kmPerHour: 'కిలోమీటర్లు ప్రతి గంట',
    kilometers: 'కిలోమీటర్లు',
    meters: 'మీటర్లు',
    kilograms: 'కిలోగ్రాములు',
    grams: 'గ్రాములు',
    quintal: 'క్వింటాల్',
    milliliters: 'మిల్లీలీటర్లు',
    liters: 'లీటర్లు',
    perKilogram: 'కిలోకు',
    perQuintal: 'క్వింటాల్‌కు',
    perCrate: 'క్రేట్‌కు',
    perBag: 'బస్తాకు',
    degreesCelsius: 'డిగ్రీల సెల్సియస్',
    percent: 'శాతం',
    rupees: 'రూపాయలు',
    toWord: 'నుండి',
    acres: 'ఎకరాలు',
    hectares: 'హెక్టార్లు',
    days: 'రోజులు',
    hours: 'గంటలు',
    approximately: 'సుమారు',
    minimum: 'కనిష్ట',
    maximum: 'గరిష్ట',
  },
  'ta-IN': {
    kmPerHour: 'கிலோமீட்டர் மணிக்கு',
    kilometers: 'கிலோமீட்டர்',
    meters: 'மீட்டர்',
    kilograms: 'கிலோகிராம்',
    grams: 'கிராம்',
    quintal: 'குவிண்டால்',
    milliliters: 'மில்லிலிட்டர்',
    liters: 'லிட்டர்',
    perKilogram: 'கிலோவுக்கு',
    perQuintal: 'குவிண்டாலுக்கு',
    perCrate: 'கிரேட்டுக்கு',
    perBag: 'மூட்டைக்கு',
    degreesCelsius: 'டிகிரி செல்சியஸ்',
    percent: 'சதவீதம்',
    rupees: 'ரூபாய்',
    toWord: 'முதல்',
    acres: 'ஏக்கர்',
    hectares: 'ஹெக்டேர்',
    days: 'நாட்கள்',
    hours: 'மணி நேரம்',
    approximately: 'சுமார்',
    minimum: 'குறைந்தபட்சம்',
    maximum: 'அதிகபட்சம்',
  },
  'ml-IN': {
    kmPerHour: 'കിലോമീറ്റർ മണിക്കൂറിൽ',
    kilometers: 'കിലോമീറ്റർ',
    meters: 'മീറ്റർ',
    kilograms: 'കിലോഗ്രാം',
    grams: 'ഗ്രാം',
    quintal: 'ക്വിന്റൽ',
    milliliters: 'മില്ലിലിറ്റർ',
    liters: 'ലിറ്റർ',
    perKilogram: 'കിലോയ്ക്ക്',
    perQuintal: 'ക്വിന്റലിന്',
    perCrate: 'ക്രേറ്റിന്',
    perBag: 'ചാക്കിന്',
    degreesCelsius: 'ഡിഗ്രി സെൽഷ്യസ്',
    percent: 'ശതമാനം',
    rupees: 'രൂപ',
    toWord: 'മുതൽ',
    acres: 'ഏക്കർ',
    hectares: 'ഹെക്ടർ',
    days: 'ദിവസങ്ങൾ',
    hours: 'മണിക്കൂറുകൾ',
    approximately: 'ഏകദേശം',
    minimum: 'കുറഞ്ഞത്',
    maximum: 'കൂടിയത്',
  },
  'hi-IN': {
    kmPerHour: 'किलोमीटर प्रति घंटा',
    kilometers: 'किलोमीटर',
    meters: 'मीटर',
    kilograms: 'किलोग्राम',
    grams: 'ग्राम',
    quintal: 'क्विंटल',
    milliliters: 'मिलीलीटर',
    liters: 'लीटर',
    perKilogram: 'प्रति किलोग्राम',
    perQuintal: 'प्रति क्विंटल',
    perCrate: 'प्रति क्रेट',
    perBag: 'प्रति बोरी',
    degreesCelsius: 'डिग्री सेल्सियस',
    percent: 'प्रतिशत',
    rupees: 'रुपये',
    toWord: 'से',
    acres: 'एकड़',
    hectares: 'हेक्टेयर',
    days: 'दिन',
    hours: 'घंटे',
    approximately: 'लगभग',
    minimum: 'न्यूनतम',
    maximum: 'अधिकतम',
  },
};

const KANNADA_UNICODE_RE = /[\u0C80-\u0CFF]/;

/**
 * Expands shorthand units, measurements, currency symbols, numeric ranges, and
 * common abbreviations into natural full spoken words localized across all 7 languages.
 */
export function formatTextForSpeech(text: string, lang: VaaniLang): string {
  if (!text) return '';

  const effectiveLang: VaaniLang =
    lang === 'kn-en' && KANNADA_UNICODE_RE.test(text) ? 'kn-IN' : lang;
  const u = UNIT_LEXICON[effectiveLang] || UNIT_LEXICON['en-IN'];

  let out = text;

  // 1. Strip URLs and emojis first
  out = out
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ' ')
    .replace(/[\u2600-\u27BF\uFE0F]/g, ' ');

  // 2. Remove commas inside numbers (e.g., 2,100 -> 2100, 1,25,000 -> 125000)
  out = out.replace(/(\d),(?=\d{2,3}\b)/g, '$1');
  out = out.replace(/(\d),(?=\d{2,3}\b)/g, '$1');

  // 3. Expand tilde (~) before currency/numbers as "approximately"
  out = out.replace(/~\s*(?=[₹\d])/g, `${u.approximately} `);

  // 4. Currency ranges: ₹1400–₹2700 or ₹1400-2700 -> "1400 to 2700 rupees"
  out = out.replace(
    /(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*[–—-]\s*(?:₹|Rs\.?\s*)?(\d+(?:\.\d+)?)/gi,
    `$1 ${u.toWord} $2 ${u.rupees}`
  );

  // 5. Single currency values: ₹2100 or Rs. 2100 -> "2100 rupees"
  out = out.replace(
    /(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)/gi,
    `$1 ${u.rupees}`
  );

  // 6. Plain numeric ranges (skip YYYY-MM-DD dates by ensuring not followed by -DD or preceded by YYYY-)
  out = out.replace(
    /(?<![\d-])(\d+(?:\.\d+)?)\s*[–—-]\s*(\d+(?:\.\d+)?)(?![\d-])/g,
    `$1 ${u.toWord} $2`
  );

  // 7. Speed & distance (must run BEFORE general / and km replacements)
  out = out.replace(
    /\bkm\s*\/\s*h\b|\bkmph\b|ಕಿ\.ಮೀ\s*\/\s*ಗಂ|కి\.మీ\s*\/\s*గం|கி\.மீ\s*\/\s*மணி|കി\.മീ\s*\/\s*മണിക്കൂർ|കി\.മീ\s*\/\s*മ|किमी\s*\/\s*घंटा/gi,
    ` ${u.kmPerHour} `
  );

  // 8. Per-unit rate suffixes (/kg, /qtl, /quintal, /crate, /bag + Indic shorthand)
  out = out
    .replace(/\/\s*(?:kgs?\b|ಕೆ\.ಜಿ|కిలో|கிலோ|കിലോ|किग्रा|किलो)/gi, ` ${u.perKilogram} `)
    .replace(/\/\s*(?:qtl\b|quintals?\b|ಕ್ವಿಂಟಾಲ್|ಕ್ವಿಂ|క్వింటాల్|క్విం|குவிண்டால்|குவிம்|ക്വിന്റൽ|ക്വിൻ|क्विंटल|क्विं)/gi, ` ${u.perQuintal} `)
    .replace(/\/\s*(?:crates?\b|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट)/gi, ` ${u.perCrate} `)
    .replace(/\/\s*(?:bags?\b|ಚೀಲ|బస్తా|மூட்டை|ചാക്ക്|बोरी)/gi, ` ${u.perBag} `);

  // 9. Weather temperature, tilde (~) & percentage
  out = out
    .replace(/°\s*C\b/gi, ` ${u.degreesCelsius}`)
    .replace(/~\s*(?=\d|₹)/g, `${u.approximately} `)
    .replace(/(\d+(?:\.\d+)?)\s*%/g, `$1 ${u.percent}`);

  // 10. Distance, weight, volume, land & time shorthand
  out = out
    .replace(/(\d+(?:\.\d+)?)\s*(?:km\b|ಕಿ\.ಮೀ|కి\.మీ|கி\.மீ|കി\.മീ|किमी)/gi, `$1 ${u.kilometers}`)
    .replace(/(\d+(?:\.\d+)?)\s*ml\b/gi, `$1 ${u.milliliters}`)
    .replace(/(\d+(?:\.\d+)?)\s*(?:ltrs?|L)\b/g, `$1 ${u.liters}`)
    .replace(/(\d+(?:\.\d+)?)\s*(?:kgs?\b|ಕೆ\.ಜಿ|किग्रा)/gi, `$1 ${u.kilograms}`)
    .replace(/(\d+(?:\.\d+)?)\s*(?:gms?|g)\b/gi, `$1 ${u.grams}`)
    .replace(/(\d+(?:\.\d+)?)\s*qtl\b/gi, `$1 ${u.quintal}`)
    .replace(/\bqtl\b/gi, u.quintal)
    .replace(/(\d+(?:\.\d+)?)\s*m\b/g, `$1 ${u.meters}`)
    .replace(/(\d+(?:\.\d+)?)\s*ac\b/gi, `$1 ${u.acres}`)
    .replace(/(\d+(?:\.\d+)?)\s*ha\b/gi, `$1 ${u.hectares}`)
    .replace(/(\d+(?:\.\d+)?)\s*d\b/gi, `$1 ${u.days}`)
    .replace(/(\d+(?:\.\d+)?)\s*h\b/gi, `$1 ${u.hours}`);

  // 11. Common abbreviations (approx, est, min, max)
  out = out
    .replace(/\bapprox\.?\b/gi, u.approximately)
    .replace(/\best\.?\b/gi, u.approximately)
    .replace(/\bmin\.?(?=\s+(?:price|rate|\d|₹))/gi, u.minimum)
    .replace(/\bmax\.?(?=\s+(?:price|rate|\d|₹))/gi, u.maximum);

  // 12. Clean bullets, symbols & excess whitespace for smooth speech cadence
  out = out
    .replace(/[•·*#_~`|<>[\]{}]/g, ' ')
    .replace(/[–—]/g, ', ')
    .replace(/\s*:\s*/g, ', ')
    .replace(/\s*\/\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}
