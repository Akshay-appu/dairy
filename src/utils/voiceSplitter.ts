import { todayDateString } from './format';

export type SplitActionKind = 'labour' | 'spray' | 'finance' | 'diary';
export type SplitLabourMode = 'full' | 'half' | 'advance';

export type SplitDraftAction =
  | {
      id: string;
      kind: 'labour';
      rawClause: string;
      workerName: string;
      amount: string;
      mode: SplitLabourMode;
      date: string;
      note: string;
    }
  | {
      id: string;
      kind: 'spray';
      rawClause: string;
      cropName: string;
      chemicalName: string;
      phiDays: string;
      date: string;
      note: string;
    }
  | {
      id: string;
      kind: 'finance';
      rawClause: string;
      financeType: 'expense' | 'income';
      category: string;
      amount: string;
      date: string;
      note: string;
    }
  | {
      id: string;
      kind: 'diary';
      rawClause: string;
      title: string;
      category: string;
      note: string;
    };

// Normalize Kannada (೦-೯), Telugu (౦-౯), Tamil (௦-௯), Malayalam (൦-൯), and Devanagari (०-९) numerals to ASCII 0-9
export function normalizeIndicDigits(text: string): string {
  return text
    .replace(/[\u0CE6-\u0CEF]/g, ch => String(ch.charCodeAt(0) - 0x0ce6))
    .replace(/[\u0C66-\u0C6F]/g, ch => String(ch.charCodeAt(0) - 0x0c66))
    .replace(/[\u0BE6-\u0BEF]/g, ch => String(ch.charCodeAt(0) - 0x0be6))
    .replace(/[\u0D66-\u0D6F]/g, ch => String(ch.charCodeAt(0) - 0x0d66))
    .replace(/[\u0966-\u096F]/g, ch => String(ch.charCodeAt(0) - 0x0966));
}

const SPOKEN_NUMBER_MAP: [RegExp, string][] = [
  [/\b(?:five\s+hundred)\b/gi, '500'],
  [/\b(?:four\s+hundred)\b/gi, '400'],
  [/\b(?:three\s+hundred)\b/gi, '300'],
  [/\b(?:two\s+hundred)\b/gi, '200'],
  [/\b(?:one\s+hundred|hundred)\b/gi, '100'],
  [/\b(?:two\s+thousand)\b/gi, '2000'],
  [/\b(?:one\s+thousand|thousand)\b/gi, '1000'],
  // Kannada
  [/ಐನೂರು/g, '500'],
  [/ನಾನೂರು/g, '400'],
  [/ಮುನ್ನೂರು/g, '300'],
  [/ಇನ್ನೂರು/g, '200'],
  [/ನೂರು/g, '100'],
  [/ಎರಡು\s*ಸಾವಿರ/g, '2000'],
  [/ಒಂದು\s*ಸಾವಿರ|ಸಾವಿರ/g, '1000'],
  // Telugu
  [/ఐదు\s*వందలు|ఐదువందలు/g, '500'],
  [/నాలుగు\s*వందలు|నాలుగువందలు/g, '400'],
  [/మూడు\s*వందలు|మూడువందలు/g, '300'],
  [/రెండు\s*వందలు|రెండువందలు/g, '200'],
  [/వంద/g, '100'],
  [/రెండు\s*వేలు/g, '2000'],
  [/ఒక\s*వేయి|వేయి|వెయ్యి/g, '1000'],
  // Tamil
  [/ஐநூறு/g, '500'],
  [/நானூறு/g, '400'],
  [/முந்நூறு/g, '300'],
  [/இருநூறு/g, '200'],
  [/நூறு/g, '100'],
  [/இரண்டாயிரம்|இரண்டு\s*ஆயிரம்/g, '2000'],
  [/ஆயிரம்/g, '1000'],
  // Malayalam
  [/അഞ്ഞൂറ്/g, '500'],
  [/നാനൂറ്/g, '400'],
  [/മുന്നൂറ്/g, '300'],
  [/ഇരുന്നൂറ്/g, '200'],
  [/നൂറ്/g, '100'],
  [/രണ്ടായിരം|രണ്ട്\s*ആയിരം/g, '2000'],
  [/ആയിരം/g, '1000'],
  // Hindi
  [/पांच\s*सौ|पाँच\s*सौ/g, '500'],
  [/चार\s*सौ/g, '400'],
  [/तीन\s*सौ/g, '300'],
  [/दो\s*सौ/g, '200'],
  [/एक\s*सौ|सौ/g, '100'],
  [/दो\s*हजार|दो\s*हज़ार/g, '2000'],
  [/एक\s*हजार|एक\s*हज़ार|हजार|हज़ार/g, '1000'],
];

