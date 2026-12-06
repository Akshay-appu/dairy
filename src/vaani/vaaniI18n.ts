import { VaaniLang } from './types';

export interface LocalizedUnitLabels {
  km: string;
  kmPerHour: string;
  kg: string;
  qtl: string;
  crate: string;
  crates: string;
  bag: string;
  bags: string;
  perKg: string;
  perQtl: string;
  perCrate: string;
  perBag: string;
  litre: string;
  days: string;
  approx: string;
  morning: string;
  afternoon: string;
  evening: string;
  estProfit: string;
  updatedSample: string;
  updatedLive: string;
  farmerLabel: string;
  offlineCached: string;
  sourceOpenMeteo: string;
  sourceAgmarknet: string;
  sourceAgmarknetLive: string;
  sourceNearbyApmc: string;
}

const UNITS_BY_LANG: Record<VaaniLang, LocalizedUnitLabels> = {
  'en-IN': {
    km: 'km',
    kmPerHour: 'km/h',
    kg: 'kg',
    qtl: 'qtl',
    crate: 'crate',
    crates: 'crates',
    bag: 'bag',
    bags: 'bags',
    perKg: '/kg',
    perQtl: '/qtl',
    perCrate: '/crate',
    perBag: '/bag',
    litre: 'L',
    days: 'd',
    approx: 'approx.',
    morning: 'Morning',
    afternoon: 'Afternoon',
    evening: 'Evening',
    estProfit: 'Est. profit',
    updatedSample: 'Offline Reference Rate',
    updatedLive: 'Official Agmarknet Live',
    farmerLabel: 'Farmer',
    offlineCached: 'Offline Cached',
    sourceOpenMeteo: 'Open-Meteo Live Weather',
    sourceAgmarknet: 'Agmarknet Portal',
    sourceAgmarknetLive: 'data.gov.in • Official Agmarknet Live',
    sourceNearbyApmc: 'Agmarknet / Nearby APMC Rates',
  },
  'kn-IN': {
    km: 'ಕಿ.ಮೀ',
    kmPerHour: 'ಕಿ.ಮೀ/ಗಂ',
    kg: 'ಕೆ.ಜಿ',
    qtl: 'ಕ್ವಿಂಟಾಲ್',
    crate: 'ಕ್ರೇಟ್',
    crates: 'ಕ್ರೇಟ್‌ಗಳು',
    bag: 'ಚೀಲ',
    bags: 'ಚೀಲಗಳು',
    perKg: '/ಕೆ.ಜಿ',
    perQtl: '/ಕ್ವಿಂಟಾಲ್',
    perCrate: '/ಕ್ರೇಟ್',
    perBag: '/ಚೀಲ',
    litre: 'ಲೀ',
    days: 'ದಿನ',
    approx: 'ಸುಮಾರು',
    morning: 'ಬೆಳಿಗ್ಗೆ',
    afternoon: 'ಮಧ್ಯಾಹ್ನ',
    evening: 'ಸಂಜೆ',
    estProfit: 'ಅಂದಾಜು ಲಾಭ',
    updatedSample: 'ಆಫ್‌ಲೈನ್ ಉಲ್ಲೇಖ ದರ',
    updatedLive: 'ಅಧಿಕೃತ ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ ಲೈವ್',
    farmerLabel: 'ರೈತ',
    offlineCached: 'ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹ',
    sourceOpenMeteo: 'ಓಪನ್-ಮೆಟಿಯೊ ಲೈವ್ ಹವಾಮಾನ',
    sourceAgmarknet: 'ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ ಪೋರ್ಟಲ್',
    sourceAgmarknetLive: 'data.gov.in • ಅಧಿಕೃತ ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ ಲೈವ್',
    sourceNearbyApmc: 'ಅಗ್ಮಾರ್ಕ್‌ನೆಟ್ / ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರ',
  },
  'kn-en': {
    km: 'km',
    kmPerHour: 'km/h',
    kg: 'kg',
    qtl: 'qtl',
    crate: 'crate',
    crates: 'crates',
    bag: 'bag',
    bags: 'bags',
    perKg: '/kg',
    perQtl: '/qtl',
    perCrate: '/crate',
    perBag: '/bag',
    litre: 'L',
    days: 'dinagalu',
    approx: 'approx.',
    morning: 'Beligge (Morning)',
    afternoon: 'Madhyahna (Afternoon)',
    evening: 'Sanje (Evening)',
    estProfit: 'Est. profit',
    updatedSample: 'Offline Reference Rate',
    updatedLive: 'Official Agmarknet Live',
    farmerLabel: 'Farmer',
    offlineCached: 'Offline Cached',
    sourceOpenMeteo: 'Open-Meteo Live Weather',
    sourceAgmarknet: 'Agmarknet Portal',
    sourceAgmarknetLive: 'data.gov.in • Official Agmarknet Live',
    sourceNearbyApmc: 'Agmarknet / Nearby APMC Rates',
  },
  'te-IN': {
    km: 'కి.మీ',
    kmPerHour: 'కి.మీ/గం',
    kg: 'కిలో',
    qtl: 'క్వింటాల్',
    crate: 'క్రేట్',
    crates: 'క్రేట్లు',
    bag: 'బస్తా',
    bags: 'బస్తాలు',
    perKg: '/కిలో',
    perQtl: '/క్వింటాల్',
    perCrate: '/క్రేట్',
    perBag: '/బస్తా',
    litre: 'లీ',
    days: 'రోజులు',
    approx: 'సుమారు',
    morning: 'ఉదయం',
    afternoon: 'మధ్యాహ్నం',
    evening: 'సాయంత్రం',
    estProfit: 'అంచనా లాభం',
    updatedSample: 'ఆఫ్‌లైన్ రిఫరెన్స్ ధర',
    updatedLive: 'అధికారిక అగ్మార్క్‌నెట్ లైవ్',
    farmerLabel: 'రైతు',
    offlineCached: 'ఆఫ్‌లైన్ నిల్వ',
    sourceOpenMeteo: 'ఓపెన్-మెటియో లైవ్ వాతావరణం',
    sourceAgmarknet: 'అగ్మార్క్‌నెట్ పోర్టల్',
    sourceAgmarknetLive: 'data.gov.in • అధికారిక అగ్మార్క్‌నెట్ లైవ్',
    sourceNearbyApmc: 'అగ్మార్క్‌నెట్ / సమీప ఏపీఎంసీ ధరలు',
  },
  'ta-IN': {
    km: 'கி.மீ',
    kmPerHour: 'கி.மீ/மணி',
    kg: 'கிலோ',
    qtl: 'குவிண்டால்',
    crate: 'கிரேட்',
    crates: 'கிரேட்கள்',
    bag: 'மூட்டை',
    bags: 'மூட்டைகள்',
    perKg: '/கிலோ',
    perQtl: '/குவிண்டால்',
    perCrate: '/கிரேட்',
    perBag: '/மூட்டை',
    litre: 'லி',
    days: 'நாட்கள்',
    approx: 'சுமார்',
    morning: 'காலை',
    afternoon: 'மதியம்',
    evening: 'மாலை',
    estProfit: 'மதிப்பிடப்பட்ட லாபம்',
    updatedSample: 'ஆஃப்லைன் குறிப்பு விலை',
    updatedLive: 'அதிகாரப்பூர்வ அக்மார்க்நெட் நேரலை',
    farmerLabel: 'விவசாயி',
    offlineCached: 'ஆஃப்லைன் தரவு',
    sourceOpenMeteo: 'ஓபன்-மெட்டியோ நேரடி வானிலை',
    sourceAgmarknet: 'அக்மார்க்நெட் தளம்',
    sourceAgmarknetLive: 'data.gov.in • அதிகாரப்பூர்வ அக்மார்க்நெட் நேரலை',
    sourceNearbyApmc: 'அக்மார்க்நெட் / அருகிலுள்ள சந்தை விலை',
  },
  'ml-IN': {
    km: 'കി.മീ',
    kmPerHour: 'കി.മീ/മണിക്കൂർ',
    kg: 'കിലോ',
    qtl: 'ക്വിന്റൽ',
    crate: 'ക്രേറ്റ്',
    crates: 'ക്രേറ്റുകൾ',
    bag: 'ചാക്ക്',
    bags: 'ചാക്കുകൾ',
    perKg: '/കിലോ',
    perQtl: '/ക്വിന്റൽ',
    perCrate: '/ക്രേറ്റ്',
    perBag: '/ചാക്ക്',
    litre: 'ലി',
    days: 'ദിവസം',
    approx: 'ഏകദേശം',
    morning: 'രാവിലെ',
    afternoon: 'ഉച്ചയ്ക്ക്',
    evening: 'വൈകിട്ട്',
    estProfit: 'പ്രതീക്ഷിക്കുന്ന ലാഭം',
    updatedSample: 'ഓഫ്‌ലൈൻ റഫറൻസ് നിരക്ക്',
    updatedLive: 'ഔദ്യോഗിക അഗ്മാർക്ക്‌നെറ്റ് ലൈവ്',
    farmerLabel: 'കർഷകൻ',
    offlineCached: 'ഓഫ്‌ലൈൻ കാഷ്',
    sourceOpenMeteo: 'ഓപ്പൺ-മെറ്റിയോ തത്സമയ കാലാവസ്ഥ',
    sourceAgmarknet: 'അഗ്മാർക്ക്‌നെറ്റ് പോർട്ടൽ',
    sourceAgmarknetLive: 'data.gov.in • ഔദ്യോഗിക അഗ്മാർക്ക്‌നെറ്റ് ലൈവ്',
    sourceNearbyApmc: 'അഗ്മാർക്ക്‌നെറ്റ് / സമീപ മാർക്കറ്റ് നിരക്കുകൾ',
  },
  'hi-IN': {
    km: 'किमी',
    kmPerHour: 'किमी/घंटा',
    kg: 'किग्रा',
    qtl: 'क्विंटल',
    crate: 'क्रेट',
    crates: 'क्रेट',
    bag: 'बोरी',
    bags: 'बोरियाँ',
    perKg: '/किग्रा',
    perQtl: '/क्विंटल',
    perCrate: '/क्रेट',
    perBag: '/बोरी',
    litre: 'ली',
    days: 'दिन',
    approx: 'लगभग',
    morning: 'सुबह',
    afternoon: 'दोपहर',
    evening: 'शाम',
    estProfit: 'अनुमानित लाभ',
    updatedSample: 'ऑफ़लाइन संदर्भ भाव',
    updatedLive: 'आधिकारिक एगमार्कनेट लाइव',
    farmerLabel: 'किसान',
    offlineCached: 'ऑफ़लाइन कैश',
    sourceOpenMeteo: 'ओपन-मेटियो लाइव मौसम',
    sourceAgmarknet: 'एगमार्कनेट पोर्टल',
    sourceAgmarknetLive: 'data.gov.in • आधिकारिक एगमार्कनेट लाइव',
    sourceNearbyApmc: 'एगमार्कनेट / नजदीकी मंडी भाव',
  },
};

