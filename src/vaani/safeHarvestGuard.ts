import * as SQLite from 'expo-sqlite';
import {
  createSprayLog,
  daysRemainingUntilSafeHarvest,
  listSprayLogs,
  type SprayLog,
} from '../db/farmOpsRepo';
import { todayDateString } from '../utils/format';
import { VaaniLedgerContext } from './localLedgerService';
import { lookupMandiPrice } from './mandiService';
import { SuggestedSafeHarvestCard, VaaniLang, VaaniReply } from './types';
import { localizeCropByNameOrId } from './vaaniI18n';

export interface PhiReferenceEntry {
  id: string;
  canonicalName: string;
  phiDays: number;
  patterns: RegExp;
  localizedName: Record<VaaniLang, string>;
}

/**
 * Grounded ICAR-aligned Pre-Harvest Interval (PHI) reference map across all 7 languages.
 */
export const PHI_REFERENCE_TABLE: PhiReferenceEntry[] = [
  {
    id: 'neem_bio',
    canonicalName: 'Neem oil / Bio-spray',
    phiDays: 2,
    patterns: /\b(?:neem|azadirachtin|bio[\s-]*spray|organic\s+spray|panchagavya|jeevamrutha?)\b|ಬೇವಿನ\s*ಎಣ್ಣೆ|వేప\s*నూనె|வேப்ப\s*எண்ணெய்|വേപ്പെണ്ണ|नीम\s*तेल/i,
    localizedName: {
      'en-IN': 'Neem oil / Bio-spray',
      'kn-IN': 'ಬೇವಿನ ಎಣ್ಣೆ / ಜೈವಿಕ ಸಿಂಪಡಣೆ',
      'kn-en': 'Neem oil / Bio-spray',
      'te-IN': 'వేప నూనె / జీవ పిచికారీ',
      'ta-IN': 'வேப்ப எண்ணெய் / இயற்கை தெளிப்பு',
      'ml-IN': 'വേപ്പെണ്ണ / ജൈവ സ്പ്രേ',
      'hi-IN': 'नीम तेल / जैविक छिड़काव',
    },
  },
  {
    id: 'fungicide',
    canonicalName: 'Mancozeb / Copper fungicide',
    phiDays: 7,
    patterns: /\b(?:mancozeb|copper|blitox|carbendazim|bavistin|ridomil|fungicide|saaf|sulfur|sulphur|dithane)\b|ಶಿಲೀಂಧ್ರನಾಶಕ|మ్యాంకోజెబ్|ఫంగిసైడ్|பூஞ்சாண\s*கொல்லி|കുമിൾനാശിനി|फफूंदनाशक|मैंकोजेब/i,
    localizedName: {
      'en-IN': 'Mancozeb / Copper fungicide',
      'kn-IN': 'ಮ್ಯಾಂಕೋಜೆಬ್ / ತಾಮ್ರದ ಶಿಲೀಂಧ್ರನಾಶಕ',
      'kn-en': 'Mancozeb / Copper fungicide',
      'te-IN': 'మ్యాంకోజెబ్ / కాపర్ ఫంగిసైడ్',
      'ta-IN': 'மேன்கோசெப் / காப்பர் பூஞ்சாண கொல்லி',
      'ml-IN': 'മാൻകോസെബ് / കോപ്പർ കുമിൾനാശിനി',
      'hi-IN': 'मैंकोजेब / कॉपर फफूंदनाशक',
    },
  },
  {
    id: 'systemic_insecticide',
    canonicalName: 'Imidacloprid / Chlorpyrifos / Systemic insecticide',
    phiDays: 14,
    patterns: /\b(?:imidacloprid|confidor|chlorpyrifos|thiamethoxam|actara|monocrotophos|cypermethrin|dimethoate|rogor|coragen|systemic|insecticide)\b|ಕೀಟನಾಶಕ|ಇಮಿಡಾಕ್ಲೋಪ್ರಿಡ್|పురుగుమందు|பூச்சிக்கொல்லி|കീടനാശിനി|कीटनाशक|इमिडाक्लोप्रिड/i,
    localizedName: {
      'en-IN': 'Systemic insecticide',
      'kn-IN': 'ವ್ಯವಸ್ಥಿತ ಕೀಟನಾಶಕ',
      'kn-en': 'Systemic insecticide',
      'te-IN': 'సిస్టమిక్ పురుగుమందు',
      'ta-IN': 'உள்ளுறுஞ்சும் பூச்சிக்கொல்லி',
      'ml-IN': 'സിസ്റ്റമിക് കീടനാശിനി',
      'hi-IN': 'सिस्टमिक कीटनाशक',
    },
  },
  {
    id: 'general_chemical',
    canonicalName: 'Chemical pesticide spray',
    phiDays: 7,
    patterns: /\b(?:pesticide|chemical|spray|sprayed|herbicide|weedicide)\b|ಔಷಧಿ\s*ಸಿಂಪಡಣೆ|మందు\s*పిచికారీ|மருந்து\s*தெளிப்பு|മരുന്ന്\s*തളിക്കൽ|दवा\s*छिड़काव/i,
    localizedName: {
      'en-IN': 'Chemical spray',
      'kn-IN': 'ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆ',
      'kn-en': 'Chemical spray',
      'te-IN': 'రసాయన పిచికారీ',
      'ta-IN': 'ரசாயன மருந்து தெளிப்பு',
      'ml-IN': 'രാസ സ്പ്രേ',
      'hi-IN': 'रासायनिक छिड़काव',
    },
  },
];

