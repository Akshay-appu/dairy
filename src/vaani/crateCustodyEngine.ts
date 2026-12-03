import * as SQLite from 'expo-sqlite';
import {
  CrateContainerType,
  defaultDepositForContainer,
  getCrateSummary,
  getPartyCrateBalance,
  PartyCrateBalance,
  recordCrateMovement,
} from '../db/crateCustodyRepo';
import { formatINR } from '../utils/format';
import { VaaniLedgerContext } from './localLedgerService';
import { lookupMandiPrice } from './mandiService';
import { SuggestedCrateEntry, VaaniLang, VaaniReply } from './types';
import { localizeCropByNameOrId } from './vaaniI18n';

const CRATE_WORD_RE =
  /\b(?:crates?|bardana|gunny\s*bags?|empty\s+bags?|empty\s+crates?|trays?|ghost\s+crates?|pending\s+crates?)\b|ಖಾಲಿ\s*ಕ್ರೇಟ್|ಕ್ರೇಟ್(?:\s*ಗಳು)?|ಬಾರ್ಡಾನ|ಗೋಣಿ\s*ಚೀಲ|ఖాళీ\s*క్రేట్|క్రేట్(?:\s*లు)?|బస్తా|காலி\s*கிரேட்|கிரேட்|சாக்கு|ഒഴിഞ്ഞ\s*ക്രേറ്റ്|ക്രേറ്റ്|ചാക്ക്|खाली\s*क्रेट|क्रेट|बारदाना|बोरी/i;

const CRATE_CUSTODY_ACTION_RE =
  /\b(?:sent|send|gave|given|returned|return|back|pending|empty|ghost|custody|with|owe|owes|holding|left\s+with|kaliside|kalisi|kottide|wapas|vapassu)\b|ಕಳಿಸಿದೆ|ಕೊಟ್ಟಿದೆ|ವಾಪಸ್|ಬಾಕಿ|ಖಾಲಿ|ಪಂಪಿಸಾನು|తిరిగి|బాకీ|అనుప్పినేన్|திருப்பி|பாக்கி|അയച്ചു|തിരിച്ചു|ബാക്കി|भेजा|भेजे|वापस|बकाया|खाली/i;

/**
 * Detects Ghost Crate & Bardana custody commands and queries across all 7 languages,
 * while avoiding stealing auction/patti/tempo/khata calculations.
 */
export function hasCrateCustodySignal(normalized: string, raw: string): boolean {
  const combined = `${normalized} ${raw.toLowerCase()}`;
  if (!CRATE_WORD_RE.test(combined)) return false;

  // Exclude mandi patti / auction / tempo / khata credit utterances
  if (/\b(?:auction|bid|patti|comm|commission|tempo|freight|credit|udhaar|khata)\b/i.test(combined)) {
    return false;
  }
  if (/@\s*\d+/.test(raw)) return false;

  return CRATE_CUSTODY_ACTION_RE.test(combined);
}

function detectContainerType(raw: string): CrateContainerType {
  const lower = raw.toLowerCase();
  if (/\b(?:gunny|bardana|bags?|sacks?|bori)\b|ಗೋಣಿ\s*ಚೀಲ|ಚೀಲ|బస్తా|சாக்கு|ചാക്ക്|बारदाना|बोरी/.test(lower)) {
    return 'gunny_bag';
  }
  if (/\b(?:trays?)\b|ಟ್ರೇ|ట్రే|ட்ரே|ട്രേ|ट्रे/.test(lower)) {
    return 'tray';
  }
  return 'crate';
}

