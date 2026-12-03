import * as SQLite from 'expo-sqlite';
import { addEntry } from '../db/activitiesRepo';
import { notifyDataChanged } from '../db/dataChangeBus';
import { addFinanceEntry } from '../db/financeRepo';
import { formatINR } from '../utils/format';
import { parseMuddyHandsSentence, SplitDraftAction } from '../utils/voiceSplitter';
import { SuggestedFarmLogBundle, VaaniLang, VaaniReply } from './types';
import { lookupChemicalPhi, recordSprayPhiWatch } from './safeHarvestGuard';
import { localizeCropByNameOrId } from './vaaniI18n';

const FARM_WORK_PAST_ACTION_RE =
  /\b(irrigat(?:ed|ing)|water(?:ed|ing)|spray(?:ed|ing)|weed(?:ed|ing)|plough(?:ed|ing)|plow(?:ed|ing)|sowed|planted|transplanted|harvest(?:ed|ing)|picked|applied\s+(?:urea|dap|fertilizer|manure|neem)|fertiliz(?:ed|ing)|plot\s+\d+|acre|hours?\s+irrigat)\b|ನೀರು\s*ಹಾಕಿದೆ|ನೀರಾವರಿ|ಸಿಂಪಡಿಸಿದೆ|ಹೊಡೆದೆ|ಕಳೆ\s*ತೆಗೆದೆ|ಉಳುಮೆ|ಬಿತ್ತನೆ\s*ಮಾಡಿದೆ|ಕೊಯ್ಲು|కూలి\s*ఇచ్చాను|పిచికారీ\s*చేశాను|నీరు\s*పెట్టాను|தெளித்தேன்|நீர்\s*பாய்ச்சினேன்|കള\s*പറിച്ചു|നനച്ചു|തളിച്ചു|सिंचाई\s*की|छिड़काव\s*किया|बुवाई\s*की|कटाई\s*की|मजदूरी\s*दी/i;

const QUESTION_START_RE =
  /^(?:what|how|when|where|which|should|can|is|are|tell|check|show|give|compare|explain|guide|tips|why)\b|ಹೇಗೆ|ಯಾವಾಗ|ಎಷ್ಟು|ಎಲ್ಲಿ|ಏನು|எப்படி|எப்போது|எவ்வளவு|ఎలా|ఎప్పుడు|ఎంత|എങ്ങനെ|എപ്പോൾ|എത്ര|कैसे|कब|कितना|क्या/i;

const MULTI_CLAUSE_SEP_RE =
  /,|;|\band\b|\bthen\b|\balso\b|ಮತ್ತು|ಆಮೇಲೆ|మరియు|తర్వాత|மற்றும்|பிறகு|കൂടാതെ|പിന്നെ|और|फिर/i;

/**
 * Detects Muddy-Hands farm diary / multi-activity voice logs (e.g.,
 * "Irrigated plot 2 for 2 hours, sprayed neem on tomato, spent 600 on labour")
 * while avoiding stealing questions ("how to spray", "when is safe to spray").
 */
export function hasMuddyHandsFarmLogSignal(normalized: string, raw: string): boolean {
  const cleanRaw = raw.trim();
  const combined = `${normalized} ${cleanRaw.toLowerCase()}`;
  if (!cleanRaw) return false;
  if (QUESTION_START_RE.test(cleanRaw) || /\?$/.test(cleanRaw)) {
    return false;
  }

  // Multi-clause log with at least 2 distinct farm/finance actions
  if (MULTI_CLAUSE_SEP_RE.test(cleanRaw)) {
    const actions = parseMuddyHandsSentence(cleanRaw);
    const hasFarmWork = actions.some(
      (a) => a.kind === 'spray' || a.kind === 'labour' || (a.kind === 'diary' && a.category !== 'General')
    );
    const hasFinance = actions.some((a) => a.kind === 'finance' || (a.kind === 'labour' && Boolean(a.amount)));
    if (actions.length >= 2 && (hasFarmWork || (hasFinance && FARM_WORK_PAST_ACTION_RE.test(combined)))) {
      return true;
    }
  }

  // Single clear past-tense farm work log (e.g., "Irrigated plot 2 for 2 hours", "Sprayed neem on tomato")
  if (FARM_WORK_PAST_ACTION_RE.test(combined)) {
    return true;
  }

  return false;
}

const ACTION_LABELS: Record<
  VaaniLang,
  { spray: string; labour: string; income: string; expense: string; worker: string; financeNote: string }
