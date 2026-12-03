import { detectIntent } from './intentRouter';
import {
  detectLedgerQueryType,
  queryLocalLedger,
  VaaniLedgerContext,
} from './localLedgerService';
import {
  extractPlaceFromQuery,
  geocodePlaceName,
  getUserLocation,
} from './locationService';
import {
  formatMandiReply,
  formatMultipleMandiReplies,
  formatNearbyMarketsOverview,
  listSupportedCrops,
  lookupMandiPrice,
  lookupMandiPrices,
} from './mandiService';
import {
  calculateMandiPatti,
  formatPattiReply,
  formatPattiUsageHint,
  parsePattiExpression,
} from './pattiCalculator';
import {
  formatQuickEntryDraftReply,
  parseQuickFinanceEntry,
} from './quickEntryParser';
import { searchKnowledgeBase } from './ragEngine';
import {
  formatDailyRateBoard,
  formatRateBoardHint,
  parseRateBoardItems,
} from './rateBoardParser';
import { normalizeSpeechQuery } from './speechNormalizer';
import {
  SuggestedReminder,
  VaaniIntent,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';
import { fetchLiveWeather, formatWeatherReply, WeatherSummary } from './weatherService';

export interface VaaniSessionMemory {
  lastCrop: string | null;
  lastPlace: string | null;
  lastIntent: VaaniIntent | null;
  lastWeather: WeatherSummary | null;
}

const sessionMemory: VaaniSessionMemory = {
  lastCrop: null,
  lastPlace: null,
  lastIntent: null,
  lastWeather: null,
};

export function resetVaaniSessionMemory(): void {
  sessionMemory.lastCrop = null;
  sessionMemory.lastPlace = null;
  sessionMemory.lastIntent = null;
  sessionMemory.lastWeather = null;
}

const OUT_OF_SCOPE: Record<VaaniLang, string> = {
  'en-IN':
    'I am BS Vaani, your farm & mandi voice assistant. I can help with live weather, spraying/sowing reminders, nearby APMC prices, Mandi Patti calculations, Daily Rate Boards, your Galla/Khata/Rate Book/Diary ledger, government schemes (PM-KISAN, PMFBY, KCC, Krishi Bhagya), and crop care guides.',
  'kn-IN':
    'ನಾನು BS Vaani ಕೃಷಿ ಮತ್ತು ಮಂಡಿ ಧ್ವನಿ ಸಹಾಯಕ. ಹವಾಮಾನ, ಸಿಂಪಡಣೆ ಜ್ಞಾಪನೆ, ಹತ್ತಿರದ APMC ದರ, ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ, ದರ ಪಟ್ಟಿ, ನಿಮ್ಮ ಗಲ್ಲಾ/ಖಾತಾ/ದರ ಪುಸ್ತಕ/ಡೈರಿ, ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಬೆಳೆ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.',
  'kn-en':
    'Naanu BS Vaani krishi mattu mandi voice assistant. Live havamana, spray reminder, hattirada APMC rates, Mandi Patti lekka, Daily Rate Board, nimma Galla/Khata/Diary mattu government schemes bagge sahaya maadaballe.',
  'te-IN':
    'నేను BS Vaani వ్యవసాయ & మండీ వాయిస్ అసిస్టెంట్. లైవ్ వాతావరణం, పిచికారీ రిమైండర్లు, సమీప APMC ధరలు, మండీ పట్టీ లెక్క, డైలీ రేట్ బోర్డ్, మీ గల్లా/ఖాతా/డైరీ మరియు ప్రభుత్వ పథకాలపై సహాయం చేయగలను.',
  'ta-IN':
    'நான் BS Vaani விவசாயம் மற்றும் மண்டி குரல் உதவியாளர். வானிலை, தெளிப்பு நினைவூட்டல், அருகிலுள்ள சந்தை விலை, மண்டி பட்டி கணக்கு, விலை பலகை, உங்கள் கல்லா/கணக்கு/நாட்குறிப்பு மற்றும் அரசுத் திட்டங்களில் உதவ முடியும்.',
  'ml-IN':
    'ഞാൻ BS Vaani കൃഷി & മണ്ടി വോയ്സ് അസിസ്റ്റന്റാണ്. തത്സമയ കാലാവസ്ഥ, സ്പ്രേ ഓർമ്മപ്പെടുത്തൽ, സമീപ APMC നിരക്കുകൾ, മണ്ടി പട്ടി കണക്ക്, റേറ്റ് ബോർഡ്, ഗല്ല/ഖാത/ഡയറി, സർക്കാർ പദ്ധതികൾ എന്നിവയിൽ സഹായിക്കാം.',
  'hi-IN':
    'मैं BS Vaani कृषि और मंडी वॉइस सहायक हूँ। मैं लाइव मौसम, छिड़काव रिमाइंडर, नजदीकी APMC भाव, मंडी पट्टी हिसाब, डेली रेट बोर्ड, आपके गल्ला/खाता/डायरी, सरकारी योजनाओं और फसल मार्गदर्शन में मदद कर सकता हूँ।',
};

const WEATHER_ERROR_FALLBACK: Record<VaaniLang, string> = {
  'en-IN':
    'Unable to reach live weather right now and no cached reading is available yet. Please check your internet connection and tap Weather again.',
  'kn-IN':
    'ಈಗ ಲೈವ್ ಹವಾಮಾನ ಲಭ್ಯವಿಲ್ಲ ಮತ್ತು ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹವೂ ಇಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'kn-en':
    'Eega live havamana siguttilla mattu offline cache kooda illa. Internet check maadi matte try maadi.',
  'te-IN':
    'ప్రస్తుతం లైవ్ వాతావరణం అందడం లేదు, ఆఫ్‌లైన్ డేటా కూడా లేదు. ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.',
  'ta-IN':
    'தற்போது நேரடி வானிலை கிடைக்கவில்லை, ஆஃப்லைன் தரவும் இல்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
  'ml-IN':
    'ഇപ്പോൾ തത്സമയ കാലാവസ്ഥ ലഭ്യമല്ല, ഓഫ്‌ലൈൻ കാഷും ഇല്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
  'hi-IN':
    'अभी लाइव मौसम उपलब्ध नहीं है और कोई ऑफ़लाइन कैश भी नहीं है। कृपया इंटरनेट जांचें और फिर प्रयास करें।',
};

function formatMandiPrompt(lang: VaaniLang): string {
  const crops = listSupportedCrops();
  switch (lang) {
    case 'kn-IN':
      return `ಮಾರುಕಟ್ಟೆ ದರಕ್ಕಾಗಿ ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ಹೇಳಿ. ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು: ${crops}.`;
    case 'kn-en':
      return `Mandi rate ge dayavittu beleya hesaru heli. Available crops: ${crops}.`;
    case 'te-IN':
      return `మార్కెట్ ధర కోసం దయచేసి పంట పేరు చెప్పండి. అందుబాటులో ఉన్న పంటలు: ${crops}.`;
    case 'ta-IN':
      return `சந்தை விலைக்கு தயவுசெய்து பயிர் பெயரைக் குறிப்பிடவும். கிடைக்கும் பயிர்கள்: ${crops}.`;
    case 'ml-IN':
      return `മാർക്കറ്റ് നിരക്കിനായി വിളയുടെ പേര് പറയുക. ലഭ്യമായ വിളകൾ: ${crops}.`;
    case 'hi-IN':
      return `मंडी भाव के लिए कृपया फसल का नाम बताएं। उपलब्ध फसलें: ${crops}।`;
    default:
      return `Please mention a crop name for mandi prices. Available crops: ${crops}.`;
  }
}

function buildDisambiguationReply(cropId: string, cropName: string, lang: VaaniLang): VaaniReply {
  const isTomato = cropId === 'tomato';
  switch (lang) {
    case 'kn-IN': {
      const text = `${cropName} ಬಗ್ಗೆ ನೀವು ಏನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ? ಕೆಳಗಿನ ಆಯ್ಕೆಯನ್ನು ಒತ್ತಿ:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} ಮಾರುಕಟ್ಟೆ ದರ`,
          isTomato ? `${cropName} ರೋಗ ಮತ್ತು ಕೀಟ ಮಾರ್ಗದರ್ಶನ` : 'ಔಷಧಿ ಸಿಂಪಡಣೆ ಮತ್ತು ಬಿತ್ತನೆ ಮಾರ್ಗದರ್ಶನ',
          `${cropName} ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ`,
        ],
      };
    }
    case 'kn-en': {
      const text = `${cropName} bagge nimge enu beku? Kelage select maadi:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} mandi price`,
          isTomato ? `${cropName} blight & pest guide` : 'Safe spraying & sowing guide',
          `${cropName} mandi patti calculation`,
        ],
      };
    }
    case 'te-IN': {
      const text = `${cropName} గురించి మీరు ఏమి తెలుసుకోవాలనుకుంటున్నారు? కింద ఎంచుకోండి:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} మార్కెట్ ధర`,
          isTomato ? `${cropName} తెగులు & నివారణ గైడ్` : 'సురక్షిత పిచికారీ & విత్తన గైడ్',
          `${cropName} మండీ పట్టీ లెక్క`,
        ],
      };
    }
    case 'ta-IN': {
      const text = `${cropName} பற்றி நீங்கள் என்ன அறிய விரும்புகிறீர்கள்? கீழே தேர்வு செய்யவும்:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} சந்தை விலை`,
          isTomato ? `${cropName} நோய் மற்றும் பூச்சி வழிகாட்டி` : 'பாதுகாப்பான தெளிப்பு மற்றும் விதைப்பு வழிகாட்டி',
          `${cropName} மண்டி பட்டி கணக்கு`,
        ],
      };
    }
    case 'ml-IN': {
      const text = `${cropName} കുറിച്ച് എന്താണ് അറിയേണ്ടത്? താഴെ നിന്ന് തിരഞ്ഞെടുക്കുക:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} മാർക്കറ്റ് നിരക്ക്`,
          isTomato ? `${cropName} രോഗവും കീടനിയന്ത്രണവും` : 'സുരക്ഷിത സ്പ്രേ & വിതയ്ക്കൽ ഗൈഡ്',
          `${cropName} മണ്ടി പട്ടി കണക്ക്`,
        ],
      };
    }
    case 'hi-IN': {
      const text = `आप ${cropName} के बारे में क्या जानना चाहते हैं? नीचे से चुनें:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} मंडी भाव`,
          isTomato ? `${cropName} रोग और कीट मार्गदर्शन` : 'सुरक्षित छिड़काव और बुवाई मार्गदर्शन',
          `${cropName} मंडी पट्टी हिसाब`,
        ],
      };
    }
    default: {
      const text = `What would you like to know about ${cropName}? Pick one option below:`;
      return {
        intent: 'ambiguous',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'guardrail',
        disambiguationOptions: [
          `${cropName} mandi price`,
          isTomato ? `${cropName} blight & pest guide` : 'Safe spraying & sowing guide',
          `${cropName} mandi patti calculation`,
        ],
      };
    }
  }
}

