import { detectIntent } from './intentRouter';
import {
  detectLedgerQueryType,
  queryLocalLedger,
  VaaniLedgerContext,
} from './localLedgerService';
import {
  formatMultipleMandiReplies,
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
import { normalizeSpeechQuery } from './speechNormalizer';
import { SuggestedReminder, VaaniLang, VaaniReply } from './types';
import { fetchLiveWeather, formatWeatherReply, WeatherSummary } from './weatherService';

const OUT_OF_SCOPE: Record<VaaniLang, string> = {
  'en-IN':
    'I am BS Vaani, your farm & mandi voice assistant. I can help with live weather, spraying/sowing reminders, APMC mandi prices, Mandi Patti calculations, your Galla/Khata/Rate Book/Diary ledger, government schemes (PM-KISAN, PMFBY, KCC, Krishi Bhagya), and crop care guides.',
  'kn-IN':
    'ನಾನು BS Vaani ಕೃಷಿ ಮತ್ತು ಮಂಡಿ ಧ್ವನಿ ಸಹಾಯಕ. ಹವಾಮಾನ, ಸಿಂಪಡಣೆ ಜ್ಞಾಪನೆ, ಮಂಡಿ ದರ, ಮಂಡಿ ಪಟ್ಟಿ ಲೆಕ್ಕ, ನಿಮ್ಮ ಗಲ್ಲಾ/ಖಾತಾ/ದರ ಪುಸ್ತಕ/ಡೈರಿ, ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು (PM-KISAN, PMFBY, KCC, ಕೃಷಿ ಭಾಗ್ಯ) ಮತ್ತು ಬೆಳೆ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.',
  'hi-IN':
    'मैं BS Vaani कृषि और मंडी वॉइस सहायक हूँ। मैं लाइव मौसम, छिड़काव रिमाइंडर, मंडी भाव, मंडी पट्टी हिसाब, आपके गल्ला/खाता/रेट बुक/डायरी, सरकारी योजनाओं (PM-KISAN, PMFBY, KCC) और फसल मार्गदर्शन में मदद कर सकता हूँ।',
  'ta-IN':
    'நான் BS Vaani விவசாயம் மற்றும் மண்டி குரல் உதவியாளர். வானிலை, தெளிப்பு நினைவூட்டல், சந்தை விலை, மண்டி பட்டி கணக்கு, உங்கள் கல்லா/கணக்கு/விலை புத்தகம்/நாட்குறிப்பு மற்றும் அரசுத் திட்டங்களில் உதவ முடியும்.',
};

const WEATHER_ERROR_FALLBACK: Record<VaaniLang, string> = {
  'en-IN':
    'Unable to reach live weather right now and no cached weather reading is available yet. Please check your internet connection and tap Weather again.',
  'kn-IN':
    'ಈಗ ಲೈವ್ ಹವಾಮಾನ ಲಭ್ಯವಿಲ್ಲ ಮತ್ತು ಆಫ್‌ಲೈನ್ ಸಂಗ್ರಹವೂ ಇಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  'hi-IN':
    'अभी लाइव मौसम उपलब्ध नहीं है और कोई ऑफ़लाइन कैश भी नहीं है। कृपया इंटरनेट जांचें और फिर प्रयास करें।',
  'ta-IN':
    'தற்போது நேரடி வானிலை கிடைக்கவில்லை, ஆஃப்லைன் தரவும் இல்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
};

function formatMandiPrompt(lang: VaaniLang): string {
  const crops = listSupportedCrops();
  if (lang === 'kn-IN') {
    return `ಮಾರುಕಟ್ಟೆ ದರಕ್ಕಾಗಿ ದಯವಿಟ್ಟು ಬೆಳೆಯ ಹೆಸರನ್ನು ಹೇಳಿ. ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು: ${crops}.`;
  }
  if (lang === 'hi-IN') {
    return `मंडी भाव के लिए कृपया फसल का नाम बताएं। उपलब्ध फसलें: ${crops}।`;
  }
  if (lang === 'ta-IN') {
    return `சந்தை விலைக்கு தயவுசெய்து பயிர் பெயரைக் குறிப்பிடவும். கிடைக்கும் பயிர்கள்: ${crops}.`;
  }
  return `Please mention a crop name for mandi prices. Available crops: ${crops}.`;
}

function buildDisambiguationReply(cropId: string, cropName: string, lang: VaaniLang): VaaniReply {
  const isTomato = cropId === 'tomato-kolar';
  if (lang === 'kn-IN') {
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
  if (lang === 'hi-IN') {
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
  if (lang === 'ta-IN') {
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

function buildWeatherReminder(weather: WeatherSummary, lang: VaaniLang): SuggestedReminder {
  if (lang === 'kn-IN') {
    return {
      title: weather.safeToSpray ? 'ಔಷಧಿ ಸಿಂಪಡಣೆ / ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ' : 'ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಮಳೆ ಪರಿಶೀಲಿಸಿ',
      detail: `${weather.locationLabel} • ಮಳೆ ${weather.rainProbNext6h}%, ಗಾಳಿ ${weather.windKmh} ಕಿ.ಮೀ/ಗಂ`,
      recommendedTime: weather.safeToSpray ? 'ಇಂದು ಸಂಜೆ 4:30 ಅಥವಾ ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30' : 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30',
    };
  }
  if (lang === 'hi-IN') {
    return {
      title: weather.safeToSpray ? 'छिड़काव / बुवाई रिमाइंडर' : 'छिड़काव से पहले बारिश जांचें',
      detail: `${weather.locationLabel} • बारिश ${weather.rainProbNext6h}%, हवा ${weather.windKmh} किमी/घंटा`,
      recommendedTime: weather.safeToSpray ? 'आज शाम 4:30 या कल सुबह 6:30' : 'कल सुबह 6:30',
    };
  }
  if (lang === 'ta-IN') {
    return {
      title: weather.safeToSpray ? 'மருந்து தெளிப்பு / விதைப்பு நினைவூட்டல்' : 'தெளிப்புக்கு முன் மழையைச் சரிபார்க்கவும்',
      detail: `${weather.locationLabel} • மழை ${weather.rainProbNext6h}%, காற்று ${weather.windKmh} கி.மீ/மணி`,
      recommendedTime: weather.safeToSpray ? 'இன்று மாலை 4:30 அல்லது நாளை காலை 6:30' : 'நாளை காலை 6:30',
    };
  }
  return {
    title: weather.safeToSpray ? 'Spraying / Sowing Window Open' : 'Check Rain Before Spraying',
    detail: `${weather.locationLabel} • Rain ${weather.rainProbNext6h}%, Wind ${weather.windKmh} km/h`,
    recommendedTime: weather.safeToSpray ? 'Today 4:30 PM or Tomorrow 6:30 AM' : 'Tomorrow 6:30 AM',
  };
}

function buildGuideReminder(docId: string, lang: VaaniLang): SuggestedReminder | undefined {
  if (docId !== 'spraying-guide' && docId !== 'sowing-window') {
    return undefined;
  }
  const isSowing = docId === 'sowing-window';
  if (lang === 'kn-IN') {
    return {
      title: isSowing ? 'ಬೆಳಿಗ್ಗೆ ಬಿತ್ತನೆ ಜ್ಞಾಪನೆ' : 'ಸುರಕ್ಷಿತ ಸಿಂಪಡಣೆ ಸಮಯದ ಜ್ಞಾಪನೆ',
      detail: isSowing ? 'ಬೀಜೋಪಚಾರ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ' : 'ಗಾಳಿ < 15 ಕಿ.ಮೀ/ಗಂ ಮತ್ತು ಮಳೆ < 25% ಇದ್ದಾಗ ಸಿಂಪಡಿಸಿ',
      recommendedTime: 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ 6:30',
    };
  }
  if (lang === 'hi-IN') {
    return {
      title: isSowing ? 'सुबह बुवाई रिमाइंडर' : 'सुरक्षित छिड़काव समय रिमाइंडर',
      detail: isSowing ? 'बीज उपचार और मिट्टी की नमी जांचें' : 'हवा < 15 किमी/घंटा और बारिश < 25% होने पर छिड़काव करें',
      recommendedTime: 'कल सुबह 6:30',
    };
  }
  if (lang === 'ta-IN') {
    return {
      title: isSowing ? 'காலை விதைப்பு நினைவூட்டல்' : 'பாதுகாப்பான தெளிப்பு நேர நினைவூட்டல்',
      detail: isSowing ? 'விதை நேர்த்தி மற்றும் மண் ஈரப்பதத்தை சரிபார்க்கவும்' : 'காற்று < 15 கி.மீ/மணி, மழை < 25% இருக்கும் போது தெளிக்கவும்',
      recommendedTime: 'நாளை காலை 6:30',
    };
  }
  return {
    title: isSowing ? 'Morning Sowing Reminder' : 'Safe Spraying Window Reminder',
    detail: isSowing
      ? 'Check soil moisture and treat certified seeds before sowing'
      : 'Spray when wind is below 15 km/h and rain chance is below 25%',
    recommendedTime: 'Tomorrow 6:30 AM',
  };
}

export async function processVaaniQuery(
  query: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext
): Promise<VaaniReply> {
  const normalized = normalizeSpeechQuery(query);
  const intent = detectIntent(query);

  if (intent === 'patti_calc') {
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

  if (intent === 'quick_entry') {
    const draft = parseQuickFinanceEntry(query, normalized);
    if (draft) {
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

  if (intent === 'ledger') {
    const ledgerType = detectLedgerQueryType(normalized, query);
    if (ledgerType) {
      return queryLocalLedger(ledgerType, normalized, lang, ledgerContext);
    }
  }

  if (intent === 'weather' || intent === 'reminder') {
    try {
      const weather = await fetchLiveWeather();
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

  if (intent === 'mandi') {
    const matches = lookupMandiPrices(`${normalized} ${query}`);
    if (matches.length > 0) {
      const text = formatMultipleMandiReplies(matches, lang);
      const sources = matches.map((m) => ({
        name: `Agmarknet / ${m.market}`,
        url: 'https://agmarknet.gov.in',
      }));
      return {
        intent: 'mandi',
        text,
        spokenText: text,
        sources,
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

  if (intent === 'scheme' || intent === 'guide') {
    const doc = searchKnowledgeBase(`${normalized} ${query}`, intent);
    if (doc) {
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

  if (intent === 'ambiguous') {
    const cropRecord = lookupMandiPrice(normalized) ?? lookupMandiPrice(query);
    if (cropRecord) {
      return buildDisambiguationReply(cropRecord.id, cropRecord.crop, lang);
    }
  }

  // Secondary check across all docs before falling back
  const anyDoc = searchKnowledgeBase(`${normalized} ${query}`);
  if (anyDoc) {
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