export function getLocalizedUnits(lang: VaaniLang): LocalizedUnitLabels {
  return UNITS_BY_LANG[lang] || UNITS_BY_LANG['en-IN'];
}

export function localizeUnitWord(rawUnit: string, lang: VaaniLang, plural: boolean = false): string {
  const u = getLocalizedUnits(lang);
  const s = (rawUnit || '').toLowerCase();
  if (/quintal|qtl|ಕ್ವಿಂ|క్విం|குவிம்|ക്വിൻ|क्विं/.test(s)) return u.qtl;
  if (/crate|box|ಕ್ರೇಟ್|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट/.test(s)) return plural ? u.crates : u.crate;
  if (/bag|ಚೀಲ|బస్తా|மூட்டை|ചാക്ക്|बोरी/.test(s)) return plural ? u.bags : u.bag;
  return u.kg;
}

export const LOCALIZED_CROPS: Record<string, Record<VaaniLang, string>> = {
  tomato: {
    'en-IN': 'Tomato',
    'kn-IN': 'ಟೊಮೆಟೊ',
    'kn-en': 'Tomato (ಟೊಮೆಟೊ)',
    'te-IN': 'టమాటా',
    'ta-IN': 'தக்காளி',
    'ml-IN': 'തക്കാളി',
    'hi-IN': 'टमाटर',
  },
  onion: {
    'en-IN': 'Onion',
    'kn-IN': 'ಈರುಳ್ಳಿ',
    'kn-en': 'Onion (ಈರುಳ್ಳಿ)',
    'te-IN': 'ఉల్లిపాయ',
    'ta-IN': 'வெங்காயம்',
    'ml-IN': 'സവാള',
    'hi-IN': 'प्याज',
  },
  potato: {
    'en-IN': 'Potato',
    'kn-IN': 'ಆಲೂಗಡ್ಡೆ',
    'kn-en': 'Potato (ಆಲೂಗಡ್ಡೆ)',
    'te-IN': 'బంగాళాదుంప',
    'ta-IN': 'உருளைக்கிழங்கு',
    'ml-IN': 'ഉരുളക്കിഴങ്ങ്',
    'hi-IN': 'आलू',
  },
  'green-chilli': {
    'en-IN': 'Green Chilli',
    'kn-IN': 'ಹಸಿಮೆಣಸಿನಕಾಯಿ',
    'kn-en': 'Green Chilli (ಹಸಿಮೆಣಸಿನಕಾಯಿ)',
    'te-IN': 'పచ్చిమిర్చి',
    'ta-IN': 'பச்சை மிளகாய்',
    'ml-IN': 'പച്ചമുളക്',
    'hi-IN': 'हरी मिर्च',
  },
  beans: {
    'en-IN': 'Beans',
    'kn-IN': 'ಬೀನ್ಸ್',
    'kn-en': 'Beans (ಬೀನ್ಸ್)',
    'te-IN': 'బీన్స్',
    'ta-IN': 'பீன்ஸ்',
    'ml-IN': 'ബീൻസ്',
    'hi-IN': 'बीन्स',
  },
  carrot: {
    'en-IN': 'Carrot',
    'kn-IN': 'ಕ್ಯಾರೆಟ್',
    'kn-en': 'Carrot (ಕ್ಯಾರೆಟ್)',
    'te-IN': 'క్యారెట్',
    'ta-IN': 'கேரட்',
    'ml-IN': 'കാരറ്റ്',
    'hi-IN': 'गाजर',
  },
  cabbage: {
    'en-IN': 'Cabbage',
    'kn-IN': 'ಎಲೆಕೋಸು',
    'kn-en': 'Cabbage (ಎಲೆಕೋಸು)',
    'te-IN': 'క్యాబేజీ',
    'ta-IN': 'முட்டைக்கோஸ்',
    'ml-IN': 'കാബേജ്',
    'hi-IN': 'पत्तागोभी',
  },
  banana: {
    'en-IN': 'Banana',
    'kn-IN': 'ಬಾಳೆಹಣ್ಣು',
    'kn-en': 'Banana (ಬಾಳೆಹಣ್ಣು)',
    'te-IN': 'అరటిపండు',
    'ta-IN': 'வாழைப்பழம்',
    'ml-IN': 'വാഴപ്പഴം',
    'hi-IN': 'केला',
  },
  mango: {
    'en-IN': 'Mango',
    'kn-IN': 'ಮಾವಿನಹಣ್ಣು',
    'kn-en': 'Mango (ಮಾವಿನಹಣ್ಣು)',
    'te-IN': 'మామిడి',
    'ta-IN': 'மாம்பழம்',
    'ml-IN': 'മാമ്പഴം',
    'hi-IN': 'आम',
  },
  grapes: {
    'en-IN': 'Grapes',
    'kn-IN': 'ದ್ರಾಕ್ಷಿ',
    'kn-en': 'Grapes (ದ್ರಾಕ್ಷಿ)',
    'te-IN': 'ద్రాక్ష',
    'ta-IN': 'திராட்சை',
    'ml-IN': 'മുന്തിരി',
    'hi-IN': 'अंगूर',
  },
  pomegranate: {
    'en-IN': 'Pomegranate',
    'kn-IN': 'ದಾಳಿಂಬೆ',
    'kn-en': 'Pomegranate (ದಾಳಿಂಬೆ)',
    'te-IN': 'దానిమ్మ',
    'ta-IN': 'மாதுளை',
    'ml-IN': 'മാതളം',
    'hi-IN': 'अनार',
  },
  papaya: {
    'en-IN': 'Papaya',
    'kn-IN': 'ಪಪ್ಪಾಯಿ',
    'kn-en': 'Papaya (ಪಪ್ಪಾಯಿ)',
    'te-IN': 'బొప్పాయి',
    'ta-IN': 'பப்பாளி',
    'ml-IN': 'പപ്പായ',
    'hi-IN': 'पपीता',
  },
  coconut: {
    'en-IN': 'Coconut',
    'kn-IN': 'ತೆಂಗಿನಕಾಯಿ',
    'kn-en': 'Coconut (ತೆಂಗಿನಕಾಯಿ)',
    'te-IN': 'కొబ్బరి',
    'ta-IN': 'தேங்காய்',
    'ml-IN': 'തേങ്ങ',
    'hi-IN': 'नारियल',
  },
  watermelon: {
    'en-IN': 'Watermelon',
    'kn-IN': 'ಕಲ್ಲಂಗಡಿ',
    'kn-en': 'Watermelon (ಕಲ್ಲಂಗಡಿ)',
    'te-IN': 'పుచ్చకాయ',
    'ta-IN': 'தர்பூசணி',
    'ml-IN': 'തണ്ണിമത്തൻ',
    'hi-IN': 'तरबूज',
  },
  ragi: {
    'en-IN': 'Ragi (Finger Millet)',
    'kn-IN': 'ರಾಗಿ',
    'kn-en': 'Ragi (ರಾಗಿ)',
    'te-IN': 'రాగులు',
    'ta-IN': 'கேழ்வரகு',
    'ml-IN': 'റാഗി',
    'hi-IN': 'रागी',
  },
  paddy: {
    'en-IN': 'Paddy (Rice)',
    'kn-IN': 'ಭತ್ತ',
    'kn-en': 'Paddy (ಭತ್ತ)',
    'te-IN': 'వరి',
    'ta-IN': 'நெல்',
    'ml-IN': 'നെല്ല്',
    'hi-IN': 'धान',
  },
  groundnut: {
    'en-IN': 'Groundnut',
    'kn-IN': 'ಕಡಲೆಕಾಯಿ (ಶೇಂಗಾ)',
    'kn-en': 'Groundnut (ಶೇಂಗಾ)',
    'te-IN': 'వేరుశనగ',
    'ta-IN': 'நிலக்கடலை',
    'ml-IN': 'നിലക്കടല',
    'hi-IN': 'मूंगफली',
  },
  tur: {
    'en-IN': 'Tur Dal (Red Gram)',
    'kn-IN': 'ತೊಗರಿ ಬೇಳೆ',
    'kn-en': 'Tur Dal (ತೊಗರಿ)',
    'te-IN': 'కందులు',
    'ta-IN': 'துவரை',
    'ml-IN': 'തുവര',
    'hi-IN': 'अरहर (तूर दाल)',
  },
  brinjal: {
    'en-IN': 'Brinjal',
    'kn-IN': 'ಬದನೆಕಾಯಿ',
    'kn-en': 'Brinjal (ಬದನೆಕಾಯಿ)',
    'te-IN': 'వంకాయ',
    'ta-IN': 'கத்திரிக்காய்',
    'ml-IN': 'വഴുതനങ്ങ',
    'hi-IN': 'बैंगन',
  },
  cauliflower: {
    'en-IN': 'Cauliflower',
    'kn-IN': 'ಹೂಕೋಸು',
    'kn-en': 'Cauliflower (ಹೂಕೋಸು)',
    'te-IN': 'కాలీఫ్లవర్',
    'ta-IN': 'காலிஃபிளவர்',
    'ml-IN': 'കോളിഫ്ലവർ',
    'hi-IN': 'फूलगोभी',
  },
  okra: {
    'en-IN': 'Okra (Lady Finger)',
    'kn-IN': 'ಬೆಂಡೆಕಾಯಿ',
    'kn-en': 'Okra / Bendekayi (ಬೆಂಡೆಕಾಯಿ)',
    'te-IN': 'బెండకాయ',
    'ta-IN': 'வெண்டைக்காய்',
    'ml-IN': 'വെണ്ടയ്ക്ക',
    'hi-IN': 'भिंडी',
  },
  coriander: {
    'en-IN': 'Coriander',
    'kn-IN': 'ಕೊತ್ತಂಬರಿ',
    'kn-en': 'Coriander (ಕೊತ್ತಂಬರಿ)',
    'te-IN': 'కొత్తిమీర',
    'ta-IN': 'கொத்தமல்லி',
    'ml-IN': 'മല്ലിയില',
    'hi-IN': 'धनिया',
  },
  drumstick: {
    'en-IN': 'Drumstick',
    'kn-IN': 'ನುಗ್ಗೆಕಾಯಿ',
    'kn-en': 'Drumstick (ನುಗ್ಗೆಕಾಯಿ)',
    'te-IN': 'మునగకాయ',
    'ta-IN': 'முருங்கைக்காய்',
    'ml-IN': 'മുരിങ്ങക്കായ',
    'hi-IN': 'सहजन',
  },
  beetroot: {
    'en-IN': 'Beetroot',
    'kn-IN': 'ಬೀಟ್‌ರೂಟ್',
    'kn-en': 'Beetroot (ಬೀಟ್‌ರೂಟ್)',
    'te-IN': 'బీట్‌రూట్',
    'ta-IN': 'பீட்ரூட்',
    'ml-IN': 'ബീറ്റ്റൂട്ട്',
    'hi-IN': 'चुकंदर',
  },
  cucumber: {
    'en-IN': 'Cucumber',
    'kn-IN': 'ಸೌತೆಕಾಯಿ',
    'kn-en': 'Cucumber (ಸೌತೆಕಾಯಿ)',
    'te-IN': 'దోసకాయ',
    'ta-IN': 'வெள்ளரிக்காய்',
    'ml-IN': 'വെള്ളരിക്ക',
    'hi-IN': 'खीरा',
  },
};

