import { defaultDepositForContainer } from '../db/crateCustodyRepo';
import { extractIndianPincode } from '../services/pincodeService';
import { handleSmartAlarmVaaniQuery } from '../services/smartAlarmsService';
import { getUpiSettings } from '../services/upiService';
import {
  findNearbyVets,
  formatVetFinderReply,
  getVetFinderUiStrings,
} from '../services/vetFinderService';
import { todayDateString } from '../utils/format';
import { parseAuctionQuery, runAuctionCopilot } from './auctionCopilot';
import {
  buildCancelConfirmation,
  buildClarifyingPrompt,
  clearPendingSlot,
  detectIncompleteSlotPrompt,
  resetConversationState,
  setPendingSlot,
  tryResolvePendingSlot,
} from './conversationEngine';
import {
  buildCrateCustodyReply,
  buildCrateReminderSlip,
} from './crateCustodyEngine';
import { buildCreditPassportReply } from './creditPassportEngine';
import { handleCustomerHubVaaniQuery } from './customerHubEngine';
import {
  answerSpecificActivityQuery,
  collectDailyActivitySnapshot,
} from './dailyActivityAggregator';
import { handleFarmDiaryProVaaniQuery } from './farmDiaryProEngine';
import { handleDairyShieldQuery } from './dairyShieldEngine';
import { handleWholesaleOrdersVaaniQuery } from './tradeRelayEngine';
import {
  askScopedGemini,
  type GeminiBrainResult,
} from './geminiBrain';
import { buildGlutRadarReply } from './glutRadarEngine';
import { runGradeSplitSimulator } from './gradeSplitSimulator';
import { detectIntent } from './intentRouter';
import { buildKhataWitnessReply, parseKhataWitnessQuery } from './khataWitness';
import {
  buildLanguageSwitchConfirmation,
  detectExplicitLanguageSwitch,
  detectUserLanguage,
} from './languageDetector';
import {
  detectLedgerQueryType,
  queryLocalLedger,
  VaaniLedgerContext,
} from './localLedgerService';
import {
  extractPlaceFromQuery,
  geocodePlaceName,
  getUserLocation,
  getVaaniLangNativeBadge,
  localizePlaceLabel,
  resolveIndianPincodeLocation,
} from './locationService';
import {
  fetchLiveAgmarknetPrices,
  formatLiveAgmarknetReply,
  formatLiveNearbyMarketsOverview,
  formatMandiReplyWithRoadRouting,
  formatMultipleMandiRepliesWithRoadRouting,
  formatNearbyMarketsOverviewWithRoadRouting,
  getLocalizedCropName,
  listSupportedCrops,
  lookupMandiPrice,
  lookupMandiPrices,
} from './mandiService';
import { detectRequestedBridgeLanguage } from './negotiationBridge';
import { getLocalizedUnits } from './vaaniI18n';
import { buildMuddyHandsDraftReply } from './muddyHandsBridge';
import {
  auditPattiDeductions,
  calculateMandiPatti,
  formatPattiReply,
  formatPattiShareSlip,
  formatPattiUsageHint,
  parsePartialPattiForSlot,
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
import { buildSafeHarvestCheckReply } from './safeHarvestGuard';
import { normalizeSpeechQuery } from './speechNormalizer';
import { runSpoilageShield } from './spoilageShield';
import { parseTempoPoolQuery, runTempoPoolCalculator } from './tempoPoolCalculator';
import {
  SuggestedReminder,
  VaaniIntent,
  VaaniLang,
  VaaniLocation,
  VaaniReply,
} from './types';
import {
  fetchAgriSoilAndIrrigation,
  fetchLiveWeather,
  formatIrrigationReply,
  formatThi7DayReply,
  formatWeatherReply,
  getIrrigationUiStrings,
  hasThiForecastSignal,
  WeatherSummary,
} from './weatherService';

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
  resetConversationState();
}

const OUT_OF_SCOPE: Record<VaaniLang, string> = {
  'en-IN':
    'I am BS Vaani, your farm & mandi voice assistant. Ask me about live weather, spraying reminders, nearby APMC prices, Auction Break-Even bids, Talking Patti audits, 3-Window Spoilage Shield, Voice Khata Witness, Split-Load Tempo pools, Galla/Khata/Diary, or PM-KISAN schemes.',
  'kn-IN':
    'ನಾನು ಬಿಎಸ್ ವಾಣಿ ಕೃಷಿ ಮತ್ತು ಮಂಡಿ ಧ್ವನಿ ಸಹಾಯಕ. ಹವಾಮಾನ, ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ದರ, ಹರಾಜು ಬ್ರೇಕ್-ಈವನ್, ಟಾಕಿಂಗ್ ಪಟ್ಟಿ ಆಡಿಟ್, 3-ವಿಂಡೋ ಸ್ಪಾಯ್ಲೇಜ್ ಶೀಲ್ಡ್, ವಾಯ್ಸ್ ಖಾತಾ ಸಾಕ್ಷಿ, ಟೆಂಪೋ ಹಂಚಿಕೆ, ಗಲ್ಲಾ/ಖಾತಾ/ಡೈರಿ ಅಥವಾ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
  'kn-en':
    'Naanu BS VAANI krishi mattu mandi voice assistant. Live havamana, hattirada APMC rates, Auction Break-Even, Talking Patti Audit, 3-Window Spoilage Shield, Voice Khata Witness, Split-Load Tempo, Galla/Khata/Diary athava PM-KISAN bagge keli.',
  'te-IN':
    'నేను బిఎస్ వాణి వ్యవసాయ & మండీ వాయిస్ అసిస్టెంట్. లైవ్ వాతావరణం, సమీప ఏపీఎంసీ ధరలు, వేలం బ్రేక్-ఈవెన్, టాకింగ్ పట్టీ ఆడిట్, 3-విండో స్పాయిలేజ్ షీల్డ్, వాయిస్ ఖాతా సాక్షి, టెంపో షేర్, గల్లా/ఖాతా/డైరీ లేదా ప్రభుత్వ పథకాల గురించి అడగండి.',
  'ta-IN':
    'நான் பிஎஸ் வாணி விவசாயம் மற்றும் மண்டி குரல் உதவியாளர். வானிலை, அருகிலுள்ள சந்தை விலை, ஏல பிரேக்-ஈவன், மண்டி பட்டி தணிக்கை, 3-விண்டோ விலை அட்டவணை, குரல் கணக்கு சாட்சி, டெம்போ பகிர்வு, கல்லா/பாக்கி/நாட்குறிப்பு மற்றும் அரசுத் திட்டங்களில் உதவுவேன்.',
  'ml-IN':
    'ഞാൻ ബിഎസ് വാണി കൃഷി & മണ്ടി വോയ്സ് അസിസ്റ്റന്റാണ്. കാലാവസ്ഥ, സമീപ എപിഎംസി നിരക്കുകൾ, ലേല ബ്രേക്ക്-ഈവൻ, ടോക്കിംഗ് പട്ടി ഓഡിറ്റ്, 3-വിൻഡോ സ്പോയിലേജ് ഷീൽഡ്, വോയ്സ് ഖാത സാക്ഷ്യം, ടെമ്പോ ഷെയർ, ഗല്ല/ഖാത/ഡയറി എന്നിവ ചോദിക്കാം.',
  'hi-IN':
    'मैं बीएस वाणी कृषि और मंडी वॉइस सहायक हूँ। लाइव मौसम, नजदीकी एपीएमसी भाव, नीलामी ब्रेक-ईवन, टॉकिंग पट्टी ऑडिट, 3-विंडो रेट शील्ड, वॉइस खाता साक्षी, टेम्पो शेयर, गल्ला/खाता/डायरी या सरकारी योजनाओं के बारे में पूछें।',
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
  const crops = listSupportedCrops(lang);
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

function getPattiShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'ಪಟ್ಟಿ ಸ್ಲಿಪ್ ಶೇರ್';
    case 'kn-en': return 'Share Patti Slip';
    case 'te-IN': return 'పట్టీ స్లిప్ షేర్';
    case 'ta-IN': return 'பட்டி சீட்டு பகிர்';
    case 'ml-IN': return 'പട്ടി സ്ലിപ്പ് ഷെയർ';
    case 'hi-IN': return 'पट्टी पर्ची शेयर';
    default: return 'Share Patti Slip';
  }
}