export function localizeContainerWord(
  type: CrateContainerType,
  lang: VaaniLang,
  count: number = 2
): string {
  const singular = count === 1;
  switch (lang) {
    case 'kn-IN':
      if (type === 'gunny_bag') return singular ? 'ಗೋಣಿ ಚೀಲ' : 'ಗೋಣಿ ಚೀಲಗಳು';
      if (type === 'tray') return singular ? 'ಟ್ರೇ' : 'ಟ್ರೇಗಳು';
      return singular ? 'ಕ್ರೇಟ್' : 'ಕ್ರೇಟ್‌ಗಳು';
    case 'te-IN':
      if (type === 'gunny_bag') return singular ? 'గోనె సంచి' : 'గోనె సంచులు';
      if (type === 'tray') return singular ? 'ట్రే' : 'ట్రేలు';
      return singular ? 'క్రేట్' : 'క్రేట్లు';
    case 'ta-IN':
      if (type === 'gunny_bag') return singular ? 'சாக்கு' : 'சாக்குகள்';
      if (type === 'tray') return singular ? 'டிரே' : 'டிரேக்கள்';
      return singular ? 'கிரேட்' : 'கிரேட்கள்';
    case 'ml-IN':
      if (type === 'gunny_bag') return singular ? 'ചാക്ക്' : 'ചാക്കുകൾ';
      if (type === 'tray') return singular ? 'ട്രേ' : 'ട്രേകൾ';
      return singular ? 'ക്രേറ്റ്' : 'ക്രേറ്റുകൾ';
    case 'hi-IN':
      if (type === 'gunny_bag') return 'बारदाना बोरी';
      if (type === 'tray') return 'ट्रे';
      return 'क्रेट';
    default:
      if (type === 'gunny_bag') return singular ? 'gunny bag' : 'gunny bags';
      if (type === 'tray') return singular ? 'tray' : 'trays';
      return singular ? 'crate' : 'crates';
  }
}

const STOP_NAMES = new Set([
  'empty', 'crate', 'crates', 'bag', 'bags', 'gunny', 'bardana', 'tray', 'trays',
  'sent', 'send', 'gave', 'given', 'returned', 'return', 'back', 'with', 'to', 'from',
  'how', 'many', 'pending', 'ghost', 'list', 'check', 'show', 'all', 'my', 'he', 'she',
  'they', 'tomato', 'onion', 'potato', 'banana', 'mango', 'chilli', 'beans', 'carrot',
  'cabbage', 'grapes', 'papaya', 'coconut', 'ragi', 'paddy', 'kaliside', 'kottide', 'ge',
]);

function extractPartyName(raw: string): string | null {
  const patterns = [
    /(?:to|with|from|for)\s+([A-Z\u0C80-\u0CFF\u0C00-\u0C7F\u0B80-\u0BFF\u0D00-\u0D7F\u0900-\u097F][a-zA-Z\u0C80-\u0CFF\u0C00-\u0C7F\u0B80-\u0BFF\u0D00-\u0D7F\u0900-\u097F]{1,22})(?:\s|,|$|\?)/i,
    /^([A-Z\u0C80-\u0CFF\u0C00-\u0C7F\u0B80-\u0BFF\u0D00-\u0D7F\u0900-\u097F][a-zA-Z\u0C80-\u0CFF\u0C00-\u0C7F\u0B80-\u0BFF\u0D00-\u0D7F\u0900-\u097F]{1,22})\s+(?:returned|return|gave|owes|holding|has|wapas|vapassu|ವಾಪಸ್|తిరిగి|திருப்பி|തിരിച്ചു|वापस)/i,
    /([A-Z][a-z]{2,20})\s+(?:ge|ga|ku|ki|ko)\b/i,
  ];

  for (const re of patterns) {
    const m = re.exec(raw.trim());
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!STOP_NAMES.has(candidate.toLowerCase())) {
        return candidate.charAt(0).toUpperCase() + candidate.slice(1);
      }
    }
  }
  return null;
}

export interface ParsedCrateIntent {
  mode: 'record' | 'query';
  partyName: string | null;
  containerType: CrateContainerType;
  cropId: string | null;
  cropRaw: string;
  qtyOut: number;
  qtyReturned: number;
  depositPerUnit: number;
}