function replaceSpokenNumbers(text: string): string {
  let out = normalizeIndicDigits(text);
  for (const [re, replacement] of SPOKEN_NUMBER_MAP) {
    out = out.replace(re, replacement);
  }
  return out;
}

const KNOWN_CROPS: { canonical: string; patterns: RegExp[] }[] = [
  { canonical: 'Tomato', patterns: [/\btomato(?:es)?\b/i, /ಟೊಮೆಟೊ|ಟೊಮ್ಯಾಟೊ|ಟೊಮೇಟೊ/, /టమాటా|టొమాటో/, /தக்காளி/, /തക്കാളി/, /टमाटर/] },
  { canonical: 'Onion', patterns: [/\bonion(?:s)?\b/i, /ಈರುಳ್ಳಿ|ಉಳ್ಳಾಗಡ್ಡಿ/, /ఉల్లిపాయ|ఉల్లి/, /வெங்காயம்/, /ഉള്ളി|സവാള/, /प्याज|प्याज़/] },
  { canonical: 'Potato', patterns: [/\bpotato(?:es)?\b/i, /ಆಲೂಗಡ್ಡೆ/, /బంగాళదుంప/, /உருளைக்கிழங்கு/, /ഉരുളക്കിഴങ്ങ്/, /आलू/] },
  { canonical: 'Chilli', patterns: [/\bchill(?:i|ies|y)\b/i, /ಮೆಣಸಿನಕಾಯಿ|ಮೆಣಸು/, /మిర్చి|మిరప/, /மிளகாய்/, /മുളക്/, /मिर्च|मिर्ची/] },
  { canonical: 'Cabbage', patterns: [/\bcabbage\b/i, /ಎಲೆಕೋಸು|ಕೋಸು/, /క్యాబేజీ/, /முட்டைகோஸ்/, /കാബേജ്/, /पत्ता\s*गोभी|पत्तागोभी/] },
  { canonical: 'Cauliflower', patterns: [/\bcauliflower\b/i, /ಹೂಕೋಸು/, /కాలీఫ్లవర్/, /காலிஃபிளவர்/, /കോളിഫ്ലവർ/, /फूल\s*गोभी|फूलगोभी/] },
  { canonical: 'Beans', patterns: [/\bbeans?\b/i, /ಬೀನ್ಸ್|ಹುರುಳಿಕಾಯಿ/, /బీన్స్/, /பீன்ஸ்/, /ബീൻസ്/, /बीन्स|फली/] },
  { canonical: 'Brinjal', patterns: [/\bbrinjal|eggplant\b/i, /ಬದನೆಕಾಯಿ|ಬದನೆ/, /వంకాయ/, /கத்தரிக்காய்/, /വഴുതന/, /बैंगन|बैगन/] },
  { canonical: 'Okra', patterns: [/\bokra|bhindi|lady\s*finger\b/i, /ಬೆಂಡೆಕಾಯಿ|ಬೆಂಡೆ/, /బెండకాయ/, /வெண்டைக்காய்/, /വെണ്ട/, /भिंडी|भिन्डी/] },
  { canonical: 'Banana', patterns: [/\bbanana\b/i, /ಬಾಳೆ|ಬಾಳೆಹಣ್ಣು/, /అరటి/, /வாழை/, /വാഴ/, /केला/] },
  { canonical: 'Grapes', patterns: [/\bgrapes?\b/i, /ದ್ರಾಕ್ಷಿ/, /ద్రాక్ష/, /திராட்சை/, /മുന്തിരി/, /अंगूर/] },
  { canonical: 'Pomegranate', patterns: [/\bpomegranate\b/i, /ದಾಳಿಂಬೆ/, /దానిమ్మ/, /மாதுளை/, /മാതളം/, /अनार/] },
  { canonical: 'Mango', patterns: [/\bmango(?:es)?\b/i, /ಮಾವು/, /మామిడి/, /மாம்பழம்|மா/, /മാങ്ങ|മാവ്/, /आम/] },
  { canonical: 'Cotton', patterns: [/\bcotton\b/i, /ಹತ್ತಿ/, /పత్తి/, /பருத்தி/, /പരുത്തി/, /कपास/] },
  { canonical: 'Sugarcane', patterns: [/\bsugarcane\b/i, /ಕಬ್ಬು/, /చెరకు/, /கரும்பு/, /കരിമ്പ്/, /गन्ना/] },
  { canonical: 'Paddy', patterns: [/\bpaddy|rice\b/i, /ಭತ್ತ/, /వరి/, /நெல்/, /നെല്ല്/, /धान/] },
  { canonical: 'Maize', patterns: [/\bmaize|corn\b/i, /ಮೆಕ್ಕೆಜೋಳ|ಜೋಳ/, /మొక్కజొన్న/, /மக்காச்சோளம்/, /ചോളം/, /मक्का|भुट्टा/] },
  { canonical: 'Groundnut', patterns: [/\bgroundnut|peanut\b/i, /ಶೇಂಗಾ|ಕಡಲೆಕಾಯಿ/, /వేరుశనగ/, /நிலக்கடலை/, /നിലക്കടല/, /मूंगफली|मूँगफली/] },
  { canonical: 'Carrot', patterns: [/\bcarrot(?:s)?\b/i, /ಕ್ಯಾರೆಟ್/, /క్యారెట్/, /கேரட்/, /കാരറ്റ്/, /गाजर/] },
  { canonical: 'Cucumber', patterns: [/\bcucumber\b/i, /ಸೌತೆಕಾಯಿ|ಸೌತೆ/, /దోసకాయ/, /வெள்ளரி/, /വെള്ളരി/, /खीरा|ककड़ी/] },
  { canonical: 'Coriander', patterns: [/\bcoriander|dhaniya\b/i, /ಕೊತ್ತಂಬರಿ/, /కొత్తిమీర/, /கொத்தமல்லி/, /മല്ലിയില/, /धनिया/] },
  { canonical: 'Capsicum', patterns: [/\bcapsicum\b/i, /ದೊಣ್ಣೆ\s*ಮೆಣಸಿನಕಾಯಿ|ಕ್ಯಾಪ್ಸಿಕಂ/, /క్యాప్సికం/, /குடைமிளகாய்/, /ക്യാപ്സിക്കം/, /शिमला\s*मिर्च/] },
  { canonical: 'Wheat', patterns: [/\bwheat\b/i, /ಗೋಧಿ/, /గోధుమ/, /கோதுமை/, /ഗോതമ്പ്/, /गेहूं|गेहूँ/] },
  { canonical: 'Soybean', patterns: [/\bsoybean|soya\b/i, /ಸೋಯಾ/, /సోయా/, /சோயா/, /സോയ/, /सोयाबीन/] },
  { canonical: 'Turmeric', patterns: [/\bturmeric\b/i, /ಅರಿಶಿನ/, /పసుపు/, /மஞ்சள்/, /മഞ്ഞൾ/, /हल्दी/] },
  { canonical: 'Ginger', patterns: [/\bginger\b/i, /ಶುಂಠಿ/, /అల్లం/, /இஞ்சி/, /ഇഞ്ചി/, /अदरक/] },
];