function formatAuctionUsageHint(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಹರಾಜು ಬ್ರೇಕ್-ಈವನ್ ಪರಿಶೀಲಿಸಲು ಬಿಡ್ ದರ ಮತ್ತು ಪ್ರಮಾಣ ಹೇಳಿ. ಉದಾ: "auction 440 per crate 40 crates tomato".';
    case 'kn-en':
      return 'Auction break-even check maadakke bid rate mattu quantity heli. Example: "auction 440 per crate 40 crates tomato".';
    case 'te-IN':
      return 'వేలం బ్రేక్-ఈవెన్ కోసం బిడ్ ధర మరియు పరిమాణం చెప్పండి. ఉదా: "auction 440 per crate 40 crates tomato".';
    case 'ta-IN':
      return 'ஏல பிரேக்-ஈவன் கணக்கிற்கு விலை மற்றும் அளவைச் சொல்லுங்கள். எ.கா: "auction 440 per crate 40 crates tomato".';
    case 'ml-IN':
      return 'ലേല ബ്രേക്ക്-ഈവൻ പരിശോധിക്കാൻ നിരക്കും അളവും പറയുക. ഉദാ: "auction 440 per crate 40 crates tomato".';
    case 'hi-IN':
      return 'नीलामी ब्रेक-ईवन के लिए बोली भाव और मात्रा बोलें। उदाहरण: "auction 440 per crate 40 crates tomato"।';
    default:
      return 'Share the auction bid rate, quantity, and crop for an instant break-even verdict. Example: "auction 440 per crate 40 crates tomato".';
  }
}