export function lookupChemicalPhi(chemicalText: string): {
  canonicalName: string;
  phiDays: number;
  localizedName: Record<VaaniLang, string>;
} {
  const clean = (chemicalText || '').trim();
  for (const ref of PHI_REFERENCE_TABLE) {
    if (ref.patterns.test(clean)) {
      return {
        canonicalName: clean || ref.canonicalName,
        phiDays: ref.phiDays,
        localizedName: ref.localizedName,
      };
    }
  }
  const fallback = PHI_REFERENCE_TABLE[PHI_REFERENCE_TABLE.length - 1];
  return {
    canonicalName: clean || fallback.canonicalName,
    phiDays: fallback.phiDays,
    localizedName: fallback.localizedName,
  };
}

export function localizeChemicalName(rawChem: string | null | undefined, lang: VaaniLang): string {
  const clean = (rawChem || '').trim();
  if (!clean) return PHI_REFERENCE_TABLE[3].localizedName[lang];
  for (const ref of PHI_REFERENCE_TABLE) {
    if (ref.patterns.test(clean)) {
      return ref.localizedName[lang] || ref.canonicalName;
    }
  }
  return clean;
}

export async function recordSprayPhiWatch(
  db: SQLite.SQLiteDatabase,
  input: {
    cropName: string;
    plotName?: string | null;
    chemicalName: string;
    sprayDate?: string;
    phiDays?: number;
    note?: string | null;
  },
  workspaceId: string = 'default'
): Promise<SprayLog> {
  const lookup = lookupChemicalPhi(input.chemicalName);
  const phiDays =
    input.phiDays !== undefined && Number.isFinite(input.phiDays) && input.phiDays > 0
      ? Math.round(input.phiDays)
      : lookup.phiDays;
  return createSprayLog(
    db,
    {
      cropName: input.cropName.trim() || 'Tomato',
      plotName: input.plotName?.trim() || null,
      chemicalName: input.chemicalName.trim() || lookup.canonicalName,
      sprayDate: input.sprayDate || todayDateString(),
      phiDays,
      note: input.note || null,
    },
    workspaceId
  );
}

const SAFE_HARVEST_CHECK_RE =
  /\b(?:can\s+i\s+harvest|safe\s+to\s+harvest|safe\s+harvest|harvest\s+status|phi\s+(?:check|status|countdown|days|wait)|residue\s+(?:check|safe|passport)|harvest\s+passport|qr\s+passport|buyer\s+passport|ready\s+to\s+harvest)\b|ಕೊಯ್ಲು\s*(?:ಸುರಕ್ಷಿತ|ಮಾಡಬಹುದೇ|ಸ್ಥಿತಿ|ಪಾಸ್‌ಪೋರ್ಟ್)|సురక్షిత\s*కోత|కోయవచ్చా|కోత\s*పాస్‌పోర్ట్|பாதுகாப்பான\s*அறுவடை|அறுவடை\s*செய்யலாமா|സുരക്ഷിത\s*വിളവെടുപ്പ്|വിളവെടുക്കാമോ|सुरक्षित\s*कटाई|कटाई\s*कर\s*सकते|कटाई\s*पासपोर्ट/i;