const KNOWN_CHEMICALS: { name: string; patterns: RegExp[] }[] = [
  { name: 'Neem Oil', patterns: [/\bneem\b/i, /ಬೇವಿನ\s*ಎಣ್ಣೆ|ಬೇವು/, /नीम/] },
  { name: 'Imidacloprid', patterns: [/\bimida(?:cloprid)?|confidor\b/i, /ಇಮಿಡಾ/, /इमिडा/] },
  { name: 'Mancozeb', patterns: [/\bmancozeb|dithane|m-?45\b/i, /ಮ್ಯಾಂಕೋಜೆಬ್/, /मैंकोजेब/] },
  { name: 'Chlorpyrifos', patterns: [/\bchlorpyrifos\b/i, /ಕ್ಲೋರ್‌ಪೈರಿಫಾಸ್/, /क्लोरपायरीफॉस/] },
  { name: 'Carbendazim', patterns: [/\bcarbendazim|bavistin\b/i, /ಬಾವಿಸ್ಟಿನ್/, /बाविस्टिन|कार्बेन्डाजिम/] },
  { name: 'Sulphur', patterns: [/\bsulphur|sulfur\b/i, /ಗಂಧಕ|ಸಲ್ಫರ್/, /सल्फर|गंधक/] },
  { name: 'Fungicide', patterns: [/\bfungicide\b/i, /ಫಂಗಿಸೈಡ್|ಶಿಲೀಂಧ್ರನಾಶಕ/, /फफूंदीनाशक|फंगीसाइड/] },
  { name: 'Insecticide', patterns: [/\binsecticide|pesticide\b/i, /ಕೀಟನಾಶಕ/, /कीटनाशक/] },
  { name: 'NPK Foliar', patterns: [/\bnpk|19[:\-\s]?19[:\-\s]?19\b/i, /ಎನ್‌ಪಿಕೆ/, /एनपीके/] },
];