export const EXTENDED_CROP_ALIASES: Record<string, string[]> = {
  tomato: ['tomato', 'tomatoes', 'tamatar', 'tamata', 'thakkali', 'takkali', 'ಟೊಮೆಟೊ', 'ಟೊಮೇಟೊ', 'ಟೊಮ್ಯಾಟೊ', 'టమాటా', 'టమోటా', 'தக்காளி', 'തക്കാളി', 'टमाटर'],
  onion: ['onion', 'onions', 'eerulli', 'irulli', 'ullipaya', 'vengayam', 'savala', 'ulli', 'pyaz', 'pyaaz', 'kanda', 'ಈರುಳ್ಳಿ', 'ಉಳ್ಳಾಗಡ್ಡಿ', 'ఉల్లిపాయ', 'ఉల్లి', 'வெங்காயம்', 'സവാള', 'ഉള്ളി', 'प्याज', 'कांदा'],
  potato: ['potato', 'potatoes', 'alugadde', 'aalugadde', 'aloo', 'alu', 'urulaikizhangu', 'bangaladumpa', 'ಆಲೂಗಡ್ಡೆ', 'ಆಲೂ', 'బంగాళాదుంప', 'ఆలుగడ్డ', 'உருளைக்கிழங்கு', 'ഉരുളക്കിഴങ്ങ്', 'आलू'],
  'green-chilli': ['green chilli', 'chilli', 'chillies', 'chili', 'mirchi', 'menasinakayi', 'hasimenasinakayi', 'pachimirchi', 'pachai milagai', 'pachamulaku', 'hari mirch', 'ಹಸಿಮೆಣಸಿನಕಾಯಿ', 'ಮೆಣಸಿನಕಾಯಿ', 'పచ్చిమిర్చి', 'మిర్చి', 'பச்சை மிளகாய்', 'மிளகாய்', 'പച്ചമുളക്', 'हरी मिर्च', 'मिर्च'],
  beans: ['beans', 'bean', 'french beans', 'huralikayi', 'chikkudukaya', 'avarakkai', 'ಬೀನ್ಸ್', 'ಹುರಳಿಕಾಯಿ', 'బీన్స్', 'பீன்ஸ்', 'ബീൻസ്', 'बीन्स', 'फली'],
  carrot: ['carrot', 'carrots', 'gajar', 'gajjari', 'ಕ್ಯಾರೆಟ್', 'ಗಜ್ಜರಿ', 'క్యారెట్', 'கேரட்', 'കാരറ്റ്', 'गाजर'],
  cabbage: ['cabbage', 'elekosu', 'kosu', 'muttaikose', 'pattagobhi', 'bandgobhi', 'ಎಲೆಕೋಸು', 'ಕೋಸು', 'క్యాబేజీ', 'முட்டைக்கோஸ்', 'കാബേജ്', 'पत्तागोभी'],
  banana: ['banana', 'bananas', 'balehannu', 'bale', 'aratipandu', 'vazhaipazham', 'vazhappazham', 'kela', 'ಬಾಳೆಹಣ್ಣು', 'ಬಾಳೆ', 'అరటిపండు', 'అరటి', 'வாழைப்பழம்', 'വാഴപ്പഴം', 'केला'],
  mango: ['mango', 'mangoes', 'mavinahannu', 'mavu', 'mamidi', 'mambazham', 'mampazham', 'aam', 'ಮಾವಿನಹಣ್ಣು', 'ಮಾವು', 'మామిడి', 'மாம்பழம்', 'മാമ്പഴം', 'आम'],
  grapes: ['grapes', 'grape', 'drakshi', 'draksha', 'thiratchai', 'munthiri', 'angoor', 'ದ್ರಾಕ್ಷಿ', 'ద్రాక్ష', 'திராட்சை', 'മുന്തിരി', 'अंगूर'],
  pomegranate: ['pomegranate', 'dalimbe', 'danimma', 'mathulai', 'mathalam', 'anar', 'anaar', 'ದಾಳಿಂಬೆ', 'దానిమ్మ', 'மாதுளை', 'മാതളം', 'अनार'],
  papaya: ['papaya', 'pappayi', 'parangi', 'boppai', 'pappali', 'papita', 'ಪಪ್ಪಾಯಿ', 'ಬೊಪ್ಪಾಯಿ', 'బొప్పాయి', 'பப்பாளி', 'പപ്പായ', 'पपीता'],
  coconut: ['coconut', 'coconuts', 'tengu', 'tenginakayi', 'kobbari', 'thengai', 'thenga', 'nariyal', 'ತೆಂಗಿನಕಾಯಿ', 'ತೆಂಗು', 'కొబ్బరి', 'தேங்காய்', 'തേങ്ങ', 'नारियल'],
  watermelon: ['watermelon', 'kallangadi', 'puchakaya', 'tharbush', 'tharpoosani', 'thannimathan', 'tarbooz', 'ಕಲ್ಲಂಗಡಿ', 'పుచ్చకాయ', 'தர்பூசணி', 'തണ്ണിമത്തൻ', 'तरबूज'],
  ragi: ['ragi', 'finger millet', 'kelvaragu', 'nachni', 'ರಾಗಿ', 'రాగులు', 'கேழ்வரகு', 'റാഗി', 'रागी'],
  paddy: ['paddy', 'rice', 'bhatta', 'vari', 'nel', 'nellu', 'dhan', 'dhaan', 'ಭತ್ತ', 'వరి', 'நெல்', 'നെല്ല്', 'धान'],
  groundnut: ['groundnut', 'peanut', 'peanuts', 'kadalekai', 'shenga', 'verusenaga', 'nilakadalai', 'nilakkadala', 'moongfali', 'ಕಡಲೆಕಾಯಿ', 'ಶೇಂಗಾ', 'వేరుశెనగ', 'நிலக்கடலை', 'നിലക്കടല', 'मूंगफली'],
  tur: ['tur', 'toor', 'togari', 'kandulu', 'thuvarai', 'thuvara', 'arhar', 'red gram', 'ತೊಗರಿ', 'కందులు', 'துவரை', 'തുവര', 'अरहर', 'तूर'],
  brinjal: ['brinjal', 'eggplant', 'aubergine', 'badanekayi', 'badane', 'vankaya', 'kathirikkai', 'kathirikai', 'vazhuthananga', 'baingan', 'baigan', 'ಬದನೆಕಾಯಿ', 'ಬದನೆ', 'వంకాయ', 'கத்திரிக்காய்', 'വഴുതനങ്ങ', 'बैंगन'],
  cauliflower: ['cauliflower', 'hookosu', 'hukosu', 'gobi', 'gobhi', 'phoolgobhi', 'phulgobhi', 'ಹೂಕೋಸು', 'కాలీఫ్లవర్', 'காலிஃபிளவர்', 'കോളിഫ്ലവർ', 'फूलगोभी'],
  okra: ['okra', 'lady finger', 'ladyfinger', 'ladies finger', 'bendekayi', 'bende', 'bendakaya', 'vendaikkai', 'vendakkai', 'vendakka', 'bhindi', 'bhendi', 'ಬೆಂಡೆಕಾಯಿ', 'ಬೆಂಡೆ', 'బెండకాయ', 'வெண்டைக்காய்', 'വെണ്ടയ്ക്ക', 'भिंडी'],
  coriander: ['coriander', 'cilantro', 'kothambari', 'kottambari', 'kothimeera', 'kothamalli', 'malliyila', 'dhaniya', 'dhania', 'ಕೊತ್ತಂಬರಿ', 'కొత్తిమీర', 'கொத்தமல்லி', 'മല്ലിയില', 'धनिया'],
  drumstick: ['drumstick', 'drumsticks', 'moringa', 'nuggekayi', 'nugge', 'munagakaya', 'murungaikkai', 'murungakkai', 'muringakkaya', 'sahjan', 'shevga', 'ನುಗ್ಗೆಕಾಯಿ', 'ನುಗ್ಗೆ', 'మునగకాయ', 'முருங்கைக்காய்', 'മുരിങ്ങക്കായ', 'सहजन'],
  beetroot: ['beetroot', 'beet', 'beets', 'chukandar', 'ಬೀಟ್‌ರೂಟ್', 'ಬೀಟ್ರೂಟ್', 'బీట్‌రూట్', 'பீட்ரூட்', 'ബീറ്റ്റൂട്ട്', 'चुकंदर'],
  cucumber: ['cucumber', 'cucumbers', 'southekayi', 'soutekayi', 'saute', 'dosakaya', 'vellarikkai', 'vellarikka', 'kheera', 'khira', 'kakdi', 'ಸೌತೆಕಾಯಿ', 'ಸೌತೆ', 'దోసకాయ', 'வெள்ளரிக்காய்', 'വെള്ളരിക്ക', 'खीरा'],
};