export function parseCrateCustodyUtterance(raw: string, normalized: string): ParsedCrateIntent {
  const clean = raw.trim();
  const lower = clean.toLowerCase();
  const containerType = detectContainerType(clean);
  const depositPerUnit = defaultDepositForContainer(containerType);
  const cropMatch = lookupMandiPrice(`${normalized} ${lower}`);
  const partyName = extractPartyName(clean);

  const isExplicitQuery =
    /\b(?:how\s+many|pending\s+crates?|ghost\s+crates?|crates?\s+list|check\s+crates?|show\s+crates?|balance)\b|\?$|ಎಷ್ಟು|ಬಾಕಿ\s*ಕ್ರೇಟ್|ಪಟ್ಟಿ|ఎన్ని|బాకీ\s*క్రేట్|எத்தனை|பாக்கி\s*கிரேட்|എത്ര|ബാക്കി\s*ക്രേറ്റ്|कितने|बकाया\s*क्रेट/i.test(
      clean
    );

  // Extract sent/out quantity
  let qtyOut = 0;
  const outMatch =
    /(?:sent|send|gave|given|dispatched|kaliside|kalisi|kottide|ಕಳಿಸಿದೆ|ಕೊಟ್ಟಿದೆ|పంపాను|அனுப்பினேன்|അയച്ചു|भेजा|भेजे)\s*(?:about\s*)?(\d+)|(\d+)\s*(?:crates?|bags?|gunny\s*bags?|trays?|bardana|ಕ್ರೇಟ್|ಚೀಲ|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट|बोरी)[^,\n]*?(?:kaliside|kalisi|kottide|sent|to\s+|ಕಳಿಸಿದೆ|ಕೊಟ್ಟಿದೆ|పంపాను|அனுப்பினேன்|അയച്ചു|भेजा)/i.exec(
      clean
    );
  if (outMatch) {
    qtyOut = Number(outMatch[1] || outMatch[2]) || 0;
  }

  // Extract returned quantity
  let qtyReturned = 0;
  const retMatch =
    /(?:returned|return|gave\s+back|brought\s+back|wapas|vapassu|ವಾಪಸ್|తిరిగి|திருப்பி|തിരിച്ചു|वापस)\s*(?:about\s*)?(\d+)|(\d+)\s*(?:empty\s*)?(?:crates?|bags?|gunny\s*bags?|trays?|ಕ್ರೇಟ್|ಚೀಲ|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट|बोरी)?\s*(?:returned|return|back|wapas|vapassu|ವಾಪಸ್|తిరిగి|திருப்பி|തിരിച്ചു|वापस)/i.exec(
      clean
    );
  if (retMatch) {
    qtyReturned = Number(retMatch[1] || retMatch[2]) || 0;
  }

  // If neither explicit out nor explicit return matched, but there is a number + not a query:
  if (!isExplicitQuery && qtyOut === 0 && qtyReturned === 0) {
    const numMatch = /(\d+)\s*(?:crates?|bags?|gunny\s*bags?|trays?|bardana|ಕ್ರೇಟ್|ಚೀಲ|క్రేట్|கிரேட்|ക്രേറ്റ്|क्रेट|बोरी)/i.exec(
      clean
    );
    if (numMatch) {
      const n = Number(numMatch[1]) || 0;
      if (/\b(?:returned|return|back|wapas)\b|ವಾಪಸ್|తిరిగి|திருப்பி|തിരിച്ചു|वापस/i.test(clean)) {
        qtyReturned = n;
      } else {
        qtyOut = n;
      }
    }
  }

  const mode: 'record' | 'query' =
    isExplicitQuery || (qtyOut === 0 && qtyReturned === 0) ? 'query' : 'record';

  return {
    mode,
    partyName,
    containerType,
    cropId: cropMatch?.id ?? null,
    cropRaw: cropMatch?.crop ?? '',
    qtyOut,
    qtyReturned,
    depositPerUnit,
  };
}