const LABOUR_KEYWORDS =
  /\b(coolie|kooli|cooly|wage|wages|labour|labor|worker|workers|salary|helper|daily\s+wage|advance|half\s*day|full\s*day)\b|ಕೂಲಿ|ಸಂಬಳ|ಕೆಲಸಗಾರ|ಆಳು|ಮುಂಗಡ|ಅಡ್ವಾನ್ಸ್|ಅರ್ಧ\s*ದಿನ|ಪೂರ್ತಿ\s*ದಿನ|కూలి|కూలీ|జీతం|పనివారు|అడ్వాన్స్|கூலி|சம்பளம்|வேலையாள்|அட்வான்ஸ்|കൂലി|ശമ്പളം|തൊഴിലാളി|അഡ്വാൻസ്|मजदूरी|मज़दूरी|कूली|कुली|मजदूर|मज़दूर|दिहाड़ी|एडवांस|पेशगी|आधा\s*दिन|पूरा\s*दिन/i;

const PAID_VERBS =
  /\b(paid|gave|pay|given)\b|ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|ಕೊಟ್ಟೆನು|ನೀಡಿದೆ|ఇచ్చాను|చెల్లించాను|கொடுத்தேன்|கட்டினேன்|കൊടുത്തു|നൽകി|ದिया|दिया|दिए|दिये|चुकाया|दी/i;

const SPRAY_KEYWORDS =
  /\b(spray|sprayed|spraying|pesticide|fungicide|insecticide|chemical|drench|phi|neem\s+oil)\b|ಔಷಧಿ|ಔಷಧ|ಸಿಂಪಡಣೆ|ಸಿಂಪಡಿಸಿದೆ|ಸಿಂಪರಣೆ|ಹೊಡೆದೆ|ಹೊಡೆದಿದ್ದೇನೆ|ಸ್ಪ್ರೇ|ಕೀಟನಾಶಕ|ಫಂಗಿಸೈಡ್|స్ప్రే|పిచికారీ|పురుగుమందు|మందు|தெளித்தேன்|மருந்து|பூச்சிக்கொல்லி|ஸ்ப்ரே|സ്പ്രേ|മരുന്ന്|തളിച്ചു|കീടനാശിനി|स्प्रे|छिड़काव|छिड़का|छिड़की|दवा|दवाई|कीटनाशक|फफूंदीनाशक/i;

const INCOME_KEYWORDS =
  /\b(sold|sale|sales|income|received|earned|got\s+payment|mandi\s+sale)\b|ಮಾರಾಟ|ಮಾರಿದೆ|ಮಾರಿದ್ದೇನೆ|ಆದಾಯ|ಬಂತು|ಬಂದಿದೆ|అమ్మాను|అమ్మకం|ఆదాయం|விற்றேன்|விற்பனை|வருமானம்|വിറ്റു|വിൽപ്പന|വരുമാനം|बेचा|बेची|बिक्री|आमदनी|आय|कमाई|मिला|मिले/i;

