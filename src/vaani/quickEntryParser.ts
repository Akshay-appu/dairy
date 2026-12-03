import { formatINR, todayDateString } from '../utils/format';
import { SuggestedFinanceEntry, VaaniLang } from './types';

const EXPENSE_TRIGGER =
  /\b(spent|paid|bought|expense|cost|purchase|purchased|kharida|konde)\b|ಖರ್ಚು|ಕೊಟ್ಟೆ|ಕೊಂಡೆ|खर्च|खरीदा|दिया|செலவு|வாங்கினேன்/i;

const INCOME_TRIGGER =
  /\b(sold|earned|received|income|sale|got\s+paid|collected)\b|ಮಾರಾಟ|ಬಂದಿದೆ|बेचा|बिक्री|मिला|आय|விற்றேன்|வருமானம்/i;

const QUESTION_WORDS = /^(what|how|show|check|tell|list|total|today'?s?|this\s+week)/i;

function inferCategory(type: 'expense' | 'income', normalized: string, raw: string): string {
  const text = `${normalized} ${raw.toLowerCase()}`;
  if (type === 'income') {
    if (/mandi|apmc|crate|quintal|tomato|onion|potato|ragi|paddy|groundnut|tur|crop|produce|vegetable/.test(text)) {
      return 'Crop Sale';
    }
    return 'Farm Income';
  }

  if (/urea|dap|potash|npk|fertilizer|manure|compost|ಗೊಬ್ಬರ|खाद|உரம்/.test(text)) {
    return 'Fertilizer';
  }
  if (/seed|seeds|sapling|nursery|ಬೀಜ|बीज|விதை/.test(text)) {
    return 'Seeds';
  }
  if (/spray|pesticide|fungicide|insecticide|medicine|ಔಷಧಿ|दवा|மருந்து/.test(text)) {
    return 'Pesticide';
  }
  if (/labour|labor|worker|hamali|coolie|wage|ಕೂಲಿ|मजदूरी|கூலி/.test(text)) {
    return 'Labour';
  }
  if (/diesel|petrol|fuel|transport|tempo|tractor|rent|ಸಾಗಣೆ|भाड़ा|டீசல்/.test(text)) {
    return 'Transport';
  }
  if (/water|pump|drip|irrigation|electricity|ನೀರು|सिंचाई|நீர்/.test(text)) {
    return 'Irrigation';
  }
  return 'General Expense';
}

/**
 * Parses spoken/typed expense or sale drafts such as:
 * "spent 1200 on urea", "sold 500 tomato", "paid 800 for labour".
 * Returns a draft object without writing to SQLite; the UI saves only on user confirmation.
 */
export function parseQuickFinanceEntry(
  rawQuery: string,
  normalizedQuery: string
): SuggestedFinanceEntry | null {
  const combined = `${normalizedQuery} ${rawQuery.toLowerCase()}`.trim();
  if (!combined) return null;

  // Do not confuse question queries ("this week's farm expenses?") with a new entry draft
  if (QUESTION_WORDS.test(rawQuery.trim()) && !/\d/.test(combined)) {
    return null;
  }

  const isExpense = EXPENSE_TRIGGER.test(combined);
  const isIncome = INCOME_TRIGGER.test(combined);
  if (!isExpense && !isIncome) return null;

  // Avoid stealing patti calculations like "20 crates @ 450, 5% comm"
  if (/@|\bcommission\b|%/.test(combined)) {
    return null;
  }

  // Extract amount (prefer ₹/Rs prefixed number, otherwise first positive number)
  const currencyNum = /(?:₹|rs\.?\s*)(\d+(?:,\d+)*(?:\.\d+)?)/i.exec(rawQuery);
  const plainNum = /(\d+(?:,\d+)*(?:\.\d+)?)/.exec(rawQuery);
  const matched = currencyNum ?? plainNum;
  if (!matched) return null;

  const amount = Number(matched[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
    return null;
  }

  const type: 'expense' | 'income' = isIncome && !isExpense ? 'income' : 'expense';
  const category = inferCategory(type, normalizedQuery, rawQuery);

  return {
    type,
    amount: Math.round(amount * 100) / 100,
    category,
    date: todayDateString(),
    notes: rawQuery.trim(),
  };
}

export function formatQuickEntryDraftReply(
  draft: SuggestedFinanceEntry,
  lang: VaaniLang
): string {
  const amt = formatINR(draft.amount);
  const isExpense = draft.type === 'expense';

  if (lang === 'kn-IN') {
    const kind = isExpense ? 'ಖರ್ಚು' : 'ಆದಾಯ / ಮಾರಾಟ';
    return `${kind} ಕರಡು ಸಿದ್ಧವಾಗಿದೆ: ${amt} (${draft.category}, ದಿನಾಂಕ: ${draft.date}). ನಿಮ್ಮ ಹಣಕಾಸು ದಾಖಲೆಗೆ ಉಳಿಸಲು ಕೆಳಗಿನ "Confirm & Save" ಬಟನ್ ಒತ್ತಿ.`;
  }
  if (lang === 'hi-IN') {
    const kind = isExpense ? 'खर्च' : 'बिक्री / आय';
    return `${kind} का ड्राफ्ट तैयार है: ${amt} (${draft.category}, दिनांक: ${draft.date})। अपने फाइनेंस खाते में सेव करने के लिए नीचे "Confirm & Save" दबाएं।`;
  }
  if (lang === 'ta-IN') {
    const kind = isExpense ? 'செலவு' : 'விற்பனை / வருமானம்';
    return `${kind} வரைவு தயார்: ${amt} (${draft.category}, தேதி: ${draft.date}). உங்கள் நிதிப் பதிவில் சேமிக்க கீழே உள்ள "Confirm & Save" பொத்தானை அழுத்தவும்.`;
  }
  const kind = isExpense ? 'Expense' : 'Sale / Income';
  return `Drafted a ${kind} entry for ${amt} under ${draft.category} (${draft.date}). Tap "Confirm & Save to Finance" below to save it to your ledger.`;
}