> = {
  'en-IN': { spray: 'Spray', labour: 'Labour', income: 'Income', expense: 'Expense', worker: 'Farm worker', financeNote: 'in Finance' },
  'kn-IN': { spray: 'ಸಿಂಪಡಣೆ', labour: 'ಕೂಲಿ', income: 'ಆದಾಯ', expense: 'ಖರ್ಚು', worker: 'ಕೆಲಸಗಾರ', financeNote: 'ಹಣಕಾಸಿನಲ್ಲಿ' },
  'kn-en': { spray: 'Spray', labour: 'Kooli / Labour', income: 'Income', expense: 'Kharchu', worker: 'Farm worker', financeNote: 'in Finance' },
  'te-IN': { spray: 'పిచికారీ', labour: 'కూలి', income: 'ఆదాయం', expense: 'ఖర్చు', worker: 'కూలీ', financeNote: 'ఫైనాన్స్‌లో' },
  'ta-IN': { spray: 'தெளிப்பு', labour: 'கூலி', income: 'வருமானம்', expense: 'செலவு', worker: 'தொழிலாளி', financeNote: 'நிதியில்' },
  'ml-IN': { spray: 'സ്പ്രേ', labour: 'കൂലി', income: 'വരുമാനം', expense: 'ചെലവ്', worker: 'തൊഴിലാളി', financeNote: 'ഫിനാൻസിൽ' },
  'hi-IN': { spray: 'छिड़काव', labour: 'मजदूरी', income: 'आय', expense: 'खर्च', worker: 'मजदूर', financeNote: 'फाइनेंस में' },
};

function summarizeAction(action: SplitDraftAction, lang: VaaniLang): string {
  const lbl = ACTION_LABELS[lang] || ACTION_LABELS['en-IN'];
  switch (action.kind) {
    case 'spray': {
      const crop = action.cropName ? ` (${localizeCropByNameOrId(action.cropName, lang)})` : '';
      return `${lbl.spray}: ${action.chemicalName}${crop}`;
    }
    case 'labour': {
      const amt = Number(action.amount);
      const amtLabel = Number.isFinite(amt) && amt > 0 ? ` — ${formatINR(amt)}` : '';
      return `${lbl.labour}: ${action.workerName || lbl.worker}${amtLabel}`;
    }
    case 'finance': {
      const amt = Number(action.amount);
      const amtLabel = Number.isFinite(amt) && amt > 0 ? ` ${formatINR(amt)}` : '';
      return `${action.financeType === 'income' ? lbl.income : lbl.expense}:${amtLabel}`;
    }
    default:
      return action.title;
  }
}

export function buildMuddyHandsDraftReply(
  rawQuery: string,
  lang: VaaniLang
): VaaniReply | null {
  const actions = parseMuddyHandsSentence(rawQuery);
  if (actions.length === 0) return null;

  let diaryCount = 0;
  let financeCount = 0;
  let totalFinanceAmount = 0;

  for (const act of actions) {
    if (act.kind === 'finance') {
      const amt = Number(act.amount);
      if (Number.isFinite(amt) && amt > 0) {
        financeCount += 1;
        totalFinanceAmount += amt;
      } else {
        diaryCount += 1;
      }
    } else if (act.kind === 'labour') {
      diaryCount += 1;
      const amt = Number(act.amount);
      if (Number.isFinite(amt) && amt > 0) {
        financeCount += 1;
        totalFinanceAmount += amt;
      }
    } else {
      diaryCount += 1;
    }
  }

  const summaryLines = actions.map((a) => summarizeAction(a, lang));
  const bundle: SuggestedFarmLogBundle = {
    rawTranscript: rawQuery.trim(),
    actions,
    summaryLines,
    diaryCount,
    financeCount,
    totalFinanceAmount: Math.round(totalFinanceAmount * 100) / 100,
  };

  const lbl = ACTION_LABELS[lang] || ACTION_LABELS['en-IN'];
  const bulletText = summaryLines.map((l) => `• ${l}`).join('\n');
  const finPart =
    financeCount > 0 ? ` (${formatINR(bundle.totalFinanceAmount)} ${lbl.financeNote})` : '';

  let text = '';
  switch (lang) {
    case 'kn-IN':
      text =
        `ಮಡ್ಡಿ-ಹ್ಯಾಂಡ್ಸ್ ಕೃಷಿ ದಾಖಲೆ ಸಿದ್ಧವಾಗಿದೆ (${actions.length} ವಿವರಗಳು${finPart}):\n${bulletText}\n` +
        `ಡೈರಿ ಮತ್ತು ಹಣಕಾಸಿನಲ್ಲಿ ಉಳಿಸಲು "ಹೌದು" ಎಂದು ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ.`;
      break;
    case 'kn-en':
      text =
        `Muddy-Hands Farm Log ready ide (${actions.length} items${finPart}):\n${bulletText}\n` +
        `Diary mattu Finance nalli save maadakke "Yes" heli athava kelagina button otti.`;
      break;
    case 'te-IN':
      text =
        `వ్యవసాయ డైరీ నమోదు సిద్ధంగా ఉంది (${actions.length} అంశాలు${finPart}):\n${bulletText}\n` +
        `డైరీ & ఫైనాన్స్‌లో సేవ్ చేయడానికి "అవును" అని చెప్పండి లేదా కింద నొక్కండి.`;
      break;
    case 'ta-IN':
      text =
        `விவசாய நாட்குறிப்பு பதிவு தயார் (${actions.length} விவரங்கள்${finPart}):\n${bulletText}\n` +
        `நாட்குறிப்பு & நிதியில் சேமிக்க "ஆம்" என்று சொல்லுங்கள் அல்லது கீழே அழுத்தவும்.`;
      break;
    case 'ml-IN':
      text =
        `കൃഷി ഡയറി രേഖ തയ്യാറാണ് (${actions.length} വിവരങ്ങൾ${finPart}):\n${bulletText}\n` +
        `ഡയറിയിലും ഫിനാൻസിലും സേവ് ചെയ്യാൻ "അതെ" എന്ന് പറയുക അല്ലെങ്കിൽ താഴെ ടാപ്പ് ചെയ്യുക.`;
      break;
    case 'hi-IN':
      text =
        `खेत डायरी लॉग तैयार है (${actions.length} प्रविष्टियाँ${finPart}):\n${bulletText}\n` +
        `डायरी और फाइनेंस में सेव करने के लिए "हाँ" बोलें या नीचे बटन दबाएं।`;
      break;
    default:
      text =
        `Farm Diary & Finance Log ready (${actions.length} ${actions.length === 1 ? 'item' : 'items'}${finPart}):\n${bulletText}\n` +
        `Say "Yes" to save or tap "Save to Farm Diary & Finance" below.`;
      break;
  }

  return {
    intent: 'farm_log',
    text,
    spokenText: text,
    sources: [],
    trustBadge: 'local_ledger',
    suggestedFarmLog: bundle,
    expectsFollowUp: true,
  };
}