const EXPENSE_CATEGORY_RULES: { category: string; pattern: RegExp }[] = [
  {
    category: 'Fertilizer',
    pattern:
      /\b(fertilizer|fertiliser|urea|dap|potash|npk|manure|compost|vermicompost)\b|ಗೊಬ್ಬರ|ಯೂರಿಯಾ|ಡಿಎಪಿ|ಪೊಟ್ಯಾಶ್|ఎరువు|ఎరువులు|యూరియా|உரம்|யூரியா|വളം|യൂറിയ|खाद|उर्वरक|यूरिया|डी\.?ए\.?पी\.?|पोटाश/i,
  },
  {
    category: 'Seeds',
    pattern: /\b(seed|seeds|sapling|saplings|seedling|seedlings|nursery)\b|ಬೀಜ|ಸಸಿ|ನರ್ಸರಿ|విత్తనాలు|విత్తనం|விதை|விதைகள்|വിത്ത്|വിത്തുകൾ|बीज|पौध|नर्सरी/i,
  },
  {
    category: 'Fuel',
    pattern: /\b(diesel|petrol|fuel|oil)\b|ಡೀಸೆಲ್|ಪೆಟ್ರೋಲ್|ಇಂಧನ|డీజిల్|పెట్రోల్|டீசல்|பெட்ரோல்|ഡീസൽ|പെട്രോൾ|डीजल|डीज़ल|पेट्रोल|ईंधन/i,
  },
  {
    category: 'Machinery',
    pattern: /\b(tractor|tiller|rotavator|plough|plow|pump|motor|drip|pipe)\b|ಟ್ರ್ಯಾಕ್ಟರ್|ಟಿಲ್ಲರ್|ಪಂಪ್|ಮೋಟಾರ್|ಡ್ರಿಪ್|ಪೈಪ್|ట్రాక్టర్|పంప్|మోటార్|டிராக்டர்|பம்ப்|மோட்டார்|ട്രാക്ടർ|പമ്പ്|മോട്ടോർ|ट्रैक्टर|टिलर|पंप|मोटर|ड्रिप|पाइप/i,
  },
  {
    category: 'Transport',
    pattern: /\b(transport|tempo|auto|truck|vehicle|freight|loading|hamali)\b|ಸಾರಿಗೆ|ಟೆಂಪೋ|ವಾಹನ|ಬಾಡಿಗೆ|ಹಮಾಲಿ|రవాణా|ఆటో|లారీ|పోக்குவரத்து|வாடகை|ഗതാഗതം|വാടക|परिवहन|भाड़ा|किराया|गाड़ी|हमाली/i,
  },
  {
    category: 'Pesticide',
    pattern: /\b(pesticide|fungicide|herbicide|medicine)\b|ಕೀಟನಾಶಕ|ಔಷಧಿ|పురుగుమందు|பூச்சிக்கொல்லி|കീടനാശിനി|कीटनाशक|दवाई/i,
  },
];

const GENERAL_EXPENSE_KEYWORDS =
  /\b(bought|buy|purchased|purchase|spent|spend|expense|expenses|bill|cost|rent)\b|ಖರ್ಚು|ಕೊಂಡೆ|ಖರೀದಿ|ಖರೀದಿಸಿದೆ|ತಂದೆ|ಬಾಡಿಗೆ|కొన్నాను|ఖర్చు|వాంగினேன்|வாங்கினேன்|செலவு|വാങ്ങി|ചെലവ്|खर्च|खरीदा|खरीदी|लागत|बिल|किराया/i;

const AREA_OR_NON_CURRENCY_UNIT_AFTER =
  /^\s*(?:acres?|acre|guntas?|gunta|hectares?|kg|kgs|kilos?|quintals?|tons?|litres?|liters?|ml|grams?|gm|g|bags?|crates?|boxes?|days?|day|hours?|hrs?|ಎಕರೆ|ಗುಂಟೆ|ಕೆಜಿ|ಲೀಟರ್|ದಿನ|ಚೀಲ|ಕ್ರೇಟ್|ఎకరాలు|ఎకరం|కిలో|రోజులు|ஏக்கர்|கிலோ|நாட்கள்|ഏക്കർ|കിലോ|ദിവസം|एकड़|बीघा|किलो|लीटर|दिन|बोरी|क्रेट)\b/i;