function formatTempoUsageHint(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN':
      return 'ಟೆಂಪೋ ಹಂಚಿಕೆಗೆ ರೈತರ ಕ್ರೇಟ್ ಸಂಖ್ಯೆ ಮತ್ತು ಬಾಡಿಗೆ ಹೇಳಿ. ಉದಾ: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
    case 'kn-en':
      return 'Tempo split lekkakke crates mattu fare heli. Example: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
    case 'te-IN':
      return 'టెంపో షేర్ కోసం క్రేట్ల సంఖ్య మరియు బాడుగ చెప్పండి. ఉదా: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
    case 'ta-IN':
      return 'டெம்போ பகிர்வுக்கு கிரேட் எண்ணிக்கை மற்றும் வாடகையைச் சொல்லுங்கள். எ.கா: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
    case 'ml-IN':
      return 'ടെമ്പോ ഷെയറിനായി ക്രേറ്റ് എണ്ണവും വാടകയും പറയുക. ഉദാ: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
    case 'hi-IN':
      return 'टेम्पो शेयर के लिए क्रेट संख्या और भाड़ा बताएं। उदाहरण: "Akshay 12 crates, Ravi 18 crates, tempo 1500"।';
    default:
      return 'Tell me each farmer’s crates and the total tempo fare to split costs cleanly. Example: "Akshay 12 crates, Ravi 18 crates, tempo 1500".';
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
  const locLabel = localizePlaceLabel(weather.placeName, weather.district, weather.state, lang);
  switch (lang) {
    case 'kn-IN':
      return {
        title: weather.safeToSpray ? 'ಔಷಧಿ ಸಿಂಪಡಣೆ / ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ' : 'ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಮಳೆ ಪರಿಶೀಲಿಸಿ',
        detail: `${locLabel} • ಮಳೆ ${weather.rainProbNext6h}%, ಗಾಳಿ ${weather.windKmh} ಕಿ.ಮೀ/ಗಂ`,
        recommendedTime: weather.safeToSpray ? 'ಇಂದು ಸಂಜೆ 4:30 ಅಥವಾ ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30' : 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30',
      };
    case 'kn-en':
      return {
        title: weather.safeToSpray ? 'Spray / Sowing Reminder' : 'Spray munche male check maadi',
        detail: `${locLabel} • Rain ${weather.rainProbNext6h}%, Wind ${weather.windKmh} km/h`,
        recommendedTime: weather.safeToSpray ? 'Indu sanje 4:30 PM athava naale 6:30 AM' : 'Naale beligge 6:30 AM',
      };
    case 'te-IN':
      return {
        title: weather.safeToSpray ? 'పిచికారీ / విత్తన రిమైండర్' : 'పిచికారీ ముందు వర్షం తనిఖీ చేయండి',
        detail: `${locLabel} • వర్షం ${weather.rainProbNext6h}%, గాలి ${weather.windKmh} కి.మీ/గం`,
        recommendedTime: weather.safeToSpray ? 'ఈరోజు సా. 4:30 లేదా రేపు ఉ. 6:30' : 'రేపు ఉ. 6:30',
      };
    case 'ta-IN':
      return {
        title: weather.safeToSpray ? 'மருந்து தெளிப்பு / விதைப்பு நினைவூட்டல்' : 'தெளிப்புக்கு முன் மழையைச் சரிபார்க்கவும்',
        detail: `${locLabel} • மழை ${weather.rainProbNext6h}%, காற்று ${weather.windKmh} கி.மீ/மணி`,
        recommendedTime: weather.safeToSpray ? 'இன்று மாலை 4:30 அல்லது நாளை காலை 6:30' : 'நாளை காலை 6:30',
      };
    case 'ml-IN':
      return {
        title: weather.safeToSpray ? 'സ്പ്രേ / വിതയ്ക്കൽ ഓർമ്മപ്പെടുത്തൽ' : 'സ്പ്രേയ്ക്ക് മുമ്പ് മഴ പരിശോധിക്കുക',
        detail: `${locLabel} • മഴ ${weather.rainProbNext6h}%, കാറ്റ് ${weather.windKmh} കി.മീ/മണിക്കൂർ`,
        recommendedTime: weather.safeToSpray ? 'ഇന്ന് വൈകിട്ട് 4:30 അല്ലെങ്കിൽ നാളെ രാവിലെ 6:30' : 'നാളെ രാവിലെ 6:30',
      };
    case 'hi-IN':
      return {
        title: weather.safeToSpray ? 'छिड़काव / बुवाई रिमाइंडर' : 'छिड़काव से पहले बारिश जांचें',
        detail: `${locLabel} • बारिश ${weather.rainProbNext6h}%, हवा ${weather.windKmh} किमी/घंटा`,
        recommendedTime: weather.safeToSpray ? 'आज शाम 4:30 या कल सुबह 6:30' : 'कल सुबह 6:30',
      };
    default:
      return {
        title: weather.safeToSpray ? 'Spraying / Sowing Window Open' : 'Check Rain Before Spraying',
        detail: `${locLabel} • Rain ${weather.rainProbNext6h}%, Wind ${weather.windKmh} km/h`,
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

function mapGeminiResultToVaaniReply(
  result: GeminiBrainResult,
  lang: VaaniLang,
  skipSlotMutation: boolean
): VaaniReply {
  const today = todayDateString();
  const base: VaaniReply = {
    intent: 'guide',
    text: result.reply,
    spokenText: result.spokenReply || result.reply,
    sources: [],
    trustBadge: 'gemini_ai',
  };

  const p = result.payload || {};

  if (result.action === 'save_finance' && p.amount && p.amount > 0) {
    if (!skipSlotMutation) {
      setPendingSlot('finance_confirm', { amount: p.amount }, 2);
    }
    return {
      ...base,
      intent: 'quick_entry',
      suggestedFinanceEntry: {
        type: p.financeType === 'income' ? 'income' : 'expense',
        amount: p.amount,
        category: p.category || (p.financeType === 'income' ? 'Produce Sale' : 'Farm Expense'),
        date: today,
        notes: p.note || result.reply.slice(0, 120),
      },
      expectsFollowUp: true,
    };
  }

  if (result.action === 'save_khata' && p.amount && p.amount > 0 && p.partyName) {
    const khataReply = buildKhataWitnessReply(
      {
        customerName: p.partyName,
        amount: p.amount,
        itemNote: p.note || p.category || 'Produce credit',
        date: today,
        witnessSlipText: '',
      },
      lang
    );
    if (!skipSlotMutation) {
      setPendingSlot('khata_confirm', { amount: p.amount }, 2);
    }
    return {
      ...base,
      intent: 'khata_witness',
      suggestedKhataEntry: khataReply.suggestedKhataEntry,
      shareText: khataReply.shareText,
      shareLabel: khataReply.shareLabel,
      expectsFollowUp: true,
    };
  }

  if (
    result.action === 'save_crate' &&
    p.partyName &&
    ((p.qtyOut && p.qtyOut > 0) || (p.qtyReturned && p.qtyReturned > 0))
  ) {
    const containerType = p.containerType || 'crate';
    const qtyOut = p.qtyOut ?? 0;
    const qtyReturned = p.qtyReturned ?? 0;
    const netPending = Math.max(0, qtyOut - qtyReturned);
    const depositPerUnit = defaultDepositForContainer(containerType);
    const depositAtRisk = Math.round(netPending * depositPerUnit * 100) / 100;
    const reminderSlipText = buildCrateReminderSlip({
      partyName: p.partyName,
      containerType,
      pendingCount: netPending > 0 ? netPending : qtyOut,
      depositAtRisk: netPending > 0 ? depositAtRisk : Math.round(qtyOut * depositPerUnit),
      cropNote: p.note || '',
      lang,
    });
    if (!skipSlotMutation) {
      setPendingSlot('finance_confirm', { amount: depositAtRisk }, 2);
    }
    return {
      ...base,
      intent: 'crate_custody',
      suggestedCrateEntry: {
        partyName: p.partyName,
        containerType,
        cropNote: p.note || '',
        qtyOut,
        qtyReturned,
        netPendingDelta: qtyOut - qtyReturned,
        depositPerUnit,
        depositAtRisk,
        reminderSlipText,
      },
      shareText: netPending > 0 ? reminderSlipText : undefined,
      expectsFollowUp: true,
    };
  }

  if (result.action === 'save_farm_log' && (p.activityText || p.note)) {
    const activityText = p.activityText || p.note || '';
    const parsedDraft = buildMuddyHandsDraftReply(activityText, lang);
    if (!skipSlotMutation) {
      setPendingSlot('finance_confirm', {}, 2);
    }
    const bundle = parsedDraft?.suggestedFarmLog ?? {
      rawTranscript: activityText,
      actions: [
        {
          id: `ai-diary-${Date.now()}`,
          kind: 'diary' as const,
          rawClause: activityText,
          title: activityText.slice(0, 64),
          category: p.category || 'General',
          note: activityText,
        },
      ],
      summaryLines: [activityText],
      diaryCount: 1,
      financeCount: 0,
      totalFinanceAmount: 0,
    };
    return {
      ...base,
      intent: 'farm_log',
      suggestedFarmLog: bundle,
      expectsFollowUp: true,
    };
  }

  if (result.action === 'set_reminder' && p.reminderTitle) {
    return {
      ...base,
      intent: 'reminder',
      suggestedReminder: {
        title: p.reminderTitle,
        detail: p.reminderDetail || p.note || result.reply.slice(0, 120),
        recommendedTime:
          lang === 'kn-IN'
            ? 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30'
            : lang === 'te-IN'
              ? 'రేపు ఉదయం 6:30'
              : lang === 'ta-IN'
                ? 'நாளை காலை 6:30'
                : lang === 'ml-IN'
                  ? 'നാളെ രാവിലെ 6:30'
                  : lang === 'hi-IN'
                    ? 'कल सुबह 6:30'
                    : 'Tomorrow 6:30 AM',
      },
      expectsFollowUp: true,
    };
  }

  return base;
}

export async function processVaaniQuery(
  rawInputQuery: string,
  fallbackLang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null
): Promise<VaaniReply> {
  // 1. Explicit voice/text language switch ("speak in kannada", "hindi mein bolo", etc.)
  const explicitSwitch = detectExplicitLanguageSwitch(rawInputQuery);
  if (explicitSwitch) {
    clearPendingSlot();
    const confirmText = buildLanguageSwitchConfirmation(explicitSwitch);
    return {
      intent: 'out_of_scope',
      text: confirmText,
      spokenText: confirmText,
      replyLang: explicitSwitch,
      sources: [],
      trustBadge: 'ready',
    };
  }

  // 2. Auto-detect spoken/typed language so BS Vaani ALWAYS replies & speaks in that exact language
  const lang = detectUserLanguage(rawInputQuery, fallbackLang);
  const reply = await processVaaniQueryInLanguage(
    rawInputQuery,
    lang,
    ledgerContext,
    userLocation
  );
  return { ...reply, replyLang: lang };
}

/**
 * Process a query strictly in `forcedLang` without auto-detecting a different language.
 * Used when tapping localized UI chips/Saved Records boxes OR when silently re-localizing
 * existing displayed chat bubbles after the user switches language mid-session.
 */
export async function processVaaniQueryInExactLanguage(
  rawInputQuery: string,
  forcedLang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null,
  options?: { skipSlotMutation?: boolean }
): Promise<VaaniReply> {
  const reply = await processVaaniQueryInLanguage(
    rawInputQuery,
    forcedLang,
    ledgerContext,
    userLocation,
    options?.skipSlotMutation ?? false
  );
  return { ...reply, replyLang: forcedLang };
}

async function processVaaniQueryInLanguage(
  rawInputQuery: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext,
  userLocation?: VaaniLocation | null,
  skipSlotMutation = false
): Promise<VaaniReply> {
  // --- Step 0: Multi-Turn Conversation Slot Resolution ---
  const initialNormalized = normalizeSpeechQuery(rawInputQuery);
  const slotResolution = skipSlotMutation
    ? { handled: false as const, cancelled: false as const, rewrittenQuery: undefined }
    : tryResolvePendingSlot(rawInputQuery, initialNormalized);
  if (slotResolution.handled && slotResolution.cancelled) {
    const text = buildCancelConfirmation(lang);
    return {
      intent: 'out_of_scope',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'ready',
    };
  }

  const query = slotResolution.rewrittenQuery ?? rawInputQuery;
  const normalized = normalizeSpeechQuery(query);
  let intent = detectIntent(query);
  const askedPincode = extractIndianPincode(query);
  const askedPlace = extractPlaceFromQuery(query);
  const resolvedBaseLocation = userLocation ?? (await getUserLocation());
  const resolveQueryLocation = async (): Promise<VaaniLocation> => {
    if (askedPincode) {
      const pinLoc = await resolveIndianPincodeLocation(askedPincode);
      if (pinLoc) return pinLoc;
    }
    if (askedPlace) {
      const geo = await geocodePlaceName(askedPlace);
      if (geo) return geo;
    }
    return resolvedBaseLocation;
  };

  // --- Proactive Incomplete-Slot Check (e.g., "save 800 rupees" without expense/sale) ---
  if (!skipSlotMutation && (intent === 'out_of_scope' || intent === 'ambiguous')) {
    const incomplete = detectIncompleteSlotPrompt(query, normalized, lang);
    if (incomplete) {
      return {
        intent: 'quick_entry',
        text: incomplete.prompt,
        spokenText: incomplete.prompt,
        sources: [],
        trustBadge: 'local_ledger',
        expectsFollowUp: true,
      };
    }
  }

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

  // 0. Live Border-Mandi Negotiation Bridge
  if (intent === 'negotiation_bridge') {
    const requestedBuyerLang = detectRequestedBridgeLanguage(query);
    const buyerBadge = requestedBuyerLang ? getVaaniLangNativeBadge(requestedBuyerLang) : null;
    const bridgeMsg: Record<VaaniLang, string> = {
      'en-IN': buyerBadge
        ? `Opening the 2-way Border-Mandi Trade Bridge (${buyerBadge}). Tap Seller Speak or Buyer Speak to negotiate live.`
        : 'Opening the 2-way Border-Mandi Trade Bridge. Tap Seller Speak or Buyer Speak to negotiate live.',
      'kn-IN': buyerBadge
        ? `ಗಡಿ-ಮಂಡಿ ವ್ಯಾಪಾರ ಸೇತುವೆ (${buyerBadge}) ತೆರೆಯಲಾಗುತ್ತಿದೆ. ನೇರ ಮಾತುಕತೆಗೆ ಮಾರಾಟಗಾರ ಅಥವಾ ಖರೀದಿದಾರ ಮೈಕ್ ಒತ್ತಿ.`
        : 'ಗಡಿ-ಮಂಡಿ ವ್ಯಾಪಾರ ಸೇತುವೆ ತೆರೆಯಲಾಗುತ್ತಿದೆ. ನೇರ ಮಾತುಕತೆಗೆ ಮಾರಾಟಗಾರ ಅಥವಾ ಖರೀದಿದಾರ ಮೈಕ್ ಒತ್ತಿ.',
      'kn-en': buyerBadge
        ? `Border-Mandi Trade Bridge (${buyerBadge}) open maadta iddini. Seller athava Buyer mic otti maatanadi.`
        : 'Border-Mandi Trade Bridge open maadta iddini. Seller athava Buyer mic otti maatanadi.',
      'te-IN': buyerBadge
        ? `సరిహద్దు మండీ ట్రేడ్ బ్రిడ్జ్ (${buyerBadge}) తెరుస్తున్నాము. లైవ్ చర్చ కోసం అమ్మకందారు లేదా కొనుగోలుదారు మైక్ నొక్కండి.`
        : 'సరిహద్దు మండీ ట్రేడ్ బ్రిడ్జ్ తెరుస్తున్నాము. లైవ్ చర్చ కోసం అమ్మకందారు లేదా కొనుగోలుదారు మైక్ నొక్కండి.',
      'ta-IN': buyerBadge
        ? `எல்லை-மண்டி வர்த்தக பாலம் (${buyerBadge}) திறக்கப்படுகிறது. நேரடி பேச்சுவார்த்தைக்கு விற்பனையாளர் அல்லது வாங்குபவர் மைக்கை அழுத்தவும்.`
        : 'எல்லை-மண்டி வர்த்தக பாலம் திறக்கப்படுகிறது. நேரடி பேச்சுவார்த்தைக்கு விற்பனையாளர் அல்லது வாங்குபவர் மைக்கை அழுத்தவும்.',
      'ml-IN': buyerBadge
        ? `അതിർത്തി മണ്ടി ട്രേഡ് ബ്രിഡ്ജ് (${buyerBadge}) തുറക്കുന്നു. തത്സമയ ചർച്ചയ്ക്കായി വിൽപ്പനക്കാരൻ അല്ലെങ്കിൽ വാങ്ങുന്നയാൾ മൈക്ക് അമർത്തുക.`
        : 'അതിർത്തി മണ്ടി ട്രേഡ് ബ്രിഡ്ജ് തുറക്കുന്നു. തത്സമയ ചർച്ചയ്ക്കായി വിൽപ്പനക്കാരൻ അല്ലെങ്കിൽ വാങ്ങുന്നയാൾ മൈക്ക് അമർത്തുക.',
      'hi-IN': buyerBadge
        ? `बॉर्डर-मंडी ट्रेड ब्रिज (${buyerBadge}) खोल रही हूँ। लाइव बातचीत के लिए विक्रेता या खरीदार का माइक दबाएं।`
        : 'बॉर्डर-मंडी ट्रेड ब्रिज खोल रही हूँ। लाइव बातचीत के लिए विक्रेता या खरीदार का माइक दबाएं।',
    };
    const text = bridgeMsg[lang] || bridgeMsg['en-IN'];
    return {
      intent: 'negotiation_bridge',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'ready',
      openNegotiationBridge: skipSlotMutation ? undefined : { buyerLang: requestedBuyerLang },
    };
  }

  // 0b. Voice-Locked Safe-Harvest PHI Check & Talking QR Passport
  if (intent === 'safe_harvest') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'safe_harvest';
    return buildSafeHarvestCheckReply(query, normalized, lang, ledgerContext);
  }

  // 0c. Ghost Crate & Bardana Custody Tracker
  if (intent === 'crate_custody') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'crate_custody';
    const crateReply = await buildCrateCustodyReply(query, normalized, lang, ledgerContext);
    if (!skipSlotMutation && crateReply.suggestedCrateEntry) {
      setPendingSlot('finance_confirm', { amount: crateReply.suggestedCrateEntry.depositAtRisk }, 2);
    }
    return crateReply;
  }

  // 0d. Phase 2: Village Glut Radar (Harvest Intent / Village WhatsApp Code / Glut Risk)
  if (intent === 'glut_radar') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'glut_radar';
    const glutReply = await buildGlutRadarReply(
      query,
      normalized,
      lang,
      ledgerContext,
      resolvedBaseLocation
    );
    if (
      !skipSlotMutation &&
      glutReply.suggestedGlutCard &&
      (glutReply.suggestedGlutCard.mode === 'log_intent' ||
        glutReply.suggestedGlutCard.mode === 'import_code')
    ) {
      setPendingSlot('finance_confirm', {}, 2);
    }
    return glutReply;
  }

  // 0e. Phase 2: Sort vs. Mixed Grade-Split & Heat-Shrinkage Profit Simulator
  if (intent === 'grade_split') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'grade_split';
    return runGradeSplitSimulator(query, normalized, lang, resolvedBaseLocation);
  }

  // 0f. Phase 2: Voice-Built Bank & KCC 6-Month Credit Passport
  if (intent === 'credit_passport') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'credit_passport';
    return buildCreditPassportReply(lang, ledgerContext, resolvedBaseLocation);
  }

  // 0g-pre1. Emergency Nearby Vet & 1962 Helpline (Overpass API + Offline 1962 Fallback)
  if (intent === 'vet_finder') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'vet_finder';
    const targetLoc = await resolveQueryLocation();
    const vetResult = await findNearbyVets(targetLoc.latitude, targetLoc.longitude);
    const formatted = formatVetFinderReply(vetResult, targetLoc, lang);
    const vetUi = getVetFinderUiStrings(lang);
    const locLabel = localizePlaceLabel(
      targetLoc.placeName,
      targetLoc.district,
      targetLoc.state,
      lang
    );
    return {
      intent: 'vet_finder',
      text: formatted.text,
      spokenText: formatted.spokenText,
      sources: [
        { name: vetUi.source1962Name, url: 'tel:1962' },
        ...(vetResult.places.length > 0
          ? [{ name: vetUi.sourceOsmName, url: 'https://www.openstreetmap.org' }]
          : []),
      ],
      trustBadge: vetResult.isOfflineFallback
        ? 'offline_cache'
        : vetResult.isCached
          ? 'offline_cache'
          : 'live_api',
      suggestedVetCard: {
        locationLabel: locLabel,
        places: vetResult.places,
        helplineNumber: vetResult.helplineNumber,
        helplineTelUrl: vetResult.helplineTelUrl,
        mapsSearchUrl: vetResult.mapsSearchUrl,
        whatsappBriefText: formatted.whatsappBriefText,
        isOfflineFallback: vetResult.isOfflineFallback,
        isCached: vetResult.isCached,
      },
      shareText: formatted.whatsappBriefText,
      shareLabel: vetUi.shareWhatsAppBtn,
    };
  }

  // 0g-pre2. Zero-Sensor Smart Irrigation, Soil Moisture & 7-Day Dairy THI Forecast
  if (intent === 'irrigation') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'irrigation';
    const targetLoc = await resolveQueryLocation();
    const soilData = await fetchAgriSoilAndIrrigation(targetLoc.latitude, targetLoc.longitude);
    const irrUi = getIrrigationUiStrings(lang);
    const isThiMode = hasThiForecastSignal(normalized, query);
    const formatted = isThiMode
      ? formatThi7DayReply(soilData, targetLoc, lang)
      : formatIrrigationReply(soilData, targetLoc, lang);
    return {
      intent: 'irrigation',
      text: formatted.text,
      spokenText: formatted.spokenText,
      sources: [{ name: irrUi.sourceSoilOpenMeteo, url: 'https://open-meteo.com' }],
      trustBadge: soilData.isOfflineCache ? 'offline_cache' : 'live_api',
      suggestedIrrigationCard: formatted.card,
    };
  }

  // 0g-pre1. Farm Diary Pro (Break-Even, Tank-Mix Guard, Spray Window, Coolie/Tractor Muster, Borewell Pump)
  if (intent === 'farm_diary_pro') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'farm_diary_pro';
    return handleFarmDiaryProVaaniQuery(
      query,
      lang,
      ledgerContext,
      resolvedBaseLocation,
      Boolean(skipSlotMutation)
    );
  }

  // 0g-pre2a. Smart Role Alarms & Voice Reminders (confirm-first)
  if (intent === 'smart_alarm') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'smart_alarm';
    const alarmReply = await handleSmartAlarmVaaniQuery(
      query,
      lang,
      ledgerContext?.activeRole ?? 'farmer',
      ledgerContext
    );
    if (!skipSlotMutation && alarmReply.suggestedSmartAlarm) {
      setPendingSlot('finance_confirm', {}, 2);
    }
    if (skipSlotMutation && alarmReply.openSmartAlarms) {
      return { ...alarmReply, openSmartAlarms: undefined };
    }
    return alarmReply;
  }

  // 0g-pre2a2. Unified Live Daily Activity Pulse & Spoken Briefing (live SQLite figures)
  if (intent === 'daily_pulse') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'daily_pulse';
    const snapshot = await collectDailyActivitySnapshot(
      ledgerContext?.db ?? null,
      ledgerContext?.ownerId ?? null,
      ledgerContext?.workspaceId ?? 'default',
      ledgerContext?.activeRole ?? 'farmer',
      lang
    );
    const ans = answerSpecificActivityQuery(query, snapshot, lang);
    return {
      intent: 'daily_pulse',
      text: ans.text,
      spokenText: ans.spokenText,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  // 0g-pre2b. Wholesaler Supplier Book, Voice POs & 4-Role Order Relay
  if (intent === 'wholesale_orders') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'wholesale_orders';
    const orderReply = await handleWholesaleOrdersVaaniQuery(
      query,
      normalized,
      lang,
      ledgerContext
    );
    if (skipSlotMutation && orderReply.openWholesaleHubTab) {
      return {
        ...orderReply,
        openWholesaleHubTab: undefined,
      };
    }
    return orderReply;
  }

  // 0g-pre3. Customer Hub (Fair-Price Radar, Pure-Plate FSSAI DART, Smart-Basket, Kitchen Guard, Neighbour Bulk-Split)
  if (intent === 'customer_hub') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'customer_hub';
    const targetLoc = await resolveQueryLocation();
    const customerReply = await handleCustomerHubVaaniQuery(
      query,
      normalized,
      lang,
      ledgerContext,
      targetLoc
    );
    if (skipSlotMutation && customerReply.openCustomerHubTab) {
      return {
        ...customerReply,
        openCustomerHubTab: undefined,
      };
    }
    return customerReply;
  }

  // 0g. Dairy Shield (Milk Pour Passbook, FAT/SNF Slip-Doctor, AMCS Check, Cow Radar & Cow-Care Suite)
  if (intent === 'dairy_shield') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'dairy_shield';
    const dairyReply = await handleDairyShieldQuery(
      query,
      normalized,
      lang,
      ledgerContext,
      resolvedBaseLocation
    );
    if (
      !skipSlotMutation &&
      (dairyReply.suggestedMilkPour ||
        dairyReply.suggestedCowAlert ||
        dairyReply.suggestedCowWeight)
    ) {
      setPendingSlot('finance_confirm', {}, 2);
    }
    if (skipSlotMutation && dairyReply.openDairyShield) {
      return {
        ...dairyReply,
        openDairyShield: undefined,
        openDairyShieldTab: undefined,
      };
    }
    return dairyReply;
  }

  // 1. Voice Khata Witness (Zero-Dispute Counter Credit)
  if (intent === 'khata_witness') {
    const upiSettings = await getUpiSettings();
    const parsedKhata = parseKhataWitnessQuery(query, lang, upiSettings);
    if (parsedKhata) {
      if (!skipSlotMutation) {
        sessionMemory.lastIntent = 'khata_witness';
        setPendingSlot('khata_confirm', { amount: parsedKhata.amount }, 2);
      }
      return buildKhataWitnessReply(parsedKhata, lang, upiSettings);
    }
  }

  // 2. Village Split-Load Tempo Pool Calculator
  if (intent === 'tempo_pool') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'tempo_pool';
    const parsedTempo = parseTempoPoolQuery(query);
    if (parsedTempo) {
      if (parsedTempo.totalFare === null) {
        const prompt = buildClarifyingPrompt('tempo_fare', { tempoMembersRaw: query }, lang);
        if (!skipSlotMutation) setPendingSlot('tempo_fare', { tempoMembersRaw: query }, 2);
        return {
          intent: 'tempo_pool',
          text: prompt,
          spokenText: prompt,
          sources: [],
          trustBadge: 'calculator',
          expectsFollowUp: true,
        };
      }
      if (!skipSlotMutation) clearPendingSlot();
      return runTempoPoolCalculator(parsedTempo, lang, resolvedBaseLocation);
    }
    const hint = formatTempoUsageHint(lang);
    return {
      intent: 'tempo_pool',
      text: hint,
      spokenText: hint,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // 3. Dynamic 3-Window Spoilage Pricing Shield
  if (intent === 'spoilage_shield') {
    if (!skipSlotMutation) {
      sessionMemory.lastIntent = 'spoilage_shield';
      clearPendingSlot();
    }
    return runSpoilageShield(query, lang, resolvedBaseLocation);
  }

  // 4. Live "Auction Ear" Break-Even Co-Pilot
  if (intent === 'auction_copilot') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'auction_copilot';
    const parsedAuction = parseAuctionQuery(query, normalized);
    if (parsedAuction) {
      if (parsedAuction.quantity === null) {
        const fields = {
          bidRate: parsedAuction.bidRate,
          unit: parsedAuction.unit,
          cropName: parsedAuction.cropLabel,
        };
        const prompt = buildClarifyingPrompt('auction_qty', fields, lang);
        if (!skipSlotMutation) setPendingSlot('auction_qty', fields, 2);
        return {
          intent: 'auction_copilot',
          text: prompt,
          spokenText: prompt,
          sources: [],
          trustBadge: 'calculator',
          expectsFollowUp: true,
        };
      }
      if (!skipSlotMutation) clearPendingSlot();
      if (!skipSlotMutation && parsedAuction.cropRecord) {
        sessionMemory.lastCrop = parsedAuction.cropRecord.crop;
      }
      return runAuctionCopilot(parsedAuction, lang, ledgerContext, resolvedBaseLocation);
    }
    const hint = formatAuctionUsageHint(lang);
    return {
      intent: 'auction_copilot',
      text: hint,
      spokenText: hint,
      sources: [],
      trustBadge: 'calculator',
    };
  }

  // 5. Voice Daily Rate Board
  if (intent === 'rate_board') {
    sessionMemory.lastIntent = 'rate_board';
    const parsedItems = parseRateBoardItems(query);
    if (parsedItems.length > 0) {
      const locLabel = localizePlaceLabel(
        resolvedBaseLocation.placeName,
        resolvedBaseLocation.district,
        resolvedBaseLocation.state,
        lang
      );
      const text = formatDailyRateBoard(parsedItems, lang, locLabel);
      return {
        intent: 'rate_board',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'calculator',
        shareText: text,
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

  // 6. Deterministic Talking Patti Fair-Deduction Auditor
  if (intent === 'patti_calc') {
    if (!skipSlotMutation) sessionMemory.lastIntent = 'patti_calc';
    const parsed = parsePattiExpression(normalized, query);
    if (parsed) {
      if (!skipSlotMutation) clearPendingSlot();
      const calc = calculateMandiPatti(parsed);
      const audit = auditPattiDeductions(calc, lang);
      const text = formatPattiReply(calc, lang, audit);
      return {
        intent: 'patti_calc',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'calculator',
        auditStatus: audit.status,
        pattiAudit: audit,
        shareText: formatPattiShareSlip(calc, lang, audit),
        shareLabel: getPattiShareLabel(lang),
      };
    }
    // Check for partial Patti (e.g. "mandi patti 20 crates" without rate) -> ask clarifying question!
    const partial = parsePartialPattiForSlot(normalized, query);
    if (partial) {
      const prompt = buildClarifyingPrompt('patti_rate', partial, lang);
      if (!skipSlotMutation) setPendingSlot('patti_rate', partial, 2);
      return {
        intent: 'patti_calc',
        text: prompt,
        spokenText: prompt,
        sources: [],
        trustBadge: 'calculator',
        expectsFollowUp: true,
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

  // 6b. Unified Muddy-Hands Multi-Activity Farm Diary & Finance Log
  if (intent === 'farm_log') {
    const farmDraft = buildMuddyHandsDraftReply(query, lang);
    if (farmDraft) {
      if (!skipSlotMutation) {
        sessionMemory.lastIntent = 'farm_log';
        setPendingSlot('finance_confirm', {}, 2);
      }
      return farmDraft;
    }
  }

  // 7. Voice-to-Finance Quick Draft
  if (intent === 'quick_entry') {
    const draft = parseQuickFinanceEntry(query, normalized);
    if (draft) {
      if (!skipSlotMutation) {
        sessionMemory.lastIntent = 'quick_entry';
        setPendingSlot('finance_confirm', { amount: draft.amount }, 2);
      }
      const text = formatQuickEntryDraftReply(draft, lang);
      return {
        intent: 'quick_entry',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
        suggestedFinanceEntry: draft,
        expectsFollowUp: true,
      };
    }
  }

  // 8. Local SQLite Ledger
  if (intent === 'ledger') {
    const ledgerType = detectLedgerQueryType(normalized, query);
    if (ledgerType) {
      sessionMemory.lastIntent = 'ledger';
      return queryLocalLedger(ledgerType, normalized, lang, ledgerContext);
    }
  }

  // 9. Weather & Spraying/Sowing Reminder (place-aware + 6-digit PIN + GPS reverse-geocoded)
  if (intent === 'weather' || intent === 'reminder') {
    try {
      const pinLoc = askedPincode ? await resolveIndianPincodeLocation(askedPincode) : null;
      const placeToUse = pinLoc ? null : askedPlace ?? (intent === 'reminder' ? sessionMemory.lastPlace : null);
      const weather =
        (intent === 'reminder' || skipSlotMutation) && !askedPlace && !pinLoc && sessionMemory.lastWeather
          ? sessionMemory.lastWeather
          : await fetchLiveWeather({
              placeQuery: placeToUse,
              userLocation: pinLoc ?? resolvedBaseLocation,
            });
      if (!skipSlotMutation) {
        sessionMemory.lastIntent = intent;
        sessionMemory.lastWeather = weather;
        if (pinLoc) {
          sessionMemory.lastPlace = pinLoc.placeName;
        } else if (askedPlace) {
          sessionMemory.lastPlace = askedPlace;
        }
      }
      const text = formatWeatherReply(weather, lang);
      const u = getLocalizedUnits(lang);
      return {
        intent,
        text,
        spokenText: text,
        sources: [{ name: u.sourceOpenMeteo, url: 'https://open-meteo.com' }],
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

  // 10. General Nearby Markets / Compare 3 Nearby Markets (Live Agmarknet + Road-Routed Offline Fallback)
  if (intent === 'nearby_markets') {
    const targetLoc = await resolveQueryLocation();
    sessionMemory.lastIntent = 'nearby_markets';
    if (askedPlace || askedPincode) sessionMemory.lastPlace = targetLoc.placeName;

    const u = getLocalizedUnits(lang);
    if (/compare/i.test(lowerRaw) && sessionMemory.lastCrop) {
      const liveCompare = await fetchLiveAgmarknetPrices(targetLoc, sessionMemory.lastCrop);
      if (liveCompare.isLive && liveCompare.records.length > 0) {
        const text = formatLiveAgmarknetReply(liveCompare.records, lang, targetLoc);
        return {
          intent: 'mandi',
          text,
          spokenText: text,
          sources: [{ name: u.sourceAgmarknetLive, url: 'https://data.gov.in' }],
          trustBadge: 'agmarknet_live',
        };
      }
      const remembered = lookupMandiPrice(sessionMemory.lastCrop);
      if (remembered) {
        const text = await formatMandiReplyWithRoadRouting(remembered, lang, targetLoc);
        return {
          intent: 'mandi',
          text,
          spokenText: text,
          sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
          trustBadge: 'mandi_reference',
        };
      }
    }

    const liveOverview = await fetchLiveAgmarknetPrices(targetLoc);
    if (liveOverview.isLive && liveOverview.records.length > 0) {
      const text = formatLiveNearbyMarketsOverview(liveOverview.records, lang, targetLoc);
      return {
        intent: 'nearby_markets',
        text,
        spokenText: text,
        sources: [{ name: u.sourceAgmarknetLive, url: 'https://data.gov.in' }],
        trustBadge: 'agmarknet_live',
      };
    }

    const text = await formatNearbyMarketsOverviewWithRoadRouting(lang, targetLoc);
    return {
      intent: 'nearby_markets',
      text,
      spokenText: text,
      sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
      trustBadge: 'mandi_reference',
    };
  }

  // 11. Crop-Specific Nationwide Live Agmarknet + Road-Routed Nearby APMC Fallback
  if (intent === 'mandi') {
    const u = getLocalizedUnits(lang);
    const targetLoc = await resolveQueryLocation();
    const matches = lookupMandiPrices(`${normalized} ${query}`);
    const cropQueryForLive = matches[0]?.crop ?? `${normalized} ${query}`;
    const liveResult = await fetchLiveAgmarknetPrices(targetLoc, cropQueryForLive);
    if (liveResult.isLive && liveResult.records.length > 0) {
      sessionMemory.lastIntent = 'mandi';
      sessionMemory.lastCrop = liveResult.records[0].crop;
      if (askedPlace || askedPincode) sessionMemory.lastPlace = targetLoc.placeName;
      const text = formatLiveAgmarknetReply(liveResult.records, lang, targetLoc);
      return {
        intent: 'mandi',
        text,
        spokenText: text,
        sources: [{ name: u.sourceAgmarknetLive, url: 'https://data.gov.in' }],
        trustBadge: 'agmarknet_live',
      };
    }

    if (matches.length > 0) {
      sessionMemory.lastIntent = 'mandi';
      sessionMemory.lastCrop = matches[0].crop;
      if (askedPlace || askedPincode) sessionMemory.lastPlace = targetLoc.placeName;
      const text = await formatMultipleMandiRepliesWithRoadRouting(matches, lang, targetLoc);
      return {
        intent: 'mandi',
        text,
        spokenText: text,
        sources: [{ name: u.sourceNearbyApmc, url: 'https://agmarknet.gov.in' }],
        trustBadge: 'mandi_reference',
      };
    }
    const text = formatMandiPrompt(lang);
    return {
      intent: 'mandi',
      text,
      spokenText: text,
      sources: [{ name: u.sourceAgmarknet, url: 'https://agmarknet.gov.in' }],
      trustBadge: 'guardrail',
      isFallback: true,
    };
  }

  // 12. Schemes & Farming Guides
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

  // 13. Ambiguous bare crop query -> clarify instead of guessing
  if (intent === 'ambiguous') {
    const cropRecord = lookupMandiPrice(normalized) ?? lookupMandiPrice(query);
    if (cropRecord) {
      sessionMemory.lastCrop = cropRecord.crop;
      sessionMemory.lastIntent = 'ambiguous';
      return buildDisambiguationReply(cropRecord.id, getLocalizedCropName(cropRecord, lang), lang);
    }
  }

  // Secondary check across all docs before calling scoped Gemini AI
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

  // 14. Scoped Gemini AI Brain for open-ended agriculture/market questions & complex natural-language saves
  await getUpiSettings();
  const geminiResult = await askScopedGemini({
    query,
    lang,
    userLocation: resolvedBaseLocation,
    lastCrop: sessionMemory.lastCrop,
  });
  if (geminiResult) {
    return mapGeminiResultToVaaniReply(geminiResult, lang, skipSlotMutation);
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