export function buildCrateReminderSlip(params: {
  partyName: string;
  containerType: CrateContainerType;
  pendingCount: number;
  depositAtRisk: number;
  cropNote: string;
  lang: VaaniLang;
}): string {
  const { partyName, containerType, pendingCount, depositAtRisk, cropNote, lang } = params;
  const unitWord = localizeContainerWord(containerType, lang, pendingCount);
  const cropSuffix = cropNote ? ` (${localizeCropByNameOrId(cropNote, lang)})` : '';
  const valStr = formatINR(depositAtRisk);

  switch (lang) {
    case 'kn-IN':
      return (
        `ಬಿಎಸ್ ವಾಣಿ · ಖಾಲಿ ${unitWord} ವಾಪಸ್ ಜ್ಞಾಪನೆ\n` +
        `ನಮಸ್ಕಾರ ${partyName}, ನಿಮ್ಮ ಬಳಿ ${pendingCount} ಖಾಲಿ ${unitWord}${cropSuffix} ಬಾಕಿ ಇವೆ (ಠೇವಣಿ ಮೌಲ್ಯ ${valStr}). ದಯವಿಟ್ಟು ಮುಂದಿನ ಲೋಡ್‌ನಲ್ಲಿ ವಾಪಸ್ ಕಳುಹಿಸಿ.`
      );
    case 'kn-en':
      return (
        `BS VAANI · Empty ${unitWord} Return Reminder\n` +
        `Namaskara ${partyName}, nimma hattira ${pendingCount} empty ${unitWord}${cropSuffix} pending ide (deposit value ${valStr}). Dayavittu next load nalli vapassu kalisi.`
      );
    case 'te-IN':
      return (
        `బిఎస్ వాణి · ఖాళీ ${unitWord} రిటర్న్ రిమైండర్\n` +
        `నమస్కారం ${partyName}, మీ వద్ద ${pendingCount} ఖాళీ ${unitWord}${cropSuffix} బాకీ ఉన్నాయి (డిపాజిట్ విలువ ${valStr}). దయచేసి తదుపరి లోడ్‌లో తిరిగి పంపండి.`
      );
    case 'ta-IN':
      return (
        `பிஎஸ் வாணி · காலி ${unitWord} திரும்பப் பெறும் நினைவூட்டல்\n` +
        `வணக்கம் ${partyName}, உங்களிடம் ${pendingCount} காலி ${unitWord}${cropSuffix} பாக்கி உள்ளது (வைப்பு மதிப்பு ${valStr}). தயவுசெய்து அடுத்த லோடில் திருப்பி அனுப்பவும்.`
      );
    case 'ml-IN':
      return (
        `ബിഎസ് വാണി · ഒഴിഞ്ഞ ${unitWord} തിരിച്ചുനൽകൽ ഓർമ്മപ്പെടുത്തൽ\n` +
        `നമസ്കാരം ${partyName}, നിങ്ങളുടെ പക്കൽ ${pendingCount} ഒഴിഞ്ഞ ${unitWord}${cropSuffix} ബാക്കിയുണ്ട് (നിക്ഷേപ മൂല്യം ${valStr}). അടുത്ത ലോഡിൽ തിരിച്ചുനൽകാൻ അഭ്യർത്ഥിക്കുന്നു.`
      );
    case 'hi-IN':
      return (
        `बीएस वाणी · खाली ${unitWord} वापसी रिमाइंडर\n` +
        `नमस्ते ${partyName}, आपके पास ${pendingCount} खाली ${unitWord}${cropSuffix} बकाया हैं (जमानत मूल्य ${valStr})। कृपया अगले लोड में वापस भेज दें।`
      );
    default:
      return (
        `BS VAANI · Empty ${unitWord} Return Reminder\n` +
        `Namaste ${partyName}, ${pendingCount} empty ${unitWord}${cropSuffix} are pending with you (deposit value ${valStr}). Please return them on the next trip.`
      );
  }
}

function getReminderShareLabel(lang: VaaniLang): string {
  switch (lang) {
    case 'kn-IN': return 'ವಾಟ್ಸಾಪ್ ಕ್ರೇಟ್ ಜ್ಞಾಪನೆ';
    case 'te-IN': return 'వాట్సాప్ క్రేట్ రిమైండర్';
    case 'ta-IN': return 'வாட்ஸ்அப் கிரேட் நினைவூட்டல்';
    case 'ml-IN': return 'വാട്ട്‌സ്ആപ്പ് ക്രേറ്റ് ഓർമ്മപ്പെടുത്തல்';
    case 'hi-IN': return 'व्हाट्सएप क्रेट रिमाइंडर';
    default: return 'WhatsApp Crate Reminder';
  }
}