function extractAmountString(clause: string): string {
  const normalized = replaceSpokenNumbers(clause);

  // 1. Prefer numbers explicitly next to currency markers (₹, rs, rupees, ರೂಪಾಯಿ, రూపాయలు, ரூபாய், രൂപ, रुपये)
  const currencyBefore = /(?:₹|rs\.?|inr|rupees?|ರೂಪಾಯಿ|ರೂ\.?|రూపాయలు|రూ\.?|ரூபாய்|ரூ\.?|രൂപ|रुपये|रुपए|रु\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i.exec(
    normalized
  );
  if (currencyBefore?.[1]) {
    return currencyBefore[1].replace(/,/g, '');
  }

  const currencyAfter = /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:₹|rs\.?|rupees?|rupee|ರೂಪಾಯಿ|ರೂ\.?|రూపాయలు|రూ\.?|ரூபாய்|ரூ\.?|രൂപ|रुपये|रुपए|रु\.?)/i.exec(
    normalized
  );
  if (currencyAfter?.[1]) {
    return currencyAfter[1].replace(/,/g, '');
  }

  // 2. Otherwise collect all numbers that are NOT followed by an area/weight/day unit
  const numRegex = /([0-9][0-9,]*(?:\.[0-9]{1,2})?)/g;
  const candidates: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = numRegex.exec(normalized)) !== null) {
    const after = normalized.slice(match.index + match[0].length);
    if (AREA_OR_NON_CURRENCY_UNIT_AFTER.test(after)) {
      continue;
    }
    const val = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0) {
      candidates.push(val);
    }
  }

  if (candidates.length === 0) return '';
  // Largest remaining number is almost always the rupee amount (e.g., 500 vs 2)
  const best = Math.max(...candidates);
  return String(best);
}

function extractPhiDays(clause: string): string {
  const normalized = replaceSpokenNumbers(clause);
  const m =
    /(?:phi\s*[:\-]?\s*)?(\d{1,2})\s*(?:days?|day|d\b|ದಿನ|ದಿನಗಳು|दिन)/i.exec(normalized) ||
    /phi\s*[:\-]?\s*(\d{1,2})/i.exec(normalized);
  if (m?.[1]) {
    const n = Number.parseInt(m[1], 10);
    if (Number.isFinite(n) && n >= 0 && n <= 90) {
      return String(n);
    }
  }
  return '7';
}

function detectCropName(clause: string, farmCropNames: string[]): string {
  const lower = clause.toLowerCase();
  for (const name of farmCropNames) {
    const clean = name.trim();
    if (clean.length >= 2 && lower.includes(clean.toLowerCase())) {
      return clean;
    }
  }
  for (const entry of KNOWN_CROPS) {
    if (entry.patterns.some(p => p.test(clause))) {
      return entry.canonical;
    }
  }
  return '';
}

function detectChemicalName(clause: string): string {
  for (const chem of KNOWN_CHEMICALS) {
    if (chem.patterns.some(p => p.test(clause))) {
      return chem.name;
    }
  }
  // Look for "with <chem>" pattern in English
  const withMatch = /\b(?:with|using)\s+([a-zA-Z0-9\-\s]{2,26})/i.exec(clause);
  if (withMatch?.[1]) {
    const cleaned = withMatch[1]
      .replace(/\b(\d+\s*(?:acres?|guntas?|liters?|litres?|ml|days?|phi))\b.*/i, '')
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }
  return '';
}