function buildWeatherReminder(weather: WeatherSummary, lang: VaaniLang): SuggestedReminder {
  switch (lang) {
    case 'kn-IN':
      return {
        title: weather.safeToSpray ? 'ಔಷಧಿ ಸಿಂಪಡಣೆ / ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ' : 'ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಮಳೆ ಪರಿಶೀಲಿಸಿ',
        detail: `${weather.locationLabel} • ಮಳೆ ${weather.rainProbNext6h}%, ಗಾಳಿ ${weather.windKmh} ಕಿ.ಮೀ/ಗಂ`,
        recommendedTime: weather.safeToSpray ? 'ಇಂದು ಸಂಜೆ 4:30 ಅಥವಾ ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30' : 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30',
      };
    case 'kn-en':
      return {
        title: weather.safeToSpray ? 'Spray / Sowing Reminder' : 'Spray munche male check maadi',
        detail: `${weather.locationLabel} • Rain ${weather.rainProbNext6h}%, Wind ${weather.windKmh} km/h`,
        recommendedTime: weather.safeToSpray ? 'Indu sanje 4:30 PM athava naale 6:30 AM' : 'Naale beligge 6:30 AM',
      };
    case 'te-IN':
      return {
        title: weather.safeToSpray ? 'పిచికారీ / విత్తన రిమైండర్' : 'పిచికారీ ముందు వర్షం తనిఖీ చేయండి',
        detail: `${weather.locationLabel} • వర్షం ${weather.rainProbNext6h}%, గాలి ${weather.windKmh} కి.మీ/గం`,
        recommendedTime: weather.safeToSpray ? 'ఈరోజు సా. 4:30 లేదా రేపు ఉ. 6:30' : 'రేపు ఉ. 6:30',
      };
    case 'ta-IN':
      return {
        title: weather.safeToSpray ? 'மருந்து தெளிப்பு / விதைப்பு நினைவூட்டல்' : 'தெளிப்புக்கு முன் மழையைச் சரிபார்க்கவும்',
        detail: `${weather.locationLabel} • மழை ${weather.rainProbNext6h}%, காற்று ${weather.windKmh} கி.மீ/மணி`,
        recommendedTime: weather.safeToSpray ? 'இன்று மாலை 4:30 அல்லது நாளை காலை 6:30' : 'நாளை காலை 6:30',
      };
    case 'ml-IN':
      return {
        title: weather.safeToSpray ? 'സ്പ്രേ / വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ' : 'സ്പ്രേയ്ക്ക് മുമ്പ് മഴ പരിശോധിക്കുക',
        detail: `${weather.locationLabel} • മഴ ${weather.rainProbNext6h}%, കാറ്റ് ${weather.windKmh} കി.മീ/മണിക്കൂർ`,
        recommendedTime: weather.safeToSpray ? 'ഇന്ന് വൈകിട്ട് 4:30 അല്ലെങ്കിൽ നാളെ രാവിലെ 6:30' : 'നാളെ രാവിലെ 6:30',
      };
    case 'hi-IN':
      return {
        title: weather.safeToSpray ? 'छिड़काव / बुवाई रिमाइंडर' : 'छिड़काव से पहले बारिश जांचें',
        detail: `${weather.locationLabel} • बारिश ${weather.rainProbNext6h}%, हवा ${weather.windKmh} किमी/घंटा`,
        recommendedTime: weather.safeToSpray ? 'आज शाम 4:30 या कल सुबह 6:30' : 'कल सुबह 6:30',
      };
    default:
      return {
        title: weather.safeToSpray ? 'Spraying / Sowing Window Open' : 'Check Rain Before Spraying',
        detail: `${weather.locationLabel} • Rain ${weather.rainProbNext6h}%, Wind ${weather.windKmh} km/h`,
        recommendedTime: weather.safeToSpray ? 'Today 4:30 PM or Tomorrow 6:30 AM' : 'Tomorrow 6:30 AM',
      };
  }
}