/**
 * Persists every parsed Muddy-Hands action directly into SQLite (`activitiesRepo` + `financeRepo`)
 * and notifies the real-time data change bus so Home, Diary, Records, and Vaani update immediately.
 */
export async function saveConfirmedMuddyHandsBundle(
  db: SQLite.SQLiteDatabase,
  bundle: SuggestedFarmLogBundle,
  ownerId: string | null,
  workspaceId: string = 'default'
): Promise<{ savedDiaryCount: number; savedFinanceCount: number }> {
  let savedDiaryCount = 0;
  let savedFinanceCount = 0;

  for (const action of bundle.actions) {
    if (action.kind === 'spray') {
      const phiLookup = lookupChemicalPhi(action.chemicalName);
      const parsedPhi = Number(action.phiDays);
      const effectivePhi = Number.isFinite(parsedPhi) && parsedPhi > 0 ? Math.round(parsedPhi) : phiLookup.phiDays;
      const plotMatch = /\b(plot\s*\d+|block\s*\d+|field\s*\d+)\b/i.exec(bundle.rawTranscript);
      const plotName = plotMatch ? plotMatch[1].replace(/\s+/g, ' ').replace(/^./, (c) => c.toUpperCase()) : null;
      const title = `Sprayed ${action.chemicalName}${action.cropName ? ` on ${action.cropName}` : ''}`;
      await addEntry(
        db,
        {
          title,
          category: 'Spraying',
          note: `${action.note} (PHI: ${effectivePhi} days)`,
          plotId: null,
          cropId: null,
        },
        ownerId,
        workspaceId
      );
      await recordSprayPhiWatch(
        db,
        {
          cropName: action.cropName || 'Tomato',
          plotName,
          chemicalName: action.chemicalName || phiLookup.canonicalName,
          phiDays: effectivePhi,
          note: bundle.rawTranscript,
        },
        workspaceId
      );
      savedDiaryCount += 1;
      continue;
    }

    if (action.kind === 'labour') {
      const title = `Labour: ${action.workerName || 'Farm Worker'} (${action.mode})`;
      await addEntry(
        db,
        {
          title,
          category: 'Labour',
          note: action.note,
          plotId: null,
          cropId: null,
        },
        ownerId,
        workspaceId
      );
      savedDiaryCount += 1;

      const amt = Number(action.amount);
      if (Number.isFinite(amt) && amt > 0) {
        await addFinanceEntry(
          db,
          {
            type: 'expense',
            amount: amt,
            category: 'Labour',
            date: action.date,
            notes: `${action.workerName ? `${action.workerName} — ` : ''}${action.note}`,
          },
          ownerId,
          workspaceId
        );
        savedFinanceCount += 1;
      }
      continue;
    }

    if (action.kind === 'finance') {
      const amt = Number(action.amount);
      if (Number.isFinite(amt) && amt > 0) {
        await addFinanceEntry(
          db,
          {
            type: action.financeType,
            amount: amt,
            category: action.category,
            date: action.date,
            notes: action.note,
          },
          ownerId,
          workspaceId
        );
        savedFinanceCount += 1;
      } else {
        await addEntry(
          db,
          {
            title: action.note.slice(0, 64),
            category: action.category,
            note: action.note,
            plotId: null,
            cropId: null,
          },
          ownerId,
          workspaceId
        );
        savedDiaryCount += 1;
      }
      continue;
    }

    // Diary entry
    await addEntry(
      db,
      {
        title: action.title,
        category: action.category,
        note: action.note,
        plotId: null,
        cropId: null,
      },
      ownerId,
      workspaceId
    );
    savedDiaryCount += 1;
  }

  notifyDataChanged('all');
  return { savedDiaryCount, savedFinanceCount };
}