function extractWorkerName(clause: string): string {
  const normalized = replaceSpokenNumbers(clause);

  // Pattern 1: Kannada dative "<Name>ಗೆ" or "<Name>ರಿಗೆ" (e.g., "ರಮೇಶ್ಗೆ 500 ರೂಪಾಯಿ ಕೂಲಿ ಕೊಟ್ಟೆ")
  const knDative = /^([^\s,]+?)(?:ರಿಗೆ|ಗೆ)\b/u.exec(normalized.trim());
  if (knDative?.[1] && knDative[1].length >= 2) {
    return knDative[1].trim();
  }

  // Pattern 2: Hindi "<Name> को" (e.g., "रमेश को 500 रुपये मजदूरी दी")
  const hiKo = /^([^\s,]+(?:\s+[^\s,]+)?)\s+को\b/u.exec(normalized.trim());
  if (hiKo?.[1] && hiKo[1].length >= 2) {
    return hiKo[1].trim();
  }

  // Pattern 2b: Telugu "<Name> కు/కి", Tamil "<Name>க்கு", Malayalam "<Name>ന്"
  const teDative = /^([^\s,]+?)\s*(?:కు|కి)\b/u.exec(normalized.trim());
  if (teDative?.[1] && teDative[1].length >= 2) {
    return teDative[1].trim();
  }
  const taDative = /^([^\s,]+?)(?:ுக்கு|க்கு)\b/u.exec(normalized.trim());
  if (taDative?.[1] && taDative[1].length >= 2) {
    return taDative[1].trim();
  }
  const mlDative = /^([^\s,]+?)(?:ിന്|ന്|ക്ക്)\b/u.exec(normalized.trim());
  if (mlDative?.[1] && mlDative[1].length >= 2) {
    return mlDative[1].trim();
  }

  // Pattern 3: English "paid <Name> 500" / "gave <Name> 500"
  const enPaid = /\b(?:paid|gave|pay|to)\s+([A-Za-z\u0C80-\u0CFF\u0900-\u097F]{2,24})/i.exec(
    normalized
  );
  if (
    enPaid?.[1] &&
    !/^(coolie|kooli|wage|wages|labour|labor|worker|advance|rs|rupees|for|the|a|an|full|half)$/i.test(
      enPaid[1]
    )
  ) {
    const word = enPaid[1].trim();
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  // Fallback: remove numbers, currency words, and labour keywords to find the remaining name token
  const stripped = normalized
    .replace(/[0-9₹.,]+/g, ' ')
    .replace(LABOUR_KEYWORDS, ' ')
    .replace(PAID_VERBS, ' ')
    .replace(
      /\b(rs|inr|rupees?|to|for|from|today|yesterday|work|farm|day|days)\b|ರೂಪಾಯಿ|ರೂ|ಇಂದು|ಕೆಲಸಕ್ಕೆ|रुपये|रुपए|रु|आज|काम|को|का|की|के/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  const firstToken = stripped.split(' ').find(tok => tok.length >= 2) ?? '';
  if (!firstToken) return '';
  return firstToken.replace(/(?:ರಿಗೆ|ಗೆ)$/u, '').trim();
}

function detectLabourMode(clause: string): SplitLabourMode {
  if (/\bhalf\b|ಅರ್ಧ|आधा|आधी/i.test(clause)) return 'half';
  if (/\badvance\b|ಮುಂಗಡ|ಅಡ್ವಾನ್ಸ್|एडवांस|पेशगी/i.test(clause)) return 'advance';
  return 'full';
}

function detectExpenseCategory(clause: string): string {
  for (const rule of EXPENSE_CATEGORY_RULES) {
    if (rule.pattern.test(clause)) return rule.category;
  }
  return 'Other';
}

function detectDiaryCategory(clause: string): string {
  if (/\b(water|watered|irrigat|drip)\b|ನೀರು|ನೀರಾವರಿ|पानी|सिंचाई/i.test(clause)) {
    return 'Irrigation';
  }
  if (/\b(weed|weeding|cleaned)\b|ಕಳೆ|ನಿರ್ವಹಣೆ|निराई|खरपतवार/i.test(clause)) {
    return 'Weeding';
  }
  if (/\b(sow|sowed|sowing|plant|planted|transplant)\b|ಬಿತ್ತನೆ|ನಾಟಿ|बुवाई|रोपाई/i.test(clause)) {
    return 'Sowing';
  }
  if (/\b(harvest|harvested|picked|picking|cut)\b|ಕೊಯ್ಲು|ಕಟಾವು|तुड़ाई|कटाई/i.test(clause)) {
    return 'Harvesting';
  }
  if (/\b(plough|ploughed|tiller|tractor)\b|ಉಳುಮೆ|जुताई/i.test(clause)) {
    return 'Field Prep';
  }
  return 'General';
}

export function splitVoiceClauses(sentence: string): string[] {
  const cleaned = sentence.trim();
  if (!cleaned) return [];

  // Protect decimal points inside numbers (e.g. 2.5 -> 2__DOT__5) before splitting on '.'
  const protectedDecimals = cleaned.replace(/(\d)\.(\d)/g, '$1__DOT__$2');

  const rawParts = protectedDecimals
    .split(
      /(?:\s*[,;|।|\n]\s*|\s*\.\s+|\s+(?:and|then|also|plus)\s+|\s*(?:ಮತ್ತು|ಮತ್ತೆ|ಹಾಗೂ|ಆಮೇಲೆ|ನಂತರ)\s+|\s*(?:మరియు|తర్వాత|ఇంకా|ఆ\s*తర్వాత)\s+|\s*(?:மற்றும்|பிறகு|அப்புறம்|மேலும்)\s+|\s*(?:കൂടാതെ|പിന്നെ|ശേഷം|അതിനുശേഷം)\s+|\s+(?:और|तथा|फिर|एवं)\s+)/i
    )
    .map(part => part.replace(/__DOT__/g, '.').trim())
    .filter(part => part.length > 0);

  return rawParts.length > 0 ? rawParts : [cleaned];
}

export function parseMuddyHandsSentence(
  sentence: string,
  options?: {
    farmCropNames?: string[];
    date?: string;
    defaultChemicalLabel?: string;
  }
): SplitDraftAction[] {
  const clauses = splitVoiceClauses(sentence);
  const date = options?.date || todayDateString();
  const farmCropNames = options?.farmCropNames ?? [];
  const defaultChem = options?.defaultChemicalLabel || 'Spray Medicine';

  return clauses.map((clause, idx) => {
    const id = `split-${Date.now()}-${idx}`;
    const amount = extractAmountString(clause);

    // 1. Spray Safety (PHI)
    if (SPRAY_KEYWORDS.test(clause)) {
      const cropName = detectCropName(clause, farmCropNames);
      const chemicalName = detectChemicalName(clause) || defaultChem;
      const phiDays = extractPhiDays(clause);
      return {
        id,
        kind: 'spray',
        rawClause: clause,
        cropName,
        chemicalName,
        phiDays,
        date,
        note: clause,
      };
    }

    // 2. Labour / Wage Entry
    const isExplicitLabour = LABOUR_KEYWORDS.test(clause);
    const hasExpenseItem = EXPENSE_CATEGORY_RULES.some(r => r.pattern.test(clause));
    const isPersonPayment =
      !hasExpenseItem &&
      !INCOME_KEYWORDS.test(clause) &&
      PAID_VERBS.test(clause) &&
      Boolean(amount) &&
      Boolean(extractWorkerName(clause));

    if (isExplicitLabour || isPersonPayment) {
      return {
        id,
        kind: 'labour',
        rawClause: clause,
        workerName: extractWorkerName(clause),
        amount,
        mode: detectLabourMode(clause),
        date,
        note: clause,
      };
    }

    // 3. Farm Income / Expense
    if (INCOME_KEYWORDS.test(clause) && Boolean(amount)) {
      const crop = detectCropName(clause, farmCropNames);
      return {
        id,
        kind: 'finance',
        rawClause: clause,
        financeType: 'income',
        category: crop ? `${crop} Sale` : 'Harvest Sale',
        amount,
        date,
        note: clause,
      };
    }

    if (
      (hasExpenseItem || GENERAL_EXPENSE_KEYWORDS.test(clause)) &&
      Boolean(amount)
    ) {
      return {
        id,
        kind: 'finance',
        rawClause: clause,
        financeType: 'expense',
        category: detectExpenseCategory(clause),
        amount,
        date,
        note: clause,
      };
    }

    // Also catch bare "<category> <amount>" like "ಗೊಬ್ಬರ 1200" or "Fertilizer 1200"
    if (hasExpenseItem) {
      return {
        id,
        kind: 'finance',
        rawClause: clause,
        financeType: 'expense',
        category: detectExpenseCategory(clause),
        amount,
        date,
        note: clause,
      };
    }

    // 4. Fallback: Farm Diary Note
    const title = clause.length > 64 ? `${clause.slice(0, 61).trim()}...` : clause;
    return {
      id,
      kind: 'diary',
      rawClause: clause,
      title,
      category: detectDiaryCategory(clause),
      note: clause,
    };
  });
}