function buildGuideReminder(docId: string, lang: VaaniLang): SuggestedReminder | undefined {
  if (docId !== 'spraying-guide' && docId !== 'sowing-window') {
    return undefined;
  }
  const isSowing = docId === 'sowing-window';
  switch (lang) {
    case 'kn-IN':
      return {
        title: isSowing ? 'ಬೆಳಿಗ್ಗೆ ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ' : 'ಸುರಕ್ಷಿತ ಸಿಂಪಡಣೆ ಸಮಯದ ಜ್ಞಾಪನೆ',
        detail: isSowing ? 'ಬೀಜೋಪಚಾರ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ' : 'ಗಾಳಿ < 15 ಕಿ.ಮೀ/ಗಂ ಮತ್ತು ಮಳೆ < 25% ಇದ್ದಾಗ ಸಿಂಪಡಿಸಿ',
        recommendedTime: 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30',
      };
    case 'kn-en':
      return {
        title: isSowing ? 'Beligge Bithane Reminder' : 'Safe Spraying Window Reminder',
        detail: isSowing ? 'Beejopachara mattu soil moisture check maadi' : 'Wind < 15 km/h mattu rain < 25% iddaga spray maadi',
        recommendedTime: 'Naale beligge 6:30 AM',
      };
    case 'te-IN':
      return {
        title: isSowing ? 'ఉదయం విత్తన రిమైండర్' : 'సురక్షిత పిచికారీ రిమైండర్',
        detail: isSowing ? 'విత్తన శుద్ధి & నేల తేమ తనిఖీ చేయండి' : 'గాలి < 15 కి.మీ/గం, వర్షం < 25% ఉన్నప్పుడు పిచికారీ చేయండి',
        recommendedTime: 'రేపు ఉదయం 6:30',
      };
    case 'ta-IN':
      return {
        title: isSowing ? 'காலை விதைப்பு நினைவூட்டல்' : 'பாதுகாப்பான தெளிப்பு நேர நினைவூட்டல்',
        detail: isSowing ? 'விதை நேர்த்தி மற்றும் மண் ஈரப்பதத்தை சரிபார்க்கவும்' : 'காற்று < 15 கி.மீ/மணி, மழை < 25% இருக்கும் போது தெளிக்கவும்',
        recommendedTime: 'நாளை காலை 6:30',
      };
    case 'ml-IN':
      return {
        title: isSowing ? 'രാവിലെ വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ' : 'സുരക്ഷിത സ്പ്രേ ഓർമ്മപ്പെടുത്തൽ',
        detail: isSowing ? 'വിത്തുപചാരവും മണ്ണിലെ ഈർപ്പവും പരിശോധിക്കുക' : 'കാറ്റ് < 15 കി.മീ/മ, മഴ < 25% ഉള്ളപ്പോൾ സ്പ്രേ ചെയ്യുക',
        recommendedTime: 'നാളെ രാവിലെ 6:30',
      };
    case 'hi-IN':
      return {
        title: isSowing ? 'सुबह बुवाई रिमाइंडर' : 'सुरक्षित छिड़काव समय रिमाइंडर',
        detail: isSowing ? 'बीज उपचार और मिट्टी की नमी जांचें' : 'हवा < 15 किमी/घंटा और बारिश < 25% होने पर छिड़काव करें',
        recommendedTime: 'कल सुबह 6:30',
      };
    default:
      return {
        title: isSowing ? 'Morning Sowing Reminder' : 'Safe Spraying Window Reminder',
        detail: isSowing
          ? 'Check soil moisture and treat certified seeds before sowing'
          : 'Spray when wind is below 15 km/h and rain chance is below 25%',
        recommendedTime: 'Tomorrow 6:30 AM',
      };
  }
}