/**
 * Matches ANY of the 25 supported vegetables/fruits/staples in native scripts,
 * colloquial spellings, or Romanized Indian names across all 7 languages.
 */
export function matchAnyCropInText(rawText: string): { cropId: string; canonicalEn: string } | null {
  const lower = (rawText || '').trim().toLowerCase();
  if (!lower) return null;
  // Sort aliases longest-first per crop so multi-word phrases ("green chilli", "lady finger") win cleanly
  let bestMatch: { cropId: string; aliasLen: number } | null = null;
  for (const [cropId, aliases] of Object.entries(EXTENDED_CROP_ALIASES)) {
    for (const alias of aliases) {
      const a = alias.toLowerCase();
      const isAscii = /^[a-z0-9\s-]+$/.test(a);
      const matched = isAscii
        ? new RegExp(`(?:^|[^a-z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, 'i').test(lower)
        : lower.includes(a);
      if (matched && (!bestMatch || a.length > bestMatch.aliasLen)) {
        bestMatch = { cropId, aliasLen: a.length };
      }
    }
  }
  if (!bestMatch) return null;
  const canonicalEn = LOCALIZED_CROPS[bestMatch.cropId]?.['en-IN'] || bestMatch.cropId;
  return { cropId: bestMatch.cropId, canonicalEn };
}

export const LOCALIZED_MARKETS: Record<string, Record<VaaniLang, string>> = {
  kolar: {
    'en-IN': 'Kolar APMC',
    'kn-IN': 'ಕೋಲಾರ ಎಪಿಎಂಸಿ',
    'kn-en': 'Kolar APMC (ಕೋಲಾರ)',
    'te-IN': 'కోలార్ ఏపీఎంసీ',
    'ta-IN': 'கோலார் சந்தை',
    'ml-IN': 'കോലാർ എപിഎംസി',
    'hi-IN': 'कोलार मंडी',
  },
  chikkaballapur: {
    'en-IN': 'Chikkaballapur APMC',
    'kn-IN': 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ ಎಪಿಎಂಸಿ',
    'kn-en': 'Chikkaballapur APMC (ಚಿಕ್ಕಬಳ್ಳಾಪುರ)',
    'te-IN': 'చిక్కబళ్లాపుర ఏపీఎంసీ',
    'ta-IN': 'சிக்கபள்ளாப்பூர் சந்தை',
    'ml-IN': 'ചിക്കബല്ലാപൂർ എപിഎംസി',
    'hi-IN': 'चिक्कबल्लापुर मंडी',
  },
  bengaluru: {
    'en-IN': 'Bengaluru Yeshwanthpur / KR Market',
    'kn-IN': 'ಬೆಂಗಳೂರು ಯಶವಂತಪುರ / ಕೆಆರ್ ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Bengaluru Yeshwanthpur / KR Market',
    'te-IN': 'బెంగళూరు యశ్వంత్‌పూర్ / కెఆర్ మార్కెట్',
    'ta-IN': 'பெங்களூரு யஷ்வந்த்பூர் / கேஆர் சந்தை',
    'ml-IN': 'ബെംഗളൂരു യശ്വന്ത്പൂർ / കെആർ മാർക്കറ്റ്',
    'hi-IN': 'बेंगलुरु यशवंतपुर / केआर मार्केट',
  },
  mandya: {
    'en-IN': 'Mandya APMC',
    'kn-IN': 'ಮಂಡ್ಯ ಎಪಿಎಂಸಿ',
    'kn-en': 'Mandya APMC (ಮಂಡ್ಯ)',
    'te-IN': 'మండ్యా ఏపీఎంసీ',
    'ta-IN': 'மாண்டியா சந்தை',
    'ml-IN': 'മണ്ഡ്യ എപിഎംസി',
    'hi-IN': 'मांड्या मंडी',
  },
  mysuru: {
    'en-IN': 'Mysuru APMC',
    'kn-IN': 'ಮೈಸೂರು ಎಪಿಎಂಸಿ',
    'kn-en': 'Mysuru APMC (ಮೈಸೂರು)',
    'te-IN': 'మైసూరు ఏపీఎంసీ',
    'ta-IN': 'மைசூரு சந்தை',
    'ml-IN': 'മൈസൂരു എപിഎംസി',
    'hi-IN': 'मैसूरु मंडी',
  },
  tumakuru: {
    'en-IN': 'Tumakuru APMC',
    'kn-IN': 'ತುಮಕೂರು ಎಪಿಎಂಸಿ',
    'kn-en': 'Tumakuru APMC (ತುಮಕೂರು)',
    'te-IN': 'తుమకూరు ఏపీఎంసీ',
    'ta-IN': 'துமக்கூரு சந்தை',
    'ml-IN': 'തുമകൂരു എപിഎംസി',
    'hi-IN': 'तुमकुरु मंडी',
  },
  hubballi: {
    'en-IN': 'Hubballi APMC',
    'kn-IN': 'ಹುಬ್ಬಳ್ಳಿ ಎಪಿಎಂಸಿ',
    'kn-en': 'Hubballi APMC (ಹುಬ್ಬಳ್ಳಿ)',
    'te-IN': 'హుబ్బళ్లి ఏపీఎంసీ',
    'ta-IN': 'ஹுப்பள்ளி சந்தை',
    'ml-IN': 'ഹുബ്ബള്ളി എപിഎംസി',
    'hi-IN': 'हुब्बल्ली मंडी',
  },
  kalaburagi: {
    'en-IN': 'Kalaburagi APMC',
    'kn-IN': 'ಕಲಬುರಗಿ ಎಪಿಎಂಸಿ',
    'kn-en': 'Kalaburagi APMC (ಕಲಬುರಗಿ)',
    'te-IN': 'కలబురిగి ఏపీఎంసీ',
    'ta-IN': 'கலபுரகி சந்தை',
    'ml-IN': 'കലബുറഗി എപിഎംസി',
    'hi-IN': 'कलबुर्गी मंडी',
  },
  madanapalle: {
    'en-IN': 'Madanapalle APMC',
    'kn-IN': 'ಮದನಪಲ್ಲೆ ಎಪಿಎಂಸಿ',
    'kn-en': 'Madanapalle APMC',
    'te-IN': 'మదనపల్లె ఏపీఎంసీ',
    'ta-IN': 'மதனப்பள்ளி சந்தை',
    'ml-IN': 'മദനപ്പള്ളി എപിഎംസി',
    'hi-IN': 'मदनपल्ले मंडी',
  },
  chittoor: {
    'en-IN': 'Chittoor Market',
    'kn-IN': 'ಚಿತ್ತೂರು ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Chittoor Market',
    'te-IN': 'చిత్తూరు మార్కెట్',
    'ta-IN': 'சித்தூர் சந்தை',
    'ml-IN': 'ചിറ്റൂർ മാർക്കറ്റ്',
    'hi-IN': 'चित्तूर मंडी',
  },
  hyderabad: {
    'en-IN': 'Hyderabad Bowenpally',
    'kn-IN': 'ಹೈದರಾಬಾದ್ ಬೋವೆನ್‌ಪಲ್ಲಿ',
    'kn-en': 'Hyderabad Bowenpally',
    'te-IN': 'హైదరాబాద్ బోయినపల్లి మార్కెట్',
    'ta-IN': 'ஹைதராபாத் போயன்பள்ளி சந்தை',
    'ml-IN': 'ഹൈദരാബാദ് ബോവൻപള്ളി മാർക്കറ്റ്',
    'hi-IN': 'हैदराबाद बोवेनपल्ली मंडी',
  },
  hosur: {
    'en-IN': 'Hosur Vegetable Market',
    'kn-IN': 'ಹೊಸೂರು ತರಕಾರಿ ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Hosur Vegetable Market (ಹೊಸೂರು)',
    'te-IN': 'హోసూరు కూరగాయల మార్కెట్',
    'ta-IN': 'ஓசூர் காய்கறி சந்தை',
    'ml-IN': 'ഹൊസൂർ പച്ചക്കറി മാർക്കറ്റ്',
    'hi-IN': 'होसूर सब्जी मंडी',
  },
  krishnagiri: {
    'en-IN': 'Krishnagiri Market',
    'kn-IN': 'ಕೃಷ್ಣಗಿರಿ ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Krishnagiri Market',
    'te-IN': 'కృష్ణగిరి మార్కెట్',
    'ta-IN': 'கிருஷ்ணகிரி சந்தை',
    'ml-IN': 'കൃഷ്ണഗിരി മാർക്കറ്റ്',
    'hi-IN': 'कृष्णगिरि मंडी',
  },
  chennai: {
    'en-IN': 'Chennai Koyambedu',
    'kn-IN': 'ಚೆನ್ನೈ ಕೊಯಂಬೇಡು ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Chennai Koyambedu',
    'te-IN': 'చెన్నై కోయంబేడు మార్కెట్',
    'ta-IN': 'சென்னை கோயம்பேடு சந்தை',
    'ml-IN': 'ചെന്നൈ കോയമ്പേട് മാർക്കറ്റ്',
    'hi-IN': 'चेन्नई कोयंबेडु मंडी',
  },
  coimbatore: {
    'en-IN': 'Coimbatore Uzhavar Sandhai',
    'kn-IN': 'ಕೊಯಮತ್ತೂರು ಉಳವರ್ ಸಂತೈ',
    'kn-en': 'Coimbatore Uzhavar Sandhai',
    'te-IN': 'కోయంబత్తూరు ఉழவர் సంతై',
    'ta-IN': 'கோயம்புத்தூர் உழவர் சந்தை',
    'ml-IN': 'കോയമ്പത്തൂർ ഉഴവർ സന്തൈ',
    'hi-IN': 'कोयंबटूर उझवर संधई मंडी',
  },
  ernakulam: {
    'en-IN': 'Ernakulam Market',
    'kn-IN': 'ಎರ್ನಾಕುಲಂ ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Ernakulam Market',
    'te-IN': 'ఎర్నాకుళం మార్కెట్',
    'ta-IN': 'எர்ணாகுளம் சந்தை',
    'ml-IN': 'എറണാകുളം മാർക്കറ്റ്',
    'hi-IN': 'एर्नाकुलम मंडी',
  },
  kozhikode: {
    'en-IN': 'Kozhikode Market',
    'kn-IN': 'ಕೋಝಿಕ್ಕೋಡ್ ಮಾರುಕಟ್ಟೆ',
    'kn-en': 'Kozhikode Market',
    'te-IN': 'కోజికోడ్ మార్కెట్',
    'ta-IN': 'கோழிக்கோடு சந்தை',
    'ml-IN': 'കോഴിക്കോട് മാർക്കറ്റ്',
    'hi-IN': 'कोझिकोड मंडी',
  },
};

export function localizeCropByNameOrId(nameOrId: string, lang: VaaniLang): string {
  const key = nameOrId.trim().toLowerCase();
  if (LOCALIZED_CROPS[key]) {
    return LOCALIZED_CROPS[key][lang] || LOCALIZED_CROPS[key]['en-IN'];
  }
  for (const [id, map] of Object.entries(LOCALIZED_CROPS)) {
    const en = map['en-IN'].toLowerCase();
    if (en === key || en.startsWith(key) || key.includes(id.replace('-', ' '))) {
      return map[lang] || map['en-IN'];
    }
  }
  return nameOrId;
}

export function localizeMarketByIdOrName(idOrName: string, lang: VaaniLang): string {
  const key = idOrName.trim().toLowerCase();
  if (!key) return idOrName;
  if (LOCALIZED_MARKETS[key]) {
    return LOCALIZED_MARKETS[key][lang] || LOCALIZED_MARKETS[key]['en-IN'];
  }
  const stripped = key.replace(/\s*(?:apmc|market|mandi|yard|committee)\s*$/i, '').trim();
  if (stripped && LOCALIZED_MARKETS[stripped]) {
    return LOCALIZED_MARKETS[stripped][lang] || LOCALIZED_MARKETS[stripped]['en-IN'];
  }
  for (const [id, map] of Object.entries(LOCALIZED_MARKETS)) {
    const enLower = map['en-IN'].toLowerCase();
    if (enLower === key || (stripped && (id === stripped || enLower.includes(stripped)))) {
      return map[lang] || map['en-IN'];
    }
  }
  return idOrName;
}