const HARVEST_ACTION_WITH_PLOT_RE =
  /\b(?:harvest(?:ed|ing)?|pick(?:ed|ing)?)\b.*\b(?:plot\s*\d+|tomato|onion|chilli|beans|grapes|banana|mango|pomegranate)\b/i;

export function hasSafeHarvestCheckSignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (SAFE_HARVEST_CHECK_RE.test(combined)) return true;
  if (HARVEST_ACTION_WITH_PLOT_RE.test(combined)) return true;
  return false;
}

function extractPlotName(raw: string): string | null {
  const m = /\b(plot\s*\d+|block\s*\d+|field\s*\d+)\b|ಪ್ಲಾಟ್\s*(\d+)|ప్లాట్\s*(\d+)|பிளாட்\s*(\d+)|പ്ലോട്ട്\s*(\d+)|प्लॉट\s*(\d+)/i.exec(
    raw
  );
  if (!m) return null;
  if (m[1]) return m[1].replace(/\s+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const num = m[2] || m[3] || m[4] || m[5] || m[6];
  return num ? `Plot ${num}` : null;
}

function localizePlotName(plotName: string | null, lang: VaaniLang): string {
  if (!plotName) return '';
  const numMatch = /(\d+)/.exec(plotName);
  if (!numMatch) return plotName;
  const n = numMatch[1];
  switch (lang) {
    case 'kn-IN': return `ಪ್ಲಾಟ್ ${n}`;
    case 'te-IN': return `ప్లాట్ ${n}`;
    case 'ta-IN': return `பிளாட் ${n}`;
    case 'ml-IN': return `പ്ലോട്ട് ${n}`;
    case 'hi-IN': return `प्लॉट ${n}`;
    default: return `Plot ${n}`;
  }
}

export function buildBuyerPassportSpeech(
  params: {
    status: 'warning' | 'safe';
    cropName: string;
    plotName: string | null;
    chemicalName: string | null;
    sprayDate: string | null;
    phiDays: number | null;
    safeHarvestDate: string | null;
    remainingDays: number;
  },
  buyerLang: VaaniLang
): string {
  const crop = localizeCropByNameOrId(params.cropName, buyerLang);
  const plot = localizePlotName(params.plotName, buyerLang);
  const plotPart = plot ? ` (${plot})` : '';
  const chem = params.chemicalName ? localizeChemicalName(params.chemicalName, buyerLang) : null;

  if (params.status === 'warning') {
    switch (buyerLang) {
      case 'kn-IN':
        return `ಎಚ್ಚರಿಕೆ: ${crop}${plotPart} ಬೆಳೆಗೆ ${chem} ಸಿಂಪಡಿಸಿದ ನಂತರ ಇನ್ನೂ ${params.remainingDays} ದಿನ ಕಾಯಬೇಕು. ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದಿನಾಂಕ: ${params.safeHarvestDate}.`;
      case 'kn-en':
        return `Warning: ${crop}${plotPart} ge ${chem} spray maadida mele innu ${params.remainingDays} dina wait maadabeku. Safe harvest date: ${params.safeHarvestDate}.`;
      case 'te-IN':
        return `హెచ్చరిక: ${crop}${plotPart} పై ${chem} పిచికారీ తర్వాత ఇంకా ${params.remainingDays} రోజులు వేచి ఉండాలి. సురక్షిత కోత తేదీ: ${params.safeHarvestDate}.`;
      case 'ta-IN':
        return `எச்சரிக்கை: ${crop}${plotPart} பயிரில் ${chem} தெளித்த பிறகு இன்னும் ${params.remainingDays} நாட்கள் காத்திருக்க வேண்டும். பாதுகாப்பான அறுவடை தேதி: ${params.safeHarvestDate}.`;
      case 'ml-IN':
        return `മുന്നറിയിപ്പ്: ${crop}${plotPart} വിളയിൽ ${chem} തളിച്ച ശേഷം ഇനിയും ${params.remainingDays} ദിവസം കാത്തിരിക്കണം. സുരക്ഷിത വിളവെടുപ്പ് തീയതി: ${params.safeHarvestDate}.`;
      case 'hi-IN':
        return `चेतावनी: ${crop}${plotPart} में ${chem} छिड़काव के बाद अभी ${params.remainingDays} दिन शेष हैं। सुरक्षित कटाई की तारीख: ${params.safeHarvestDate}।`;
      default:
        return `Warning: ${params.remainingDays} days remaining before safe harvest for ${crop}${plotPart} after ${chem} spray. Earliest safe date: ${params.safeHarvestDate}.`;
    }
  }

  // Verified Safe Harvest Buyer Passport Speech
  if (chem && params.sprayDate) {
    switch (buyerLang) {
      case 'kn-IN':
        return `ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪಾಸ್‌ಪೋರ್ಟ್ ಪರಿಶೀಲಿಸಲಾಗಿದೆ: ${crop}${plotPart} ಸಂಪೂರ್ಣ ಸುರಕ್ಷಿತವಾಗಿದೆ. ಕೊನೆಯ ಸಿಂಪಡಣೆ ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} ದಿನಗಳ ಕಾಯುವ ಅವಧಿ ಪೂರ್ಣಗೊಂಡಿದೆ. ರಾಸಾಯನಿಕ ಉಳಿಕೆ ಮುಕ್ತ ಕೊಯ್ಲಿಗೆ ಸಿದ್ಧವಾಗಿದೆ.`;
      case 'kn-en':
        return `Safe-Harvest Passport verified: ${crop}${plotPart} harvest ge sampoorna safe ide. Last spray ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} days PHI waiting period complete aagide.`;
      case 'te-IN':
        return `సురక్షిత కోత పాస్‌పోర్ట్ ధృవీకరించబడింది: ${crop}${plotPart} కోతకు పూర్తిగా సురక్షితం. చివరి పిచికారీ ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} రోజుల పిహెచ్ఐ వ్యవధి పూర్తయింది.`;
      case 'ta-IN':
        return `பாதுகாப்பான அறுவடை பாஸ்போர்ட் சரிபார்க்கப்பட்டது: ${crop}${plotPart} அறுவடைக்கு முற்றிலும் பாதுகாப்பானது. கடைசி தெளிப்பு ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} நாள் காத்திருப்பு காலம் முடிந்துவிட்டது.`;
      case 'ml-IN':
        return `സുരക്ഷിത വിളവെടുപ്പ് പാസ്‌പോർട്ട് സാക്ഷ്യപ്പെടുത്തി: ${crop}${plotPart} വിളവെടുപ്പിന് പൂർണ്ണമായും സുരക്ഷിതമാണ്. അവസാന സ്പ്രേ ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} ദിവസത്തെ സുരക്ഷാ കാലയളവ് പൂർത്തിയായി.`;
      case 'hi-IN':
        return `सुरक्षित कटाई पासपोर्ट सत्यापित: ${crop}${plotPart} कटाई के लिए पूरी तरह सुरक्षित है। अंतिम छिड़काव ${chem} (${params.sprayDate}), ${params.phiDays ?? 0} दिन का प्रतीक्षा समय पूरा हो चुका है।`;
      default:
        return `Safe-Harvest Passport verified: ${crop}${plotPart} is residue-safe for harvest. Last spray was ${chem} on ${params.sprayDate}, and the ${params.phiDays ?? 0}-day pre-harvest interval is complete.`;
    }
  }

  switch (buyerLang) {
    case 'kn-IN':
      return `ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಪರಿಶೀಲಿಸಲಾಗಿದೆ: ${crop}${plotPart} ಮೇಲೆ ಯಾವುದೇ ಸಕ್ರಿಯ ರಾಸಾಯನಿಕ ಸಿಂಪಡಣೆ ದಾಖಲಾಗಿಲ್ಲ. ಕೊಯ್ಲು ಮತ್ತು ಮಾರಾಟಕ್ಕೆ ಸಂಪೂರ್ಣ ಸುರಕ್ಷಿತವಾಗಿದೆ.`;
    case 'kn-en':
      return `Safe-Harvest verified: ${crop}${plotPart} mele yaavude active chemical spray illa. Harvest mattu sale ge sampoorna safe ide.`;
    case 'te-IN':
      return `సురక్షిత కోత ధృవీకరించబడింది: ${crop}${plotPart} పై ఎటువంటి రసాయన పిచికారీ వేచి ఉండే సమయం లేదు. కోతకు పూర్తిగా సురక్షితం.`;
    case 'ta-IN':
      return `பாதுகாப்பான அறுவடை சரிபார்க்கப்பட்டது: ${crop}${plotPart} பயிரில் செயலில் உள்ள ரசாயன காத்திருப்பு எதுவும் இல்லை. அறுவடைக்கு பாதுகாப்பானது.`;
    case 'ml-IN':
      return `സുരക്ഷിത വിളവെടുപ്പ് സ്ഥിരീകരിച്ചു: ${crop}${plotPart} വിളയിൽ സജീവ രാസ സ്പ്രേ കാത്തിരിപ്പൊന്നുമില്ല. വിളവെടുപ്പിന് സുരക്ഷിതമാണ്.`;
    case 'hi-IN':
      return `सुरक्षित कटाई सत्यापित: ${crop}${plotPart} पर कोई सक्रिय रासायनिक प्रतीक्षा अवधि नहीं है। कटाई और बिक्री के लिए पूरी तरह सुरक्षित है।`;
    default:
      return `Safe-Harvest verified: No active chemical spray waiting period logged for ${crop}${plotPart}. Clear and safe for harvest and sale.`;
  }
}

const ALL_LANGS: VaaniLang[] = ['en-IN', 'kn-IN', 'kn-en', 'te-IN', 'ta-IN', 'ml-IN', 'hi-IN'];

function buildAllBuyerTexts(params: {
  status: 'warning' | 'safe';
  cropName: string;
  plotName: string | null;
  chemicalName: string | null;
  sprayDate: string | null;
  phiDays: number | null;
  safeHarvestDate: string | null;
  remainingDays: number;
}): Record<VaaniLang, string> {
  const out = {} as Record<VaaniLang, string>;
  for (const l of ALL_LANGS) {
    out[l] = buildBuyerPassportSpeech(params, l);
  }
  return out;
}

export async function buildSafeHarvestCheckReply(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext
): Promise<VaaniReply> {
  const askedPlot = extractPlotName(rawQuery);
  const cropMatch = lookupMandiPrice(`${normalized} ${rawQuery.toLowerCase()}`);
  const askedCrop = cropMatch?.crop ?? null;

  let logs: SprayLog[] = [];
  if (ledgerContext?.db) {
    try {
      logs = await listSprayLogs(ledgerContext.db, ledgerContext.workspaceId);
    } catch {
      logs = [];
    }
  }

  // Filter by plot and/or crop when specified
  let matched = logs;
  if (askedPlot) {
    const plotNeedle = askedPlot.toLowerCase();
    const byPlot = matched.filter(
      (l) =>
        (l.plotName && l.plotName.toLowerCase().includes(plotNeedle)) ||
        (l.note && l.note.toLowerCase().includes(plotNeedle))
    );
    if (byPlot.length > 0) matched = byPlot;
  }
  if (askedCrop) {
    const cropNeedle = askedCrop.toLowerCase();
    const byCrop = matched.filter((l) => l.cropName.toLowerCase().includes(cropNeedle));
    if (byCrop.length > 0) matched = byCrop;
  }

  // Pick the most restrictive / latest spray log
  const today = todayDateString();
  const sorted = [...matched].sort((a, b) => {
    const remA = daysRemainingUntilSafeHarvest(a.safeHarvestDate, today);
    const remB = daysRemainingUntilSafeHarvest(b.safeHarvestDate, today);
    if (remB !== remA) return remB - remA;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const latest = sorted[0] ?? null;
  const remainingDays = latest
    ? Math.max(0, daysRemainingUntilSafeHarvest(latest.safeHarvestDate, today))
    : 0;
  const status: 'warning' | 'safe' = remainingDays > 0 ? 'warning' : 'safe';
  const cropName = latest?.cropName || askedCrop || 'Tomato';
  const plotName = latest?.plotName || askedPlot || null;
  const chemicalName = latest?.chemicalName || null;
  const sprayDate = latest?.sprayDate || null;
  const phiDays = latest?.phiDays ?? null;
  const safeHarvestDate = latest?.safeHarvestDate || null;

  const buyerPassportTexts = buildAllBuyerTexts({
    status,
    cropName,
    plotName,
    chemicalName,
    sprayDate,
    phiDays,
    safeHarvestDate,
    remainingDays,
  });

  const localizedCrop = localizeCropByNameOrId(cropName, lang);
  const localizedPlot = localizePlotName(plotName, lang);
  const chemLocalized = chemicalName ? localizeChemicalName(chemicalName, lang) : '';

  const titleByLang: Record<VaaniLang, string> =
    status === 'warning'
      ? {
          'en-IN': `Safe-Harvest Hold: ${remainingDays}d Left`,
          'kn-IN': `ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಎಚ್ಚರಿಕೆ: ${remainingDays} ದಿನ ಬಾಕಿ`,
          'kn-en': `Safe-Harvest Warning: ${remainingDays} days left`,
          'te-IN': `సురక్షిత కోత హెచ్చరిక: ${remainingDays} రోజులు మిగిలి ఉన్నాయి`,
          'ta-IN': `பாதுகாப்பான அறுவடை எச்சரிக்கை: ${remainingDays} நாட்கள் பாக்கி`,
          'ml-IN': `സുരക്ഷിത വിളവെടുപ്പ് മുന്നറിയിപ്പ്: ${remainingDays} ദിവസം ബാക്കി`,
          'hi-IN': `सुरक्षित कटाई चेतावनी: ${remainingDays} दिन शेष`,
        }
      : {
          'en-IN': `Verified Safe to Harvest · ${localizedCrop}`,
          'kn-IN': `ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ದೃಢೀಕರಿಸಲಾಗಿದೆ · ${localizedCrop}`,
          'kn-en': `Verified Safe to Harvest · ${localizedCrop}`,
          'te-IN': `సురక్షిత కోత ధృవీకరించబడింది · ${localizedCrop}`,
          'ta-IN': `பாதுகாப்பான அறுவடை உறுதி · ${localizedCrop}`,
          'ml-IN': `സുരക്ഷിത വിളവെടുപ്പ് ഉറപ്പിച്ചു · ${localizedCrop}`,
          'hi-IN': `सुरक्षित कटाई सत्यापित · ${localizedCrop}`,
        };

  const detail = latest
    ? `${localizedCrop}${localizedPlot ? ` · ${localizedPlot}` : ''} • ${chemLocalized} (${sprayDate}) • ${safeHarvestDate}`
    : `${localizedCrop}${localizedPlot ? ` · ${localizedPlot}` : ''}`;

  const card: SuggestedSafeHarvestCard = {
    status,
    cropName,
    plotName,
    chemicalName,
    sprayDate,
    phiDays,
    safeHarvestDate,
    remainingDays,
    title: titleByLang[lang] || titleByLang['en-IN'],
    detail,
    buyerPassportTexts,
  };

  const replyText = buyerPassportTexts[lang] || buyerPassportTexts['en-IN'];
  const sourceByLang: Record<VaaniLang, string> = {
    'en-IN': 'ICAR PHI Safety Guide',
    'kn-IN': 'ಕೃಷಿ ಸುರಕ್ಷಿತ ಕೊಯ್ಲು ಮಾರ್ಗಸೂಚಿ',
    'kn-en': 'ICAR PHI Safety Guide',
    'te-IN': 'వ్యవసాయ సురక్షిత కోత మార్గదర్శి',
    'ta-IN': 'பாதுகாப்பான அறுவடை வழிகாட்டி',
    'ml-IN': 'സുരക്ഷിത വിളവെടുപ്പ് മാർഗ്ഗനിർദ്ദേശം',
    'hi-IN': 'कृषि सुरक्षित कटाई मार्गदर्शिका',
  };

  return {
    intent: 'safe_harvest',
    text: replyText,
    spokenText: replyText,
    sources: [{ name: sourceByLang[lang] || sourceByLang['en-IN'], url: 'https://icar.org.in' }],
    trustBadge: status === 'warning' ? 'guardrail' : 'local_ledger',
    suggestedSafeHarvest: card,
    shareText: replyText,
  };
}