export async function processVaaniQuery(
  query: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  const normalized = normalizeSpeechQuery(query);
  let intent = detectIntent(query);
  const askedPlace = extractPlaceFromQuery(query);
  const resolvedBaseLocation = userLocation ?? (await getUserLocation());

  // --- Conversational Session Memory Follow-Ups ---
  const lowerRaw = query.toLowerCase();
  const isFollowUpCrop =
    intent === 'ambiguous' &&
    (sessionMemory.lastIntent === 'mandi' || sessionMemory.lastIntent === 'nearby_markets') &&
    /^(?:what about|how about|and|check|now)?\s*/i.test(lowerRaw);
  if (isFollowUpCrop) {
    intent = 'mandi';
  }

  const isFollowUpDisease =
    (intent === 'guide' || /\b(disease|blight|pest|tips for it|care for it)\b/i.test(lowerRaw)) &&
    /\b(it|this|that|same)\b/i.test(lowerRaw) &&
    sessionMemory.lastCrop !== null;

  // 1. Voice Daily Rate Board
  if (intent === 'rate_board') {
    sessionMemory.lastIntent = 'rate_board';
    const parsedItems = parseRateBoardItems(query);
    if (parsedItems.length > 0) {
      const text = formatDailyRateBoard(parsedItems, lang, resolvedBaseLocation.displayLabel);
      return {
        intent: 'rate_board',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'calculator',
      };
    }
    const hint = formatRateBoardHint(lang);
    return {
      intent: 'rate_board',
      text: hint,
      spokenText: hint,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // 2. Deterministic Mandi Patti Calculator
  if (intent === 'patti_calc') {
    sessionMemory.lastIntent = 'patti_calc';
    const parsed = parsePattiExpression(normalized, query);
    if (parsed) {
      const calc = calculateMandiPatti(parsed);
      const text = formatPattiReply(calc, lang);
      return {
        intent: 'patti_calc',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'calculator',
      };
    }
    const hint = formatPattiUsageHint(lang);
    return {
      intent: 'patti_calc',
      text: hint,
      spokenText: hint,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // 3. Voice-to-Finance Quick Draft
  if (intent === 'quick_entry') {
    const draft = parseQuickFinanceEntry(query, normalized);
    if (draft) {
      sessionMemory.lastIntent = 'quick_entry';
      const text = formatQuickEntryDraftReply(draft, lang);
      return {
        intent: 'quick_entry',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
        suggestedFinanceEntry: draft,
      };
    }
  }

  // 4. Local SQLite Ledger
  if (intent === 'ledger') {
    const ledgerType = detectLedgerQueryType(normalized, query);
    if (ledgerType) {
      sessionMemory.lastIntent = 'ledger';
      return queryLocalLedger(ledgerType, normalized, lang, ledgerContext);
    }
  }

  // 5. Weather & Spraying/Sowing Reminder (place-aware + GPS reverse-geocoded)
  if (intent === 'weather' || intent === 'reminder') {
    try {
      const placeToUse = askedPlace ?? (intent === 'reminder' ? sessionMemory.lastPlace : null);
      const weather =
        intent === 'reminder' && !askedPlace && sessionMemory.lastWeather
          ? sessionMemory.lastWeather
          : await fetchLiveWeather({
              placeQuery: placeToUse,
              userLocation: resolvedBaseLocation,
            });
      sessionMemory.lastIntent = intent;
      sessionMemory.lastWeather = weather;
      if (askedPlace) {
        sessionMemory.lastPlace = askedPlace;
      }
      const text = formatWeatherReply(weather, lang);
      return {
        intent,
        text,
        spokenText: text,
        sources: [{ name: 'Open-Meteo Live Weather', url: 'https://open-meteo.com' }],
        trustBadge: weather.isOfflineCache ? 'offline_cache' : 'live_api',
        suggestedReminder: buildWeatherReminder(weather, lang),
      };
    } catch {
      const fallback = WEATHER_ERROR_FALLBACK[lang] || WEATHER_ERROR_FALLBACK['en-IN'];
      return {
        intent: 'weather',
        text: fallback,
        spokenText: fallback,
        sources: [],
        trustBadge: 'guardrail',
        isFallback: true,
      };
    }
  }

  // 6. General Nearby Markets / Compare 3 Nearby Markets
  if (intent === 'nearby_markets') {
    const targetLoc = askedPlace
      ? (await geocodePlaceName(askedPlace)) ?? resolvedBaseLocation
      : resolvedBaseLocation;
    sessionMemory.lastIntent = 'nearby_markets';
    if (askedPlace) sessionMemory.lastPlace = askedPlace;

    // If user asked "Compare 3 nearby markets" right after asking about a specific crop, compare that crop!
    if (/compare/i.test(lowerRaw) && sessionMemory.lastCrop) {
      const remembered = lookupMandiPrice(sessionMemory.lastCrop);
      if (remembered) {
        const text = formatMandiReply(remembered, lang, targetLoc);
        return {
          intent: 'mandi',
          text,
          spokenText: text,
          sources: [{ name: 'Agmarknet / Nearby South Indian APMCs', url: 'https://agmarknet.gov.in' }],
          trustBadge: 'sample_rate',
        };
      }
    }

    const text = formatNearbyMarketsOverview(lang, targetLoc);
    return {
      intent: 'nearby_markets',
      text,
      spokenText: text,
      sources: [{ name: 'Agmarknet / Nearby South Indian APMCs', url: 'https://agmarknet.gov.in' }],
      trustBadge: 'sample_rate',
    };
  }

  // 7. Crop-Specific Nearby APMC Mandi Rates + Best Net Return Highlight
  if (intent === 'mandi') {
    const targetLoc = askedPlace
      ? (await geocodePlaceName(askedPlace)) ?? resolvedBaseLocation
      : resolvedBaseLocation;
    const matches = lookupMandiPrices(`${normalized} ${query}`);
    if (matches.length > 0) {
      sessionMemory.lastIntent = 'mandi';
      sessionMemory.lastCrop = matches[0].crop;
      if (askedPlace) sessionMemory.lastPlace = askedPlace;
      const text = formatMultipleMandiReplies(matches, lang, targetLoc);
      return {
        intent: 'mandi',
        text,
        spokenText: text,
        sources: [{ name: 'Agmarknet / Nearby APMC Rates', url: 'https://agmarknet.gov.in' }],
        trustBadge: 'sample_rate',
      };
    }
    const text = formatMandiPrompt(lang);
    return {
      intent: 'mandi',
      text,
      spokenText: text,
      sources: [{ name: 'Agmarknet Portal', url: 'https://agmarknet.gov.in' }],
      trustBadge: 'guardrail',
      isFallback: true,
    };
  }

  // 8. Schemes & Farming Guides (including follow-up "disease tips for it?")
  if (intent === 'scheme' || intent === 'guide') {
    const searchQuery = isFollowUpDisease
      ? `${sessionMemory.lastCrop} ${normalized} ${query}`
      : `${normalized} ${query}`;
    const doc = searchKnowledgeBase(searchQuery, intent);
    if (doc) {
      sessionMemory.lastIntent = doc.category;
      const text = doc.answers[lang] || doc.answers['en-IN'];
      return {
        intent: doc.category,
        text,
        spokenText: text,
        sources: [{ name: doc.sourceName, url: doc.sourceUrl }],
        trustBadge: 'govt_source',
        suggestedReminder: buildGuideReminder(doc.id, lang),
      };
    }
  }

  // 9. Ambiguous bare crop query -> clarify instead of guessing
  if (intent === 'ambiguous') {
    const cropRecord = lookupMandiPrice(normalized) ?? lookupMandiPrice(query);
    if (cropRecord) {
      sessionMemory.lastCrop = cropRecord.crop;
      sessionMemory.lastIntent = 'ambiguous';
      return buildDisambiguationReply(cropRecord.id, cropRecord.crop, lang);
    }
  }

  // Secondary check across all docs before falling back
  const anyDoc = searchKnowledgeBase(`${normalized} ${query}`);
  if (anyDoc) {
    sessionMemory.lastIntent = anyDoc.category;
    const text = anyDoc.answers[lang] || anyDoc.answers['en-IN'];
    return {
      intent: anyDoc.category,
      text,
      spokenText: text,
      sources: [{ name: anyDoc.sourceName, url: anyDoc.sourceUrl }],
      trustBadge: 'govt_source',
      suggestedReminder: buildGuideReminder(anyDoc.id, lang),
    };
  }

  const fallbackText = OUT_OF_SCOPE[lang] || OUT_OF_SCOPE['en-IN'];
  return {
    intent: 'out_of_scope',
    text: fallbackText,
    spokenText: fallbackText,
    sources: [],
    trustBadge: 'guardrail',
    isFallback: true,
  };
}