function formatPartyLine(p: PartyCrateBalance, lang: VaaniLang): string {
  const unitWord = localizeContainerWord(p.containerType, lang, p.pendingCount);
  const val = formatINR(p.depositAtRisk);
  switch (lang) {
    case 'kn-IN': return `• ${p.partyName}: ${p.pendingCount} ${unitWord} ಬಾಕಿ (${val})`;
    case 'te-IN': return `• ${p.partyName}: ${p.pendingCount} ${unitWord} బాకీ (${val})`;
    case 'ta-IN': return `• ${p.partyName}: ${p.pendingCount} ${unitWord} பாக்கி (${val})`;
    case 'ml-IN': return `• ${p.partyName}: ${p.pendingCount} ${unitWord} ബാക്കി (${val})`;
    case 'hi-IN': return `• ${p.partyName}: ${p.pendingCount} ${unitWord} बकाया (${val})`;
    default: return `• ${p.partyName}: ${p.pendingCount} ${unitWord} pending (${val})`;
  }
}

export async function buildCrateCustodyReply(
  rawQuery: string,
  normalized: string,
  lang: VaaniLang,
  ledgerContext?: VaaniLedgerContext
): Promise<VaaniReply> {
  const parsed = parseCrateCustodyUtterance(rawQuery, normalized);

  // --- MODE A: Record Dispatch / Return (Confirm-First Card, never writes silently) ---
  if (parsed.mode === 'record') {
    const partyName = parsed.partyName || (
      lang === 'kn-IN' ? 'ವ್ಯಾಪಾರಿ'
        : lang === 'te-IN' ? 'వ్యాపారి'
          : lang === 'ta-IN' ? 'வியாபாரி'
            : lang === 'ml-IN' ? 'വ്യാപാരി'
              : lang === 'hi-IN' ? 'व्यापारी'
                : 'Mandi Party'
    );
    const netPending = Math.max(0, parsed.qtyOut - parsed.qtyReturned);
    const depositAtRisk = Math.round(netPending * parsed.depositPerUnit * 100) / 100;
    const cropLocalized = parsed.cropId ? localizeCropByNameOrId(parsed.cropId, lang) : '';
    const unitWord = localizeContainerWord(parsed.containerType, lang, Math.max(parsed.qtyOut, parsed.qtyReturned, 2));

    const reminderSlipText = buildCrateReminderSlip({
      partyName,
      containerType: parsed.containerType,
      pendingCount: netPending > 0 ? netPending : parsed.qtyOut,
      depositAtRisk: netPending > 0 ? depositAtRisk : Math.round(parsed.qtyOut * parsed.depositPerUnit),
      cropNote: parsed.cropRaw,
      lang,
    });

    const entry: SuggestedCrateEntry = {
      partyName,
      containerType: parsed.containerType,
      cropNote: parsed.cropRaw,
      qtyOut: parsed.qtyOut,
      qtyReturned: parsed.qtyReturned,
      netPendingDelta: parsed.qtyOut - parsed.qtyReturned,
      depositPerUnit: parsed.depositPerUnit,
      depositAtRisk,
      reminderSlipText,
    };

    const cropPart = cropLocalized ? ` (${cropLocalized})` : '';
    let text = '';
    switch (lang) {
      case 'kn-IN':
        text =
          `ಖಾಲಿ ${unitWord} ಲೆಕ್ಕ ಸಿದ್ಧವಾಗಿದೆ — ${partyName}${cropPart}:\n` +
          `• ಕಳುಹಿಸಿದ್ದು: ${parsed.qtyOut} | ವಾಪಸ್ ಬಂದಿದ್ದು: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• ಇನ್ನೂ ಬಾಕಿ: ${netPending} ${unitWord} (ಠೇವಣಿ ಮೌಲ್ಯ ${formatINR(depositAtRisk)})\n`
            : '') +
          `ಉಳಿಸಲು "ಹೌದು" ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ.`;
        break;
      case 'kn-en':
        text =
          `Empty ${unitWord} custody entry ready — ${partyName}${cropPart}:\n` +
          `• Sent: ${parsed.qtyOut} | Returned: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• Net Pending: ${netPending} ${unitWord} (deposit value ${formatINR(depositAtRisk)})\n`
            : '') +
          `Save maadakke "Yes" heli athava kelagina button otti.`;
        break;
      case 'te-IN':
        text =
          `ఖాళీ ${unitWord} లెక్క సిద్ధంగా ఉంది — ${partyName}${cropPart}:\n` +
          `• పంపినవి: ${parsed.qtyOut} | తిరిగి వచ్చినవి: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• ఇంకా బాకీ: ${netPending} ${unitWord} (డిపాజిట్ విలువ ${formatINR(depositAtRisk)})\n`
            : '') +
          `సేవ్ చేయడానికి "అవును" చెప్పండి లేదా కింద నొక్కండి.`;
        break;
      case 'ta-IN':
        text =
          `காலி ${unitWord} கணக்கு தயார் — ${partyName}${cropPart}:\n` +
          `• அனுப்பியது: ${parsed.qtyOut} | திரும்பியது: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• பாக்கி: ${netPending} ${unitWord} (வைப்பு மதிப்பு ${formatINR(depositAtRisk)})\n`
            : '') +
          `சேமிக்க "ஆம்" சொல்லுங்கள் அல்லது கீழே அழுத்தவும்.`;
        break;
      case 'ml-IN':
        text =
          `ഒഴിഞ്ഞ ${unitWord} കണക്ക് തയ്യാറാണ് — ${partyName}${cropPart}:\n` +
          `• അയച്ചത്: ${parsed.qtyOut} | തിരിച്ചു കിട്ടിയത്: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• ബാക്കി: ${netPending} ${unitWord} (നിക്ഷേപ മൂല്യം ${formatINR(depositAtRisk)})\n`
            : '') +
          `സേവ് ചെയ്യാൻ "അതെ" പറയുക അല്ലെങ്കിൽ താഴെ ടാപ്പ് ചെയ്യുക.`;
        break;
      case 'hi-IN':
        text =
          `खाली ${unitWord} हिसाब तैयार है — ${partyName}${cropPart}:\n` +
          `• भेजे गए: ${parsed.qtyOut} | वापस मिले: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• बकाया: ${netPending} ${unitWord} (जमानत मूल्य ${formatINR(depositAtRisk)})\n`
            : '') +
          `सेव करने के लिए "हाँ" बोलें या नीचे बटन दबाएं।`;
        break;
      default:
        text =
          `Empty ${unitWord} custody entry ready — ${partyName}${cropPart}:\n` +
          `• Sent: ${parsed.qtyOut} | Returned: ${parsed.qtyReturned}\n` +
          (netPending > 0
            ? `• Net Pending: ${netPending} ${unitWord} (deposit value ${formatINR(depositAtRisk)})\n`
            : '') +
          `Say "Yes" to save or tap "Confirm & Save" below.`;
    }

    return {
      intent: 'crate_custody',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      suggestedCrateEntry: entry,
      shareText: netPending > 0 ? reminderSlipText : undefined,
      shareLabel: netPending > 0 ? getReminderShareLabel(lang) : undefined,
      expectsFollowUp: true,
    };
  }

  // --- MODE B: Live SQLite Custody Query ---
  if (!ledgerContext?.db) {
    const noDb: Record<VaaniLang, string> = {
      'en-IN': 'Your local crate ledger is still loading. Try again in a moment.',
      'kn-IN': 'ನಿಮ್ಮ ಸ್ಥಳೀಯ ಕ್ರೇಟ್ ದಾಖಲೆ ಇನ್ನೂ ಲೋಡ್ ಆಗುತ್ತಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
      'kn-en': 'Nimma local crate ledger innu load aagtide. Swalpa samaya bittu try maadi.',
      'te-IN': 'మీ లోకల్ క్రేట్ లెడ్జర్ ఇంకా లోడ్ అవుతోంది. కొద్దిసేపటి తర్వాత ప్రయత్నించండి.',
      'ta-IN': 'உங்கள் உள்ளூர் கிரேட் கணக்கு இன்னும் ஏற்றப்படுகிறது. சிறிது நேரம் கழித்து முயற்சிக்கவும்.',
      'ml-IN': 'നിങ്ങളുടെ ലോക്കൽ ക്രേറ്റ് ലെഡ്ജർ ലോഡ് ചെയ്യുന്നു. അല്പം കഴിഞ്ഞ് ശ്രമിക്കുക.',
      'hi-IN': 'आपका लोकल क्रेट लेजर अभी लोड हो रहा है। कृपया कुछ सेकंड बाद प्रयास करें।',
    };
    const msg = noDb[lang] || noDb['en-IN'];
    return {
      intent: 'crate_custody',
      text: msg,
      spokenText: msg,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  const { db, ownerId, workspaceId } = ledgerContext;

  if (parsed.partyName) {
    const matches = await getPartyCrateBalance(db, parsed.partyName, ownerId, workspaceId);
    const pendingMatches = matches.filter((m) => m.pendingCount > 0);
    if (pendingMatches.length === 0) {
      const clearText: Record<VaaniLang, string> = {
        'en-IN': `${parsed.partyName} has 0 pending empty crates or bags right now.`,
        'kn-IN': `${parsed.partyName} ಬಳಿ ಈಗ ಯಾವುದೇ ಖಾಲಿ ಕ್ರೇಟ್ ಅಥವಾ ಚೀಲ ಬಾಕಿ ಇಲ್ಲ (0).`,
        'kn-en': `${parsed.partyName} hattira eega yaavude empty crate athava bag pending illa (0).`,
        'te-IN': `${parsed.partyName} వద్ద ప్రస్తుతం ఖాళీ క్రేట్లు లేదా సంచులు ఏవీ బాకీ లేవు (0).`,
        'ta-IN': `${parsed.partyName} இடம் தற்போது காலி கிரேடுகள் அல்லது சாக்குகள் எதுவும் பாக்கி இல்லை (0).`,
        'ml-IN': `${parsed.partyName} പക്കൽ നിലവിൽ ഒഴിഞ്ഞ ക്രേറ്റ് അല്ലെങ്കിൽ ചാക്ക് ബാക്കിയില്ല (0).`,
        'hi-IN': `${parsed.partyName} के पास अभी कोई खाली क्रेट या बारदाना बकाया नहीं है (0)।`,
      };
      const text = clearText[lang] || clearText['en-IN'];
      return {
        intent: 'crate_custody',
        text,
        spokenText: text,
        sources: [],
        trustBadge: 'local_ledger',
      };
    }

    const totalPending = pendingMatches.reduce((s, m) => s + m.pendingCount, 0);
    const totalRisk = pendingMatches.reduce((s, m) => s + m.depositAtRisk, 0);
    const top = pendingMatches[0];
    const slip = buildCrateReminderSlip({
      partyName: top.partyName,
      containerType: top.containerType,
      pendingCount: totalPending,
      depositAtRisk: totalRisk,
      cropNote: top.lastCropNote,
      lang,
    });
    const lines = pendingMatches.map((p) => formatPartyLine(p, lang)).join('\n');
    const text = `${lines}`;
    return {
      intent: 'crate_custody',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
      shareText: slip,
      shareLabel: getReminderShareLabel(lang),
    };
  }

  // Overall pending summary across all parties
  const summary = await getCrateSummary(db, ownerId, workspaceId);
  const pendingParties = summary.parties.filter((p) => p.pendingCount > 0);
  if (pendingParties.length === 0) {
    const emptyMsg: Record<VaaniLang, string> = {
      'en-IN':
        'No pending empty crates or gunny bags right now (₹0 at risk). Say "Sent 20 crates tomato to Ravi, he returned 12 empty" to track custody.',
      'kn-IN':
        'ಈಗ ಯಾವುದೇ ಖಾಲಿ ಕ್ರೇಟ್ ಅಥವಾ ಗೋಣಿ ಚೀಲ ಬಾಕಿ ಇಲ್ಲ (₹0). ದಾಖಲಿಸಲು "Sent 20 crates tomato to Ravi, he returned 12 empty" ರೀತಿ ಹೇಳಿ.',
      'kn-en':
        'Eega yaavude empty crate athava bag pending illa (₹0). Track maadakke "Sent 20 crates tomato to Ravi, he returned 12 empty" anta heli.',
      'te-IN':
        'ప్రస్తుతం ఖాళీ క్రేట్లు లేదా గోనె సంచులు ఏవీ బాకీ లేవు (₹0). నమోదు చేయడానికి "Sent 20 crates tomato to Ravi, he returned 12 empty" అని చెప్పండి.',
      'ta-IN':
        'தற்போது காலி கிரேடுகள் அல்லது சாக்குகள் எதுவும் பாக்கி இல்லை (₹0). பதிவு செய்ய "Sent 20 crates tomato to Ravi, he returned 12 empty" என்று சொல்லுங்கள்.',
      'ml-IN':
        'ഇപ്പോൾ ഒഴിഞ്ഞ ക്രേറ്റുകളോ ചാക്കുകളോ ബാക്കിയില്ല (₹0). രേഖപ്പെടുത്താൻ "Sent 20 crates tomato to Ravi, he returned 12 empty" എന്ന് പറയൂ.',
      'hi-IN':
        'अभी कोई खाली क्रेट या बारदाना बकाया नहीं है (₹0)। दर्ज करने के लिए "Sent 20 crates tomato to Ravi, he returned 12 empty" बोलें।',
    };
    const text = emptyMsg[lang] || emptyMsg['en-IN'];
    return {
      intent: 'crate_custody',
      text,
      spokenText: text,
      sources: [],
      trustBadge: 'local_ledger',
    };
  }

  const lines = pendingParties.slice(0, 5).map((p) => formatPartyLine(p, lang)).join('\n');
  const riskStr = formatINR(summary.totalDepositAtRisk);
  let header = '';
  switch (lang) {
    case 'kn-IN':
      header = `ಒಟ್ಟು ಬಾಕಿ ಖಾಲಿ ಕ್ರೇಟ್‌ಗಳು: ${summary.totalPendingCount} (${summary.pendingPartiesCount} ವ್ಯಾಪಾರಿಗಳು · ಠೇವಣಿ ಮೌಲ್ಯ ${riskStr})`;
      break;
    case 'kn-en':
      header = `Ottu Pending Crates: ${summary.totalPendingCount} (${summary.pendingPartiesCount} parties · deposit value ${riskStr})`;
      break;
    case 'te-IN':
      header = `మొత్తం బాకీ ఖాళీ క్రేట్లు: ${summary.totalPendingCount} (${summary.pendingPartiesCount} వ్యాపారులు · డిపాజిట్ విలువ ${riskStr})`;
      break;
    case 'ta-IN':
      header = `மொத்த பாக்கி காலி கிரேட்கள்: ${summary.totalPendingCount} (${summary.pendingPartiesCount} வியாபாரிகள் · வைப்பு மதிப்பு ${riskStr})`;
      break;
    case 'ml-IN':
      header = `ആകെ ബാക്കി ഒഴിഞ്ഞ ക്രേറ്റുകൾ: ${summary.totalPendingCount} (${summary.pendingPartiesCount} വ്യാപാരികൾ · നിക്ഷേപ മൂല്യം ${riskStr})`;
      break;
    case 'hi-IN':
      header = `कुल बकाया खाली क्रेट: ${summary.totalPendingCount} (${summary.pendingPartiesCount} व्यापारी · जमानत मूल्य ${riskStr})`;
      break;
    default:
      header = `Total Pending Empty Crates & Bags: ${summary.totalPendingCount} across ${summary.pendingPartiesCount} ${summary.pendingPartiesCount === 1 ? 'party' : 'parties'} (deposit at risk ${riskStr})`;
  }

  const top = pendingParties[0];
  const slip = buildCrateReminderSlip({
    partyName: top.partyName,
    containerType: top.containerType,
    pendingCount: top.pendingCount,
    depositAtRisk: top.depositAtRisk,
    cropNote: top.lastCropNote,
    lang,
  });

  const text = `${header}:\n${lines}`;
  return {
    intent: 'crate_custody',
    text,
    spokenText: text,
    sources: [],
    trustBadge: 'local_ledger',
    shareText: slip,
    shareLabel: getReminderShareLabel(lang),
  };
}

export async function saveConfirmedCrateEntry(
  db: SQLite.SQLiteDatabase,
  entry: SuggestedCrateEntry,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<void> {
  await recordCrateMovement(
    db,
    {
      partyName: entry.partyName,
      containerType: entry.containerType,
      cropNote: entry.cropNote,
      qtyOut: entry.qtyOut,
      qtyReturned: entry.qtyReturned,
      depositPerUnit: entry.depositPerUnit,
    },
    ownerId,
    workspaceId
  );
}
